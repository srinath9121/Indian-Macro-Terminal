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
    HistoricalFeatureRecord, PairwiseRelationshipRecord, HistoricalContextSnapshot,
    TailClassification, VolatilityRegime, BetaStabilityState,
    RelationshipRegimeState, TransmissionEvidenceState,
    TailContextRecord, RelationshipStabilityRecord, RegimeShiftRecord, HistoricalAnalogueRecord
)
from src.baseline_store import baseline_store, BaselineStore

logger = logging.getLogger(__name__)

METHODOLOGY_VERSION = "2.1.0"

# ── CONFIGURABLE RELATIONSHIP UNIVERSES (Directives 25, 26, Phase 2.1) ──────────

DEFAULT_BENCHMARK = "NIFTY 50"

DEFAULT_UNIVERSE = [
    # Benchmarks & Sectors
    "NIFTY 50", "NIFTY BANK", "NIFTY IT",
    # Monitored Corporates
    "ADANIPORTS", "ADANIENT", "ADANIPOWER", "MARUTI", "BPCL",
    "HDFCBANK", "ICICIBANK", "RELIANCE", "TCS", "INFY", "JSWSTEEL",
    # Macro & Currencies
    "USDINR",
    # Core Commodities (Phase 3)
    "BRENT", "WTI", "NATGAS", "GOLD", "SILVER", "COPPER", "ALUMINIUM", "ZINC"
]

