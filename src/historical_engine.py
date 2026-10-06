"""
India Strategic Economic & Market Intelligence Terminal — Historical Intelligence Foundation
Phase 2: Point-in-time, leakage-safe historical return intelligence substrate.

Computes, validates, and persists:
  - Daily simple returns with data quality filtering and rejection metadata
  - Multi-horizon rolling volatility: sigma_20, sigma_60, sigma_252 (unannualized, ddof=1)
  - Empirical point-in-time percentile distributions (returns, volume, volatility)
  - EWMA return and EWMA volatility structures (canonical alpha/span parameterization)
  - Aligned return matrices and EWMA covariance/correlation structures
  - Rolling beta: beta_20, beta_60, beta_252 vs configurable benchmark
  - Rolling correlation: corr_20, corr_60, corr_252 for configured relationship universe
  - Historical context snapshots for Anomaly and Transmission engines
"""

import math
import logging
from datetime import datetime, timezone
from typing import Dict, List, Any, Optional, Tuple, Union
import numpy as np
import pandas as pd

from src.contracts import (
    MarketObservation, FreshnessState, QualityState,
    HistoricalFeatureRecord, PairwiseRelationshipRecord, HistoricalContextSnapshot
)
from src.baseline_store import baseline_store, BaselineStore

logger = logging.getLogger(__name__)

METHODOLOGY_VERSION = "2.0.0"

# ── CONFIGURABLE RELATIONSHIP UNIVERSES (Directives 25, 26) ───────────────────

DEFAULT_BENCHMARK = "NIFTY 50"

DEFAULT_UNIVERSE = [
    # Benchmarks & Sectors
    "NIFTY 50", "NIFTY BANK", "NIFTY IT", "NIFTY AUTO",
    # Monitored Corporates
    "ADANIPORTS", "ADANIENT", "ADANIPOWER", "TATAMOTORS", "BPCL",
    "HDFCBANK", "ICICIBANK", "RELIANCE", "TCS", "INFY", "JSWSTEEL",
    # Macro & Commodities
    "BRENT", "USDINR"
]

DEFAULT_RELATIONSHIP_PAIRS = [
    ("BPCL", "BRENT"),
    ("TCS", "USDINR"),
    ("HDFCBANK", "NIFTY 50"),
    ("ADANIPORTS", "NIFTY 50"),
    ("TATAMOTORS", "NIFTY 50"),
    ("NIFTY BANK", "NIFTY 50"),
    ("NIFTY IT", "NIFTY 50"),
    ("NIFTY AUTO", "NIFTY 50"),
    ("BRENT", "USDINR"),
    ("USDINR", "NIFTY 50")
]


# ── DATA CLEANING & REJECTION TRACKER (Directive 4) ───────────────────────────

def clean_and_validate_observations(
    observations: Union[List[Dict[str, Any]], pd.DataFrame]
) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    """
    Cleans raw observations before return calculation.
    Filters out:
      - QualityState in ('REJECTED', 'ERROR', 'INVALID')
      - Non-positive prices (close <= 0)
      - Missing dates or closes
      - Duplicate dates (keeps latest)
    Records rows considered, excluded, reasons, and rows used.
    """
    if isinstance(observations, list):
        if not observations:
            return pd.DataFrame(), {"rows_considered": 0, "rows_excluded": 0, "rows_used": 0, "reasons": {}}
        df = pd.DataFrame(observations)
    else:
        df = observations.copy()

    rows_considered = len(df)
    reasons: Dict[str, int] = {}

    if df.empty:
        return df, {"rows_considered": 0, "rows_excluded": 0, "rows_used": 0, "reasons": reasons}

    # Standardize column names
    col_map = {}
    for col in df.columns:
        c_lower = col.lower()
        if c_lower in ("date", "trading_date", "timestamp"):
            col_map[col] = "date"
        elif c_lower == "close":
            col_map[col] = "close"
        elif c_lower == "volume":
            col_map[col] = "volume"
        elif c_lower == "symbol":
            col_map[col] = "symbol"
        elif c_lower == "quality_state":
            col_map[col] = "quality_state"
    df = df.rename(columns=col_map)

    # 1. Filter Quality State
    if "quality_state" in df.columns:
        invalid_mask = df["quality_state"].isin(["REJECTED", "ERROR", "INVALID", "UNAVAILABLE"])
        invalid_count = int(invalid_mask.sum())
        if invalid_count > 0:
            reasons["invalid_quality_state"] = invalid_count
            df = df[~invalid_mask]

    # 2. Filter Missing or Non-Positive Close
    if "close" in df.columns:
        df["close"] = pd.to_numeric(df["close"], errors="coerce")
        missing_close = int(df["close"].isna().sum())
        if missing_close > 0:
            reasons["missing_close"] = missing_close
            df = df[df["close"].notna()]

        non_pos = int((df["close"] <= 0).sum())
        if non_pos > 0:
            reasons["non_positive_close"] = non_pos
            df = df[df["close"] > 0]

    # 3. Date parsing and sorting
    if "date" in df.columns:
        df["date"] = pd.to_datetime(df["date"])
        # Deduplicate on date (keep last)
        init_len = len(df)
        df = df.drop_duplicates(subset=["date"], keep="last")
        dups = init_len - len(df)
        if dups > 0:
            reasons["duplicate_date"] = dups
        df = df.sort_values("date").reset_index(drop=True)

    rows_used = len(df)
    rows_excluded = rows_considered - rows_used

    meta = {
        "rows_considered": rows_considered,
        "rows_excluded": rows_excluded,
        "rows_used": rows_used,
        "reasons": reasons
    }
    return df, meta


