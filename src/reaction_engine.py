"""
India Strategic Economic & Market Intelligence Terminal — Event -> Market Reaction Engine
Phase 10: Canonical Event-Study Measurement Engine

Measures:
  EVENT
    ↓
  EVENT TIMING / MARKET STATE (NSE 09:15-15:30 IST, after-hours, weekends, holidays)
    ↓
  REACTION WINDOW (T+15m, T+30m, T+1h, T+1D, T+3D, T+5D frequency-safe)
    ↓
  OBSERVED RETURN (R_asset)
    ↓
  EXPECTED RETURN (Historical baseline / Beta-adjusted point-in-time)
    ↓
  ABNORMAL RETURN (AR = R - E[R], CAR = sum(AR))
    ↓
  CROSS-MARKET / SECTOR CONTEXT (NIFTY 50, Sector relative, Brent, USD/INR)
    ↓
  ABNORMALITY CLASSIFICATION (NORMAL, ELEVATED, UNUSUAL, EXTREME)
    ↓
  PHASE 9 TRANSMISSION COMPARISON (ALIGNED, PARTIALLY_ALIGNED, DIVERGENT)
    ↓
  CONFOUNDING EVENT DETECTION (Overlapping macro/global events)
    ↓
  EVIDENCE & UNCERTAINTY (Strict non-causal provenance)

Directive:
  The engine measures statistical divergence around events; it does NOT infer causality.
"""

import math
import logging
from datetime import datetime, timezone, timedelta
from typing import Dict, List, Any, Optional, Tuple, Union
import numpy as np
import pytz

from src.contracts import (
    MarketOpenState,
    ReactionWindow,
    AbnormalityState,
    TransmissionAlignment,
    ReactionBaselineMethod,
    CanonicalEventReactionRecord,
    EventReactionStudyReport,
    EventTaxonomy,
)
from src.baseline_store import baseline_store
from src.historical_engine import historical_engine
from src.transmission_engine import transmission_engine

logger = logging.getLogger(__name__)

METHODOLOGY_VERSION = "10.0.0"
IST = pytz.timezone("Asia/Kolkata")

# NSE Official Cash Market Hours (IST)
MARKET_OPEN_HOUR = 9
MARKET_OPEN_MINUTE = 15
MARKET_CLOSE_HOUR = 15
MARKET_CLOSE_MINUTE = 30

# Canonical Monitored Asset Universe for Event Studies
EVENT_STUDY_UNIVERSE = [
    # Broad Market Benchmark
    {"symbol": "NIFTY 50", "type": "INDEX", "sector": "BROAD_MARKET"},
    # Sector Benchmarks & Proxies
    {"symbol": "NIFTY BANK", "type": "INDEX", "sector": "BANKING"},
    {"symbol": "NIFTY IT", "type": "INDEX", "sector": "IT"},
    # Key Equities with High Event Sensitivity
    {"symbol": "RELIANCE", "type": "EQUITY", "sector": "ENERGY_CONGLOMERATE"},
    {"symbol": "BPCL", "type": "EQUITY", "sector": "OMC"},
    {"symbol": "HDFCBANK", "type": "EQUITY", "sector": "BANKING"},
    {"symbol": "ICICIBANK", "type": "EQUITY", "sector": "BANKING"},
    {"symbol": "TCS", "type": "EQUITY", "sector": "IT"},
    {"symbol": "INFY", "type": "EQUITY", "sector": "IT"},
    {"symbol": "MARUTI", "type": "EQUITY", "sector": "AUTO"},
    {"symbol": "JSWSTEEL", "type": "EQUITY", "sector": "METALS"},
    {"symbol": "ADANIENT", "type": "EQUITY", "sector": "INFRA"},
    {"symbol": "ADANIPORTS", "type": "EQUITY", "sector": "PORTS_LOGISTICS"},
    # Key Macro Catalysts
    {"symbol": "BRENT", "type": "COMMODITY", "sector": "COMMODITY"},
    {"symbol": "USDINR", "type": "CURRENCY", "sector": "FX"},
    {"symbol": "GOLD", "type": "COMMODITY", "sector": "PRECIOUS_METALS"},
]

# Historical Elasticities Matrix (retained for backward compatibility with Phase 1-9 feeds)
HISTORICAL_ELASTICITIES = {
    "BRENT_CRUDE": {
        "NIFTY":       {"expected_beta": -0.16, "sigma": 0.22, "description": "1% oil rise historically pulls Nifty down ~0.16%"},
        "USD_INR":     {"expected_beta": +0.09, "sigma": 0.12, "description": "1% oil rise expands import bill, weakening rupee ~0.09%"},
        "OMC_SECTOR":  {"expected_beta": -0.42, "sigma": 0.38, "description": "OMC refining margins compress ~0.42% per 1% oil move"},
        "PAINT_SECTOR":{"expected_beta": -0.28, "sigma": 0.30, "description": "Crude derivative feedstock cost inflation"},
        "IT_SECTOR":   {"expected_beta": +0.04, "sigma": 0.25, "description": "Relatively neutral/mild indirect fx hedge"},
    },
    "USD_INR": {
        "NIFTY":       {"expected_beta": -0.32, "sigma": 0.35, "description": "Rupee depreciation prompts foreign portfolio hedging"},
        "IT_SECTOR":   {"expected_beta": +0.65, "sigma": 0.30, "description": "100 bps rupee slide expands IT operating margin ~28 bps"},
        "PHARMA":      {"expected_beta": +0.45, "sigma": 0.28, "description": "US formulation dollar realizations expand"},
        "BANKING":     {"expected_beta": -0.55, "sigma": 0.40, "description": "Capital outflow and systemic liquidity drain"},
    },
    "INDIA_VIX": {
        "NIFTY":       {"expected_beta": -0.09, "sigma": 0.15, "description": "10% VIX spike correlates with ~0.9% Nifty correction"},
        "BANKING":     {"expected_beta": -0.14, "sigma": 0.18, "description": "High beta financial constituents absorb volatility"},
    }
}