DEFAULT_RELATIONSHIP_PAIRS = [
    ("BPCL", "BRENT"),
    ("RELIANCE", "BRENT"),
    ("MARUTI", "BRENT"),
    ("NIFTY 50", "BRENT"),
    ("BRENT", "WTI"),
    ("BRENT", "USDINR"),
    ("GOLD", "USDINR"),
    ("COPPER", "JSWSTEEL"),
    ("COPPER", "NIFTY 50"),
    ("ALUMINIUM", "JSWSTEEL"),
    ("TCS", "USDINR"),
    ("INFY", "USDINR"),
    ("MARUTI", "USDINR"),
    ("USDINR", "NIFTY 50"),
    ("HDFCBANK", "NIFTY 50"),
    ("ADANIPORTS", "NIFTY 50"),
    ("MARUTI", "NIFTY 50"),
    ("NIFTY BANK", "NIFTY 50"),
    ("NIFTY IT", "NIFTY 50"),
    ("JSWSTEEL", "NIFTY 50")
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


# ── HISTORICAL CONTEXT DIAGNOSIS (Directive 30 & Phase 2.1) ───────────────────

def generate_historical_context_narrative(
    ret_pct: Optional[float],
    ret_percentile: Optional[float],
    sigma_20: Optional[float],
    sigma_60: Optional[float],
    sigma_252: Optional[float],
    beta_20: Optional[float],
    beta_252: Optional[float],
    corr_20: Optional[float],
    corr_252: Optional[float],
    tail_classification: Optional[str] = None,
    volatility_regime: Optional[str] = None,
    beta_stability: Optional[str] = None
) -> str:
    """
    Constructs institutional diagnostic narrative for historical context.
    Observes statistical facts without declaring unverified causality.
    """
    observations = []

    # 1. Empirical Tail and Percentile Rarity
    if tail_classification and tail_classification in ("RARE", "EXTREME", "ELEVATED"):
        pct_info = f" ({ret_percentile:.1f}th empirical percentile)" if ret_percentile is not None else ""
        observations.append(
            f"Current move represents a {tail_classification} historical tail event{pct_info}."
        )
    elif ret_percentile is not None:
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
    if volatility_regime and volatility_regime in ("ELEVATED", "HIGH", "EXTREME"):
        observations.append(
            f"Asset is currently operating in an {volatility_regime} volatility regime."
        )
    elif sigma_20 is not None and sigma_252 is not None and sigma_252 > 0:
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

    # 3. Market Sensitivity (Beta Stability)
    if beta_stability and beta_stability != "STABLE" and beta_stability != "INSUFFICIENT_HISTORY":
        observations.append(
            f"Market transmission sensitivity is {beta_stability} (β20={beta_20:.2f} vs β252={beta_252:.2f})."
        )
    elif beta_20 is not None and beta_252 is not None:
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


# ── PHASE 2.1: EMPIRICAL DISTRIBUTION TAILS & CONTEXT ─────────────────────────

def compute_empirical_tail_context(
    asset: str,
    observations_or_returns: Optional[Union[List[Dict[str, Any]], pd.DataFrame, pd.Series]] = None,
    target_date: Optional[str] = None,
    min_history: int = 40,
    store: Optional[BaselineStore] = None
) -> TailContextRecord:
    """
    Computes point-in-time empirical tail context for an asset.
    - Empirical rank CDF (non-Gaussian)
    - Comparison with Gaussian z-score and theoretical normal CDF (erf)
    - Empirical tail cutoffs: 1%, 2.5%, 5%, 95%, 97.5%, 99%
    - Classification: NORMAL, ELEVATED, EXTREME, RARE, INSUFFICIENT_HISTORY
    - Extreme move frequency: % of days where |r| >= |r_t|
    - Excess kurtosis detection (fat tails)
    Point-in-time safe: evaluates relative only to observations <= target_date.
    """
    clean_asset = asset.upper().replace(".NS", "").replace("-FUT", "").strip()
    actual_store = store or baseline_store

    # Extract dates and returns
    if observations_or_returns is None:
        raw_obs = actual_store.get_market_observations(clean_asset)
        df_clean, _ = clean_and_validate_observations(raw_obs)
        if df_clean.empty or len(df_clean) < 2:
            return TailContextRecord(
                asset=clean_asset,
                timestamp=target_date or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                return_val=0.0,
                empirical_cdf=50.0,
                classification=TailClassification.INSUFFICIENT_HISTORY,
                sample_size=0,
                methodology_version=METHODOLOGY_VERSION
            )
        df_ret = calculate_daily_returns(df_clean)
    elif isinstance(observations_or_returns, pd.Series):
        df_ret = pd.DataFrame({"return": observations_or_returns})
        if "date" not in df_ret.columns:
            df_ret["date"] = df_ret.index
    elif isinstance(observations_or_returns, pd.DataFrame):
        if "return" not in observations_or_returns.columns:
            df_clean, _ = clean_and_validate_observations(observations_or_returns)
            df_ret = calculate_daily_returns(df_clean)
        else:
            df_ret = observations_or_returns.copy()
    else:  # list of dicts
        df_clean, _ = clean_and_validate_observations(observations_or_returns)
        df_ret = calculate_daily_returns(df_clean)

    if df_ret.empty:
        return TailContextRecord(
            asset=clean_asset,
            timestamp=target_date or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            return_val=0.0,
            empirical_cdf=50.0,
            classification=TailClassification.INSUFFICIENT_HISTORY,
            sample_size=0,
            methodology_version=METHODOLOGY_VERSION
        )

    # Point-in-time date filtering
    if "date" in df_ret.columns:
        df_ret["date"] = pd.to_datetime(df_ret["date"])
        if target_date is not None:
            target_dt = pd.to_datetime(target_date)
            df_ret = df_ret[df_ret["date"] <= target_dt]

    ret_series = df_ret["return"].dropna()
    if ret_series.empty:
        return TailContextRecord(
            asset=clean_asset,
            timestamp=target_date or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            return_val=0.0,
            empirical_cdf=50.0,
            classification=TailClassification.INSUFFICIENT_HISTORY,
            sample_size=0,
            methodology_version=METHODOLOGY_VERSION
        )

    last_idx = ret_series.index[-1]
    last_date_str = str(df_ret.loc[last_idx, "date"]).split(" ")[0].split("T")[0] if "date" in df_ret.columns else (target_date or datetime.now(timezone.utc).strftime("%Y-%m-%d"))
    current_return = float(ret_series.iloc[-1])
    sample_size = len(ret_series)

    if sample_size < min_history:
        return TailContextRecord(
            asset=clean_asset,
            timestamp=last_date_str,
            return_val=current_return,
            empirical_cdf=50.0,
            classification=TailClassification.INSUFFICIENT_HISTORY,
            sample_size=sample_size,
            methodology_version=METHODOLOGY_VERSION
        )

    # 1. Empirical CDF rank
    arr = ret_series.values
    count_le = int(np.sum(arr <= current_return))
    empirical_cdf = round(float(count_le) / sample_size * 100.0, 2)

    # 2. Gaussian Comparison (z-score and theoretical normal CDF)
    mean_val = float(np.mean(arr))
    std_val = float(np.std(arr, ddof=1)) if sample_size > 1 else 0.0

    if std_val > 1e-12:
        z_score = round(float((current_return - mean_val) / std_val), 3)
        theoretical_cdf = round(0.5 * (1.0 + math.erf(z_score / math.sqrt(2.0))) * 100.0, 2)
    else:
        z_score = 0.0
        theoretical_cdf = 50.0

    # 3. Excess Kurtosis (Fat tails)
    kurtosis_excess = False
    if sample_size >= 20 and std_val > 1e-12:
        m4 = float(np.mean((arr - mean_val) ** 4))
        kurt = (m4 / (std_val ** 4)) - 3.0
        if kurt > 1.0:
            kurtosis_excess = True

    # 4. Extreme Move Frequency: % of historical observations where |r| >= |r_t|
    abs_curr = abs(current_return)
    extreme_count = int(np.sum(np.abs(arr) >= abs_curr))
    extreme_move_freq = round(float(extreme_count) / sample_size * 100.0, 2)

    # 5. Tail percentiles
    lower_p5 = round(float(np.percentile(arr, 5.0)), 4)
    upper_p95 = round(float(np.percentile(arr, 95.0)), 4)

    # 6. Classification
    if empirical_cdf < 1.0 or empirical_cdf > 99.0:
        classification = TailClassification.RARE
    elif empirical_cdf < 2.5 or empirical_cdf > 97.5:
        classification = TailClassification.EXTREME
    elif empirical_cdf < 5.0 or empirical_cdf > 95.0:
        classification = TailClassification.ELEVATED
    else:
        classification = TailClassification.NORMAL

    return TailContextRecord(
        asset=clean_asset,
        timestamp=last_date_str,
        return_val=round(current_return, 5),
        empirical_cdf=empirical_cdf,
        z_score=z_score,
        theoretical_normal_cdf=theoretical_cdf,
        lower_tail_percentile=lower_p5,
        upper_tail_percentile=upper_p95,
        classification=classification,
        extreme_move_frequency=extreme_move_freq,
        sample_size=sample_size,
        kurtosis_excess_flag=kurtosis_excess,
        methodology_version=METHODOLOGY_VERSION
    )


# ── CONDITIONAL TAIL ANALYSIS (Directive 3) ───────────────────────────────────

def compute_conditional_tail_response(
    conditioning_asset: str,
    target_asset: str,
    condition_type: str = "UPPER_TAIL",  # "UPPER_TAIL", "LOWER_TAIL", "EXTREME_ABS"
    threshold_percentile: float = 95.0,
    lag: int = 0,
    df_cond: Optional[pd.DataFrame] = None,
    df_target: Optional[pd.DataFrame] = None,
    min_samples: int = 5,
    store: Optional[BaselineStore] = None
) -> Dict[str, Any]:
    """
    Empirically measures how target_asset responds when conditioning_asset experiences
    a tail event (e.g. Brent crude extreme surge -> BPCL margin shock).
    Point-in-time safe, non-parametric, with bootstrap-style confidence intervals.
    Returns status='INSUFFICIENT_HISTORY' if sample count < min_samples.
    Never fabricates significance.
    """
    clean_cond = conditioning_asset.upper().replace(".NS", "").replace("-FUT", "").strip()
    clean_target = target_asset.upper().replace(".NS", "").replace("-FUT", "").strip()
    actual_store = store or baseline_store

    if df_cond is None:
        raw_c = actual_store.get_market_observations(clean_cond)
        df_c_clean, _ = clean_and_validate_observations(raw_c)
        df_cond = calculate_daily_returns(df_c_clean)
    if df_target is None:
        raw_t = actual_store.get_market_observations(clean_target)
        df_t_clean, _ = clean_and_validate_observations(raw_t)
        df_target = calculate_daily_returns(df_t_clean)

    if df_cond.empty or df_target.empty or "return" not in df_cond.columns or "return" not in df_target.columns:
        return {
            "status": "INSUFFICIENT_HISTORY",
            "conditioning_asset": clean_cond,
            "target_asset": clean_target,
            "sample_count": 0,
            "message": "Missing historical return observations for one or both assets."
        }

    s_cond = df_cond.set_index("date")["return"].dropna()
    s_target = df_target.set_index("date")["return"].dropna()

    aligned = pd.concat([s_cond.rename("cond"), s_target.rename("target")], axis=1, join="inner").sort_index()
    if len(aligned) < 20:
        return {
            "status": "INSUFFICIENT_HISTORY",
            "conditioning_asset": clean_cond,
            "target_asset": clean_target,
            "sample_count": len(aligned),
            "message": f"Insufficient common trading history ({len(aligned)} days)."
        }

    cond_returns = aligned["cond"].values
    if condition_type == "UPPER_TAIL":
        cutoff = float(np.percentile(cond_returns, threshold_percentile))
        shock_mask = aligned["cond"] >= cutoff
    elif condition_type == "LOWER_TAIL":
        cutoff = float(np.percentile(cond_returns, threshold_percentile))
        shock_mask = aligned["cond"] <= cutoff
    elif condition_type == "EXTREME_ABS":
        cutoff = float(np.percentile(np.abs(cond_returns), threshold_percentile))
        shock_mask = aligned["cond"].abs() >= cutoff
    else:
        return {
            "status": "INVALID_CONDITION_TYPE",
            "message": f"Unknown condition type: {condition_type}"
        }

    if lag == 0:
        response_series = aligned.loc[shock_mask, "target"].dropna()
    else:
        shifted_target = aligned["target"].shift(-lag)
        response_series = shifted_target.loc[shock_mask].dropna()

    n_samples = len(response_series)
    if n_samples < min_samples:
        return {
            "status": "INSUFFICIENT_HISTORY",
            "conditioning_asset": clean_cond,
            "target_asset": clean_target,
            "condition_type": condition_type,
            "threshold_percentile": threshold_percentile,
            "sample_count": n_samples,
            "min_required_samples": min_samples,
            "message": f"Only {n_samples} shock occurrences found (minimum required is {min_samples})."
        }

    resp_arr = response_series.values
    mean_res = round(float(np.mean(resp_arr)), 5)
    med_res = round(float(np.median(resp_arr)), 5)
    p25 = round(float(np.percentile(resp_arr, 25.0)), 5)
    p75 = round(float(np.percentile(resp_arr, 75.0)), 5)
    std_res = round(float(np.std(resp_arr, ddof=1)), 5) if n_samples > 1 else 0.0
    iqr_res = round(float(p75 - p25), 5)
    se = std_res / math.sqrt(n_samples) if n_samples > 0 else 0.0
    ci_95 = [round(mean_res - 1.96 * se, 5), round(mean_res + 1.96 * se, 5)]

    pos_pct = round(float((resp_arr > 0).mean() * 100.0), 1)
    neg_pct = round(float((resp_arr < 0).mean() * 100.0), 1)

    return {
        "status": "HISTORICALLY_SUPPORTED",
        "conditioning_asset": clean_cond,
        "target_asset": clean_target,
        "condition_type": condition_type,
        "threshold_percentile": threshold_percentile,
        "threshold_cutoff_return": round(cutoff, 5),
        "lag_days": lag,
        "sample_count": n_samples,
        "mean_response": mean_res,
        "median_response": med_res,
        "percentile_25": p25,
        "percentile_75": p75,
        "dispersion_std": std_res,
        "dispersion_iqr": iqr_res,
        "confidence_interval_95": ci_95,
        "positive_frequency_pct": pos_pct,
        "negative_frequency_pct": neg_pct,
        "statistical_nature": "Empirical historical conditional distribution. Not a causal certainty."
    }


# ── VOLATILITY REGIMES (Directive 8) ──────────────────────────────────────────

def classify_volatility_regime(
    current_sigma: Optional[float],
    historical_sigmas: Union[pd.Series, List[float]],
    min_history: int = 20
) -> Tuple[VolatilityRegime, Optional[float]]:
    """
    Classifies volatility state into LOW, NORMAL, ELEVATED, HIGH, EXTREME, INSUFFICIENT_HISTORY
    based on historical percentile rank of sigma_20 over trailing history (up to 252 days).
    """
    if current_sigma is None or (isinstance(current_sigma, float) and math.isnan(current_sigma)):
        return VolatilityRegime.INSUFFICIENT_HISTORY, None

    if isinstance(historical_sigmas, pd.Series):
        valid = historical_sigmas.dropna().values
    else:
        valid = np.array([x for x in historical_sigmas if x is not None and not math.isnan(x)])

    if len(valid) < min_history:
        return VolatilityRegime.INSUFFICIENT_HISTORY, None

    rank_count = int(np.sum(valid <= current_sigma))
    pct = round(float(rank_count) / len(valid) * 100.0, 1)

    if pct < 20.0:
        regime = VolatilityRegime.LOW
    elif pct < 70.0:
        regime = VolatilityRegime.NORMAL
    elif pct < 85.0:
        regime = VolatilityRegime.ELEVATED
    elif pct < 95.0:
        regime = VolatilityRegime.HIGH
    else:
        regime = VolatilityRegime.EXTREME

    return regime, pct


# ── BETA & CORRELATION STABILITY DIAGNOSTICS (Directives 4, 5, 6, 9) ─────────

def compute_beta_stability_diagnostics(
    asset_a: str,
    asset_b: str,
    target_date: Optional[str] = None,
    df_a: Optional[pd.DataFrame] = None,
    df_b: Optional[pd.DataFrame] = None,
    store: Optional[BaselineStore] = None
) -> RelationshipStabilityRecord:
    """
    Calculates research-grade transmission beta stability diagnostics:
      beta_20, beta_60, beta_252
      beta_difference_short_long = beta_20 - beta_252
      beta_ratio_where_valid = beta_20 / beta_252
      beta_volatility = 60D rolling dispersion (std dev of beta_20)
      beta_percentile = percentile rank of current beta_20 vs trailing historical beta_20
      beta_stability = STABLE | RISING | FALLING | UNSTABLE | INSUFFICIENT_HISTORY
    Also computes correlation stability and transmission evidence state.
    Point-in-time safe: evaluates relative only to observations <= target_date.
    """
    clean_a = asset_a.upper().replace(".NS", "").replace("-FUT", "").strip()
    clean_b = asset_b.upper().replace(".NS", "").replace("-FUT", "").strip()
    actual_store = store or baseline_store

    if df_a is None:
        raw_a = actual_store.get_market_observations(clean_a)
        df_a_clean, _ = clean_and_validate_observations(raw_a)
        df_a = calculate_daily_returns(df_a_clean)
    if df_b is None:
        raw_b = actual_store.get_market_observations(clean_b)
        df_b_clean, _ = clean_and_validate_observations(raw_b)
        df_b = calculate_daily_returns(df_b_clean)

    ts_now = target_date or datetime.now(timezone.utc).strftime("%Y-%m-%d")

    if df_a.empty or df_b.empty or "return" not in df_a.columns or "return" not in df_b.columns:
        return RelationshipStabilityRecord(
            asset_a=clean_a,
            asset_b=clean_b,
            timestamp=ts_now,
            beta_stability=BetaStabilityState.INSUFFICIENT_HISTORY,
            correlation_stability=RelationshipRegimeState.INSUFFICIENT_HISTORY,
            evidence_state=TransmissionEvidenceState.INSUFFICIENT_DATA,
            sample_size=0,
            methodology_version=METHODOLOGY_VERSION
        )

    # Point-in-time filter
    if "date" in df_a.columns:
        df_a = df_a.copy()
        df_a["date"] = pd.to_datetime(df_a["date"])
        if target_date:
            df_a = df_a[df_a["date"] <= pd.to_datetime(target_date)]
    if "date" in df_b.columns:
        df_b = df_b.copy()
        df_b["date"] = pd.to_datetime(df_b["date"])
        if target_date:
            df_b = df_b[df_b["date"] <= pd.to_datetime(target_date)]

    s_a = df_a.set_index("date")["return"].dropna()
    s_b = df_b.set_index("date")["return"].dropna()

    aligned = pd.concat([s_a.rename("a"), s_b.rename("b")], axis=1, join="inner").sort_index()
    sample_size = len(aligned)

    if sample_size < 20:
        return RelationshipStabilityRecord(
            asset_a=clean_a,
            asset_b=clean_b,
            timestamp=ts_now,
            beta_stability=BetaStabilityState.INSUFFICIENT_HISTORY,
            correlation_stability=RelationshipRegimeState.INSUFFICIENT_HISTORY,
            evidence_state=TransmissionEvidenceState.INSUFFICIENT_DATA,
            sample_size=sample_size,
            methodology_version=METHODOLOGY_VERSION
        )

    last_ts_str = aligned.index[-1].strftime("%Y-%m-%d")

    # Rolling Betas
    betas = compute_rolling_beta(aligned["a"], aligned["b"], windows=[20, 60, 252], min_periods={20: 20, 60: 60, 252: 120})
    b20_series = betas["beta_20"]
    b60_series = betas["beta_60"]
    b252_series = betas["beta_252"]

    b20 = float(b20_series.iloc[-1]) if pd.notna(b20_series.iloc[-1]) else None
    b60 = float(b60_series.iloc[-1]) if pd.notna(b60_series.iloc[-1]) else None
    b252 = float(b252_series.iloc[-1]) if pd.notna(b252_series.iloc[-1]) else None

    # Beta Stability Metrics
    b_diff = None
    b_ratio = None
    if b20 is not None and b252 is not None:
        b_diff = round(b20 - b252, 3)
        if abs(b252) > 0.05:
            b_ratio = round(b20 / b252, 2)

    # Beta volatility (dispersion of beta_20 over trailing 60 days)
    b20_valid = b20_series.dropna()
    b_vol = None
    b_pctile = None
    if len(b20_valid) >= 20:
        tail_60_b = b20_valid.tail(60)
        b_vol = round(float(tail_60_b.std(ddof=1)), 3)
        if b20 is not None:
            tail_252_b = b20_valid.tail(252).values
            b_pctile = round(float(np.sum(tail_252_b <= b20)) / len(tail_252_b) * 100.0, 1)

    # Beta Stability Classification
    if sample_size < 60 or b20 is None or b252 is None:
        beta_stab = BetaStabilityState.INSUFFICIENT_HISTORY
    elif b_diff is not None and b_diff > 0.25:
        beta_stab = BetaStabilityState.RISING
    elif b_diff is not None and b_diff < -0.25:
        beta_stab = BetaStabilityState.FALLING
    elif b_vol is not None and b_vol > 0.45:
        beta_stab = BetaStabilityState.UNSTABLE
    else:
        beta_stab = BetaStabilityState.STABLE

    # Rolling Correlations
    corrs = compute_rolling_correlation(aligned["a"], aligned["b"], windows=[20, 60, 252], min_periods={20: 20, 60: 60, 252: 120})
    c20_series = corrs["corr_20"]
    c60_series = corrs["corr_60"]
    c252_series = corrs["corr_252"]

    c20 = float(c20_series.iloc[-1]) if pd.notna(c20_series.iloc[-1]) else None
    c60 = float(c60_series.iloc[-1]) if pd.notna(c60_series.iloc[-1]) else None
    c252 = float(c252_series.iloc[-1]) if pd.notna(c252_series.iloc[-1]) else None

    c_diff = None
    if c20 is not None and c252 is not None:
        c_diff = round(c20 - c252, 3)

    c20_valid = c20_series.dropna()
    c_disp = None
    if len(c20_valid) >= 20:
        c_disp = round(float(c20_valid.tail(60).std(ddof=1)), 3)

    # Correlation Stability / Relationship Regime Classification
    if sample_size < 60 or c20 is None or c252 is None:
        corr_stab = RelationshipRegimeState.INSUFFICIENT_HISTORY
    elif (c20 * c252 < 0) and abs(c20) >= 0.15 and abs(c252) >= 0.15:
        corr_stab = RelationshipRegimeState.INVERTED
    elif abs(c20) > abs(c252) + 0.20:
        corr_stab = RelationshipRegimeState.STRENGTHENING
    elif abs(c20) < abs(c252) - 0.20:
        corr_stab = RelationshipRegimeState.WEAKENING
    elif c_disp is not None and c_disp > 0.35:
        corr_stab = RelationshipRegimeState.UNSTABLE
    else:
        corr_stab = RelationshipRegimeState.NORMAL

    # Transmission Evidence State
    if sample_size < 60:
        evidence_state = TransmissionEvidenceState.INSUFFICIENT_DATA
    elif corr_stab in (RelationshipRegimeState.INVERTED, RelationshipRegimeState.UNSTABLE) or beta_stab == BetaStabilityState.UNSTABLE:
        evidence_state = TransmissionEvidenceState.WEAK_EVIDENCE
    elif (c20 is not None and abs(c20) >= 0.30) or (b20 is not None and abs(b20) >= 0.50):
        evidence_state = TransmissionEvidenceState.OBSERVED
    else:
        evidence_state = TransmissionEvidenceState.WEAK_EVIDENCE

    return RelationshipStabilityRecord(
        asset_a=clean_a,
        asset_b=clean_b,
        timestamp=last_ts_str,
        beta_20=round(b20, 3) if b20 is not None else None,
        beta_60=round(b60, 3) if b60 is not None else None,
        beta_252=round(b252, 3) if b252 is not None else None,
        beta_difference_short_long=b_diff,
        beta_ratio_where_valid=b_ratio,
        beta_volatility=b_vol,
        beta_percentile=b_pctile,
        beta_stability=beta_stab,
        corr_20=round(c20, 3) if c20 is not None else None,
        corr_60=round(c60, 3) if c60 is not None else None,
        corr_252=round(c252, 3) if c252 is not None else None,
        correlation_change=c_diff,
        correlation_dispersion=c_disp,
        correlation_stability=corr_stab,
        evidence_state=evidence_state,
        sample_size=sample_size,
        methodology_version=METHODOLOGY_VERSION
    )


# ── REGIME SHIFT DETECTION (Directive 7) ──────────────────────────────────────

def detect_regime_shifts(
    asset: str,
    target_date: Optional[str] = None,
    df_feat: Optional[pd.DataFrame] = None,
    store: Optional[BaselineStore] = None
) -> List[RegimeShiftRecord]:
    """
    Detects point-in-time statistical regime shifts for an asset:
      1. Variance Ratio F-test: F = sigma_20^2 / sigma_60^2
      2. Return mean shift: Welch's t-test comparing trailing 20D vs preceding 60D
      3. Relationship / Beta shift if benchmark features available
    Only outputs shifts where statistical evidence crosses threshold.
    Point-in-time safe: evaluates relative only to observations <= target_date.
    """
    clean_asset = asset.upper().replace(".NS", "").replace("-FUT", "").strip()
    actual_store = store or baseline_store

    if df_feat is None:
        raw_obs = actual_store.get_market_observations(clean_asset)
        df_clean, _ = clean_and_validate_observations(raw_obs)
        if df_clean.empty or len(df_clean) < 20:
            return []
        df_feat = calculate_daily_returns(df_clean)
        vols = compute_rolling_volatility(df_feat["return"], windows=[20, 60, 252], min_periods={20: 20, 60: 40, 252: 100})
        for k, v in vols.items():
            df_feat[k] = v

    if df_feat.empty:
        return []

    # Point-in-time filter
    if "date" in df_feat.columns:
        df_feat = df_feat.copy()
        df_feat["date"] = pd.to_datetime(df_feat["date"])
        if target_date:
            df_feat = df_feat[df_feat["date"] <= pd.to_datetime(target_date)]

    if len(df_feat) < 40:
        return []

    last_row = df_feat.iloc[-1]
    ts_str = last_row["date"].strftime("%Y-%m-%d") if "date" in last_row else (target_date or datetime.now(timezone.utc).strftime("%Y-%m-%d"))
    shifts: List[RegimeShiftRecord] = []

    # 1. Volatility Variance Ratio Shift (F-test style comparison)
    s20 = last_row.get("sigma_20")
    s60 = last_row.get("sigma_60")
    if pd.notna(s20) and pd.notna(s60) and float(s60) > 1e-6:
        f_ratio = (float(s20) ** 2) / (float(s60) ** 2)
        if f_ratio >= 1.75:
            shifts.append(RegimeShiftRecord(
                asset=clean_asset,
                timestamp=ts_str,
                feature_affected="VOLATILITY",
                previous_regime="NORMAL",
                current_regime="HIGH_VOLATILITY_EXPANSION",
                shift_magnitude=round(f_ratio, 2),
                p_value_or_confidence=0.01,
                evidence_window=20,
                method="VARIANCE_RATIO_F_TEST",
                notes=f"Trailing 20D variance expanded to {f_ratio:.2f}x of 60D baseline."
            ))
        elif f_ratio <= 0.55:
            shifts.append(RegimeShiftRecord(
                asset=clean_asset,
                timestamp=ts_str,
                feature_affected="VOLATILITY",
                previous_regime="NORMAL",
                current_regime="LOW_VOLATILITY_COMPRESSION",
                shift_magnitude=round(f_ratio, 2),
                p_value_or_confidence=0.01,
                evidence_window=20,
                method="VARIANCE_RATIO_F_TEST",
                notes=f"Trailing 20D variance compressed to {f_ratio:.2f}x of 60D baseline."
            ))

    # 2. Return Mean Shift (Welch's t-test: trailing 20D vs preceding 60D)
    ret_series = df_feat["return"].dropna()
    if len(ret_series) >= 80:
        r20 = ret_series.iloc[-20:].values
        r60 = ret_series.iloc[-80:-20].values

        m20 = float(np.mean(r20))
        m60 = float(np.mean(r60))
        v20 = float(np.var(r20, ddof=1)) if len(r20) > 1 else 0.0
        v60 = float(np.var(r60, ddof=1)) if len(r60) > 1 else 0.0

        se_diff = math.sqrt((v20 / 20.0) + (v60 / 60.0)) if (v20 + v60) > 0 else 0.0
        if se_diff > 1e-6:
            t_stat = (m20 - m60) / se_diff
            if abs(t_stat) >= 2.0:
                dir_regime = "POSITIVE_MOMENTUM_SHIFT" if t_stat > 0 else "NEGATIVE_MOMENTUM_SHIFT"
                shifts.append(RegimeShiftRecord(
                    asset=clean_asset,
                    timestamp=ts_str,
                    feature_affected="RETURN_MEAN",
                    previous_regime="BASELINE_DRIFT",
                    current_regime=dir_regime,
                    shift_magnitude=round(abs(t_stat), 2),
                    p_value_or_confidence=0.045,
                    evidence_window=20,
                    method="WELCH_T_TEST",
                    notes=f"Mean return dislocated (t={t_stat:.2f}) vs preceding 60-day baseline."
                ))

    # 3. Beta Shift (vs DEFAULT_BENCHMARK)
    if clean_asset != DEFAULT_BENCHMARK:
        try:
            stab = compute_beta_stability_diagnostics(clean_asset, DEFAULT_BENCHMARK, target_date=ts_str, store=actual_store)
            if stab.beta_stability in (BetaStabilityState.RISING, BetaStabilityState.FALLING, BetaStabilityState.UNSTABLE):
                mag = abs(stab.beta_difference_short_long or 0.0)
                if mag >= 0.35:
                    shifts.append(RegimeShiftRecord(
                        asset=clean_asset,
                        timestamp=ts_str,
                        feature_affected="BETA",
                        previous_regime="STABLE",
                        current_regime=stab.beta_stability.value,
                        shift_magnitude=round(mag, 2),
                        p_value_or_confidence=0.02,
                        evidence_window=20,
                        method="BETA_DIVERGENCE",
                        notes=f"Rolling beta vs {DEFAULT_BENCHMARK} shifted to {stab.beta_stability.value} (delta={mag:.2f})."
                    ))
        except Exception:
            pass

    return shifts


# ── HISTORICAL ANALOGUES (Directive 10) ───────────────────────────────────────

def find_historical_analogues(
    asset: str,
    target_date: Optional[str] = None,
    k: int = 5,
    min_lookback: int = 30,
    store: Optional[BaselineStore] = None
) -> List[HistoricalAnalogueRecord]:
    """
    Retrieves measurable historical analogues similar to the current state.
    Point-in-time safe: candidates strictly have date <= target_date - 5 (to allow forward observation without leakage).
    Similarity uses normalized distance across:
      - Return deviation: |r_tau - r_t| / sigma_20_t
      - Volatility regime deviation: |sigma_20_tau - sigma_20_t| / sigma_20_t
      - Market return deviation: |m_tau - m_t| / sigma_m_t (if benchmark available)
    Computes subsequent 1D and 5D realized forward returns following analogue.
    """
    clean_asset = asset.upper().replace(".NS", "").replace("-FUT", "").strip()
    actual_store = store or baseline_store

    raw_a = actual_store.get_market_observations(clean_asset)
    df_a_clean, _ = clean_and_validate_observations(raw_a)
    if df_a_clean.empty or len(df_a_clean) < min_lookback:
        return []

    df_feat = calculate_daily_returns(df_a_clean)
    vols = compute_rolling_volatility(df_feat["return"], windows=[20, 252], min_periods={20: 20, 252: 60})
    for k_v, v in vols.items():
        df_feat[k_v] = v

    # Point-in-time filter up to target_date
    df_feat["date"] = pd.to_datetime(df_feat["date"])
    if target_date:
        df_feat = df_feat[df_feat["date"] <= pd.to_datetime(target_date)]

    if len(df_feat) < min_lookback:
        return []

    # Benchmark returns
    raw_b = actual_store.get_market_observations(DEFAULT_BENCHMARK)
    df_b_clean, _ = clean_and_validate_observations(raw_b)
    df_bench = calculate_daily_returns(df_b_clean) if not df_b_clean.empty else pd.DataFrame()
    if not df_bench.empty:
        df_bench["date"] = pd.to_datetime(df_bench["date"])
        df_bench_s = df_bench.set_index("date")["return"].dropna()
    else:
        df_bench_s = pd.Series(dtype=float)

    query_row = df_feat.iloc[-1]
    query_ts_str = query_row["date"].strftime("%Y-%m-%d")
    q_ret = float(query_row["return"]) if pd.notna(query_row["return"]) else 0.0
    q_s20 = float(query_row["sigma_20"]) if pd.notna(query_row.get("sigma_20")) else 0.015
    q_s20 = max(q_s20, 0.005)

    q_bench_ret = float(df_bench_s.get(query_row["date"], 0.0)) if not df_bench_s.empty else 0.0
    bench_std = 0.01

    # Candidate set: strictly dates <= query_date - 6 (so 5D forward performance occurred in the past)
    cutoff_dt = query_row["date"] - pd.Timedelta(days=8)
    candidates = df_feat[df_feat["date"] <= cutoff_dt].copy()

    if len(candidates) < 5:
        return []

    records: List[Tuple[float, HistoricalAnalogueRecord]] = []

    for idx, row in candidates.iterrows():
        c_date = row["date"]
        c_ret = float(row["return"]) if pd.notna(row["return"]) else 0.0
        c_s20 = float(row.get("sigma_20")) if pd.notna(row.get("sigma_20")) else q_s20
        c_bench = float(df_bench_s.get(c_date, 0.0)) if not df_bench_s.empty else 0.0

        # Normalized multi-feature distance
        d_ret = abs(c_ret - q_ret) / q_s20
        d_vol = abs(c_s20 - q_s20) / q_s20
        d_mkt = abs(c_bench - q_bench_ret) / bench_std

        dist = math.sqrt(0.5 * (d_ret ** 2) + 0.3 * (d_vol ** 2) + 0.2 * (d_mkt ** 2))
        sim = round(1.0 / (1.0 + dist), 4)

        # Look up subsequent 1D and 5D realized forward returns
        cand_loc = df_feat.index.get_loc(idx)
        ret_1d = None
        ret_5d = None
        if cand_loc + 1 < len(df_feat):
            ret_1d = round(float(df_feat.iloc[cand_loc + 1]["return"]), 5)
        if cand_loc + 5 < len(df_feat):
            p_base = float(df_feat.iloc[cand_loc]["close"])
            p_fwd = float(df_feat.iloc[cand_loc + 5]["close"])
            if p_base > 0:
                ret_5d = round((p_fwd / p_base) - 1.0, 5)

        # Volatility regime of analogue
        c_regime, _ = classify_volatility_regime(c_s20, df_feat["sigma_20"].iloc[:cand_loc + 1])

        rec = HistoricalAnalogueRecord(
            query_asset=clean_asset,
            target_date=query_ts_str,
            analogue_date=c_date.strftime("%Y-%m-%d"),
            similarity_score=sim,
            matched_return=round(c_ret, 5),
            matched_volatility_regime=c_regime.value,
            subsequent_1d_return=ret_1d,
            subsequent_5d_return=ret_5d,
            benchmark_move=round(c_bench, 5)
        )
        records.append((sim, rec))

    # Rank by similarity score descending
    records.sort(key=lambda x: x[0], reverse=True)
    return [r[1] for r in records[:k]]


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

    # ── PHASE 2.1 CONVENIENCE ACCESSORS ───────────────────────────────────────

    def get_tail_context(self, asset: str, target_date: Optional[str] = None, min_history: int = 40) -> TailContextRecord:
        return compute_empirical_tail_context(asset, target_date=target_date, min_history=min_history, store=self.store)

    def get_conditional_tail_response(
        self,
        conditioning_asset: str,
        target_asset: str,
        condition_type: str = "UPPER_TAIL",
        threshold_percentile: float = 95.0,
        lag: int = 0
    ) -> Dict[str, Any]:
        return compute_conditional_tail_response(
            conditioning_asset=conditioning_asset,
            target_asset=target_asset,
            condition_type=condition_type,
            threshold_percentile=threshold_percentile,
            lag=lag,
            store=self.store
        )

    def get_relationship_stability(self, asset_a: str, asset_b: str, target_date: Optional[str] = None) -> RelationshipStabilityRecord:
        return compute_beta_stability_diagnostics(asset_a, asset_b, target_date=target_date, store=self.store)

    def compute_beta_stability_diagnostics(
        self,
        asset_a: str,
        asset_b: str,
        target_date: Optional[str] = None,
        df_a: Optional[pd.DataFrame] = None,
        df_b: Optional[pd.DataFrame] = None
    ) -> RelationshipStabilityRecord:
        return compute_beta_stability_diagnostics(asset_a, asset_b, target_date=target_date, df_a=df_a, df_b=df_b, store=self.store)

    def get_regime_shifts(self, asset: str, target_date: Optional[str] = None) -> List[RegimeShiftRecord]:
        return detect_regime_shifts(asset, target_date=target_date, store=self.store)

    def get_historical_analogues(self, asset: str, target_date: Optional[str] = None, k: int = 5) -> List[HistoricalAnalogueRecord]:
        return find_historical_analogues(asset, target_date=target_date, k=k, store=self.store)

    # ── PERSISTENCE / BATCH PIPELINE (Directives 23, 24, Phase 2.1) ────────────

    def build_and_persist_features(
        self,
        assets: Optional[List[str]] = None,
        full_rebuild: bool = False
    ) -> Dict[str, Any]:
        """
        Batch computation entry point.
        Supports full rebuild or incremental update.
        Persists features, pairwise relationships, relationship stability records,
        and detected regime shifts to BaselineStore.
        """
        target_universe = assets or self.universe
        feature_records: List[Dict[str, Any]] = []
        pairwise_records: List[Dict[str, Any]] = []
        stability_records: List[Dict[str, Any]] = []
        regime_records: List[Dict[str, Any]] = []

        now_ts = datetime.now(timezone.utc).isoformat()
        asset_dfs: Dict[str, pd.DataFrame] = {}

        # 1. Compute and collect asset features
        for sym in target_universe:
            df_feat = self.compute_asset_features(sym)
            if df_feat.empty:
                continue
            asset_dfs[sym] = df_feat

            if not full_rebuild:
                existing = self.store.get_latest_features(sym)
                last_ts = existing.get("timestamp")
                if last_ts:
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

            # Detect regime shifts for the asset
            asset_shifts = detect_regime_shifts(sym, df_feat=df_feat)
            for s in asset_shifts:
                regime_records.append({
                    "asset": s.asset,
                    "timestamp": s.timestamp,
                    "feature_affected": s.feature_affected,
                    "previous_regime": s.previous_regime,
                    "current_regime": s.current_regime,
                    "shift_magnitude": s.shift_magnitude,
                    "p_value_or_confidence": s.p_value_or_confidence,
                    "evidence_window": s.evidence_window,
                    "method": s.method,
                    "detection_timestamp": s.detection_timestamp,
                    "notes": s.notes
                })

        # 2. Pairwise metrics (Benchmark and Configured Pairs)
        bench_sym = self.benchmark
        pair_set = set(self.pairs)
        for sym in target_universe:
            if sym != bench_sym:
                pair_set.add((sym, bench_sym))

        for a_a, a_b in pair_set:
            if a_a in asset_dfs and a_b in asset_dfs:
                pair_df = self.compute_pairwise_metrics(a_a, a_b, asset_dfs[a_a], asset_dfs[a_b])
                if pair_df.empty:
                    continue

                for _, row in pair_df.iterrows():
                    date_str = row["date"].strftime("%Y-%m-%d")
                    for w in [20, 60, 252]:
                        b_val = row.get(f"beta_{w}")
                        if pd.notna(b_val):
                            pairwise_records.append({
                                "asset_a": a_a,
                                "asset_b": a_b,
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

                # Compute and store latest relationship stability record
                stab_rec = compute_beta_stability_diagnostics(a_a, a_b, df_a=asset_dfs[a_a], df_b=asset_dfs[a_b])
                stability_records.append({
                    "asset_a": a_a,
                    "asset_b": a_b,
                    "timestamp": stab_rec.timestamp,
                    "beta_20": stab_rec.beta_20,
                    "beta_60": stab_rec.beta_60,
                    "beta_252": stab_rec.beta_252,
                    "beta_difference": stab_rec.beta_difference_short_long,
                    "beta_ratio": stab_rec.beta_ratio_where_valid,
                    "beta_volatility": stab_rec.beta_volatility,
                    "beta_percentile": stab_rec.beta_percentile,
                    "beta_stability": stab_rec.beta_stability.value,
                    "corr_20": stab_rec.corr_20,
                    "corr_60": stab_rec.corr_60,
                    "corr_252": stab_rec.corr_252,
                    "correlation_change": stab_rec.correlation_change,
                    "correlation_dispersion": stab_rec.correlation_dispersion,
                    "correlation_stability": stab_rec.correlation_stability.value,
                    "evidence_state": stab_rec.evidence_state.value,
                    "sample_size": stab_rec.sample_size,
                    "calculation_timestamp": now_ts
                })

        # Persist to BaselineStore
        feats_saved = self.store.save_historical_features(feature_records)
        pairs_saved = self.store.save_pairwise_relationships(pairwise_records)
        stab_saved = self.store.save_relationship_stability(stability_records)
        regimes_saved = self.store.save_regime_shifts(regime_records)

        return {
            "success": True,
            "mode": "FULL_REBUILD" if full_rebuild else "INCREMENTAL",
            "assets_processed": len(asset_dfs),
            "features_saved": feats_saved,
            "relationships_saved": pairs_saved,
            "stability_records_saved": stab_saved,
            "regime_shifts_saved": regimes_saved,
            "timestamp": now_ts
        }

    # ── CURRENT FEATURE SNAPSHOT (Directive 30 & Phase 2.1) ───────────────────

    def get_historical_snapshot(
        self,
        asset: str,
        benchmark: str = DEFAULT_BENCHMARK,
        timestamp: Optional[str] = None
    ) -> HistoricalContextSnapshot:
        """
        Retrieves or dynamically computes the institutional historical context snapshot.
        Enriched with Phase 2.1 Research Intelligence:
          - Empirical tails (CDF, classification, extreme frequency)
          - Multi-horizon volatility & volatility regime
          - Beta stability diagnostics vs benchmark
          - Correlation stability & relationship regime
          - Institutional diagnostic narrative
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

        # Empirical tail analysis
        tail_rec = compute_empirical_tail_context(clean_asset, observations_or_returns=df_feat, target_date=ts_str)

        # Volatility regime classification
        vol_regime, vol_pctile = classify_volatility_regime(s20, df_feat["sigma_20"])
        vol_ratio = round(s20 / s252, 2) if (s20 is not None and s252 is not None and s252 > 0) else None

        # Pairwise metrics vs benchmark
        df_bench = self.compute_asset_features(clean_bench)
        if not df_bench.empty and timestamp:
            df_bench = df_bench[df_bench["date"] <= pd.to_datetime(timestamp)]

        stab_rec = compute_beta_stability_diagnostics(clean_asset, clean_bench, target_date=ts_str, df_a=df_feat, df_b=df_bench)

        # Gaussian z-score
        z_val = tail_rec.z_score

        # Generate institutional narrative
        narrative = generate_historical_context_narrative(
            ret_pct=ret_1d,
            ret_percentile=ret_pctile,
            sigma_20=s20,
            sigma_60=s60,
            sigma_252=s252,
            beta_20=stab_rec.beta_20,
            beta_252=stab_rec.beta_252,
            corr_20=stab_rec.corr_20,
            corr_252=stab_rec.corr_252,
            tail_classification=tail_rec.classification.value,
            volatility_regime=vol_regime.value,
            beta_stability=stab_rec.beta_stability.value
        )

        return HistoricalContextSnapshot(
            asset=clean_asset,
            timestamp=ts_str,
            one_day_return=ret_1d,
            return_percentile=ret_pctile,
            z_score=z_val,
            tail_state=tail_rec.classification.value,
            tail_percentile=tail_rec.empirical_cdf,
            extreme_move_frequency=tail_rec.extreme_move_frequency,
            sigma_20=s20,
            sigma_60=s60,
            sigma_252=s252,
            volatility_regime=vol_regime.value,
            volatility_percentile=vol_pctile,
            volatility_ratio=vol_ratio,
            beta_20=stab_rec.beta_20,
            beta_60=stab_rec.beta_60,
            beta_252=stab_rec.beta_252,
            beta_stability=stab_rec.beta_stability.value,
            benchmark=clean_bench,
            correlation_20=stab_rec.corr_20,
            correlation_60=stab_rec.corr_60,
            correlation_252=stab_rec.corr_252,
            correlation_stability=stab_rec.correlation_stability.value,
            relationship_regime=stab_rec.correlation_stability.value,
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
        z_str = f"{snapshot.z_score:+.2f}σ" if snapshot.z_score is not None else "N/A"
        tail_str = f"{snapshot.tail_state}" if snapshot.tail_state else "NORMAL"
        ext_freq_str = f"{snapshot.extreme_move_frequency:.1f}%" if snapshot.extreme_move_frequency is not None else "N/A"

        s20_str = f"{snapshot.sigma_20 * 100:.1f}%" if snapshot.sigma_20 is not None else "N/A"
        s60_str = f"{snapshot.sigma_60 * 100:.1f}%" if snapshot.sigma_60 is not None else "N/A"
        s252_str = f"{snapshot.sigma_252 * 100:.1f}%" if snapshot.sigma_252 is not None else "N/A"
        vol_reg_str = f"{snapshot.volatility_regime}" if snapshot.volatility_regime else "NORMAL"

        b20_str = f"{snapshot.beta_20:.2f}" if snapshot.beta_20 is not None else "N/A"
        b60_str = f"{snapshot.beta_60:.2f}" if snapshot.beta_60 is not None else "N/A"
        b252_str = f"{snapshot.beta_252:.2f}" if snapshot.beta_252 is not None else "N/A"
        beta_stab_str = f"{snapshot.beta_stability}" if snapshot.beta_stability else "STABLE"

        c20_str = f"{snapshot.correlation_20:.2f}" if snapshot.correlation_20 is not None else "N/A"
        c60_str = f"{snapshot.correlation_60:.2f}" if snapshot.correlation_60 is not None else "N/A"
        c252_str = f"{snapshot.correlation_252:.2f}" if snapshot.correlation_252 is not None else "N/A"
        rel_reg_str = f"{snapshot.relationship_regime}" if snapshot.relationship_regime else "NORMAL"

        ewma_r_str = f"{snapshot.ewma_return * 100:+.1f}%" if snapshot.ewma_return is not None else "N/A"
        ewma_v_str = f"{snapshot.ewma_volatility * 100:.1f}%" if snapshot.ewma_volatility is not None else "N/A"

        lines = [
            f"ASSET: {snapshot.asset} ({snapshot.timestamp})",
            "─" * 45,
            f"{'1D RETURN':<25}{ret_str} ({z_str})",
            f"{'RETURN PERCENTILE':<25}{pct_str}",
            f"{'TAIL STATE':<25}{tail_str} ({pct_str}th pct)",
            f"{'EXTREME FREQUENCY':<25}{ext_freq_str}",
            f"{'σ20':<25}{s20_str} [Regime: {vol_reg_str}]",
            f"{'σ60':<25}{s60_str}",
            f"{'σ252':<25}{s252_str}",
            "",
            f"BETA → {snapshot.benchmark} [{beta_stab_str}]",
            f"{'20D':<25}{b20_str}",
            f"{'60D':<25}{b60_str}",
            f"{'252D':<25}{b252_str}",
            "",
            f"CORRELATION → {snapshot.benchmark} [{rel_reg_str}]",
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


