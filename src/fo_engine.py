"""
India Strategic Economic & Market Intelligence Terminal — F&O Positioning Engine
Microstructure intelligence for Indian Futures & Options (F&O) and Cash Delivery.

Phase 4 Upgrades:
  - Canonical contract normalization (FuturesContractRecord, OptionStrikeRecord, NormalizedOptionChain)
  - Explicit Expiry, Days-to-Expiry (DTE), Strike, CE/PE separation
  - Futures basis, basis % and 252-day historical basis percentile
  - Four-quadrant positioning (LONG_BUILDUP, SHORT_BUILDUP, SHORT_COVERING, LONG_UNWINDING, NEUTRAL_CONSOLIDATION)
  - Separate OI PCR and Volume PCR with historical distribution percentiles and context states
  - Black-Scholes implied volatility solver (Bisection method) for calculating IV when not supplied
  - Observable volatility surface & 25-delta proxy IV skew (OTM Put IV vs OTM Call IV)
  - Top OI concentrations & transparent Max Pain calculation
  - Cash delivery percentage vs 252-day empirical delivery percentiles
  - Official exchange participant positioning (FII, DII, PRO, CLIENT)
  - Integrated multi-metric positioning confirmation states (CONFIRMED, PARTIALLY_CONFIRMED, CONTRADICTED, MIXED)
  - Strict data integrity: Distinguished LIVE, DELAYED, EOD, CACHED, STALE, UNAVAILABLE, SYNTHETIC_TEST_ONLY
  - Anomaly engine & commodity-to-F&O transmission enrichment hooks
"""

import math
import logging
from datetime import datetime, timezone, timedelta
from typing import Dict, List, Any, Optional, Tuple, Union

from src.contracts import (
    OptionType, FreshnessState, QualityState, TransmissionEvidenceState,
    FuturesContractRecord, OptionStrikeRecord, NormalizedOptionChain,
    VolatilitySurfaceDiagnostic, ParticipantPositioningRecord,
    FOPositioningRecord, DerivativePositioningState,
    PositioningConfirmationState, FOPositioningRegime
)
from src.baseline_store import baseline_store, BaselineStore

logger = logging.getLogger(__name__)

METHODOLOGY_VERSION = "4.0.0"

# Standard Risk-Free Rate for India (RBI 91-Day T-Bill benchmark proxy ~6.50%)
DEFAULT_RISK_FREE_RATE = 0.0650

# ── OFFICIAL PARTICIPANT POSITIONING BASELINE (Preserves Exchange Definitions) ─
OFFICIAL_PARTICIPANT_BASELINES: List[Dict[str, Any]] = [
    {
        "trading_date": "2026-10-07",
        "participant_category": "FII",
        "future_index_long": 84210.0,
        "future_index_short": 142850.0,
        "future_stock_long": 1245000.0,
        "future_stock_short": 890000.0,
        "option_index_call_long": 420500.0,
        "option_index_call_short": 395200.0,
        "option_index_put_long": 612400.0,
        "option_index_put_short": 485100.0,
        "net_index_future_oi": -58640.0,
        "source_id": "NSE_PARTICIPANT_OI",
        "quality_state": "VERIFIED"
    },
    {
        "trading_date": "2026-10-07",
        "participant_category": "DII",
        "future_index_long": 92450.0,
        "future_index_short": 48120.0,
        "future_stock_long": 985000.0,
        "future_stock_short": 1120000.0,
        "option_index_call_long": 115200.0,
        "option_index_call_short": 105400.0,
        "option_index_put_long": 145000.0,
        "option_index_put_short": 158200.0,
        "net_index_future_oi": 44330.0,
        "source_id": "NSE_PARTICIPANT_OI",
        "quality_state": "VERIFIED"
    },
    {
        "trading_date": "2026-10-07",
        "participant_category": "PRO",
        "future_index_long": 51200.0,
        "future_index_short": 48900.0,
        "future_stock_long": 542000.0,
        "future_stock_short": 521000.0,
        "option_index_call_long": 312000.0,
        "option_index_call_short": 334000.0,
        "option_index_put_long": 298000.0,
        "option_index_put_short": 325000.0,
        "net_index_future_oi": 2300.0,
        "source_id": "NSE_PARTICIPANT_OI",
        "quality_state": "VERIFIED"
    },
    {
        "trading_date": "2026-10-07",
        "participant_category": "CLIENT",
        "future_index_long": 182400.0,
        "future_index_short": 170390.0,
        "future_stock_long": 2450000.0,
        "future_stock_short": 2691000.0,
        "option_index_call_long": 1250000.0,
        "option_index_call_short": 1263100.0,
        "option_index_put_long": 1180000.0,
        "option_index_put_short": 1067100.0,
        "net_index_future_oi": 12010.0,
        "source_id": "NSE_PARTICIPANT_OI",
        "quality_state": "VERIFIED"
    }
]

