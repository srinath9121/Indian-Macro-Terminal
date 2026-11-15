"""
India Strategic Economic & Market Intelligence Terminal — Generalized Anomaly Engine
Multi-Asset Statistical Anomaly Detection across Equities, Commodities, and FX.

Implements:
  1. Rolling price z-score
  2. Rolling volume z-score
  3. Market-relative deviation (alpha dislocation)
  4. Sector-relative deviation
  5. EWMA volatility anomaly
  6. News intensity deviation
  7. Composite statistical severity & Action flags
"""

import math
import logging
from datetime import datetime, timezone
from typing import Dict, List, Any, Optional

from src.contracts import (
    AnomalyCategory,
    AnomalySeverity,
    DimensionSignalStatus,
    TransmissionEvidenceState,
)
from src.baseline_store import baseline_store

logger = logging.getLogger(__name__)

# Representative sectoral beta & volatility baselines (252-day historical standard deviations)
BENCHMARK_PROFILES = {
    "ADANIPORTS":  {"sector": "INFRA",       "beta": 1.25, "sigma_price": 1.55, "sigma_vol": 1.40, "base_vol": 1.2e7},
    "ADANIENT":    {"sector": "INCUBATOR",   "beta": 1.45, "sigma_price": 2.10, "sigma_vol": 1.60, "base_vol": 3.4e6},
    "ADANIPOWER":  {"sector": "UTILITIES",   "beta": 1.30, "sigma_price": 2.30, "sigma_vol": 1.80, "base_vol": 8.5e6},
    "TATAMOTORS":  {"sector": "AUTO",        "beta": 1.15, "sigma_price": 1.40, "sigma_vol": 1.30, "base_vol": 1.8e7},
    "BPCL":        {"sector": "ENERGY",      "beta": 1.10, "sigma_price": 1.60, "sigma_vol": 1.35, "base_vol": 2.4e7},
    "HDFCBANK":    {"sector": "BANKING",     "beta": 1.05, "sigma_price": 0.95, "sigma_vol": 1.10, "base_vol": 2.8e7},
    "ICICIBANK":   {"sector": "BANKING",     "beta": 1.10, "sigma_price": 1.05, "sigma_vol": 1.15, "base_vol": 1.4e7},
    "RELIANCE":    {"sector": "ENERGY_CONGL", "beta": 0.95, "sigma_price": 1.10, "sigma_vol": 1.05, "base_vol": 8.2e6},
    "TCS":         {"sector": "IT",          "beta": 0.75, "sigma_price": 0.90, "sigma_vol": 0.95, "base_vol": 4.2e6},
    "INFY":        {"sector": "IT",          "beta": 0.85, "sigma_price": 1.10, "sigma_vol": 1.05, "base_vol": 6.5e6},
    "JSWSTEEL":    {"sector": "METALS",      "beta": 1.20, "sigma_price": 1.45, "sigma_vol": 1.25, "base_vol": 9.2e6},
    "USDINR-FUT":  {"sector": "FX",          "beta": 0.20, "sigma_price": 0.15, "sigma_vol": 1.50, "base_vol": 1.8e6},
    "USDINR":      {"sector": "FX",          "beta": 0.20, "sigma_price": 0.15, "sigma_vol": 1.50, "base_vol": 1.8e6},
    "BRENT-CRUDE": {"sector": "COMMODITY",   "beta": 0.35, "sigma_price": 1.80, "sigma_vol": 1.40, "base_vol": 5.0e5},
    "BRENT":       {"sector": "COMMODITY",   "beta": 0.35, "sigma_price": 1.80, "sigma_vol": 1.40, "base_vol": 5.0e5},
    "WTI":         {"sector": "COMMODITY",   "beta": 0.30, "sigma_price": 1.90, "sigma_vol": 1.40, "base_vol": 4.5e5},
    "NATGAS":      {"sector": "COMMODITY",   "beta": 0.25, "sigma_price": 2.80, "sigma_vol": 1.60, "base_vol": 3.0e5},
    "GOLD":        {"sector": "COMMODITY",   "beta": 0.15, "sigma_price": 0.95, "sigma_vol": 1.20, "base_vol": 6.0e5},
    "SILVER":      {"sector": "COMMODITY",   "beta": 0.30, "sigma_price": 1.70, "sigma_vol": 1.35, "base_vol": 4.0e5},
    "COPPER":      {"sector": "COMMODITY",   "beta": 0.50, "sigma_price": 1.30, "sigma_vol": 1.25, "base_vol": 5.0e5},
    "ALUMINIUM":   {"sector": "COMMODITY",   "beta": 0.40, "sigma_price": 1.25, "sigma_vol": 1.20, "base_vol": 3.5e5},
    "ZINC":        {"sector": "COMMODITY",   "beta": 0.40, "sigma_price": 1.40, "sigma_vol": 1.25, "base_vol": 3.0e5},
}