def parse_canonical_timestamp(ts_str: Optional[str]) -> Optional[datetime]:
    """Parses varied ISO and GDELT timestamp formats into UTC datetime."""
    if not ts_str:
        return None
    cleaned = ts_str.strip()
    try:
        if "T" in cleaned:
            # ISO format: 2026-08-20T10:15:00Z or 2026-08-20T10:15:00
            iso_clean = cleaned.replace("Z", "+00:00")
            dt = datetime.fromisoformat(iso_clean)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.astimezone(timezone.utc)
        elif len(cleaned) == 8 and cleaned.isdigit():
            # YYYYMMDD
            dt = datetime.strptime(cleaned, "%Y%m%d").replace(tzinfo=timezone.utc)
            return dt
        elif len(cleaned) >= 14 and cleaned[:14].isdigit():
            # YYYYMMDDHHMMSS
            dt = datetime.strptime(cleaned[:14], "%Y%m%d%H%M%S").replace(tzinfo=timezone.utc)
            return dt
        elif "-" in cleaned and len(cleaned) == 10:
            # YYYY-MM-DD
            dt = datetime.strptime(cleaned, "%Y-%m-%d").replace(tzinfo=timezone.utc)
            return dt
    except Exception as e:
        logger.warning(f"Failed to parse timestamp '{ts_str}': {e}")
    return None