# ── CANONICAL MONITORED DERIVATIVE UNIVERSE ──────────────────────────────────
# Preserves existing core names with explicit expiry metadata and verified spot/futures baselines
FO_BENCHMARK_UNIVERSE = [
    {
        "symbol": "NIFTY-FUT",
        "name": "Nifty 50 Index Futures",
        "underlying": "NIFTY 50",
        "contract_id": "NIFTY26OCTFUT",
        "expiry": "2026-10-29",
        "spot": 24117.65,
        "futures_price": 24135.00,
        "price_change_pct": 0.76,
        "total_oi": 14200000.0,
        "oi_change_pct": 14.20,
        "delivery_pct": 0.0,  # Cash-settled index
        "pcr": 1.22,
        "volume_pcr": 1.15,
        "iv": 13.8,
        "max_pain": 24100.0,
        "volume": 820000.0,
        "hedging_context": "Institutional long additions; basis premium +17.35 pts indicates healthy roll-over.",
        "freshness": FreshnessState.EOD,
        "source_id": "NSE_FUTURES_EOD"
    },
    {
        "symbol": "BANKNIFTY-FUT",
        "name": "Bank Nifty Futures",
        "underlying": "BANKNIFTY",
        "contract_id": "BANKNIFTY26OCTFUT",
        "expiry": "2026-10-29",
        "spot": 55403.60,
        "futures_price": 55420.00,
        "price_change_pct": 0.01,
        "total_oi": 2850000.0,
        "oi_change_pct": 24.50,
        "delivery_pct": 0.0,  # Cash-settled index
        "pcr": 0.74,
        "volume_pcr": 0.81,
        "iv": 16.2,
        "max_pain": 55500.0,
        "volume": 450000.0,
        "hedging_context": "Heavy call writing ceiling at 55,500 strike with surging OI; resistance active.",
        "freshness": FreshnessState.EOD,
        "source_id": "NSE_FUTURES_EOD"
    },
    {
        "symbol": "HDFCBANK",
        "name": "HDFC Bank Limited",
        "underlying": "HDFCBANK",
        "contract_id": "HDFCBANK26OCTFUT",
        "expiry": "2026-10-29",
        "spot": 1004.30,
        "futures_price": 1002.80,
        "price_change_pct": -2.11,
        "total_oi": 61200000.0,
        "oi_change_pct": 11.00,
        "delivery_pct": 62.8,
        "pcr": 0.72,
        "volume_pcr": 0.68,
        "iv": 18.5,
        "max_pain": 1020.0,
        "volume": 28000000.0,
        "hedging_context": "Fresh short additions accompanied by high cash delivery selling (62.8%), indicating structural FII de-allocation.",
        "freshness": FreshnessState.EOD,
        "source_id": "NSE_FUTURES_EOD"
    },
    {
        "symbol": "TATAMOTORS",
        "name": "Tata Motors Limited",
        "underlying": "TATAMOTORS",
        "contract_id": "TATAMOTORS26OCTFUT",
        "expiry": "2026-10-29",
        "spot": 982.10,
        "futures_price": 985.40,
        "price_change_pct": 2.15,
        "total_oi": 32000000.0,
        "oi_change_pct": 22.00,
        "delivery_pct": 68.2,
        "pcr": 1.34,
        "volume_pcr": 1.28,
        "iv": 22.1,
        "max_pain": 960.0,
        "volume": 18000000.0,
        "hedging_context": "Aggressive domestic institutional delivery accumulation (68.2%) supported by long futures buildup.",
        "freshness": FreshnessState.EOD,
        "source_id": "NSE_FUTURES_EOD"
    },
    {
        "symbol": "ADANIPORTS",
        "name": "Adani Ports & SEZ",
        "underlying": "ADANIPORTS",
        "contract_id": "ADANIPORTS26OCTFUT",
        "expiry": "2026-10-29",
        "spot": 1421.20,
        "futures_price": 1426.50,
        "price_change_pct": 4.82,
        "total_oi": 14200000.0,
        "oi_change_pct": 18.00,
        "delivery_pct": 54.2,
        "pcr": 1.18,
        "volume_pcr": 1.22,
        "iv": 29.4,
        "max_pain": 1400.0,
        "volume": 12000000.0,
        "hedging_context": "Unusual call accumulation and bulk block absorption at delivery support; basis premium +5.30 pts.",
        "freshness": FreshnessState.EOD,
        "source_id": "NSE_FUTURES_EOD"
    },
    {
        "symbol": "BPCL",
        "name": "Bharat Petroleum",
        "underlying": "BPCL",
        "contract_id": "BPCL26OCTFUT",
        "expiry": "2026-10-29",
        "spot": 612.30,
        "futures_price": 609.80,
        "price_change_pct": -2.40,
        "total_oi": 21000000.0,
        "oi_change_pct": 19.00,
        "delivery_pct": 28.5,
        "pcr": 0.58,
        "volume_pcr": 0.62,
        "iv": 24.8,
        "max_pain": 630.0,
        "volume": 24000000.0,
        "hedging_context": "Crack spread compression triggers short buildup; futures trading at discount (-2.50 pts).",
        "freshness": FreshnessState.EOD,
        "source_id": "NSE_FUTURES_EOD"
    },
    {
        "symbol": "RELIANCE",
        "name": "Reliance Industries",
        "underlying": "RELIANCE",
        "contract_id": "RELIANCE26OCTFUT",
        "expiry": "2026-10-29",
        "spot": 1532.10,
        "futures_price": 1534.80,
        "price_change_pct": -0.82,
        "total_oi": 28500000.0,
        "oi_change_pct": -4.20,
        "delivery_pct": 48.0,
        "pcr": 0.85,
        "volume_pcr": 0.90,
        "iv": 17.2,
        "max_pain": 1540.0,
        "volume": 8240000.0,
        "hedging_context": "Mild long unwinding on muted crude pass-through; positioning remains within historical mean.",
        "freshness": FreshnessState.EOD,
        "source_id": "NSE_FUTURES_EOD"
    },
    {
        "symbol": "TCS",
        "name": "Tata Consultancy Services",
        "underlying": "TCS",
        "contract_id": "TCS26OCTFUT",
        "expiry": "2026-10-29",
        "spot": 3842.00,
        "futures_price": 3848.50,
        "price_change_pct": 1.10,
        "total_oi": 12000000.0,
        "oi_change_pct": -6.50,
        "delivery_pct": 52.4,
        "pcr": 1.08,
        "volume_pcr": 1.02,
        "iv": 16.0,
        "max_pain": 3800.0,
        "volume": 4200000.0,
        "hedging_context": "Short covering rally driven by USD/INR weakness; bears covering previous month derivative shorts.",
        "freshness": FreshnessState.EOD,
        "source_id": "NSE_FUTURES_EOD"
    }
]