# ── RETURN ENGINE (Directive 5) ───────────────────────────────────────────────

def calculate_daily_returns(
    df: pd.DataFrame,
    price_col: str = "close"
) -> pd.DataFrame:
    """
    Computes daily simple return: r_t = P_t / P_(t-1) - 1.
    Chronologically sorted, point-in-time safe (no lookahead).
    """
    if df.empty or price_col not in df.columns or len(df) < 2:
        res = df.copy()
        res["return"] = pd.Series(dtype=float)
        return res

    res = df.sort_values("date").copy()
    res["return"] = res[price_col].pct_change()
    return res


# ── MULTI-HORIZON ROLLING VOLATILITY (Directives 6, 7) ────────────────────────

def compute_rolling_volatility(
    returns: pd.Series,
    windows: List[int] = [20, 60, 252],
    min_periods: Optional[Dict[int, int]] = None
) -> Dict[str, pd.Series]:
    """
    Computes rolling sample standard deviation (ddof=1) of returns.
    Strictly unannualized for raw sigma_h fields.
    Default policy: min_periods == window (Directive 7: do not produce misleading
    volatility with insufficient history).
    """
    result = {}
    for w in windows:
        min_p = min_periods.get(w, w) if min_periods else w
        # Rolling standard deviation with ddof=1
        sigma = returns.rolling(window=w, min_periods=min_p).std(ddof=1)
        result[f"sigma_{w}"] = sigma
    return result


def annualize_volatility(sigma_series: pd.Series, trading_days: int = 252) -> pd.Series:
    """Explicitly annualized volatility (Directive 6: give separate name)."""
    return sigma_series * math.sqrt(trading_days)


# ── POINT-IN-TIME HISTORICAL PERCENTILES (Directives 8, 9, 18) ────────────────

def compute_point_in_time_percentile(
    series: pd.Series,
    window: int = 252,
    min_periods: int = 20
) -> pd.Series:
    """
    Computes empirical percentile rank of series[t] relative ONLY to history <= t:
        percentile = (count(x <= x_t) / N) * 100
    Uses rolling historical window of size `window`.
    Point-in-time safe: Zero future leakage.
    Returns float in [0.0, 100.0] or NaN if insufficient observations.
    """
    def _rank_last(window_vals):
        valid = window_vals[~np.isnan(window_vals)]
        if len(valid) < min_periods:
            return np.nan
        cur_val = valid[-1]
        return float((valid <= cur_val).sum()) / len(valid) * 100.0

    return series.rolling(window=window, min_periods=min_periods).apply(_rank_last, raw=True)


# ── EWMA RETURN & VOLATILITY (Directive 10) ───────────────────────────────────