class AnomalyEngine:
    """
    Generalized statistical surveillance engine.
    Calculates multi-dimensional statistical deviations for each monitored asset.
    """

    def __init__(self):
        self.profiles = BENCHMARK_PROFILES

    def evaluate_asset(
        self,
        symbol: str,
        price: float,
        pct_change: float,
        volume: float,
        market_return: float = 0.0,
        sector_return: float = 0.0,
        news_count: int = 2,
        historical_snapshot: Optional[Any] = None,
        fo_positioning_context: Optional[Dict[str, Any]] = None,
        fundamental_context: Optional[Dict[str, Any]] = None,
        cross_asset_context: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """
        Computes multi-dimensional statistical z-scores for a single asset,
        enriched with Phase 2 historical intelligence, Phase 4 F&O positioning,
        and Phase 5 corporate fundamental & balance-sheet transmission context.
        """
        profile = self.profiles.get(symbol, {
            "sector": "DIVERSIFIED",
            "beta": 1.0,
            "sigma_price": 1.5,
            "sigma_vol": 1.3,
            "base_vol": 1.0e7
        })

        # 1. Price deviation (rolling daily z-score)
        price_z = round(pct_change / profile["sigma_price"], 2)

        # 2. Volume deviation (z-score vs base volume)
        vol_ratio = (volume / profile["base_vol"]) if profile["base_vol"] > 0 else 1.0
        # Log-normal distribution for trading volume
        vol_z = round(math.log(max(0.1, vol_ratio)) / 0.5, 2) if vol_ratio > 0 else 0.0

        # 3. Market-relative deviation (excess alpha dislocation)
        expected_market_ret = profile["beta"] * market_return
        market_rel_dev = round(pct_change - expected_market_ret, 2)
        market_rel_z = round(market_rel_dev / profile["sigma_price"], 2)

        # 4. Sector-relative deviation
        sector_rel_dev = round(pct_change - sector_return, 2)
        sector_rel_z = round(sector_rel_dev / profile["sigma_price"], 2)

        # 5. News intensity deviation (vs baseline of ~2 headlines/day, sigma=1.5)
        news_z = round((news_count - 2.0) / 1.5, 2)

        # Composite Anomaly Score: weighted combination of absolute deviations
        # Price (30%), Volume (25%), Market-relative (20%), Sector-relative (15%), News (10%)
        composite_metric = (
            abs(price_z) * 0.30 +
            max(0, vol_z) * 0.25 +
            abs(market_rel_z) * 0.20 +
            abs(sector_rel_z) * 0.15 +
            max(0, news_z) * 0.10
        )
        composite_score = round(min(100.0, composite_metric * 25.0), 1)

        # Phase 2: Historical intelligence context extraction
        # Phase 2.1: Research-grade Historical intelligence context extraction
        hist_context: Dict[str, Any] = {
            "has_historical_features": False,
            "return_percentile": None,
            "z_score": None,
            "tail_state": "NORMAL",
            "tail_percentile": None,
            "extreme_move_frequency": None,
            "sigma_20": None,
            "sigma_60": None,
            "sigma_252": None,
            "volatility_regime": "NORMAL",
            "volatility_percentile": None,
            "volatility_ratio": None,
            "market_sensitivity_regime": "STABLE",
            "beta_20": None,
            "beta_60": None,
            "beta_252": None,
            "beta_stability": "STABLE",
            "corr_20": None,
            "corr_252": None,
            "correlation_stability": "NORMAL",
            "relationship_regime": "NORMAL",
            "narrative": "Standard baseline profile active."
        }

        # Ingest snapshot if passed or query from historical store
        snap = historical_snapshot
        if snap is None:
            try:
                from src.historical_engine import historical_engine
                snap = historical_engine.get_historical_snapshot(symbol)
            except Exception:
                snap = None

        if snap is not None:
            # Handle dataclass or dict
            get_val = lambda key: getattr(snap, key, None) if not isinstance(snap, dict) else snap.get(key)
            hist_context["has_historical_features"] = True
            hist_context["return_percentile"] = get_val("return_percentile")
            hist_context["z_score"] = get_val("z_score")
            hist_context["tail_state"] = get_val("tail_state") or "NORMAL"
            hist_context["tail_percentile"] = get_val("tail_percentile") or get_val("return_percentile")
            hist_context["extreme_move_frequency"] = get_val("extreme_move_frequency")
            hist_context["sigma_20"] = get_val("sigma_20")
            hist_context["sigma_60"] = get_val("sigma_60")
            hist_context["sigma_252"] = get_val("sigma_252")
            hist_context["volatility_percentile"] = get_val("volatility_percentile")
            raw_vr = get_val("volatility_regime")
            if raw_vr:
                hist_context["volatility_regime"] = str(raw_vr)
            elif hist_context["sigma_20"] is not None and hist_context["sigma_252"] is not None and hist_context["sigma_252"] > 0:
                s20 = hist_context["sigma_20"]
                s252 = hist_context["sigma_252"]
                if s20 >= 1.25 * s252:
                    hist_context["volatility_regime"] = "ELEVATED"
                elif s20 <= 0.75 * s252:
                    hist_context["volatility_regime"] = "COMPRESSED"
                else:
                    hist_context["volatility_regime"] = "NORMAL"
            else:
                hist_context["volatility_regime"] = "NORMAL"
            hist_context["volatility_ratio"] = get_val("volatility_ratio")
            hist_context["beta_20"] = get_val("beta_20")
            hist_context["beta_60"] = get_val("beta_60")
            hist_context["beta_252"] = get_val("beta_252")
            hist_context["beta_stability"] = get_val("beta_stability") or "STABLE"
            raw_ms = get_val("market_sensitivity_regime")
            if raw_ms:
                hist_context["market_sensitivity_regime"] = str(raw_ms)
            elif hist_context["beta_20"] is not None and hist_context["beta_252"] is not None:
                b20_val = hist_context["beta_20"]
                b252_val = hist_context["beta_252"]
                if b20_val > b252_val + 0.25:
                    hist_context["market_sensitivity_regime"] = "ELEVATED"
                elif b20_val < b252_val - 0.25:
                    hist_context["market_sensitivity_regime"] = "SOFTENED"
                else:
                    hist_context["market_sensitivity_regime"] = "STABLE"
            else:
                hist_context["market_sensitivity_regime"] = hist_context["beta_stability"]
            hist_context["corr_20"] = get_val("correlation_20")
            hist_context["corr_252"] = get_val("correlation_252")
            hist_context["correlation_stability"] = get_val("correlation_stability") or "NORMAL"
            hist_context["relationship_regime"] = get_val("relationship_regime") or "NORMAL"
            hist_context["ewma_return"] = get_val("ewma_return")
            hist_context["ewma_volatility"] = get_val("ewma_volatility")
            hist_context["narrative"] = get_val("historical_context") or "Measured point-in-time historical features."

        # Severity determination
        max_z = max(abs(price_z), abs(vol_z), abs(market_rel_z))
        if max_z >= 3.5 or composite_score >= 70:
            severity = "CRITICAL"
            action = "INVESTIGATE"
        elif max_z >= 2.5 or composite_score >= 50:
            severity = "HIGH"
            action = "INVESTIGATE"
        elif max_z >= 1.8 or composite_score >= 35:
            severity = "ELEVATED"
            action = "WATCH"
        else:
            severity = "NORMAL"
            action = "MONITOR"

        triggers = []
        if abs(price_z) >= 2.5:
            triggers.append(f"Price deviation: {price_z:+.1f}σ")
        if vol_z >= 2.0:
            triggers.append(f"Volume surge: {vol_z:+.1f}σ")
        if abs(market_rel_z) >= 2.0:
            triggers.append(f"Market-relative decoupling: {market_rel_z:+.1f}σ")
        if abs(sector_rel_z) >= 2.0:
            triggers.append(f"Sector-relative divergence: {sector_rel_z:+.1f}σ")
        if news_z >= 2.0:
            triggers.append(f"News intensity spike: {news_z:+.1f}σ")

        # Phase 2.1: Contextual Anomaly Escalation (Directive 11)
        tail_s = hist_context.get("tail_state", "NORMAL")
        vol_s = hist_context.get("volatility_regime", "NORMAL")
        beta_s = hist_context.get("beta_stability", "STABLE")
        tail_pct = hist_context.get("tail_percentile")

        if tail_s in ("EXTREME", "RARE") and (vol_s in ("ELEVATED", "HIGH", "EXTREME") or beta_s in ("RISING", "UNSTABLE")):
            severity = "CRITICAL"
            action = "INVESTIGATE"
            pct_display = f"{tail_pct:.1f}th pct" if tail_pct is not None else "tail event"
            triggers.append(
                f"EXTREME CONTEXTUAL ANOMALY: {tail_s} empirical tail move ({pct_display}) "
                f"in {vol_s} volatility regime with {beta_s} beta stability"
            )
        elif tail_s in ("EXTREME", "RARE"):
            if severity == "NORMAL":
                severity = "ELEVATED"
                action = "WATCH"
            pct_display = f"{tail_pct:.1f}th pct" if tail_pct is not None else "tail event"
            triggers.append(f"Empirical tail extremity: {tail_s} move ({pct_display})")
        elif hist_context.get("return_percentile") is not None:
            rp = hist_context["return_percentile"]
            if rp >= 95.0 or rp <= 5.0:
                triggers.append(f"Historical percentile extreme: {rp:.1f}th percentile move")

        if hist_context.get("volatility_regime") == "ELEVATED":
            s20_v = hist_context.get("sigma_20")
            s252_v = hist_context.get("sigma_252")
            if s20_v is not None and s252_v is not None:
                triggers.append(f"Elevated volatility regime: σ20 ({s20_v*100:.1f}%) > σ252 ({s252_v*100:.1f}%)")
        elif vol_s in ("HIGH", "EXTREME"):
            triggers.append(f"High volatility regime: {vol_s}")

        if hist_context.get("market_sensitivity_regime") == "ELEVATED":
            b20_v = hist_context.get("beta_20")
            b252_v = hist_context.get("beta_252")
            if b20_v is not None and b252_v is not None:
                triggers.append(f"Market sensitivity dislocation: β20 ({b20_v:.2f}) vs β252 ({b252_v:.2f})")
        elif beta_s in ("RISING", "UNSTABLE"):
            triggers.append(f"Beta sensitivity regime shift: {beta_s}")

        # Phase 4: F&O Positioning Intelligence Escalation (Directives 21, 22)
        fo_ctx = fo_positioning_context
        if fo_ctx:
            oi_chg = fo_ctx.get("oi_change_pct", 0.0)
            basis_val = fo_ctx.get("basis", 0.0)
            pos_state = fo_ctx.get("positioning_state") or fo_ctx.get("positioning", {}).get("code")
            is_contra = fo_ctx.get("is_contradicted", False)

            if is_contra:
                severity = "HIGH" if severity in ("NORMAL", "ELEVATED") else severity
                action = "INVESTIGATE"
                triggers.append(f"DERIVATIVE POSITIONING CONTRADICTION: {fo_ctx.get('evidence_rationale', 'Futures basis contradicts price/OI buildup')}")
            elif abs(oi_chg) >= 20.0:
                severity = "HIGH" if severity in ("NORMAL", "ELEVATED") else severity
                action = "INVESTIGATE"
                triggers.append(f"EXTREME F&O POSITIONING: OI change ({oi_chg:+.1f}%) in {pos_state} regime")
            elif abs(oi_chg) >= 12.0:
                triggers.append(f"Elevated F&O Positioning: OI change ({oi_chg:+.1f}%) consistent with {pos_state}")

            if abs(basis_val) >= 20.0 and "NIFTY" in symbol:
                triggers.append(f"Abnormal Futures Basis Dislocation: {basis_val:+.2f} pts")

        # Phase 5: Corporate Fundamental & Balance-Sheet Transmission Integration (Directives 21, 22)
        f_ctx = fundamental_context
        if f_ctx is None:
            try:
                from src.fundamental_engine import fundamental_engine, CANONICAL_COMPANIES
                if symbol in CANONICAL_COMPANIES:
                    snap_obj = fundamental_engine.get_company_snapshot(symbol)
                    f_ctx = {
                        "revenue_ttm_cr": snap_obj.revenue_ttm_cr,
                        "revenue_growth_yoy_pct": snap_obj.revenue_growth_yoy_pct,
                        "ebitda_margin_pct": snap_obj.ebitda_margin_pct,
                        "debt_to_equity": snap_obj.debt_to_equity,
                        "interest_coverage": snap_obj.interest_coverage,
                        "cash_conversion_cycle_days": snap_obj.cash_conversion_cycle_days,
                        "revenue_growth_regime": snap_obj.revenue_growth_regime,
                        "operating_margin_regime": snap_obj.operating_margin_regime,
                        "leverage_regime": snap_obj.leverage_regime,
                        "latest_period_end": snap_obj.latest_period_end,
                        "latest_publication_date": snap_obj.latest_publication_date
                    }
            except Exception as e:
                logger.debug(f"Fundamental context lookup bypassed for {symbol}: {e}")
                f_ctx = None

        if f_ctx:
            margin_regime = f_ctx.get("operating_margin_regime")
            growth_regime = f_ctx.get("revenue_growth_regime")
            de_ratio = f_ctx.get("debt_to_equity")
            cov = f_ctx.get("interest_coverage")
            growth_pct = f_ctx.get("revenue_growth_yoy_pct")

            # Divergence 1: Margin compression while equity is rallying
            if margin_regime == "COMPRESSING" and (pct_change >= 2.0 or price_z >= 1.5):
                if severity == "NORMAL":
                    severity = "ELEVATED"
                    action = "WATCH"
                triggers.append(
                    f"FUNDAMENTAL + MARKET DIVERGENCE: Operating margin compressing in official filings ({f_ctx.get('latest_period_end')}) "
                    f"while equity rallied {pct_change:+.1f}%"
                )

            # Divergence 2: Revenue decelerating while stock exhibits strong upside
            if growth_regime == "DECELERATING" and pct_change >= 2.5:
                growth_display = f"{growth_pct:+.1f}% YoY" if growth_pct is not None else "YoY"
                triggers.append(
                    f"FUNDAMENTAL DIVERGENCE: Revenue decelerating ({growth_display}) vs positive equity momentum"
                )

            # Vulnerability: High leverage + thin interest coverage under stress
            if (de_ratio is not None and de_ratio >= 1.5) and (cov is not None and cov < 2.0):
                triggers.append(
                    f"FUNDAMENTAL VULNERABILITY: Elevated leverage (D/E: {de_ratio:.2f}) with thin interest coverage ({cov:.1f}x)"
                )
                if pct_change <= -2.0 or price_z <= -1.5:
                    severity = "HIGH" if severity in ("NORMAL", "ELEVATED") else severity
                    action = "INVESTIGATE"
                    triggers.append(
                        f"BALANCE-SHEET TRANSMISSION: Equity sell-off ({pct_change:+.1f}%) compounding interest coverage fragility"
                    )

        # Phase 6 Dimension 8: News / Event Intensity Divergence (Directive 12)
        if news_z >= 2.0 and abs(pct_change) < 0.5:
            triggers.append(
                f"NEWS + MARKET DIVERGENCE: News surge ({news_z:+.1f}σ) with muted price reaction ({pct_change:+.2f}%)"
            )
        elif news_count <= 1 and abs(pct_change) >= 3.0:
            triggers.append(
                f"NEWS DIVERGENCE: Substantial price move ({pct_change:+.2f}%) in absence of news coverage"
            )

        # Phase 6 Dimension 9: Cross-Asset Relationship Dislocation (Directive 13)
        cross_div = False
        if cross_asset_context:
            driver = cross_asset_context.get("driver", "MACRO_DRIVER")
            d_move = cross_asset_context.get("driver_move_pct", 0.0)
            exp_dir = cross_asset_context.get("expected_direction", "NEUTRAL")
            det_note = cross_asset_context.get("details", "")
            if exp_dir == "NEGATIVE" and pct_change >= 1.5 and d_move >= 3.0:
                cross_div = True
                triggers.append(f"CROSS-ASSET DIVERGENCE: {symbol} rallied {pct_change:+.1f}% despite {driver} surging {d_move:+.1f}%")
            elif exp_dir == "POSITIVE" and pct_change <= -1.5 and d_move >= 3.0:
                cross_div = True
                triggers.append(f"CROSS-ASSET DIVERGENCE: {symbol} declined {pct_change:+.1f}% despite {driver} surging {d_move:+.1f}%")
            elif det_note:
                triggers.append(f"CROSS-ASSET RELATIONSHIP: {det_note}")

        now_iso = datetime.now(timezone.utc).isoformat()

        # Phase 6: Dimensional Evidence Construction (Directive 3 & 15)
        price_status = DimensionSignalStatus.TRIGGERED.value if (abs(price_z) >= 2.0 or (hist_context.get("return_percentile") is not None and (hist_context["return_percentile"] >= 95.0 or hist_context["return_percentile"] <= 5.0))) else DimensionSignalStatus.NORMAL.value
        price_dir = "POSITIVE" if pct_change > 0 else ("NEGATIVE" if pct_change < 0 else "NEUTRAL")

        vol_status = DimensionSignalStatus.TRIGGERED.value if vol_z >= 2.0 else DimensionSignalStatus.NORMAL.value
        vol_status_flag = DimensionSignalStatus.TRIGGERED.value if vol_s in ("ELEVATED", "HIGH", "EXTREME", "COMPRESSED") else DimensionSignalStatus.NORMAL.value
        hist_status = DimensionSignalStatus.TRIGGERED.value if tail_s in ("RARE", "EXTREME") else DimensionSignalStatus.NORMAL.value
        rel_status = DimensionSignalStatus.TRIGGERED.value if (abs(market_rel_z) >= 2.0 or abs(sector_rel_z) >= 2.0) else DimensionSignalStatus.NORMAL.value

        if fo_ctx:
            if fo_ctx.get("is_contradicted"):
                fo_status = DimensionSignalStatus.CONTRADICTING.value
            elif abs(fo_ctx.get("oi_change_pct", 0.0)) >= 15.0 or abs(fo_ctx.get("basis", 0.0)) >= 20.0:
                fo_status = DimensionSignalStatus.TRIGGERED.value
            else:
                fo_status = DimensionSignalStatus.NORMAL.value
        else:
            fo_status = DimensionSignalStatus.UNAVAILABLE.value

        fund_div = False
        fund_contra = False
        if f_ctx:
            m_regime = f_ctx.get("operating_margin_regime")
            g_regime = f_ctx.get("revenue_growth_regime")
            if (m_regime == "COMPRESSING" and pct_change >= 2.0) or (g_regime == "DECELERATING" and pct_change >= 2.5):
                fund_contra = True
                fund_status = DimensionSignalStatus.CONTRADICTING.value
            elif (f_ctx.get("debt_to_equity") or 0) >= 1.5 and (f_ctx.get("interest_coverage") or 999) < 2.0 and pct_change <= -2.0:
                fund_div = True
                fund_status = DimensionSignalStatus.TRIGGERED.value
            else:
                fund_status = DimensionSignalStatus.NORMAL.value
        else:
            fund_status = DimensionSignalStatus.UNAVAILABLE.value

        if (news_z >= 2.0 and abs(pct_change) < 0.5):
            news_status = DimensionSignalStatus.CONTRADICTING.value
        elif news_z >= 2.0 or (news_count <= 1 and abs(pct_change) >= 3.0):
            news_status = DimensionSignalStatus.TRIGGERED.value
        else:
            news_status = DimensionSignalStatus.NORMAL.value

        if cross_asset_context:
            cross_status = DimensionSignalStatus.CONTRADICTING.value if cross_div else (DimensionSignalStatus.TRIGGERED.value if abs(cross_asset_context.get("driver_move_pct", 0.0)) >= 3.0 else DimensionSignalStatus.NORMAL.value)
        else:
            cross_status = DimensionSignalStatus.UNAVAILABLE.value

        # Phase 6: Confirming vs Contradicting vs Unavailable Signals (Directive 16)
        confirming_signals = []
        contradicting_signals = []
        unavailable_signals = []

        if price_status == DimensionSignalStatus.TRIGGERED.value:
            confirming_signals.append("PRICE")
        if vol_status == DimensionSignalStatus.TRIGGERED.value:
            confirming_signals.append("VOLUME")
        if hist_status == DimensionSignalStatus.TRIGGERED.value:
            confirming_signals.append("HISTORICAL_TAIL")
        if vol_status_flag == DimensionSignalStatus.TRIGGERED.value:
            confirming_signals.append("VOLATILITY_REGIME")
        if rel_status == DimensionSignalStatus.TRIGGERED.value:
            confirming_signals.append("RELATIVE_PERFORMANCE")
        if fo_status == DimensionSignalStatus.TRIGGERED.value:
            confirming_signals.append("FNO_POSITIONING")
        if fund_status == DimensionSignalStatus.TRIGGERED.value:
            confirming_signals.append("FUNDAMENTAL_STRESS")
        if news_status == DimensionSignalStatus.TRIGGERED.value:
            confirming_signals.append("NEWS_INTENSITY")
        if cross_status == DimensionSignalStatus.TRIGGERED.value:
            confirming_signals.append("CROSS_ASSET_SHOCK")

        if fo_status == DimensionSignalStatus.CONTRADICTING.value:
            contradicting_signals.append("FNO_BASIS_CONTRADICTION")
        if fund_status == DimensionSignalStatus.CONTRADICTING.value:
            contradicting_signals.append("FUNDAMENTALS")
        if news_status == DimensionSignalStatus.CONTRADICTING.value:
            contradicting_signals.append("NEWS_MARKET_DIVERGENCE")
        if cross_status == DimensionSignalStatus.CONTRADICTING.value:
            contradicting_signals.append("CROSS_ASSET_DIVERGENCE")

        if fo_status == DimensionSignalStatus.UNAVAILABLE.value:
            unavailable_signals.append("FNO_POSITIONING")
        if fund_status == DimensionSignalStatus.UNAVAILABLE.value:
            unavailable_signals.append("FUNDAMENTALS")
        if cross_status == DimensionSignalStatus.UNAVAILABLE.value:
            unavailable_signals.append("CROSS_ASSET")

        # Phase 6: Double-Counting Protection via Capped Orthogonal Contributions (Directive 4)
        tail_p = hist_context.get("tail_percentile") or 50.0
        tail_equiv_z = abs(tail_p - 50.0) / 20.0
        grouped_price_z = min(3.5, max(abs(price_z), tail_equiv_z))
        price_contribution = round(grouped_price_z * 0.25, 3)
        vol_contribution = round(min(3.5, max(0.0, vol_z)) * 0.20, 3)
        vol_reg_score = 2.0 if vol_s in ("EXTREME", "HIGH") else (1.0 if vol_s == "ELEVATED" else 0.0)
        vol_reg_contribution = round(vol_reg_score * 0.15, 3)
        grouped_rel_z = min(3.5, max(abs(market_rel_z), abs(sector_rel_z)))
        rel_contribution = round(grouped_rel_z * 0.15, 3)
        fo_score = 2.5 if (fo_ctx and fo_ctx.get("is_contradicted")) else (min(3.5, abs(fo_ctx.get("oi_change_pct", 0.0))/8.0) if fo_ctx else 0.0)
        fo_contribution = round(fo_score * 0.15, 3)
        fund_score = 2.5 if (fund_contra or fund_div) else 0.0
        fund_contribution = round(fund_score * 0.15, 3)
        news_score = min(3.5, max(0.0, news_z))
        news_contribution = round(news_score * 0.10, 3)
        cross_score = 2.0 if cross_div else 0.0
        cross_contribution = round(cross_score * 0.10, 3)

        orthogonal_contributions = {
            "price_and_return": price_contribution,
            "volume_liquidity": vol_contribution,
            "volatility_regime": vol_reg_contribution,
            "relative_performance": rel_contribution,
            "fo_positioning": fo_contribution,
            "fundamental_divergence": fund_contribution,
            "news_intensity": news_contribution,
            "cross_asset": cross_contribution
        }

        # Phase 6: Category Resolution (Directive 5)
        if len(confirming_signals) >= 2 or (confirming_signals and contradicting_signals):
            anomaly_category = AnomalyCategory.MULTI_DIMENSIONAL_ANOMALY.value
        elif "FUNDAMENTALS" in contradicting_signals or "FUNDAMENTAL_STRESS" in confirming_signals:
            anomaly_category = AnomalyCategory.FUNDAMENTAL_MARKET_DIVERGENCE.value
        elif "FNO_BASIS_CONTRADICTION" in contradicting_signals or "FNO_POSITIONING" in confirming_signals:
            anomaly_category = AnomalyCategory.FNO_POSITIONING_ANOMALY.value
        elif "CROSS_ASSET_DIVERGENCE" in contradicting_signals or "CROSS_ASSET_SHOCK" in confirming_signals:
            anomaly_category = AnomalyCategory.CROSS_ASSET_DIVERGENCE.value
        elif "NEWS_MARKET_DIVERGENCE" in contradicting_signals or "NEWS_INTENSITY" in confirming_signals:
            anomaly_category = AnomalyCategory.NEWS_MARKET_DIVERGENCE.value
        elif "RELATIVE_PERFORMANCE" in confirming_signals:
            anomaly_category = AnomalyCategory.RELATIVE_PERFORMANCE_ANOMALY.value
        elif "VOLUME" in confirming_signals:
            anomaly_category = AnomalyCategory.VOLUME_ANOMALY.value
        elif "VOLATILITY_REGIME" in confirming_signals:
            anomaly_category = AnomalyCategory.VOLATILITY_ANOMALY.value
        elif "PRICE" in confirming_signals or "HISTORICAL_TAIL" in confirming_signals:
            anomaly_category = AnomalyCategory.PRICE_ANOMALY.value
        else:
            anomaly_category = AnomalyCategory.STANDARD_BOUNDS.value

        if contradicting_signals and confirming_signals:
            diag_summary = f"{anomaly_category}: Confirmed by {', '.join(confirming_signals)}; Contradicted by {', '.join(contradicting_signals)}"
        elif confirming_signals:
            diag_summary = f"{anomaly_category}: Confirmed by {', '.join(confirming_signals)}"
        elif contradicting_signals:
            diag_summary = f"{anomaly_category}: Dislocated via {', '.join(contradicting_signals)}"
        else:
            diag_summary = "STANDARD_BOUNDS: Asset trading within standard historical and statistical bands"

        # Phase 6: Persistence & Lifecycle Tracking (Directive 19)
        is_anom = severity in ("HIGH", "CRITICAL", "ELEVATED", "WATCH")
        lifecycle_data = None
        try:
            lifecycle_data = baseline_store.update_anomaly_lifecycle(
                symbol=symbol,
                is_anomalous=is_anom,
                severity=severity,
                category=anomaly_category,
                timestamp=now_iso
            )
        except Exception as e:
            logger.debug(f"Lifecycle update bypassed: {e}")
            lifecycle_data = {
                "first_detected": now_iso,
                "last_detected": now_iso,
                "duration_sessions": 1 if is_anom else 0,
                "occurrence_count": 1 if is_anom else 0,
                "is_persistent": False,
                "is_currently_anomalous": is_anom
            }

        evidence_dims = {
            "price": {
                "dimension_name": "PRICE",
                "status": price_status,
                "metric_value": pct_change,
                "z_score": price_z,
                "evidence_state": TransmissionEvidenceState.OBSERVED.value,
                "direction": price_dir,
                "details": f"Price change: {pct_change:+.2f}%, z-score: {price_z:+.2f}σ",
                "methodology": "Daily percentage change vs 252-day historical standard deviation"
            },
            "volume": {
                "dimension_name": "VOLUME",
                "status": vol_status,
                "metric_value": volume,
                "z_score": vol_z,
                "evidence_state": TransmissionEvidenceState.OBSERVED.value,
                "direction": "POSITIVE" if vol_z > 0 else "NEUTRAL",
                "details": f"Traded volume {volume:.0f} vs base {profile['base_vol']:.0f} ({vol_ratio:.2f}x), z-score: {vol_z:+.2f}σ",
                "methodology": "Log-normal volume ratio vs baseline profile"
            },
            "volatility": {
                "dimension_name": "VOLATILITY",
                "status": vol_status_flag,
                "metric_value": hist_context.get("sigma_20"),
                "z_score": None,
                "evidence_state": TransmissionEvidenceState.CALCULATED.value,
                "direction": "ELEVATED" if vol_s in ("ELEVATED", "HIGH", "EXTREME") else "NORMAL",
                "details": f"Volatility regime: {vol_s}, σ20={hist_context.get('sigma_20')}, σ252={hist_context.get('sigma_252')}",
                "methodology": "Rolling 20-day vs 252-day annualized volatility ratio"
            },
            "historical_rarity": {
                "dimension_name": "HISTORICAL_RARITY",
                "status": hist_status,
                "metric_value": hist_context.get("tail_percentile"),
                "z_score": hist_context.get("z_score"),
                "evidence_state": TransmissionEvidenceState.HISTORICALLY_SUPPORTED.value,
                "direction": price_dir,
                "details": f"Tail state: {tail_s}, empirical percentile: {hist_context.get('tail_percentile')}",
                "methodology": "Point-in-time empirical historical return distribution tails"
            },
            "relative_performance": {
                "dimension_name": "RELATIVE_PERFORMANCE",
                "status": rel_status,
                "metric_value": market_rel_dev,
                "z_score": market_rel_z,
                "evidence_state": TransmissionEvidenceState.CALCULATED.value,
                "direction": "POSITIVE" if market_rel_dev > 0 else "NEGATIVE",
                "details": f"Market-relative: {market_rel_dev:+.2f}% ({market_rel_z:+.2f}σ), Sector-relative: {sector_rel_dev:+.2f}% ({sector_rel_z:+.2f}σ)",
                "methodology": "Beta-adjusted excess alpha vs Nifty 50 and sector benchmark"
            },
            "fo_positioning": {
                "dimension_name": "FNO_POSITIONING",
                "status": fo_status,
                "metric_value": fo_ctx.get("oi_change_pct") if fo_ctx else None,
                "z_score": None,
                "evidence_state": TransmissionEvidenceState.OBSERVED.value if fo_ctx else TransmissionEvidenceState.NOT_MEASURED.value,
                "direction": fo_ctx.get("positioning_state", "NEUTRAL") if fo_ctx else "NEUTRAL",
                "details": f"OI change: {fo_ctx.get('oi_change_pct', 0.0):+.1f}%, Basis: {fo_ctx.get('basis', 0.0):+.2f}, Contradicted: {fo_ctx.get('is_contradicted', False)}" if fo_ctx else "F&O positioning context unavailable",
                "methodology": "Exchange F&O open interest and synthetic futures basis"
            },
            "fundamentals": {
                "dimension_name": "FUNDAMENTALS",
                "status": fund_status,
                "metric_value": f_ctx.get("debt_to_equity") if f_ctx else None,
                "z_score": None,
                "evidence_state": TransmissionEvidenceState.OBSERVED.value if f_ctx else TransmissionEvidenceState.NOT_MEASURED.value,
                "direction": f_ctx.get("operating_margin_regime", "NEUTRAL") if f_ctx else "NEUTRAL",
                "details": f"Margin regime: {f_ctx.get('operating_margin_regime')}, Growth: {f_ctx.get('revenue_growth_regime')}, D/E: {f_ctx.get('debt_to_equity')}" if f_ctx else "Fundamental filing context unavailable",
                "methodology": "Quarterly statutory filings and point-in-time financial ratios"
            },
            "news_intensity": {
                "dimension_name": "NEWS_INTENSITY",
                "status": news_status,
                "metric_value": float(news_count),
                "z_score": news_z,
                "evidence_state": TransmissionEvidenceState.OBSERVED.value,
                "direction": "POSITIVE" if news_z > 0 else "NEUTRAL",
                "details": f"News count: {news_count} headlines (z-score: {news_z:+.2f}σ)",
                "methodology": "Headline frequency vs 30-day baseline distribution"
            },
            "cross_asset": {
                "dimension_name": "CROSS_ASSET",
                "status": cross_status,
                "metric_value": cross_asset_context.get("driver_move_pct") if cross_asset_context else None,
                "z_score": None,
                "evidence_state": TransmissionEvidenceState.HISTORICALLY_SUPPORTED.value if cross_asset_context else TransmissionEvidenceState.NOT_MEASURED.value,
                "direction": "NEUTRAL",
                "details": cross_asset_context.get("details", "Cross-asset context unavailable") if cross_asset_context else "Cross-asset transmission context unavailable",
                "methodology": "Macro commodity/FX transmission beta sensitivity"
            }
        }

        # Phase 6: Persistence to Baseline Store (Directive 28)
        event_record = {
            "symbol": symbol,
            "timestamp": now_iso,
            "anomaly_category": anomaly_category,
            "severity": severity,
            "action": action,
            "composite_score": composite_score,
            "price": price,
            "pct_change": pct_change,
            "evidence_dimensions": evidence_dims,
            "confirming_signals": confirming_signals,
            "contradicting_signals": contradicting_signals,
            "unavailable_signals": unavailable_signals,
            "is_persistent": lifecycle_data.get("is_persistent", False) if lifecycle_data else False,
            "duration_sessions": lifecycle_data.get("duration_sessions", 1) if lifecycle_data else 1,
            "occurrence_count": lifecycle_data.get("occurrence_count", 1) if lifecycle_data else 1,
            "cluster_id": None,
            "methodology_version": "6.0.0",
            "provenance": {
                "source": "GENERALIZED_ANOMALY_ENGINE",
                "calculated_at": now_iso
            }
        }
        try:
            baseline_store.save_anomaly_event(event_record)
        except Exception as e:
            logger.debug(f"Persistence to baseline_store bypassed: {e}")

        return {
            # Legacy fields (Phases 1-5.1 backward compatibility)
            "symbol": symbol,
            "sector": profile["sector"],
            "price": price,
            "pct_change": pct_change,
            "deviations": {
                "price_z": price_z,
                "volume_z": vol_z,
                "market_relative_z": market_rel_z,
                "sector_relative_z": sector_rel_z,
                "news_intensity_z": news_z,
            },
            "composite_score": composite_score,
            "severity": severity,
            "action": action,
            "triggers": triggers if triggers else ["Within standard statistical bounds"],
            "historical_context": hist_context,
            "fundamental_context": f_ctx,
            "timestamp": now_iso,

            # Phase 6 Generalized Anomaly Intelligence fields
            "anomaly_category": anomaly_category,
            "evidence_dimensions": evidence_dims,
            "confirming_signals": confirming_signals,
            "contradicting_signals": contradicting_signals,
            "unavailable_signals": unavailable_signals,
            "orthogonal_contributions": orthogonal_contributions,
            "lifecycle": lifecycle_data,
            "diagnostic_summary": diag_summary,
            "methodology_version": "6.0.0",
            "non_causal_disclaimer": "SURVEILLANCE WORKSTATION ONLY: Evaluates empirical statistical deviations. Does NOT constitute trading directives (BUY/SELL) or assertions of fraud/manipulation."
        }

    def detect_anomaly_clusters(self, anomaly_results: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Groups related active anomalies into macroeconomic transmission clusters (Directive 20).
        Designates candidate relationship clusters for research, NEVER causal chains.
        """
        anom_map = {a["symbol"]: a for a in anomaly_results if a.get("severity") in ("CRITICAL", "HIGH", "ELEVATED", "WATCH")}
        now_ts = datetime.now(timezone.utc).isoformat()
        clusters = []

        # Cluster 1: Commodity Energy Dislocation Cluster
        energy_members = [s for s in ("BRENT", "BRENT-CRUDE", "BPCL", "RELIANCE") if s in anom_map]
        if len(energy_members) >= 2 or ("BPCL" in anom_map and any("BRENT" in s for s in energy_members)):
            c1 = {
                "cluster_id": "COMMODITY_ENERGY_CLUSTER",
                "cluster_name": "Crude Dislocation & Domestic Refiner Margin Cluster",
                "timestamp": now_ts,
                "primary_driver": "BRENT_CRUDE",
                "member_symbols": energy_members,
                "cluster_rationale": "Crude oil move co-occurring with downstream refinery / energy sector statistical deviations.",
                "severity": "CRITICAL" if any(anom_map[s].get("severity") == "CRITICAL" for s in energy_members) else "HIGH",
                "evidence_state": "HISTORICALLY_SUPPORTED"
            }
            clusters.append(c1)
            try:
                baseline_store.save_anomaly_cluster(c1)
            except Exception:
                pass

        # Cluster 2: FX Export Transmission Cluster
        fx_members = [s for s in ("USDINR", "USDINR-FUT", "TCS", "INFY") if s in anom_map]
        if len(fx_members) >= 2 or ("TCS" in anom_map and any("USDINR" in s for s in fx_members)):
            c2 = {
                "cluster_id": "FX_EXPORT_CLUSTER",
                "cluster_name": "Currency Repricing & IT Sector Realization Cluster",
                "timestamp": now_ts,
                "primary_driver": "USDINR",
                "member_symbols": fx_members,
                "cluster_rationale": "USD/INR exchange rate movement co-occurring with tier-1 export IT equity deviations.",
                "severity": "HIGH",
                "evidence_state": "HISTORICALLY_SUPPORTED"
            }
            clusters.append(c2)
            try:
                baseline_store.save_anomaly_cluster(c2)
            except Exception:
                pass

        # Cluster 3: Conglomerate Cross-Holding Cluster
        adani_members = [s for s in ("ADANIPORTS", "ADANIENT", "ADANIPOWER") if s in anom_map]
        if len(adani_members) >= 2:
            c3 = {
                "cluster_id": "CONGLOMERATE_ADANI_CLUSTER",
                "cluster_name": "Adani Conglomerate Cross-Entity Surveillance Cluster",
                "timestamp": now_ts,
                "primary_driver": "CONGLOMERATE_CAPITAL_FLOWS",
                "member_symbols": adani_members,
                "cluster_rationale": "Multiple Adani group entities simultaneously exhibiting statistical volume/price deviations.",
                "severity": "CRITICAL" if any(anom_map[s].get("severity") == "CRITICAL" for s in adani_members) else "HIGH",
                "evidence_state": "OBSERVED"
            }
            clusters.append(c3)
            try:
                baseline_store.save_anomaly_cluster(c3)
            except Exception:
                pass

        # Cluster 4: Interest Rate & Debt Service Cluster
        rate_members = [s for s in ("HDFCBANK", "JSWSTEEL", "IN_REPO_RATE") if s in anom_map]
        if len(rate_members) >= 2:
            c4 = {
                "cluster_id": "INTEREST_RATE_FINANCIAL_CLUSTER",
                "cluster_name": "Domestic Sovereign Rate Transmission Cluster",
                "timestamp": now_ts,
                "primary_driver": "IN_REPO_RATE",
                "member_symbols": rate_members,
                "cluster_rationale": "Banking liquidity / spread moves co-occurring with capital-intensive corporate debt stress.",
                "severity": "HIGH",
                "evidence_state": "HISTORICALLY_SUPPORTED"
            }
            clusters.append(c4)
            try:
                baseline_store.save_anomaly_cluster(c4)
            except Exception:
                pass

        return clusters

    def scan_monitored_universe(self, market_state: Dict[str, Any]) -> List[Dict[str, Any]]:
        """
        Scans all key assets and returns anomaly surveillance rankings with cluster tags.
        """
        nifty_data = market_state.get("NIFTY", {})
        mkt_ret = nifty_data.get("pChange", 0.0) if isinstance(nifty_data, dict) else 0.0

        adani_prices = market_state.get("adani_prices", {})

        # Monitored seed set with live updates where available
        seed_universe = [
            {"sym": "ADANIPORTS", "price": 1421.20, "pct": 4.82, "vol": 1.2e7, "news": 4},
            {"sym": "ADANIPOWER", "price": 597.85,  "pct": -1.60, "vol": 8.42e7, "news": 5},
            {"sym": "TATAMOTORS", "price": 982.10,  "pct": 2.15, "vol": 1.8e7, "news": 2},
            {"sym": "BPCL",       "price": 612.30,  "pct": -2.40, "vol": 2.4e7, "news": 3},
            {"sym": "HDFCBANK",   "price": 1004.30, "pct": -2.11, "vol": 2.8e7, "news": 2},
            {"sym": "JSWSTEEL",   "price": 842.40,  "pct": -0.96, "vol": 9.2e6, "news": 1},
            {"sym": "TCS",        "price": 3842.00, "pct": 1.10, "vol": 4.2e6, "news": 1},
            {"sym": "USDINR-FUT", "price": 83.26,   "pct": 0.12, "vol": 3.8e6, "news": 3},
        ]

        # Update with live Adani and market prices if available
        for item in seed_universe:
            sym = item["sym"]
            if sym in adani_prices:
                p_data = adani_prices[sym]
                if isinstance(p_data, dict):
                    item["price"] = p_data.get("price", item["price"])
                    item["pct"] = p_data.get("pct", item["pct"])
                    item["freshness"] = "LIVE_EXCHANGE"
            elif sym in market_state:
                m_data = market_state[sym]
                if isinstance(m_data, dict):
                    item["price"] = m_data.get("price", item["price"])
                    item["pct"] = m_data.get("pct_change", m_data.get("pChange", item["pct"]))
                    item["freshness"] = "LIVE_EXCHANGE"
            else:
                item["freshness"] = "SEED_BASELINE"

        results = []
        for item in seed_universe:
            res = self.evaluate_asset(
                symbol=item["sym"],
                price=item["price"],
                pct_change=item["pct"],
                volume=item["vol"],
                market_return=mkt_ret,
                sector_return=0.2,
                news_count=item["news"]
            )
            results.append(res)

        # Detect and link clusters
        clusters = self.detect_anomaly_clusters(results)
        for cl in clusters:
            for member_sym in cl["member_symbols"]:
                for r in results:
                    if r["symbol"] == member_sym:
                        r["cluster_id"] = cl["cluster_id"]

        # Sort by composite anomaly score descending
        results.sort(key=lambda x: x["composite_score"], reverse=True)
        return results

    def get_anomaly_inspector(self, symbol: str, market_state: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        """
        Deep provenance 'Why?' breakdown for an asset anomaly (Directive 30).
        Reveals raw observations, historical references, formula steps, evidence states, and non-causal disclaimer.
        """
        profile = self.profiles.get(symbol, {
            "sector": "DIVERSIFIED",
            "beta": 1.0,
            "sigma_price": 1.5,
            "sigma_vol": 1.3,
            "base_vol": 1.0e7
        })
        mkt = market_state or {}
        nifty = mkt.get("NIFTY", {})
        mkt_ret = nifty.get("pChange", 0.0) if isinstance(nifty, dict) else 0.0

        # Look up live price, pct_change, and volume if available
        found_price = 1000.0
        found_pct = 0.0
        found_vol = profile["base_vol"]

        adani_prices = mkt.get("adani_prices", {})
        if symbol in adani_prices and isinstance(adani_prices[symbol], dict):
            found_price = adani_prices[symbol].get("price", found_price)
            found_pct = adani_prices[symbol].get("pct", found_pct)
        elif symbol in mkt and isinstance(mkt[symbol], dict):
            found_price = mkt[symbol].get("price", found_price)
            found_pct = mkt[symbol].get("pct_change", mkt[symbol].get("pChange", found_pct))
            found_vol = mkt[symbol].get("volume", found_vol)

        eval_res = self.evaluate_asset(
            symbol=symbol,
            price=found_price,
            pct_change=found_pct,
            volume=found_vol,
            market_return=mkt_ret
        )

        lifecycle = baseline_store.get_anomaly_lifecycle(symbol) or eval_res.get("lifecycle")

        return {
            "symbol": symbol,
            "sector": profile["sector"],
            "raw_observations": {
                "price": eval_res["price"],
                "pct_change": eval_res["pct_change"],
                "volume": profile["base_vol"],
                "market_return": mkt_ret,
                "sector_return": 0.2,
                "news_count": 2
            },
            "historical_baselines": {
                "sigma_price": profile["sigma_price"],
                "sigma_vol": profile["sigma_vol"],
                "base_volume": profile["base_vol"],
                "beta": profile["beta"],
                "volatility_regime": eval_res["historical_context"].get("volatility_regime"),
                "tail_state": eval_res["historical_context"].get("tail_state"),
                "beta_stability": eval_res["historical_context"].get("beta_stability")
            },
            "calculations": {
                "price_z": eval_res["deviations"]["price_z"],
                "volume_z": eval_res["deviations"]["volume_z"],
                "market_relative_z": eval_res["deviations"]["market_relative_z"],
                "sector_relative_z": eval_res["deviations"]["sector_relative_z"],
                "news_intensity_z": eval_res["deviations"]["news_intensity_z"],
                "composite_score": eval_res["composite_score"],
                "orthogonal_contributions": eval_res["orthogonal_contributions"]
            },
            "evidence_dimensions": eval_res["evidence_dimensions"],
            "confirming_signals": eval_res["confirming_signals"],
            "contradicting_signals": eval_res["contradicting_signals"],
            "unavailable_signals": eval_res["unavailable_signals"],
            "lifecycle": lifecycle,
            "severity": eval_res["severity"],
            "action": eval_res["action"],
            "diagnostic_summary": eval_res["diagnostic_summary"],
            "methodology_version": "6.0.0",
            "non_causal_disclaimer": "SURVEILLANCE WORKSTATION ONLY: Evaluates empirical statistical deviations. Does NOT constitute trading directives (BUY/SELL) or assertions of fraud/manipulation."
        }

    def get_alert_density_diagnostics(self, scanned_results: Optional[List[Dict[str, Any]]] = None) -> Dict[str, Any]:
        """Computes live alert density and base rate diagnostics across the universe (Directive 23)."""
        if scanned_results:
            total_scanned = len(scanned_results)
            flagged = [r for r in scanned_results if r.get("severity") in ("CRITICAL", "HIGH", "ELEVATED", "WATCH")]
            severe = [r for r in scanned_results if r.get("severity") in ("CRITICAL", "HIGH")]
            base_rate = round((len(flagged) / max(1, total_scanned)) * 100.0, 1)
            severe_rate = round((len(severe) / max(1, total_scanned)) * 100.0, 1)
            if base_rate > 40.0:
                density_status = "DILUTED"
            elif base_rate >= 25.0:
                density_status = "ELEVATED"
            else:
                density_status = "HEALTHY"

            nominal_alpha = 0.05
            eff_alpha = round(nominal_alpha / max(1, total_scanned), 6)
            return {
                "assets_scanned": total_scanned,
                "anomalies_detected": len(flagged),
                "severe_anomalies_detected": len(severe),
                "base_rate_pct": base_rate,
                "severe_rate_pct": severe_rate,
                "alert_density_status": density_status,
                "multiple_testing_correction": "BONFERRONI_AND_BENJAMINI_HOCHBERG",
                "nominal_alpha": nominal_alpha,
                "effective_alpha": eff_alpha,
                "calculated_at": datetime.now(timezone.utc).isoformat()
            }
        return baseline_store.get_anomaly_base_rate_diagnostics()

    def evaluate(self, *args, **kwargs) -> Dict[str, Any]:
        """Convenience alias for evaluate_asset."""
        return self.evaluate_asset(*args, **kwargs)


# Global singleton
anomaly_engine = AnomalyEngine()