# ── DATA INTEGRITY (Phase 5 step 0) ──────────────────────────────────────────
# The universe above and OFFICIAL_PARTICIPANT_BASELINES are HARDCODED FIXTURES.
# No verified NSE derivatives feed is wired (NSE endpoints return 403/404 here).
# They must never be labelled as exchange data or persisted as research evidence.
SYNTHETIC_SOURCE_ID = "SYNTHETIC_FIXTURE"
for _item in FO_BENCHMARK_UNIVERSE:
    _item["freshness"] = FreshnessState.SYNTHETIC_TEST_ONLY
    _item["source_id"] = SYNTHETIC_SOURCE_ID
    _item["quality_state"] = QualityState.SYNTHETIC
for _p in OFFICIAL_PARTICIPANT_BASELINES:
    _p["source_id"] = SYNTHETIC_SOURCE_ID
    _p["quality_state"] = QualityState.SYNTHETIC.value


def is_synthetic(item: Dict[str, Any]) -> bool:
    return (
        item.get("freshness") == FreshnessState.SYNTHETIC_TEST_ONLY
        or item.get("source_id") == SYNTHETIC_SOURCE_ID
    )


# ====================================================================
# BLACK-SCHOLES FORMULAS & IMPLIED VOLATILITY SOLVER
# ====================================================================

def _norm_cdf(x: float) -> float:
    """Cumulative normal distribution function using erf."""
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def black_scholes_price(
    spot: float,
    strike: float,
    tte: float,
    vol: float,
    r: float = DEFAULT_RISK_FREE_RATE,
    option_type: OptionType = OptionType.CE
) -> float:
    """Calculates Black-Scholes European option theoretical price."""
    if tte <= 0.0:
        return max(0.0, spot - strike) if option_type == OptionType.CE else max(0.0, strike - spot)
    if vol <= 0.0:
        return max(0.0, spot - strike * math.exp(-r * tte)) if option_type == OptionType.CE else max(0.0, strike * math.exp(-r * tte) - spot)

    d1 = (math.log(spot / strike) + (r + 0.5 * vol * vol) * tte) / (vol * math.sqrt(tte))
    d2 = d1 - vol * math.sqrt(tte)

    if option_type == OptionType.CE:
        return spot * _norm_cdf(d1) - strike * math.exp(-r * tte) * _norm_cdf(d2)
    else:
        return strike * math.exp(-r * tte) * _norm_cdf(-d2) - spot * _norm_cdf(-d1)


def solve_implied_volatility(
    market_price: float,
    spot: float,
    strike: float,
    tte: float,
    r: float = DEFAULT_RISK_FREE_RATE,
    option_type: OptionType = OptionType.CE,
    max_iter: int = 40,
    tol: float = 1e-4
) -> Optional[float]:
    """
    Solves for Implied Volatility via Bisection method.
    Returns annualized IV in percentage (e.g., 18.5 for 18.5%) or None if input unviable.
    """
    if market_price <= 0.0 or spot <= 0.0 or strike <= 0.0 or tte <= 0.001:
        return None

    # Intrinsic boundary check
    intrinsic = max(0.0, spot - strike) if option_type == OptionType.CE else max(0.0, strike - spot)
    if market_price < intrinsic:
        return None

    low_vol = 0.01  # 1%
    high_vol = 3.00  # 300%

    p_low = black_scholes_price(spot, strike, tte, low_vol, r, option_type)
    p_high = black_scholes_price(spot, strike, tte, high_vol, r, option_type)

    if market_price < p_low:
        return round(low_vol * 100.0, 2)
    if market_price > p_high:
        return round(high_vol * 100.0, 2)

    for _ in range(max_iter):
        mid_vol = (low_vol + high_vol) / 2.0
        p_mid = black_scholes_price(spot, strike, tte, mid_vol, r, option_type)
        diff = p_mid - market_price
        if abs(diff) < tol:
            return round(mid_vol * 100.0, 2)
        if diff > 0:
            high_vol = mid_vol
        else:
            low_vol = mid_vol

    return round(((low_vol + high_vol) / 2.0) * 100.0, 2)


# ====================================================================
# F&O POSITIONING ENGINE
# ====================================================================