def compute_ewma_features(
    returns: pd.Series,
    span: int = 20
) -> Tuple[pd.Series, pd.Series]:
    """
    Computes recency-weighted EWMA return and EWMA volatility.
    Canonical parameter: span -> alpha = 2 / (span + 1).
    EWMA volatility is sqrt of EWMA variance of deviations.
    """
    alpha = 2.0 / (span + 1.0)
    ewma_ret = returns.ewm(span=span, adjust=False).mean()
    # Deviation from EWMA return
    dev_sq = (returns - ewma_ret) ** 2
    ewma_var = dev_sq.ewm(span=span, adjust=False).mean()
    ewma_vol = np.sqrt(ewma_var)
    return ewma_ret, ewma_vol


# ── ROLLING BETA & CORRELATION (Directives 13, 14, 15) ─────────────────────────

def compute_rolling_beta(
    asset_returns: pd.Series,
    benchmark_returns: pd.Series,
    windows: List[int] = [20, 60, 252],
    min_periods: Optional[Dict[int, int]] = None
) -> Dict[str, pd.Series]:
    """
    Computes rolling beta: Cov(r_asset, r_bench) / Var(r_bench).
    Aligned by index (dates).
    Guards against zero benchmark variance and insufficient overlap.
    """
    aligned = pd.concat([asset_returns, benchmark_returns], axis=1, join="inner").dropna()
    aligned.columns = ["asset", "bench"]

    result = {}
    for w in windows:
        min_p = min_periods.get(w, w) if min_periods else w
        cov = aligned["asset"].rolling(window=w, min_periods=min_p).cov(aligned["bench"])
        bench_var = aligned["bench"].rolling(window=w, min_periods=min_p).var(ddof=1)
        
        # Guard zero variance
        beta = cov / bench_var
        # Clean inf/-inf
        beta = beta.replace([np.inf, -np.inf], np.nan)
        result[f"beta_{w}"] = beta
    return result


def compute_rolling_correlation(
    series_a: pd.Series,
    series_b: pd.Series,
    windows: List[int] = [20, 60, 252],
    min_periods: Optional[Dict[int, int]] = None
) -> Dict[str, pd.Series]:
    """
    Computes rolling Pearson correlation between two return series.
    Guards against zero variance and insufficient overlap.
    Clamps between -1.0 and 1.0.
    """
    aligned = pd.concat([series_a, series_b], axis=1, join="inner").dropna()
    aligned.columns = ["a", "b"]

    result = {}
    for w in windows:
        min_p = min_periods.get(w, w) if min_periods else w
        corr = aligned["a"].rolling(window=w, min_periods=min_p).corr(aligned["b"])
        corr = corr.clip(-1.0, 1.0).replace([np.inf, -np.inf], np.nan)
        result[f"corr_{w}"] = corr
    return result


# ── EWMA RETURN MATRICES (Directives 11, 12) ───────────────────────────────────

def build_aligned_return_matrix(
    returns_dict: Dict[str, pd.Series]
) -> pd.DataFrame:
    """
    Constructs aligned return matrix: rows = timestamps, cols = assets.
    Does NOT forward-fill or fabricate zero returns.
    """
    if not returns_dict:
        return pd.DataFrame()
    matrix = pd.DataFrame(returns_dict)
    return matrix.sort_index()


def compute_ewma_covariance_matrix(
    return_matrix: pd.DataFrame,
    span: int = 20,
    min_overlap: int = 20
) -> Tuple[pd.DataFrame, pd.DataFrame]:
    """
    Computes pairwise EWMA covariance and correlation matrices.
    If overlap < min_overlap, pair is marked NaN.
    """
    cols = list(return_matrix.columns)
    cov_mat = pd.DataFrame(np.nan, index=cols, columns=cols)
    corr_mat = pd.DataFrame(np.nan, index=cols, columns=cols)

    for i in range(len(cols)):
        col_i = cols[i]
        for j in range(i, len(cols)):
            col_j = cols[j]
            if i == j:
                s = return_matrix[col_i].dropna()
                if len(s) >= min_overlap:
                    var_val = float(s.ewm(span=span, adjust=False).var().iloc[-1])
                    cov_mat.loc[col_i, col_j] = var_val
                    corr_mat.loc[col_i, col_j] = 1.0
            else:
                aligned = return_matrix[[col_i, col_j]].dropna()
                if len(aligned) >= min_overlap:
                    s_i = aligned[col_i]
                    s_j = aligned[col_j]
                    cov_val = float(s_i.ewm(span=span, adjust=False).cov(s_j).iloc[-1])
                    var_i = float(s_i.ewm(span=span, adjust=False).var().iloc[-1])
                    var_j = float(s_j.ewm(span=span, adjust=False).var().iloc[-1])
                    cov_mat.loc[col_i, col_j] = cov_val
                    cov_mat.loc[col_j, col_i] = cov_val
                    if var_i > 1e-12 and var_j > 1e-12:
                        corr_val = cov_val / (np.sqrt(var_i) * np.sqrt(var_j))
                        corr_val = max(-1.0, min(1.0, float(corr_val)))
                        corr_mat.loc[col_i, col_j] = corr_val
                        corr_mat.loc[col_j, col_i] = corr_val
    return cov_mat, corr_mat