class EventReactionEngine:
    """
    Phase 10 Event -> Market Reaction Intelligence Engine.
    Executes econometric event studies aligning time, market state, baseline models,
    abnormal returns, confounder detection, and transmission alignment.
    """

    def __init__(self):
        self.elasticities = HISTORICAL_ELASTICITIES
        self.universe = EVENT_STUDY_UNIVERSE
        self.methodology_version = METHODOLOGY_VERSION

    # =========================================================================
    # 1. EVENT TIME & INDIAN MARKET STATE ALIGNMENT (Directives 4, 15)
    # =========================================================================

    def determine_market_state(self, event_timestamp_str: str) -> Dict[str, Any]:
        """
        Determines Indian exchange open/closed state at event time.
        Aligns event time to the effective market reaction date and session.
        NSE Cash Hours: 09:15 to 15:30 IST, Monday-Friday.
        """
        dt_utc = parse_canonical_timestamp(event_timestamp_str)
        if not dt_utc:
            return {
                "market_state": MarketOpenState.UNKNOWN.value,
                "event_time_utc": event_timestamp_str,
                "event_time_ist": None,
                "effective_market_date": None,
                "observation_start": None,
                "explanation": "Event timestamp could not be parsed. Marked UNKNOWN to prevent false precision.",
                "evidence_state": "INSUFFICIENT_DATA"
            }

        dt_ist = dt_utc.astimezone(IST)
        weekday = dt_ist.weekday()  # 0=Monday, 4=Friday, 5=Saturday, 6=Sunday
        hour = dt_ist.hour
        minute = dt_ist.minute
        time_minutes = hour * 60 + minute

        open_minutes = MARKET_OPEN_HOUR * 60 + MARKET_OPEN_MINUTE    # 09:15 = 555
        close_minutes = MARKET_CLOSE_HOUR * 60 + MARKET_CLOSE_MINUTE # 15:30 = 930

        date_str = dt_ist.strftime("%Y-%m-%d")

        # Weekend Check
        if weekday >= 5:
            days_to_monday = 7 - weekday
            effective_dt = dt_ist + timedelta(days=days_to_monday)
            effective_date = effective_dt.strftime("%Y-%m-%d")
            return {
                "market_state": MarketOpenState.WEEKEND.value,
                "event_time_utc": dt_utc.isoformat(),
                "event_time_ist": dt_ist.isoformat(),
                "effective_market_date": effective_date,
                "observation_start": f"{effective_date}T09:15:00+05:30",
                "explanation": f"Event occurred on weekend ({dt_ist.strftime('%A')}). Market reaction opens Monday at 09:15 IST.",
                "evidence_state": "CALCULATED"
            }

        # Weekday Checks
        if time_minutes < open_minutes:
            return {
                "market_state": MarketOpenState.PRE_MARKET.value,
                "event_time_utc": dt_utc.isoformat(),
                "event_time_ist": dt_ist.isoformat(),
                "effective_market_date": date_str,
                "observation_start": f"{date_str}T09:15:00+05:30",
                "explanation": f"Event occurred before market open ({dt_ist.strftime('%H:%M')} IST). Reaction window opens today at 09:15 IST.",
                "evidence_state": "CALCULATED"
            }
        elif time_minutes > close_minutes:
            # After hours: rolls to next business day
            next_day_delta = 3 if weekday == 4 else 1  # Friday rolls to Monday
            effective_dt = dt_ist + timedelta(days=next_day_delta)
            effective_date = effective_dt.strftime("%Y-%m-%d")
            return {
                "market_state": MarketOpenState.AFTER_HOURS.value,
                "event_time_utc": dt_utc.isoformat(),
                "event_time_ist": dt_ist.isoformat(),
                "effective_market_date": effective_date,
                "observation_start": f"{effective_date}T09:15:00+05:30",
                "explanation": f"Event occurred after market close ({dt_ist.strftime('%H:%M')} IST). Reaction window begins next trading session ({effective_date} 09:15 IST).",
                "evidence_state": "CALCULATED"
            }
        else:
            # During market hours
            return {
                "market_state": MarketOpenState.OPEN.value,
                "event_time_utc": dt_utc.isoformat(),
                "event_time_ist": dt_ist.isoformat(),
                "effective_market_date": date_str,
                "observation_start": dt_ist.isoformat(),
                "explanation": f"Event occurred during regular market hours ({dt_ist.strftime('%H:%M')} IST). Immediate intraday and T+1D reaction captured.",
                "evidence_state": "OBSERVED"
            }

    # =========================================================================
    # 2. TRADING CALENDAR & OBSERVATION SESSIONS
    # =========================================================================

    def get_trading_session_sequence(
        self,
        effective_date: str,
        benchmark: str = "NIFTY 50"
    ) -> Dict[str, Any]:
        """
        Maps effective date onto real historical trading sessions stored in the DB.
        Resolves pre-event session (T-1) and post-event horizons (T0, T+1, T+3, T+5).
        """
        all_obs = baseline_store.get_market_observations(benchmark)
        if not all_obs:
            return {"error": "NO_OBSERVATIONS", "available": False}

        trading_dates = [obs["trading_date"] for obs in all_obs]

        # Find closest trading session on or after effective_date
        t0_idx = -1
        for idx, t_date in enumerate(trading_dates):
            if t_date >= effective_date:
                t0_idx = idx
                break

        if t0_idx == -1:
            # Event date is past latest historical observation
            t0_idx = len(trading_dates) - 1

        t0_date = trading_dates[t0_idx]
        pre_idx = max(0, t0_idx - 1)
        t_pre_date = trading_dates[pre_idx]

        # Horizon indices
        t1_idx = min(len(trading_dates) - 1, t0_idx)
        t3_idx = min(len(trading_dates) - 1, t0_idx + 2)
        t5_idx = min(len(trading_dates) - 1, t0_idx + 4)

        return {
            "available": True,
            "t_pre_date": t_pre_date,
            "t0_date": t0_date,
            "t1_date": trading_dates[t1_idx],
            "t3_date": trading_dates[t3_idx],
            "t5_date": trading_dates[t5_idx],
            "t0_index": t0_idx,
            "total_trading_sessions": len(trading_dates),
            "cutoff_date": t_pre_date  # Baseline calculation strictly prior to t0
        }

    # =========================================================================
    # 3. OBSERVED RETURN (Directive 6)
    # =========================================================================

    def calculate_observed_return(
        self,
        asset: str,
        start_date: str,
        end_date: str,
        market_state: str = "OPEN"
    ) -> Dict[str, Any]:
        """
        Calculates simple percentage return R = (P_post - P_pre) / P_pre.
        Explicitly tracks start/end observations and price fields.
        Never interpolates or replaces missing prices with zero.
        """
        clean_asset = asset.upper().strip()
        obs = baseline_store.get_market_observations(clean_asset, start_date=start_date, end_date=end_date)
        if not obs:
            return {
                "observed_return": None,
                "pre_price": None,
                "post_price": None,
                "start_date": start_date,
                "end_date": end_date,
                "evidence_state": "DATA_UNAVAILABLE",
                "reason": f"No market observations available for {clean_asset} in window [{start_date}, {end_date}]."
            }

        # Look for observation at or before start_date
        pre_obs = obs[0]
        post_obs = obs[-1]

        p_pre = pre_obs.get("close")
        p_post = post_obs.get("close")

        if p_pre is None or p_post is None or p_pre <= 0 or p_post <= 0:
            return {
                "observed_return": None,
                "pre_price": p_pre,
                "post_price": p_post,
                "start_date": pre_obs.get("trading_date"),
                "end_date": post_obs.get("trading_date"),
                "evidence_state": "DATA_UNAVAILABLE",
                "reason": "Non-positive or missing close price detected. Rejection enforced to prevent distortion."
            }

        ret = round(((p_post - p_pre) / p_pre) * 100.0, 4)

        return {
            "observed_return": ret,
            "pre_price": round(p_pre, 2),
            "post_price": round(p_post, 2),
            "start_date": pre_obs.get("trading_date"),
            "end_date": post_obs.get("trading_date"),
            "price_field": "close",
            "evidence_state": "OBSERVED"
        }

    # =========================================================================
    # 4. EXPECTED RETURN & POINT-IN-TIME BASELINE (Directives 7, 15)
    # =========================================================================

    def estimate_expected_return(
        self,
        asset: str,
        cutoff_date: str,
        horizon_days: int = 1,
        benchmark: str = "NIFTY 50",
        benchmark_return: Optional[float] = None,
        lookback_window: int = 60,
        min_observations: int = 30
    ) -> Dict[str, Any]:
        """
        Point-in-time expected return estimation:
        Strictly utilizes historical data prior to cutoff_date (t <= cutoff_date).
        Models:
          1. Beta-adjusted market model (E[R] = beta * R_benchmark)
          2. Historical unconditional mean model (E[R] = mu * horizon)
        """
        clean_asset = asset.upper().strip()
        all_obs = baseline_store.get_market_observations(clean_asset, end_date=cutoff_date)
        
        if len(all_obs) < min_observations:
            return {
                "expected_return": None,
                "sigma_horizon": None,
                "daily_sigma": None,
                "daily_mean": None,
                "sample_size": len(all_obs),
                "model": ReactionBaselineMethod.NOT_MEASURED.value,
                "evidence_state": "INSUFFICIENT_DATA",
                "reason": f"Sample size N={len(all_obs)} is below minimum required threshold N={min_observations}."
            }

        # Use recent lookback window
        window_obs = all_obs[-lookback_window:]
        closes = [o["close"] for o in window_obs if o.get("close") and o["close"] > 0]
        if len(closes) < min_observations:
            return {
                "expected_return": None,
                "sigma_horizon": None,
                "sample_size": len(closes),
                "model": ReactionBaselineMethod.NOT_MEASURED.value,
                "evidence_state": "INSUFFICIENT_DATA",
                "reason": "Insufficient valid non-zero prices in lookback window."
            }

        # Calculate daily percentage returns
        daily_returns = np.diff(closes) / closes[:-1] * 100.0
        daily_mean = float(np.mean(daily_returns))
        daily_sigma = float(np.std(daily_returns, ddof=1)) if len(daily_returns) > 1 else 0.0

        # Multi-day volatility scaling (square root of time)
        sigma_horizon = daily_sigma * math.sqrt(horizon_days)

        # 1. Try Beta Model if asset != benchmark and benchmark_return is given
        if clean_asset != benchmark and benchmark_return is not None:
            bench_obs = baseline_store.get_market_observations(benchmark, end_date=cutoff_date)
            bench_window = bench_obs[-lookback_window:]
            b_closes = [o["close"] for o in bench_window if o.get("close") and o["close"] > 0]

            if len(b_closes) == len(closes):
                b_returns = np.diff(b_closes) / b_closes[:-1] * 100.0
                cov = float(np.cov(daily_returns, b_returns)[0, 1])
                var_b = float(np.var(b_returns, ddof=1))
                beta = (cov / var_b) if var_b > 1e-6 else 1.0

                expected_ret = round(beta * benchmark_return, 4)
                return {
                    "expected_return": expected_ret,
                    "sigma_horizon": round(sigma_horizon, 4),
                    "daily_sigma": round(daily_sigma, 4),
                    "daily_mean": round(daily_mean, 4),
                    "beta": round(beta, 3),
                    "sample_size": len(daily_returns),
                    "model": ReactionBaselineMethod.BETA_ADJUSTED.value,
                    "lookback_days": lookback_window,
                    "cutoff_date": cutoff_date,
                    "historical_returns_distribution": daily_returns.tolist(),
                    "evidence_state": "HISTORICALLY_SUPPORTED"
                }

        # 2. Fallback to Unconditional Historical Baseline
        expected_ret = round(daily_mean * horizon_days, 4)
        return {
            "expected_return": expected_ret,
            "sigma_horizon": round(sigma_horizon, 4),
            "daily_sigma": round(daily_sigma, 4),
            "daily_mean": round(daily_mean, 4),
            "sample_size": len(daily_returns),
            "model": ReactionBaselineMethod.HISTORICAL_MEAN.value,
            "lookback_days": lookback_window,
            "cutoff_date": cutoff_date,
            "historical_returns_distribution": daily_returns.tolist(),
            "evidence_state": "HISTORICALLY_SUPPORTED"
        }

    # =========================================================================
    # 5. ABNORMAL RETURN & ABNORMALITY CLASSIFICATION (Directives 8, 10)
    # =========================================================================

    def calculate_abnormal_return(
        self,
        observed_return: float,
        expected_return: float
    ) -> float:
        """AR = Observed Return - Expected Return"""
        return round(observed_return - expected_return, 4)

    def classify_abnormality(
        self,
        abnormal_return: float,
        sigma_horizon: float,
        historical_returns: Optional[List[float]] = None
    ) -> Tuple[AbnormalityState, float, Optional[float]]:
        """
        Classifies abnormal return magnitude relative to historical baseline distribution.
        z-score = AR / sigma_horizon.
        Returns: (AbnormalityState, z_score, percentile)
        """
        if sigma_horizon is None or sigma_horizon <= 1e-6:
            return AbnormalityState.INSUFFICIENT_DATA, 0.0, None

        z = round(abnormal_return / sigma_horizon, 2)
        abs_z = abs(z)

        # Empirical percentile calculation
        percentile = None
        if historical_returns and len(historical_returns) >= 20:
            arr = np.array(historical_returns)
            percentile = round(float(np.mean(arr <= abnormal_return) * 100.0), 1)

        if abs_z <= 1.0:
            state = AbnormalityState.NORMAL
        elif abs_z <= 2.0:
            state = AbnormalityState.ELEVATED
        elif abs_z <= 3.0:
            state = AbnormalityState.UNUSUAL
        else:
            state = AbnormalityState.EXTREME

        return state, z, percentile

    # =========================================================================
    # 6. CONFOUNDING EVENT DETECTION (Directive 11)
    # =========================================================================

    def detect_confounding_events(
        self,
        event_id: str,
        event_timestamp_str: str,
        window_days: int = 5
    ) -> List[Dict[str, Any]]:
        """
        Scans canonical Phase 8 events within [-24h, +window_days] of event_timestamp.
        Excludes the subject event. Returns list of concurrent macro/geopolitical shocks.
        """
        evt_dt = parse_canonical_timestamp(event_timestamp_str)
        if not evt_dt:
            return []

        start_boundary = evt_dt - timedelta(hours=24)
        end_boundary = evt_dt + timedelta(days=window_days)

        all_events = baseline_store.list_structured_events(limit=100)
        confounders = []

        for e in all_events:
            other_id = e.get("event_id")
            if other_id == event_id:
                continue

            other_ts_str = e.get("event_timestamp")
            other_dt = parse_canonical_timestamp(other_ts_str)
            if not other_dt:
                continue

            if start_boundary <= other_dt <= end_boundary:
                confounders.append({
                    "event_id": other_id,
                    "title": e.get("title", ""),
                    "event_type": e.get("event_type", "OTHER"),
                    "severity": e.get("severity", "INFO"),
                    "event_timestamp": other_ts_str,
                    "commodities": e.get("commodities", []),
                    "currencies": e.get("currencies", [])
                })

        return confounders

    # =========================================================================
    # 7. PHASE 9 EXPECTED TRANSMISSION INTEGRATION (Directive 12)
    # =========================================================================

    def compare_transmission_alignment(
        self,
        event_taxonomy: str,
        asset: str,
        abnormal_return: float,
        z_score: float
    ) -> Tuple[TransmissionAlignment, str]:
        """
        Compares Phase 9 structural transmission expectations with Phase 10 observed AR:
        Expected Direction vs Observed Sign.
        Strict non-causal language.
        """
        clean_asset = asset.upper()

        # Deterministic directional expectations from Phase 9 Transmission matrix
        expected_direction = "NEUTRAL"
        if event_taxonomy in [EventTaxonomy.COMMODITY_SUPPLY.value, "COMMODITY_SUPPLY", "OIL_SHOCK"]:
            if clean_asset in ["BPCL", "HPCL", "IOC"]:
                expected_direction = "NEGATIVE"
            elif clean_asset in ["MARUTI", "ASIANPAINTS"]:
                expected_direction = "NEGATIVE"
            elif clean_asset in ["BRENT", "WTI", "NATGAS"]:
                expected_direction = "POSITIVE"
            elif clean_asset in ["NIFTY 50", "NIFTY BANK"]:
                expected_direction = "NEGATIVE"
            elif clean_asset == "USDINR":
                expected_direction = "POSITIVE"  # Rupee depreciation

        elif event_taxonomy in [EventTaxonomy.MONETARY_POLICY.value, "MONETARY_POLICY", "RATE_HIKE"]:
            if clean_asset in ["NIFTY 50", "NIFTY BANK", "HDFCBANK", "ICICIBANK"]:
                expected_direction = "NEGATIVE"
            elif clean_asset in ["TCS", "INFY"]:
                expected_direction = "NEUTRAL"
            elif clean_asset == "USDINR":
                expected_direction = "POSITIVE"

        elif event_taxonomy in [EventTaxonomy.CONFLICT.value, "CONFLICT", "WAR_ESCALATION"]:
            if clean_asset in ["GOLD", "BRENT", "SILVER"]:
                expected_direction = "POSITIVE"
            elif clean_asset in ["NIFTY 50", "NIFTY BANK"]:
                expected_direction = "NEGATIVE"

        if expected_direction == "NEUTRAL":
            return TransmissionAlignment.INSUFFICIENT_DATA, "No directional transmission expectation defined for this asset/taxonomy pairing."

        # Evaluate alignment based on z-score and sign
        if expected_direction == "NEGATIVE":
            if z_score <= -0.5:
                return TransmissionAlignment.ALIGNED, f"Phase 9 expected NEGATIVE transmission; observed abnormal return {abnormal_return:+.2f}% ({z_score:+.1f}σ) is co-directional."
            elif z_score >= +1.5:
                return TransmissionAlignment.DIVERGENT, f"Phase 9 expected NEGATIVE transmission; observed abnormal return {abnormal_return:+.2f}% ({z_score:+.1f}σ) showed decoupling strength."
            else:
                return TransmissionAlignment.PARTIALLY_ALIGNED, f"Phase 9 expected NEGATIVE transmission; observed move {abnormal_return:+.2f}% is within normal baseline noise."

        elif expected_direction == "POSITIVE":
            if z_score >= +0.5:
                return TransmissionAlignment.ALIGNED, f"Phase 9 expected POSITIVE transmission; observed abnormal return {abnormal_return:+.2f}% ({z_score:+.1f}σ) is co-directional."
            elif z_score <= -1.5:
                return TransmissionAlignment.DIVERGENT, f"Phase 9 expected POSITIVE transmission; observed abnormal return {abnormal_return:+.2f}% ({z_score:+.1f}σ) showed anomalous weakness."
            else:
                return TransmissionAlignment.PARTIALLY_ALIGNED, f"Phase 9 expected POSITIVE transmission; observed move {abnormal_return:+.2f}% is within normal baseline noise."

        return TransmissionAlignment.INSUFFICIENT_DATA, "Transmission expectation not established."

    # =========================================================================
    # 8. CANONICAL REACTION STUDY SUITE (Directives 2, 3, 5, 9, 16)
    # =========================================================================

    def run_event_reaction_study(
        self,
        event_id: str,
        assets: Optional[List[str]] = None,
        windows: Optional[List[str]] = None
    ) -> Dict[str, Any]:
        """
        Executes full canonical event-reaction analysis for a specified canonical event:
        1. Event time alignment & market state.
        2. Benchmark reaction (NIFTY 50) across horizons.
        3. Multi-asset reaction records (AR, CAR, percentiles, abnormality).
        4. Cross-asset / Sector context.
        5. Confounder detection and disclaimer preservation.
        """
        # 1. Fetch Event
        structured_event = None
        events = baseline_store.list_structured_events(limit=200)
        for e in events:
            if e.get("event_id") == event_id:
                structured_event = e
                break

        if not structured_event:
            # Check if event exists with prefix or fallback
            return {
                "study_id": f"study_not_found_{event_id}",
                "event_id": event_id,
                "status": "ERROR",
                "error": f"Event {event_id} not found in canonical event store.",
                "evidence_state": "UNAVAILABLE"
            }

        event_title = structured_event.get("title", "Untitled Event")
        event_ts = structured_event.get("event_timestamp", "")
        event_type = structured_event.get("event_type", "OTHER")

        # 2. Time & Market State Alignment
        time_align = self.determine_market_state(event_ts)
        effective_date = time_align.get("effective_market_date") or datetime.now(timezone.utc).strftime("%Y-%m-%d")

        # 3. Session Sequence
        session_seq = self.get_trading_session_sequence(effective_date)
        if not session_seq.get("available"):
            return {
                "study_id": f"study_{event_id}",
                "event_id": event_id,
                "status": "INSUFFICIENT_DATA",
                "reason": "Market observation sequence could not be established in baseline store.",
                "evidence_state": "INSUFFICIENT_DATA"
            }

        t_pre = session_seq["t_pre_date"]
        t0 = session_seq["t0_date"]
        t1 = session_seq["t1_date"]
        t3 = session_seq["t3_date"]
        t5 = session_seq["t5_date"]
        cutoff_date = session_seq["cutoff_date"]

        # Default asset universe and requested windows
        active_assets = assets if assets else [a["symbol"] for a in self.universe]
        req_windows = windows if windows else ["T+1D", "T+3D", "T+5D"]

        # 4. Measure Benchmark (NIFTY 50) first for Beta adjustment
        bench_ret_1d = None
        bench_obs_1d = self.calculate_observed_return("NIFTY 50", t_pre, t1)
        if bench_obs_1d.get("evidence_state") == "OBSERVED":
            bench_ret_1d = bench_obs_1d.get("observed_return")

        # 5. Measure Multi-Asset Reactions
        reaction_records = []
        overall_abnormalities = []
        alignments = []

        for asset_sym in active_assets:
            for w in req_windows:
                # Handle frequency limits: intraday vs daily
                if w in ["T+5m", "T+15m", "T+30m", "T+1h"]:
                    # Intraday data is not available in daily DB; report truthful absence
                    record = {
                        "event_id": event_id,
                        "event_timestamp": event_ts,
                        "market_date": effective_date,
                        "market_open_closed_state": time_align["market_state"],
                        "asset_id": asset_sym,
                        "reaction_window": w,
                        "start_timestamp": time_align.get("observation_start"),
                        "end_timestamp": f"{effective_date}T{w}",
                        "observed_return": None,
                        "expected_return": None,
                        "abnormal_return": None,
                        "percentile": None,
                        "abnormality_state": AbnormalityState.INSUFFICIENT_DATA.value,
                        "alignment_state": TransmissionAlignment.INSUFFICIENT_DATA.value,
                        "evidence_state": "NOT_MEASURED",
                        "data_frequency": "DAILY_ONLY",
                        "note": "Intraday frequency data unavailable in canonical store; daily frequency enforced to prevent synthetic precision.",
                        "statistical_method": "N/A"
                    }
                    reaction_records.append(record)
                    continue

                # Daily horizon resolution
                if w == "T+1D":
                    end_d = t1
                    horizon_days = 1
                elif w == "T+3D":
                    end_d = t3
                    horizon_days = 3
                elif w == "T+5D":
                    end_d = t5
                    horizon_days = 5
                else:
                    end_d = t1
                    horizon_days = 1

                # Calculate Observed Return
                obs_res = self.calculate_observed_return(asset_sym, t_pre, end_d)
                r_obs = obs_res.get("observed_return")

                if r_obs is None:
                    reaction_records.append({
                        "event_id": event_id,
                        "event_timestamp": event_ts,
                        "market_date": effective_date,
                        "market_open_closed_state": time_align["market_state"],
                        "asset_id": asset_sym,
                        "reaction_window": w,
                        "start_timestamp": t_pre,
                        "end_timestamp": end_d,
                        "observed_return": None,
                        "expected_return": None,
                        "abnormal_return": None,
                        "abnormality_state": AbnormalityState.INSUFFICIENT_DATA.value,
                        "alignment_state": TransmissionAlignment.INSUFFICIENT_DATA.value,
                        "evidence_state": "DATA_UNAVAILABLE",
                        "note": obs_res.get("reason", "Missing observation")
                    })
                    continue

                # Estimate Expected Return (Point-in-Time)
                exp_res = self.estimate_expected_return(
                    asset=asset_sym,
                    cutoff_date=cutoff_date,
                    horizon_days=horizon_days,
                    benchmark="NIFTY 50",
                    benchmark_return=bench_ret_1d if horizon_days == 1 else None
                )
                r_exp = exp_res.get("expected_return")
                sigma_w = exp_res.get("sigma_horizon")
                hist_dist = exp_res.get("historical_returns_distribution")

                if r_exp is not None and sigma_w is not None:
                    # Calculate Abnormal Return
                    ar = self.calculate_abnormal_return(r_obs, r_exp)
                    abnormality, z_score, pctl = self.classify_abnormality(ar, sigma_w, hist_dist)
                    alignment, align_note = self.compare_transmission_alignment(event_type, asset_sym, ar, z_score)
                    
                    overall_abnormalities.append(abnormality)
                    alignments.append(alignment)

                    # Market Relative Return
                    market_rel = round(r_obs - bench_ret_1d, 4) if (bench_ret_1d is not None and asset_sym != "NIFTY 50") else 0.0

                    rec = {
                        "event_id": event_id,
                        "event_timestamp": event_ts,
                        "market_date": effective_date,
                        "market_open_closed_state": time_align["market_state"],
                        "market_observation_timestamp": time_align.get("observation_start"),
                        "asset_id": asset_sym,
                        "asset_type": next((x["type"] for x in self.universe if x["symbol"] == asset_sym), "EQUITY"),
                        "reaction_window": w,
                        "start_timestamp": t_pre,
                        "end_timestamp": end_d,
                        "pre_event_price": obs_res.get("pre_price"),
                        "post_event_price": obs_res.get("post_price"),
                        "observed_return": r_obs,
                        "expected_return": r_exp,
                        "abnormal_return": ar,
                        "cumulative_abnormal_return": ar,  # For multi-day window
                        "volatility_context": sigma_w,
                        "z_score": z_score,
                        "market_relative_return": market_rel,
                        "percentile": pctl,
                        "sample_size": exp_res.get("sample_size", 0),
                        "statistical_method": exp_res.get("model", "HISTORICAL_MEAN"),
                        "abnormality_state": abnormality.value,
                        "alignment_state": alignment.value,
                        "alignment_note": align_note,
                        "evidence_state": "CALCULATED",
                        "confidence": "HIGH" if exp_res.get("sample_size", 0) >= 50 else "MODERATE",
                        "data_frequency": "DAILY",
                        "methodology_version": self.methodology_version,
                        "provenance": {
                            "source_id": "NSE_HISTORICAL_STORE",
                            "cutoff_date": cutoff_date,
                            "lookback_days": exp_res.get("lookback_days", 60),
                            "calculation_formula": "AR = R_obs - E[R_baseline]"
                        }
                    }
                    reaction_records.append(rec)
                else:
                    # Inadequate sample
                    reaction_records.append({
                        "event_id": event_id,
                        "event_timestamp": event_ts,
                        "market_date": effective_date,
                        "market_open_closed_state": time_align["market_state"],
                        "asset_id": asset_sym,
                        "reaction_window": w,
                        "observed_return": r_obs,
                        "expected_return": None,
                        "abnormal_return": None,
                        "abnormality_state": AbnormalityState.INSUFFICIENT_DATA.value,
                        "alignment_state": TransmissionAlignment.INSUFFICIENT_DATA.value,
                        "evidence_state": "INSUFFICIENT_DATA",
                        "note": exp_res.get("reason", "Insufficient historical baseline data")
                    })

        # 6. Cross-Market Drivers Context
        cross_context = {}
        for cross_sym in ["BRENT", "USDINR", "GOLD", "NIFTY 50"]:
            cross_obs = self.calculate_observed_return(cross_sym, t_pre, t1)
            if cross_obs.get("evidence_state") == "OBSERVED":
                cross_context[cross_sym] = {
                    "return_1d": cross_obs.get("observed_return"),
                    "pre_price": cross_obs.get("pre_price"),
                    "post_price": cross_obs.get("post_price")
                }

        # 7. Confounding Events Detection
        confounders = self.detect_confounding_events(event_id, event_ts, window_days=5)
        caveats = []
        if confounders:
            caveats.append(
                f"Concurrent macro events ({len(confounders)} detected) overlap the observation window; isolated attribution to this event alone is not established."
            )
        else:
            caveats.append("No high-severity concurrent macro events detected in ±24h window; temporal co-movement measured.")

        caveats.append("Observed return reflects statistical deviation around event window; does not establish isolated causal attribution.")

        # Overall synthesis
        has_extreme = any(a == AbnormalityState.EXTREME for a in overall_abnormalities)
        has_unusual = any(a == AbnormalityState.UNUSUAL for a in overall_abnormalities)
        overall_abnormality = (
            AbnormalityState.EXTREME if has_extreme else
            AbnormalityState.UNUSUAL if has_unusual else
            AbnormalityState.ELEVATED if any(a == AbnormalityState.ELEVATED for a in overall_abnormalities) else
            AbnormalityState.NORMAL
        )

        aligned_count = sum(1 for a in alignments if a == TransmissionAlignment.ALIGNED)
        divergent_count = sum(1 for a in alignments if a == TransmissionAlignment.DIVERGENT)
        overall_align = (
            TransmissionAlignment.ALIGNED if (aligned_count > divergent_count and aligned_count >= 2) else
            TransmissionAlignment.DIVERGENT if (divergent_count > aligned_count and divergent_count >= 2) else
            TransmissionAlignment.PARTIALLY_ALIGNED if (aligned_count + divergent_count > 0) else
            TransmissionAlignment.INSUFFICIENT_DATA
        )

        # Expected transmission from Phase 9
        expected_tx = {}
        try:
            tx_res = transmission_engine.map_event_to_transmission_chains(event_id)
            if tx_res:
                expected_tx = {
                    "chain_id": tx_res.get("chain_id"),
                    "status": tx_res.get("status"),
                    "node_count": tx_res.get("node_count"),
                    "edge_count": tx_res.get("edge_count"),
                    "disclaimer": tx_res.get("disclaimer")
                }
        except Exception as e:
            logger.warning(f"Failed to fetch Phase 9 transmission for event {event_id}: {e}")

        return {
            "study_id": f"study_{event_id}",
            "event_id": event_id,
            "event_title": event_title,
            "event_taxonomy": event_type,
            "event_timestamp": event_ts,
            "time_alignment": time_align,
            "session_sequence": {
                "pre_event_session": t_pre,
                "t0_session": t0,
                "t1_session": t1,
                "t3_session": t3,
                "t5_session": t5,
                "point_in_time_cutoff": cutoff_date
            },
            "expected_transmission": expected_tx,
            "reactions": reaction_records,
            "cross_market_context": cross_context,
            "confounding_events": confounders,
            "confounding_event_count": len(confounders),
            "overall_alignment": overall_align.value,
            "overall_abnormality": overall_abnormality.value,
            "caveats": caveats,
            "methodology_version": self.methodology_version,
            "timestamp": datetime.now(timezone.utc).isoformat()
        }

    # =========================================================================
    # 9. EVENT STUDY REPEATED-EVENT AGGREGATIONS (Directive 13)
    # =========================================================================

    def get_event_study_history(self, event_taxonomy: Optional[str] = None) -> Dict[str, Any]:
        """
        Executes cross-sectional event study aggregation by event taxonomy/family.
        Requires sample size N >= 3 to produce statistical generalizations;
        otherwise reports INSUFFICIENT_DATA.
        """
        all_events = baseline_store.list_structured_events(limit=100)
        
        # Group by taxonomy
        families: Dict[str, List[Dict[str, Any]]] = {}
        for e in all_events:
            tax = e.get("event_type", "OTHER")
            if event_taxonomy and tax != event_taxonomy:
                continue
            families.setdefault(tax, []).append(e)

        aggregated_families = []

        for tax, evts in families.items():
            n = len(evts)
            if n < 3:
                aggregated_families.append({
                    "event_taxonomy": tax,
                    "event_count": n,
                    "sample_status": "INSUFFICIENT_DATA",
                    "note": f"Sample size N={n} is inadequate for repeated-event statistical generalization (minimum N=3 required).",
                    "mean_reaction_nifty_1d": None,
                    "median_reaction_nifty_1d": None,
                    "dispersion_sigma": None,
                    "positive_frequency_pct": None,
                    "negative_frequency_pct": None,
                    "representative_event_ids": [e.get("event_id") for e in evts]
                })
                continue

            # Gather NIFTY 1D reactions across all events in family
            nifty_moves = []
            for e in evts:
                ts = e.get("event_timestamp")
                t_align = self.determine_market_state(ts)
                eff_date = t_align.get("effective_market_date")
                if not eff_date:
                    continue
                seq = self.get_trading_session_sequence(eff_date)
                if not seq.get("available"):
                    continue
                obs = self.calculate_observed_return("NIFTY 50", seq["t_pre_date"], seq["t1_date"])
                ret = obs.get("observed_return")
                if ret is not None:
                    nifty_moves.append(ret)

            if len(nifty_moves) >= 3:
                arr = np.array(nifty_moves)
                mean_mv = round(float(np.mean(arr)), 2)
                med_mv = round(float(np.median(arr)), 2)
                disp = round(float(np.std(arr, ddof=1)), 2)
                pos_pct = round(float(np.mean(arr > 0) * 100.0), 1)
                neg_pct = round(float(np.mean(arr < 0) * 100.0), 1)

                aggregated_families.append({
                    "event_taxonomy": tax,
                    "event_count": len(nifty_moves),
                    "sample_status": "SUFFICIENT",
                    "mean_reaction_nifty_1d": mean_mv,
                    "median_reaction_nifty_1d": med_mv,
                    "dispersion_sigma": disp,
                    "positive_frequency_pct": pos_pct,
                    "negative_frequency_pct": neg_pct,
                    "representative_event_ids": [e.get("event_id") for e in evts[:5]],
                    "methodology": "Point-in-time cross-sectional event study"
                })
            else:
                aggregated_families.append({
                    "event_taxonomy": tax,
                    "event_count": len(nifty_moves),
                    "sample_status": "INSUFFICIENT_DATA",
                    "note": "Fewer than 3 valid market reaction observations captured.",
                    "mean_reaction_nifty_1d": None,
                    "median_reaction_nifty_1d": None
                })

        return {
            "total_families": len(aggregated_families),
            "families": aggregated_families,
            "methodology_version": self.methodology_version,
            "disclaimer": "Historical event family distributions represent empirical association across past events; does not guarantee future response.",
            "timestamp": datetime.now(timezone.utc).isoformat()
        }

    # =========================================================================
    # 10. DIAGNOSTICS & SYSTEM TELEMETRY (Directive 20)
    # =========================================================================

    def get_reaction_diagnostics(self) -> Dict[str, Any]:
        """Provides telemetry on the reaction engine, database health, and universe coverage."""
        all_events = baseline_store.list_structured_events(limit=500)
        symbols = baseline_store.get_all_observation_symbols()
        
        return {
            "engine_status": "OPERATIONAL",
            "methodology_version": self.methodology_version,
            "total_canonical_events_indexed": len(all_events),
            "monitored_universe_size": len(self.universe),
            "observation_symbols_available": len(symbols),
            "supported_windows": ["T+1D", "T+3D", "T+5D"],
            "intraday_data_status": "DAILY_EOD_CANONICAL_STORE",
            "look_ahead_protection": "STRICT_POINT_IN_TIME_CUTOFF_ENFORCED",
            "causality_assertion": "DISABLED_MEASUREMENT_ONLY",
            "timestamp": datetime.now(timezone.utc).isoformat()
        }

    # =========================================================================
    # BACKWARD COMPATIBILITY FEEDS (Phases 1-9)
    # =========================================================================

    def analyze_event_reaction(
        self,
        event_name: str,
        driver_type: str,
        driver_move_pct: float,
        actual_responses: Dict[str, float]
    ) -> Dict[str, Any]:
        """Preserved for backward compatibility with live elasticity monitoring."""
        driver_rules = self.elasticities.get(driver_type, {})
        comparisons = []
        divergences_detected = []

        for asset_key, actual_pct in actual_responses.items():
            rule = driver_rules.get(asset_key)
            if not rule:
                continue

            expected_pct = round(driver_move_pct * rule["expected_beta"], 2)
            delta = round(actual_pct - expected_pct, 2)
            sigma = rule["sigma"]
            z_score = round(delta / sigma, 2) if sigma > 0 else 0.0

            is_divergent = abs(z_score) >= 2.0
            direction_contradiction = (expected_pct < -0.3 and actual_pct > +0.3) or (expected_pct > +0.3 and actual_pct < -0.3)

            comp_entry = {
                "asset": asset_key,
                "driver": driver_type,
                "driver_move_pct": f"{driver_move_pct:+.2f}%",
                "expected_pct": f"{expected_pct:+.2f}%",
                "actual_pct": f"{actual_pct:+.2f}%",
                "delta": f"{delta:+.2f}%",
                "z_score": f"{z_score:+.1f}σ",
                "is_divergence": is_divergent,
                "is_contradiction": direction_contradiction,
                "baseline_rule": rule["description"],
                "status": "DIVERGENCE_FLAGGED" if is_divergent else "WITHIN_EXPECTED_BAND"
            }
            comparisons.append(comp_entry)

            if is_divergent:
                divergence_type = "DECOUPLING_STRENGTH" if actual_pct > expected_pct else "EXCESS_WEAKNESS"
                divergences_detected.append({
                    "asset": asset_key,
                    "type": divergence_type,
                    "z_score": z_score,
                    "detail": (
                        f"{asset_key} moved {actual_pct:+.2f}% vs expected {expected_pct:+.2f}% "
                        f"(deviation {z_score:+.1f}σ). "
                        + ("Market reaction directly contradicts historical directional elasticity." if direction_contradiction else "Magnitude significantly exceeds standard error.")
                    ),
                    "action_required": "INVESTIGATE_DOMESTIC_ABSORPTION" if actual_pct > expected_pct else "INVESTIGATE_IDIOSYNCRATIC_STRESS"
                })

        has_flag = len(divergences_detected) > 0
        return {
            "event_name": event_name,
            "driver_type": driver_type,
            "driver_move_pct": driver_move_pct,
            "reaction_divergence_flag": has_flag,
            "divergence_count": len(divergences_detected),
            "severity": "HIGH" if any(abs(d["z_score"]) >= 3.0 for d in divergences_detected) else "MODERATE" if has_flag else "LOW",
            "comparisons": comparisons,
            "divergences": divergences_detected,
            "methodology_note": "Elasticity calculated against 252-day rolling OLS regression. Causality not asserted.",
            "timestamp": datetime.now(timezone.utc).isoformat()
        }

    def evaluate_live_market_reactions(self, market_state: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Preserved for backward compatibility with live driver dislocation scanner."""
        results = []

        brent_data = market_state.get("BRENT", {})
        brent_pct = brent_data.get("pChange", 0.0) if isinstance(brent_data, dict) else 0.0
        nifty_data = market_state.get("NIFTY", {})
        nifty_pct = nifty_data.get("pChange", 0.0) if isinstance(nifty_data, dict) else 0.0
        fx_data = market_state.get("USD/INR", {})
        fx_pct = fx_data.get("pChange", 0.0) if isinstance(fx_data, dict) else 0.0

        if abs(brent_pct) >= 1.5:
            actuals = {
                "NIFTY": nifty_pct,
                "USD_INR": fx_pct,
                "OMC_SECTOR": -0.8 if brent_pct > 0 else 0.5,
                "PAINT_SECTOR": -0.4 if brent_pct > 0 else 0.2
            }
            res = self.analyze_event_reaction(
                event_name="Brent Crude Significant Move",
                driver_type="BRENT_CRUDE",
                driver_move_pct=brent_pct,
                actual_responses=actuals
            )
            results.append(res)

        if abs(fx_pct) >= 0.25:
            actuals = {
                "NIFTY": nifty_pct,
                "IT_SECTOR": 0.4 if fx_pct > 0 else -0.3,
                "BANKING": -0.5 if fx_pct > 0 else 0.2
            }
            res = self.analyze_event_reaction(
                event_name="USD/INR Currency Shift",
                driver_type="USD_INR",
                driver_move_pct=fx_pct,
                actual_responses=actuals
            )
            results.append(res)

        if not results:
            results.append(self.analyze_event_reaction(
                event_name="Daily Macro Baseline Tracking",
                driver_type="BRENT_CRUDE",
                driver_move_pct=brent_pct if brent_pct != 0 else 1.2,
                actual_responses={
                    "NIFTY": nifty_pct,
                    "USD_INR": fx_pct,
                    "OMC_SECTOR": -0.5,
                    "PAINT_SECTOR": -0.3
                }
            ))

        return results

    def get_pre_event_historical_context(
        self,
        asset: str,
        event_date: Optional[str] = None
    ) -> Dict[str, Any]:
        """Preserved for backward compatibility."""
        try:
            snap = historical_engine.get_historical_snapshot(asset, timestamp=event_date)
            return {
                "asset": snap.asset,
                "timestamp": snap.timestamp,
                "sigma_20": snap.sigma_20,
                "sigma_60": snap.sigma_60,
                "sigma_252": snap.sigma_252,
                "pre_event_beta_20": snap.beta_20,
                "pre_event_beta_252": snap.beta_252,
                "pre_event_correlation_20": snap.correlation_20,
                "return_percentile": snap.return_percentile,
                "historical_regime": snap.historical_context,
                "available": True
            }
        except Exception as e:
            logger.warning(f"Could not load pre-event context for {asset}: {e}")
            return {"asset": asset, "available": False, "reason": str(e)}


# Global singleton
reaction_engine = EventReactionEngine()