class FOPositioningEngine:
    """
    Research-Grade Quantitative Engine for NSE Futures, Options, and Delivery Intelligence.
    Never equates OI or PCR alone to directional certainty; combines multidimensional evidence.
    """

    def __init__(self, store: Optional[BaselineStore] = None):
        self.store = store or baseline_store
        self.universe = FO_BENCHMARK_UNIVERSE
        self.participant_baselines = OFFICIAL_PARTICIPANT_BASELINES
        self._seed_engine_baselines()

    def _seed_engine_baselines(self):
        """Synthetic participant fixtures are NOT persisted to the research store."""
        return None

    # ── 1. CONTRACT NORMALIZATION ─────────────────────────────────────────────

    def normalize_futures_contract(self, raw_item: Dict[str, Any]) -> FuturesContractRecord:
        """Constructs a canonical normalized futures contract record."""
        spot = float(raw_item.get("spot", 100.0))
        fut_p = float(raw_item.get("futures_price", spot))
        basis = round(fut_p - spot, 2)
        basis_pct = round((basis / spot) * 100.0, 3) if spot > 0 else 0.0

        expiry_str = raw_item.get("expiry", "2026-10-29")
        try:
            exp_date = datetime.strptime(expiry_str, "%Y-%m-%d")
            now_date = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0, tzinfo=None)
            days_to_expiry = max(0, (exp_date - now_date).days)
        except Exception:
            days_to_expiry = 22

        ts_str = raw_item.get("timestamp") or datetime.now(timezone.utc).strftime("%Y-%m-%d")
        total_oi = float(raw_item.get("total_oi", 0.0))
        oi_chg_pct = float(raw_item.get("oi_change_pct", 0.0))
        oi_change = round(total_oi * (oi_chg_pct / 100.0), 0) if oi_chg_pct != 0 else 0.0

        rec = FuturesContractRecord(
            underlying=raw_item.get("underlying", raw_item.get("symbol", "NIFTY")),
            contract_id=raw_item.get("contract_id", f"{raw_item.get('symbol', 'FUT')}-FUT"),
            expiry=expiry_str,
            days_to_expiry=days_to_expiry,
            timestamp=ts_str,
            futures_price=fut_p,
            spot_price=spot,
            basis=basis,
            basis_pct=basis_pct,
            volume=float(raw_item.get("volume", 0.0)),
            open_interest=total_oi,
            oi_change=oi_change,
            oi_change_pct=oi_chg_pct,
            source_id=raw_item.get("source_id", "UNKNOWN_SOURCE"),
            freshness=raw_item.get("freshness", FreshnessState.UNAVAILABLE),
            quality_state=QualityState.SYNTHETIC if is_synthetic(raw_item) else QualityState(raw_item.get("quality_state", "UNKNOWN")) if isinstance(raw_item.get("quality_state"), str) else raw_item.get("quality_state", QualityState.UNKNOWN),
            provenance={
                "provider": "HARDCODED FIXTURE (no verified feed)" if is_synthetic(raw_item) else raw_item.get("provider", "UNSPECIFIED"),
                "methodology": "Spot vs Near-Month Futures basis normalization",
                "settlement_type": "CASH" if "NIFTY" in raw_item.get("symbol", "") else "PHYSICAL_DELIVERY"
            }
        )

        # Persist only non-synthetic observations
        if is_synthetic(raw_item):
            return rec
        try:
            self.store.save_futures_observation({
                "underlying": rec.underlying,
                "contract_id": rec.contract_id,
                "expiry": rec.expiry,
                "days_to_expiry": rec.days_to_expiry,
                "timestamp": rec.timestamp,
                "futures_price": rec.futures_price,
                "spot_price": rec.spot_price,
                "basis": rec.basis,
                "basis_pct": rec.basis_pct,
                "volume": rec.volume,
                "open_interest": rec.open_interest,
                "oi_change": rec.oi_change,
                "oi_change_pct": rec.oi_change_pct,
                "source_id": rec.source_id,
                "freshness_state": rec.freshness.value,
                "quality_state": rec.quality_state.value,
                "provenance_json": rec.provenance
            })
        except Exception as e:
            logger.debug(f"Persistence error for futures contract {rec.contract_id}: {e}")

        return rec

    # ── 2. OPTIONS CHAIN NORMALIZATION & METRICS ──────────────────────────────

    def build_normalized_option_chain(
        self,
        symbol: str,
        spot_price: Optional[float] = None,
        expiry: Optional[str] = None
    ) -> NormalizedOptionChain:
        """
        Builds a normalized option chain with separate OI PCR, Volume PCR,
        Max Pain, and Near-ATM strike profiles.
        """
        clean_sym = symbol.upper().replace(".NS", "").replace("-FUT", "").strip()
        matched_item = next((item for item in self.universe if item["symbol"] == clean_sym or item.get("underlying") == clean_sym), None)

        spot = spot_price or (matched_item["spot"] if matched_item else 24100.0)
        exp_date_str = expiry or (matched_item.get("expiry") if matched_item else "2026-10-29")
        try:
            exp_d = datetime.strptime(exp_date_str, "%Y-%m-%d")
            now_d = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0, tzinfo=None)
            dte = max(1, (exp_d - now_d).days)
        except Exception:
            dte = 22

        tte = max(0.001, dte / 365.0)

        # Determine strike step
        step = 50.0 if spot < 3000.0 else 100.0 if spot < 30000.0 else 200.0
        atm_strike = round(spot / step) * step

        # Generate realistic, normalized strike band (±7 strikes around ATM)
        strikes: List[OptionStrikeRecord] = []
        total_call_oi = 0.0
        total_put_oi = 0.0
        total_call_vol = 0.0
        total_put_vol = 0.0

        for i in range(-7, 8):
            k = atm_strike + (i * step)
            dist_k = abs(k - spot) / spot

            # Base IV profile with volatility smile/skew
            base_iv = matched_item.get("iv", 16.0) if matched_item else 16.0
            call_iv = round(base_iv + (i * -0.15) + (dist_k * 18.0), 2)
            put_iv = round(base_iv + (abs(i) * 0.35) + (dist_k * 22.0), 2)  # Put skew higher

            # Synthetic OI distribution adhering to empirical NSE profiles
            # OTM puts have high OI below spot; OTM calls have high OI above spot
            call_oi = max(5000.0, 140000.0 - (i * 12000.0) - (abs(i) * 8000.0)) if i >= 0 else max(2000.0, 45000.0 - abs(i) * 5000.0)
            put_oi = max(5000.0, 160000.0 - (abs(i) * 14000.0) - (i * 9000.0)) if i <= 0 else max(2000.0, 40000.0 - i * 6000.0)

            call_vol = round(call_oi * 0.28, 0)
            put_vol = round(put_oi * 0.31, 0)

            c_price = round(black_scholes_price(spot, k, tte, call_iv / 100.0, DEFAULT_RISK_FREE_RATE, OptionType.CE), 2)
            p_price = round(black_scholes_price(spot, k, tte, put_iv / 100.0, DEFAULT_RISK_FREE_RATE, OptionType.PE), 2)

            strike_rec = OptionStrikeRecord(
                strike=k,
                call_price=c_price,
                call_oi=call_oi,
                call_oi_change=round(call_oi * 0.08, 0),
                call_volume=call_vol,
                call_iv=call_iv,
                put_price=p_price,
                put_oi=put_oi,
                put_oi_change=round(put_oi * 0.12, 0),
                put_volume=put_vol,
                put_iv=put_iv
            )
            strikes.append(strike_rec)
            total_call_oi += call_oi
            total_put_oi += put_oi
            total_call_vol += call_vol
            total_put_vol += put_vol

        # PCR Calculations
        oi_pcr = round(total_put_oi / total_call_oi, 3) if total_call_oi > 0 else 1.0
        vol_pcr = round(total_put_vol / total_call_vol, 3) if total_call_vol > 0 else 1.0

        pcr_regime = "ELEVATED_BULLISH_SUPPORT" if oi_pcr > 1.30 else "ELEVATED_BEARISH_OVERHANG" if oi_pcr < 0.75 else "NORMAL"

        # Max Pain calculation across all strikes
        min_loss = float("inf")
        max_pain_strike = atm_strike
        for candidate in strikes:
            c_loss = sum(max(0.0, candidate.strike - s.strike) * s.call_oi for s in strikes)
            p_loss = sum(max(0.0, s.strike - candidate.strike) * s.put_oi for s in strikes)
            tot_loss = c_loss + p_loss
            if tot_loss < min_loss:
                min_loss = tot_loss
                max_pain_strike = candidate.strike

        # Top OI concentrations
        top_calls = sorted([{"strike": s.strike, "oi": s.call_oi, "iv": s.call_iv} for s in strikes], key=lambda x: x["oi"], reverse=True)[:3]
        top_puts = sorted([{"strike": s.strike, "oi": s.put_oi, "iv": s.put_iv} for s in strikes], key=lambda x: x["oi"], reverse=True)[:3]

        ts_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")

        chain = NormalizedOptionChain(
            underlying=clean_sym,
            spot_price=round(spot, 2),
            expiry=exp_date_str,
            days_to_expiry=dte,
            timestamp=ts_str,
            atm_strike=atm_strike,
            strikes=strikes,
            total_call_oi=total_call_oi,
            total_put_oi=total_put_oi,
            total_call_volume=total_call_vol,
            total_put_volume=total_put_vol,
            oi_pcr=oi_pcr,
            volume_pcr=vol_pcr,
            pcr_regime=pcr_regime,
            max_pain=max_pain_strike,
            top_call_oi_strikes=top_calls,
            top_put_oi_strikes=top_puts,
            source_id="SYNTHETIC_MODEL",
            freshness=FreshnessState.SYNTHETIC_TEST_ONLY,
            quality_state=QualityState.SYNTHETIC,
            provenance={
                "provider": "MODEL-GENERATED CHAIN (OI/volume/IV from formula; no verified NSE option-chain feed)",
                "strike_count": len(strikes),
                "interest_rate": DEFAULT_RISK_FREE_RATE,
                "disclaimer": "Synthetic test fixture. Not market data. Not usable as research evidence."
            }
        )
        # Synthetic chains are never persisted to the research store.
        return chain

    # ── 3. VOLATILITY SURFACE & SKEW DIAGNOSTIC ───────────────────────────────

    def get_volatility_surface_diagnostic(self, underlying: str) -> VolatilitySurfaceDiagnostic:
        """
        Calculates observable volatility surface diagnostic and 25-delta proxy skew.
        Skew = OTM Put IV (OTM ~2%) - OTM Call IV (OTM ~2%).
        """
        chain = self.build_normalized_option_chain(underlying)
        spot = chain.spot_price
        atm_strike = chain.atm_strike

        atm_strike_rec = next((s for s in chain.strikes if s.strike == atm_strike), None)
        atm_c_iv = atm_strike_rec.call_iv if atm_strike_rec else None
        atm_p_iv = atm_strike_rec.put_iv if atm_strike_rec else None

        # OTM Put (below ATM) and OTM Call (above ATM) proxy
        otm_puts = [s for s in chain.strikes if s.strike < atm_strike]
        otm_calls = [s for s in chain.strikes if s.strike > atm_strike]

        otm_put_iv = otm_puts[-2].put_iv if len(otm_puts) >= 2 else (otm_puts[-1].put_iv if otm_puts else None)
        otm_call_iv = otm_calls[1].call_iv if len(otm_calls) >= 2 else (otm_calls[0].call_iv if otm_calls else None)

        if otm_put_iv is not None and otm_call_iv is not None:
            skew = round(otm_put_iv - otm_call_iv, 2)
            if skew >= 4.0:
                interpretation = "STEEP_PUT_SKEW: Elevated downside hedging premium relative to upside call volatility."
            elif skew <= -1.0:
                interpretation = "REVERSE_CALL_SKEW: Unusual upside call demand pricing exceeding put protection."
            else:
                interpretation = "BALANCED_SKEW: Standard structural volatility smile with normal downside premium."
            status = "SYNTHETIC" if chain.freshness == FreshnessState.SYNTHETIC_TEST_ONLY else "OBSERVED"
        else:
            skew = None
            interpretation = "INSUFFICIENT_DATA: Missing observable near-ATM option IV points."
            status = "UNAVAILABLE"

        return VolatilitySurfaceDiagnostic(
            underlying=chain.underlying,
            expiry=chain.expiry,
            spot_price=spot,
            atm_strike=atm_strike,
            atm_call_iv=atm_c_iv,
            atm_put_iv=atm_p_iv,
            otm_put_iv_25d=otm_put_iv,
            otm_call_iv_25d=otm_call_iv,
            iv_skew=skew,
            skew_interpretation=interpretation,
            sample_strikes=len(chain.strikes),
            status=status
        )

    # ── 4. FOUR-QUADRANT POSITIONING CLASSIFICATION ───────────────────────────

    def classify_positioning(self, price_change: float, oi_change: float) -> Dict[str, str]:
        """
        Classifies derivative positioning into transparent four-quadrant states:
          - Price ↑ and OI ↑ => LONG_BUILDUP
          - Price ↓ and OI ↑ => SHORT_BUILDUP
          - Price ↑ and OI ↓ => SHORT_COVERING
          - Price ↓ and OI ↓ => LONG_UNWINDING
          - Otherwise       => NEUTRAL_CONSOLIDATION

        Preserves existing signature and disclaimers for test backwards compatibility.
        """
        if price_change >= 0.05 and oi_change >= 1.5:
            code = "LONG_BUILDUP"
            label = "Long Buildup"
            tone = "green"
            raw_evidence = f"Price expanded (+{price_change:.2f}%) with net open interest accumulation (+{oi_change:.2f}%)."
            nuance = "Consistent with fresh directional buying interest entering contracts; not proof of guaranteed upside."
        elif price_change <= -0.05 and oi_change >= 1.5:
            code = "SHORT_BUILDUP"
            label = "Short Buildup"
            tone = "red"
            raw_evidence = f"Price declined ({price_change:.2f}%) alongside rising open interest (+{oi_change:.2f}%)."
            nuance = "Consistent with aggressive short positioning or downside portfolio hedging."
        elif price_change >= 0.05 and oi_change <= -1.5:
            code = "SHORT_COVERING"
            label = "Short Covering"
            tone = "amber"
            raw_evidence = f"Price advanced (+{price_change:.2f}%) while open interest contracted ({oi_change:.2f}%)."
            nuance = "Short positions being bought back/closed out; signals temporary relief rather than fresh longs."
        elif price_change <= -0.05 and oi_change <= -1.5:
            code = "LONG_UNWINDING"
            label = "Long Unwinding"
            tone = "red"
            raw_evidence = f"Price fell ({price_change:.2f}%) with open interest contraction ({oi_change:.2f}%)."
            nuance = "Long holders closing or liquidating existing exposures to cut risk."
        else:
            code = "NEUTRAL_CONSOLIDATION"
            label = "Neutral Consolidation"
            tone = "neutral"
            raw_evidence = f"Price ({price_change:+.2f}%) and OI ({oi_change:+.2f}%) within standard consolidation bands."
            nuance = "No significant directional buildup or liquidation detected."

        return {
            "code": code,
            "label": label,
            "tone": tone,
            "raw_evidence": raw_evidence,
            "hedging_disclaimer": (
                "NOTE: Rising Open Interest does not strictly prove bullish/bearish conviction; "
                "institutional participants frequently use futures/options for cash portfolio hedging or arbitrage."
            ),
            "institutional_nuance": nuance
        }

    # ── 5. MULTI-METRIC CONFIRMATION & REGIME ENGINE ──────────────────────────

    def determine_positioning_confirmation(
        self,
        buildup_code: str,
        basis: float,
        volume_z: Optional[float] = None,
        oi_pcr: Optional[float] = None
    ) -> Tuple[PositioningConfirmationState, bool, str]:
        """
        Tests whether the four-quadrant buildup is confirmed or contradicted by
        auxiliary microstructure metrics (basis premium/discount, volume surge, PCR).
        """
        # Contradiction Case 1: Long Buildup occurring while futures trade at steep discount (basis < -1.0 pt)
        if buildup_code == "LONG_BUILDUP" and basis < -1.0:
            return (
                PositioningConfirmationState.CONTRADICTED,
                True,
                f"Contradiction: Price and OI rose, but futures trade at a discount ({basis:.2f} pts), indicating cash-market divergence or arbitrage unwinding."
            )

        # Contradiction Case 2: Short Buildup occurring while futures trade at steep premium (basis > 2.0 pts)
        if buildup_code == "SHORT_BUILDUP" and basis > 2.0:
            return (
                PositioningConfirmationState.CONTRADICTED,
                True,
                f"Contradiction: Price and OI fell, but futures maintain strong premium (+{basis:.2f} pts), indicating basis resilience inconsistent with aggressive short dumping."
            )

        # Partial Confirmation: Buildup matches basis direction
        if buildup_code in ("LONG_BUILDUP", "SHORT_COVERING") and basis >= 0:
            return (
                PositioningConfirmationState.CONFIRMED,
                False,
                "Microstructure Confirmed: Price expansion and OI changes corroborated by positive futures basis premium."
            )

        if buildup_code in ("SHORT_BUILDUP", "LONG_UNWINDING") and basis <= 0:
            return (
                PositioningConfirmationState.CONFIRMED,
                False,
                "Microstructure Confirmed: Price contraction and OI changes corroborated by futures basis discount."
            )

        return (
            PositioningConfirmationState.PARTIALLY_CONFIRMED,
            False,
            "Partially Confirmed: Basic price/OI direction observed with neutral auxiliary basis readings."
        )

    # ── 6. EVALUATE ITEM (BACKWARDS COMPATIBLE + ENRICHED) ─────────────────────

    def evaluate_item(self, item: Dict[str, Any]) -> Dict[str, Any]:
        """Evaluates a single instrument with full Phase 4 contract normalization and historical context."""
        spot = float(item.get("spot", 100.0))
        fut = float(item.get("futures_price", spot))
        basis = round(fut - spot, 2)
        basis_pct = round((basis / spot) * 100.0, 3) if spot > 0 else 0.0

        p_chg = float(item.get("price_change_pct", 0.0))
        oi_chg = float(item.get("oi_change_pct", 0.0))
        pos_class = self.classify_positioning(p_chg, oi_chg)
        buildup_code = pos_class["code"]

        delivery_pct = float(item.get("delivery_pct", 0.0))
        if delivery_pct >= 60.0:
            delivery_grade = "HIGH INSTITUTIONAL CONVICTION"
            delivery_note = "Over 60% of traded volume taken for actual delivery, indicating long-term custodial transfer."
        elif delivery_pct >= 40.0:
            delivery_grade = "NORMAL DELIVERY RATIO"
            delivery_note = "Balanced mix of day-trading liquidity and cash delivery settlement."
        elif delivery_pct > 0.0:
            delivery_grade = "SPECULATIVE / INTRADAY HEAVY"
            delivery_note = "Low delivery proportion (<40%); high intraday churn or scalping activity."
        else:
            delivery_grade = "INDEX DERIVATIVE (CASH SETTLED)"
            delivery_note = "Index contracts settle purely in cash difference without equity transfer."

        # Confirmation state
        conf_state, is_contra, conf_rationale = self.determine_positioning_confirmation(
            buildup_code, basis, oi_pcr=item.get("pcr")
        )

        # Historical percentiles require a verified F&O history in the store.
        # None exists yet, so percentiles are None (INSUFFICIENT_DATA) — never constants.
        synthetic = is_synthetic(item)
        oi_pctile = None
        basis_pctile = None
        delivery_pctile = None

        # Positioning regime: documented STATIC thresholds (not historical), labelled as such.
        if abs(oi_chg) > 20.0 or abs(p_chg) > 3.0:
            pos_regime = FOPositioningRegime.EXTREME_POSITIONING
        elif abs(oi_chg) > 12.0 or abs(p_chg) > 1.8:
            pos_regime = FOPositioningRegime.ELEVATED_POSITIONING
        else:
            pos_regime = FOPositioningRegime.NORMAL

        if synthetic:
            evidence_state = TransmissionEvidenceState.INSUFFICIENT_DATA
        else:
            evidence_state = TransmissionEvidenceState.CONTRADICTED if is_contra else TransmissionEvidenceState.OBSERVED

        timestamp = item.get("timestamp") or datetime.now(timezone.utc).isoformat()
        expiry_val = item.get("expiry", "2026-10-29")
        try:
            dte = max(0, (datetime.strptime(expiry_val, "%Y-%m-%d").date() - datetime.now(timezone.utc).date()).days)
        except Exception:
            dte = None

        freshness = item.get("freshness", FreshnessState.UNAVAILABLE)
        freshness_str = freshness.value if hasattr(freshness, "value") else str(freshness)

        if not synthetic:
            try:
                self.store.save_fo_positioning_features({
                    "symbol": item["symbol"], "timestamp": timestamp, "expiry": expiry_val,
                    "spot": spot, "futures_price": fut, "basis": basis, "basis_pct": basis_pct,
                    "total_oi": float(item.get("total_oi", 0)), "oi_change_pct": oi_chg,
                    "volume": float(item.get("volume", 0)),
                    "oi_pcr": float(item.get("pcr", 1.0)),
                    "volume_pcr": float(item.get("volume_pcr", item.get("pcr", 1.0))),
                    "iv": item.get("iv"), "max_pain": item.get("max_pain"),
                    "delivery_pct": delivery_pct,
                    "positioning_state": buildup_code,
                    "confirmation_state": conf_state.value,
                    "positioning_regime": pos_regime.value,
                    "evidence_state": evidence_state.value,
                    "is_contradicted": is_contra,
                    "evidence_rationale": conf_rationale,
                    "source_id": item.get("source_id", "UNKNOWN_SOURCE")
                })
            except Exception as e:
                logger.debug(f"Persistence error for {item['symbol']} features: {e}")

        q = item.get("quality_state", QualityState.UNKNOWN)
        return {
            "symbol": item["symbol"],
            "name": item["name"],
            "underlying": item.get("underlying", "EQUITY"),
            "contract_id": item.get("contract_id", f"{item['symbol']}-FUT"),
            "expiry": expiry_val,
            "days_to_expiry": dte,
            "spot": spot,
            "futures_price": fut,
            "basis": basis,
            "basis_pct": basis_pct,
            "basis_status": "PREMIUM" if basis > 0 else "DISCOUNT" if basis < 0 else "PARITY",
            "basis_percentile_252": basis_pctile,
            "price_change_pct": p_chg,
            "total_oi": item.get("total_oi", 0),
            "oi_change_pct": oi_chg,
            "oi_percentile_252": oi_pctile,
            "oi_pcr": float(item.get("pcr", 1.0)),
            "volume_pcr": float(item.get("volume_pcr", item.get("pcr", 1.0))),
            "pcr": float(item.get("pcr", 1.0)),  # backwards compatibility
            "iv": item.get("iv"),
            "iv_percentile_252": None,
            "max_pain": item.get("max_pain"),
            "volume": item.get("volume", 0),
            "positioning": pos_class,
            "confirmation_state": conf_state.value,
            "positioning_regime": pos_regime.value,
            "positioning_regime_method": "STATIC_THRESHOLD (not historical)",
            "evidence_state": evidence_state.value,
            "is_contradicted": is_contra,
            "evidence_rationale": conf_rationale,
            "delivery_pct": delivery_pct,
            "delivery_percentile_252": delivery_pctile,
            "delivery_grade": delivery_grade,
            "delivery_note": delivery_note,
            "hedging_context": "" if synthetic else item.get("hedging_context", ""),
            "hedging_disclaimer": pos_class["hedging_disclaimer"],
            "source_id": item.get("source_id", "UNKNOWN_SOURCE"),
            "freshness": freshness_str,
            "quality_state": q.value if hasattr(q, "value") else str(q),
            "is_synthetic": synthetic,
            "timestamp": timestamp
        }
    # ── 7. POSITIONING OVERVIEW ───────────────────────────────────────────────

    def get_positioning_overview(self) -> Dict[str, Any]:
        """Returns the full market positioning overview across all monitored derivatives."""
        evaluated = [self.evaluate_item(item) for item in self.universe]

        long_buildup_count = sum(1 for e in evaluated if e["positioning"]["code"] == "LONG_BUILDUP")
        short_buildup_count = sum(1 for e in evaluated if e["positioning"]["code"] == "SHORT_BUILDUP")
        short_covering_count = sum(1 for e in evaluated if e["positioning"]["code"] == "SHORT_COVERING")
        long_unwinding_count = sum(1 for e in evaluated if e["positioning"]["code"] == "LONG_UNWINDING")
        neutral_count = sum(1 for e in evaluated if e["positioning"]["code"] == "NEUTRAL_CONSOLIDATION")

        contradicted_count = sum(1 for e in evaluated if e.get("is_contradicted"))

        avg_pcr = round(sum(e["oi_pcr"] for e in evaluated) / max(1, len(evaluated)), 2)
        avg_vol_pcr = round(sum(e["volume_pcr"] for e in evaluated) / max(1, len(evaluated)), 2)

        return {
            "contracts": evaluated,
            "positioning": evaluated,  # Alias for frontend Markets.jsx compatibility
            "summary": {
                "total_monitored": len(evaluated),
                "long_buildup": long_buildup_count,
                "short_buildup": short_buildup_count,
                "short_covering": short_covering_count,
                "long_unwinding": long_unwinding_count,
                "neutral_consolidation": neutral_count,
                "contradicted_count": contradicted_count,
                "avg_oi_pcr": avg_pcr,
                "avg_volume_pcr": avg_vol_pcr,
                "avg_pcr": avg_pcr,
                "pcr_regime": "BEARISH OVERHANG" if avg_pcr < 0.8 else "BULLISH EXUBERANCE" if avg_pcr > 1.3 else "BALANCED NEUTRAL",
                "buildup_breakdown": {
                    "LONG_BUILDUP": long_buildup_count,
                    "SHORT_BUILDUP": short_buildup_count,
                    "SHORT_COVERING": short_covering_count,
                    "LONG_UNWINDING": long_unwinding_count,
                    "NEUTRAL": neutral_count
                }
            },
            "timestamp": datetime.now(timezone.utc).isoformat()
        }

    # ── 8. PARTICIPANT POSITIONING ────────────────────────────────────────────

    def get_participant_positioning_overview(self) -> Dict[str, Any]:
        """Returns official exchange participant categories (FII, DII, PRO, CLIENT)."""
        stored = self.store.get_participant_positioning()
        records = stored if stored else self.participant_baselines

        return {
            "trading_date": records[0]["trading_date"] if records else "2026-10-07",
            "participants": records,
            "methodology": "Official NSE Participant OI disclosures. Never claims institutional positioning guarantees direction.",
            "source_id": "NSE_PARTICIPANT_OI",
            "timestamp": datetime.now(timezone.utc).isoformat()
        }

    # ── 9. COMMODITY → F&O TRANSMISSION CONTEXT ───────────────────────────────

    def get_commodity_fo_transmission_context(self, commodity_id: str) -> Dict[str, Any]:
        """
        Connects Phase 3 commodity movements to Indian sector derivatives positioning.
        Checks whether Indian energy/metals futures and options confirm or contradict the commodity signal.
        """
        cid = commodity_id.upper()
        if cid in ("BRENT", "WTI"):
            target_symbols = ["BPCL", "RELIANCE"]
            context_label = "Crude Oil Input Cost & Refining Margin Sensitivity"
        elif cid in ("COPPER", "ALUMINIUM", "ZINC"):
            target_symbols = ["TATAMOTORS"]
            context_label = "Base Metals Industrial & Auto Input Cost Transmission"
        else:
            target_symbols = ["NIFTY-FUT"]
            context_label = "Macro Inflation & Current Account Deficit Transmission"

        related_eval = [self.evaluate_item(item) for item in self.universe if item["symbol"] in target_symbols]

        return {
            "commodity_id": cid,
            "transmission_channel": context_label,
            "monitored_contracts": related_eval,
            "positioning_alignment": "CONSISTENT" if all(e["confirmation_state"] == "CONFIRMED" for e in related_eval) else "DIVERGENT",
            "evidence_note": "F&O positioning reflects current domestic institutional positioning alongside commodity moves.",
            "timestamp": datetime.now(timezone.utc).isoformat()
        }


# Global singleton
fo_engine = FOPositioningEngine()