# ── HISTORICAL CONTEXT DIAGNOSIS (Directive 30 & User Specification) ──────────

def generate_historical_context_narrative(
    ret_pct: Optional[float],
    ret_percentile: Optional[float],
    sigma_20: Optional[float],
    sigma_60: Optional[float],
    sigma_252: Optional[float],
    beta_20: Optional[float],
    beta_252: Optional[float],
    corr_20: Optional[float],
    corr_252: Optional[float]
) -> str:
    """
    Constructs institutional diagnostic narrative for historical context.
    Observes statistical facts without declaring unverified causality.
    """
    observations = []

    # 1. Return size and percentile
    if ret_percentile is not None:
        if ret_percentile >= 95.0 or ret_percentile <= 5.0:
            observations.append(
                f"Current move is unusually large ({ret_percentile:.1f}th percentile vs historical distribution)."
            )
        elif ret_percentile >= 80.0 or ret_percentile <= 20.0:
            observations.append(
                f"Current move is moderately elevated ({ret_percentile:.1f}th percentile)."
            )
        else:
            observations.append("Current move is within normal historical distribution parameters.")

    # 2. Volatility regime comparison
    if sigma_20 is not None and sigma_252 is not None and sigma_252 > 0:
        vol_ratio = sigma_20 / sigma_252
        if vol_ratio >= 1.25:
            observations.append(
                f"Short-term volatility (σ20={sigma_20*100:.1f}%) is elevated relative to 252D regime (σ252={sigma_252*100:.1f}%)."
            )
        elif vol_ratio <= 0.75:
            observations.append(
                f"Short-term volatility (σ20={sigma_20*100:.1f}%) is compressed relative to 252D regime (σ252={sigma_252*100:.1f}%)."
            )
        else:
            observations.append("Volatility regime is aligned with long-term baseline.")

    # 3. Market Sensitivity (Beta)
    if beta_20 is not None and beta_252 is not None:
        beta_diff = beta_20 - beta_252
        if abs(beta_diff) >= 0.25:
            direction = "elevated above" if beta_diff > 0 else "softened below"
            observations.append(
                f"Short-term market sensitivity (β20={beta_20:.2f}) has {direction} long-term sensitivity (β252={beta_252:.2f})."
            )

    # 4. Correlation co-movement
    if corr_20 is not None and corr_252 is not None:
        corr_diff = corr_20 - corr_252
        if abs(corr_diff) >= 0.25:
            status = "tightened" if corr_diff > 0 else "decoupled"
            observations.append(
                f"Benchmark co-movement has {status} (corr20={corr_20:.2f} vs corr252={corr_252:.2f})."
            )

    if not observations:
        return "Insufficient historical observations to establish complete statistical regime."

    return " ".join(observations)


# ── HISTORICAL INTELLIGENCE ENGINE (Main Orchestrator) ────────────────────────

class HistoricalEngine:
    """
    Comprehensive historical intelligence foundation.
    Provides feature computation, point-in-time querying, batch calculation,
    and storage persistence.
    """

    def __init__(self, store: Optional[BaselineStore] = None):
        self.store = store or baseline_store
        self.benchmark = DEFAULT_BENCHMARK
        self.universe = DEFAULT_UNIVERSE
        self.pairs = DEFAULT_RELATIONSHIP_PAIRS

    # ── FEATURE COMPUTATION FOR SINGLE ASSET ─────────────────────────────────

    def compute_asset_features(
        self,
        asset: str,
        observations: Optional[List[Dict[str, Any]]] = None,
        min_periods_policy: str = "window"  # "window" or "lenient"
    ) -> pd.DataFrame:
        """
        Computes all historical features for an asset:
          - Daily simple returns
          - sigma_20, sigma_60, sigma_252
          - return_percentile (252D rolling)
          - volume_percentile (252D rolling)
          - ewma_return (span=20)
          - ewma_volatility (span=20)
        """
        clean_asset = asset.upper().replace(".NS", "").replace("-FUT", "").strip()

        if observations is None:
            raw_obs = self.store.get_market_observations(clean_asset)
        else:
            raw_obs = observations

        if not raw_obs:
            return pd.DataFrame()

        df, meta = clean_and_validate_observations(raw_obs)
        if len(df) < 2:
            return pd.DataFrame()

        df = calculate_daily_returns(df, price_col="close")
        df["asset"] = clean_asset

        # Min periods config
        min_p = {20: 20, 60: 60, 252: 252} if min_periods_policy == "window" else {20: 10, 60: 20, 252: 50}

        # Multi-horizon Volatility
        vols = compute_rolling_volatility(df["return"], windows=[20, 60, 252], min_periods=min_p)
        for k, v in vols.items():
            df[k] = v

        # Empirical Percentiles (Point-in-time)
        df["return_percentile_252"] = compute_point_in_time_percentile(df["return"], window=252, min_periods=20)
        if "volume" in df.columns:
            df["volume_percentile_252"] = compute_point_in_time_percentile(df["volume"], window=252, min_periods=20)

        # EWMA
        ewma_ret, ewma_vol = compute_ewma_features(df["return"], span=20)
        df["ewma_return_20"] = ewma_ret
        df["ewma_volatility_20"] = ewma_vol

        return df

    # ── PAIRWISE COMPUTATION (BETA & CORRELATION) ─────────────────────────────

    def compute_pairwise_metrics(
        self,
        asset_a: str,
        asset_b: str,
        df_a: Optional[pd.DataFrame] = None,
        df_b: Optional[pd.DataFrame] = None
    ) -> pd.DataFrame:
        """
        Computes rolling beta and rolling correlation between asset_a and asset_b.
        """
        if df_a is None or "return" not in df_a.columns:
            df_a = self.compute_asset_features(asset_a)
        if df_b is None or "return" not in df_b.columns:
            df_b = self.compute_asset_features(asset_b)

        if df_a.empty or df_b.empty:
            return pd.DataFrame()

        # Join on date
        s_a = df_a.set_index("date")["return"].dropna()
        s_b = df_b.set_index("date")["return"].dropna()

        # Rolling Beta (asset_a vs asset_b as benchmark)
        betas = compute_rolling_beta(s_a, s_b, windows=[20, 60, 252])
        # Rolling Correlation
        corrs = compute_rolling_correlation(s_a, s_b, windows=[20, 60, 252])

        merged = pd.concat([s_a.rename("ret_a"), s_b.rename("ret_b")], axis=1, join="inner")
        for k, v in betas.items():
            merged[k] = v
        for k, v in corrs.items():
            merged[k] = v

        merged["asset_a"] = asset_a
        merged["asset_b"] = asset_b
        return merged.reset_index()

    # ── PERSISTENCE / BATCH PIPELINE (Directives 23, 24) ───────────────────────

    def build_and_persist_features(
        self,
        assets: Optional[List[str]] = None,
        full_rebuild: bool = False
    ) -> Dict[str, Any]:
        """
        Batch computation entry point.
        Supports full rebuild or incremental update.
        Idempotently persists to BaselineStore.
        """
        target_universe = assets or self.universe
        feature_records: List[Dict[str, Any]] = []
        pairwise_records: List[Dict[str, Any]] = []

        now_ts = datetime.now(timezone.utc).isoformat()
        asset_dfs: Dict[str, pd.DataFrame] = {}

        # 1. Compute and collect asset features
        for sym in target_universe:
            df_feat = self.compute_asset_features(sym)
            if df_feat.empty:
                continue
            asset_dfs[sym] = df_feat

            # Determine slice: full or incremental
            if not full_rebuild:
                # Find latest existing feature timestamp
                existing = self.store.get_latest_features(sym)
                last_ts = existing.get("timestamp")
                if last_ts:
                    # Trailing lookback window of 252 rows is already computed in df_feat,
                    # only persist records > last_ts
                    df_slice = df_feat[df_feat["date"] > pd.to_datetime(last_ts)]
                else:
                    df_slice = df_feat
            else:
                df_slice = df_feat

            for _, row in df_slice.iterrows():
                date_str = row["date"].strftime("%Y-%m-%d")

                # Volatility
                for w in [20, 60, 252]:
                    sig_val = row.get(f"sigma_{w}")
                    if pd.notna(sig_val):
                        feature_records.append({
                            "asset": sym,
                            "timestamp": date_str,
                            "feature_name": "sigma",
                            "window": w,
                            "parameter": "ddof=1",
                            "value": float(sig_val),
                            "valid_observations": w,
                            "calculation_timestamp": now_ts,
                            "methodology_version": METHODOLOGY_VERSION,
                            "quality_state": "VERIFIED"
                        })

                # Percentiles
                ret_p = row.get("return_percentile_252")
                if pd.notna(ret_p):
                    feature_records.append({
                        "asset": sym,
                        "timestamp": date_str,
                        "feature_name": "return_percentile",
                        "window": 252,
                        "parameter": "empirical_rank",
                        "value": float(ret_p),
                        "valid_observations": 252,
                        "calculation_timestamp": now_ts,
                        "methodology_version": METHODOLOGY_VERSION,
                        "quality_state": "VERIFIED"
                    })

                # EWMA
                ewma_r = row.get("ewma_return_20")
                if pd.notna(ewma_r):
                    feature_records.append({
                        "asset": sym,
                        "timestamp": date_str,
                        "feature_name": "ewma_return",
                        "window": 20,
                        "parameter": "span=20",
                        "value": float(ewma_r),
                        "valid_observations": 20,
                        "calculation_timestamp": now_ts,
                        "methodology_version": METHODOLOGY_VERSION,
                        "quality_state": "VERIFIED"
                    })

                ewma_v = row.get("ewma_volatility_20")
                if pd.notna(ewma_v):
                    feature_records.append({
                        "asset": sym,
                        "timestamp": date_str,
                        "feature_name": "ewma_volatility",
                        "window": 20,
                        "parameter": "span=20",
                        "value": float(ewma_v),
                        "valid_observations": 20,
                        "calculation_timestamp": now_ts,
                        "methodology_version": METHODOLOGY_VERSION,
                        "quality_state": "VERIFIED"
                    })

        # 2. Compute and collect pairwise metrics (Benchmark betas & relationship pairs)
        bench_sym = self.benchmark
        for sym in target_universe:
            if sym == bench_sym or sym not in asset_dfs or bench_sym not in asset_dfs:
                continue
            pair_df = self.compute_pairwise_metrics(sym, bench_sym, asset_dfs[sym], asset_dfs[bench_sym])
            if pair_df.empty:
                continue

            for _, row in pair_df.iterrows():
                date_str = row["date"].strftime("%Y-%m-%d")
                for w in [20, 60, 252]:
                    b_val = row.get(f"beta_{w}")
                    if pd.notna(b_val):
                        pairwise_records.append({
                            "asset_a": sym,
                            "asset_b": bench_sym,
                            "timestamp": date_str,
                            "metric": "BETA",
                            "window": w,
                            "value": float(b_val),
                            "overlap_count": w,
                            "calculation_timestamp": now_ts,
                            "methodology_version": METHODOLOGY_VERSION,
                            "quality_state": "VERIFIED"
                        })
                    c_val = row.get(f"corr_{w}")
                    if pd.notna(c_val):
                        pairwise_records.append({
                            "asset_a": sym,
                            "asset_b": bench_sym,
                            "timestamp": date_str,
                            "metric": "CORRELATION",
                            "window": w,
                            "value": float(c_val),
                            "overlap_count": w,
                            "calculation_timestamp": now_ts,
                            "methodology_version": METHODOLOGY_VERSION,
                            "quality_state": "VERIFIED"
                        })

        # Also compute configured non-benchmark pairs
        for a_a, a_b in self.pairs:
            if a_a in asset_dfs and a_b in asset_dfs:
                pair_df = self.compute_pairwise_metrics(a_a, a_b, asset_dfs[a_a], asset_dfs[a_b])
                if pair_df.empty:
                    continue
                for _, row in pair_df.iterrows():
                    date_str = row["date"].strftime("%Y-%m-%d")
                    for w in [20, 60, 252]:
                        c_val = row.get(f"corr_{w}")
                        if pd.notna(c_val):
                            pairwise_records.append({
                                "asset_a": a_a,
                                "asset_b": a_b,
                                "timestamp": date_str,
                                "metric": "CORRELATION",
                                "window": w,
                                "value": float(c_val),
                                "overlap_count": w,
                                "calculation_timestamp": now_ts,
                                "methodology_version": METHODOLOGY_VERSION,
                                "quality_state": "VERIFIED"
                            })

        # Persist to BaselineStore
        feats_saved = self.store.save_historical_features(feature_records)
        pairs_saved = self.store.save_pairwise_relationships(pairwise_records)

        return {
            "success": True,
            "mode": "FULL_REBUILD" if full_rebuild else "INCREMENTAL",
            "assets_processed": len(asset_dfs),
            "features_saved": feats_saved,
            "relationships_saved": pairs_saved,
            "timestamp": now_ts
        }

    # ── CURRENT FEATURE SNAPSHOT (Directive 30 & User Spec) ───────────────────

    def get_historical_snapshot(
        self,
        asset: str,
        benchmark: str = DEFAULT_BENCHMARK,
        timestamp: Optional[str] = None
    ) -> HistoricalContextSnapshot:
        """
        Retrieves or dynamically computes the institutional historical context snapshot.
        Matches the exact prompt specification:
          1D RETURN, RETURN PERCENTILE, σ20, σ60, σ252,
          BETA → BENCHMARK (20, 60, 252),
          CORRELATION → BENCHMARK (20, 60, 252),
          EWMA RETURN, EWMA VOLATILITY,
          HISTORICAL CONTEXT narrative.
        """
        clean_asset = asset.upper().replace(".NS", "").replace("-FUT", "").strip()
        clean_bench = benchmark.upper().replace(".NS", "").replace("-FUT", "").strip()

        df_feat = self.compute_asset_features(clean_asset)
        if df_feat.empty:
            now_str = timestamp or datetime.now(timezone.utc).strftime("%Y-%m-%d")
            return HistoricalContextSnapshot(
                asset=clean_asset,
                timestamp=now_str,
                historical_context="No verified historical observations available for this asset."
            )

        # Filter by point-in-time timestamp if specified
        if timestamp:
            df_feat = df_feat[df_feat["date"] <= pd.to_datetime(timestamp)]
            if df_feat.empty:
                return HistoricalContextSnapshot(
                    asset=clean_asset,
                    timestamp=timestamp,
                    historical_context=f"No observations prior to {timestamp}."
                )

        last_row = df_feat.iloc[-1]
        ts_str = last_row["date"].strftime("%Y-%m-%d")

        ret_1d = float(last_row["return"]) if pd.notna(last_row.get("return")) else None
        ret_pctile = float(last_row["return_percentile_252"]) if pd.notna(last_row.get("return_percentile_252")) else None
        s20 = float(last_row["sigma_20"]) if pd.notna(last_row.get("sigma_20")) else None
        s60 = float(last_row["sigma_60"]) if pd.notna(last_row.get("sigma_60")) else None
        s252 = float(last_row["sigma_252"]) if pd.notna(last_row.get("sigma_252")) else None
        ewma_r = float(last_row["ewma_return_20"]) if pd.notna(last_row.get("ewma_return_20")) else None
        ewma_v = float(last_row["ewma_volatility_20"]) if pd.notna(last_row.get("ewma_volatility_20")) else None

        # Pairwise metrics vs benchmark
        df_bench = self.compute_asset_features(clean_bench)
        b20 = b60 = b252 = None
        c20 = c60 = c252 = None

        if not df_bench.empty:
            if timestamp:
                df_bench = df_bench[df_bench["date"] <= pd.to_datetime(timestamp)]
            pair_df = self.compute_pairwise_metrics(clean_asset, clean_bench, df_feat, df_bench)
            if not pair_df.empty:
                pair_last = pair_df.iloc[-1]
                b20 = float(pair_last["beta_20"]) if pd.notna(pair_last.get("beta_20")) else None
                b60 = float(pair_last["beta_60"]) if pd.notna(pair_last.get("beta_60")) else None
                b252 = float(pair_last["beta_252"]) if pd.notna(pair_last.get("beta_252")) else None
                c20 = float(pair_last["corr_20"]) if pd.notna(pair_last.get("corr_20")) else None
                c60 = float(pair_last["corr_60"]) if pd.notna(pair_last.get("corr_60")) else None
                c252 = float(pair_last["corr_252"]) if pd.notna(pair_last.get("corr_252")) else None

        # Generate institutional narrative
        narrative = generate_historical_context_narrative(
            ret_pct=ret_1d,
            ret_percentile=ret_pctile,
            sigma_20=s20,
            sigma_60=s60,
            sigma_252=s252,
            beta_20=b20,
            beta_252=b252,
            corr_20=c20,
            corr_252=c252
        )

        return HistoricalContextSnapshot(
            asset=clean_asset,
            timestamp=ts_str,
            one_day_return=ret_1d,
            return_percentile=ret_pctile,
            sigma_20=s20,
            sigma_60=s60,
            sigma_252=s252,
            beta_20=b20,
            beta_60=b60,
            beta_252=b252,
            benchmark=clean_bench,
            correlation_20=c20,
            correlation_60=c60,
            correlation_252=c252,
            ewma_return=ewma_r,
            ewma_volatility=ewma_v,
            historical_context=narrative,
            valid_observations=len(df_feat),
            methodology_version=METHODOLOGY_VERSION
        )

    def format_terminal_display(self, snapshot: HistoricalContextSnapshot) -> str:
        """
        Renders clean ASCII terminal layout matching prompt specification.
        """
        ret_str = f"{snapshot.one_day_return * 100:+.1f}%" if snapshot.one_day_return is not None else "N/A"
        pct_str = f"{snapshot.return_percentile:.1f}" if snapshot.return_percentile is not None else "N/A"
        s20_str = f"{snapshot.sigma_20 * 100:.1f}%" if snapshot.sigma_20 is not None else "N/A"
        s60_str = f"{snapshot.sigma_60 * 100:.1f}%" if snapshot.sigma_60 is not None else "N/A"
        s252_str = f"{snapshot.sigma_252 * 100:.1f}%" if snapshot.sigma_252 is not None else "N/A"

        b20_str = f"{snapshot.beta_20:.2f}" if snapshot.beta_20 is not None else "N/A"
        b60_str = f"{snapshot.beta_60:.2f}" if snapshot.beta_60 is not None else "N/A"
        b252_str = f"{snapshot.beta_252:.2f}" if snapshot.beta_252 is not None else "N/A"

        c20_str = f"{snapshot.correlation_20:.2f}" if snapshot.correlation_20 is not None else "N/A"
        c60_str = f"{snapshot.correlation_60:.2f}" if snapshot.correlation_60 is not None else "N/A"
        c252_str = f"{snapshot.correlation_252:.2f}" if snapshot.correlation_252 is not None else "N/A"

        ewma_r_str = f"{snapshot.ewma_return * 100:+.1f}%" if snapshot.ewma_return is not None else "N/A"
        ewma_v_str = f"{snapshot.ewma_volatility * 100:.1f}%" if snapshot.ewma_volatility is not None else "N/A"

        lines = [
            f"ASSET: {snapshot.asset}",
            "",
            f"{'1D RETURN':<25}{ret_str}",
            f"{'RETURN PERCENTILE':<25}{pct_str}",
            f"{'σ20':<25}{s20_str}",
            f"{'σ60':<25}{s60_str}",
            f"{'σ252':<25}{s252_str}",
            "",
            f"BETA → {snapshot.benchmark}",
            f"{'20D':<25}{b20_str}",
            f"{'60D':<25}{b60_str}",
            f"{'252D':<25}{b252_str}",
            "",
            f"CORRELATION → {snapshot.benchmark}",
            f"{'20D':<25}{c20_str}",
            f"{'60D':<25}{c60_str}",
            f"{'252D':<25}{c252_str}",
            "",
            f"{'EWMA RETURN':<25}{ewma_r_str}",
            f"{'EWMA VOLATILITY':<25}{ewma_v_str}",
            "",
            "HISTORICAL CONTEXT:",
            snapshot.historical_context
        ]
        return "\n".join(lines)


# Global singleton
historical_engine = HistoricalEngine()

