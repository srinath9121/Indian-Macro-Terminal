"""
India Strategic Economic & Market Intelligence Terminal — Phase 4 F&O Intelligence Tests
Deterministic test suite for Derivative Positioning Intelligence Layer.

Covers:
  - Canonical futures contract normalization & basis calculation
  - Four-quadrant buildup classification (LONG_BUILDUP, SHORT_BUILDUP, SHORT_COVERING, LONG_UNWINDING)
  - Options chain normalization, CE/PE separation, and strike handling
  - Separate OI PCR and Volume PCR
  - Black-Scholes solver and implied volatility calculation / missing input handling
  - IV skew and observable volatility surface diagnostics
  - Positioning confirmation vs contradiction states
  - Max Pain calculation
  - Delivery evaluation and historical percentiles
  - Official exchange participant positioning preservation (FII, DII, PRO, CLIENT)
  - Point-in-time leakage safety (no look-ahead)
  - Anomaly engine and commodity transmission integration
  - API endpoints and provenance verification
"""

import pytest
from datetime import datetime, timezone
from fastapi.testclient import TestClient

from src.server import app
from src.contracts import (
    OptionType, FreshnessState, QualityState,
    DerivativePositioningState, PositioningConfirmationState,
    FOPositioningRegime, TransmissionEvidenceState
)
from src.fo_engine import (
    fo_engine, black_scholes_price, solve_implied_volatility,
    DEFAULT_RISK_FREE_RATE
)
from src.baseline_store import baseline_store
from src.anomaly_engine import anomaly_engine
from src.transmission_engine import transmission_engine


@pytest.fixture
def client():
    return TestClient(app)


# ── 1. FUTURES CONTRACT NORMALIZATION & BASIS ─────────────────────────────────

def test_futures_contract_normalization_and_basis():
    raw_item = {
        "symbol": "NIFTY-FUT",
        "underlying": "NIFTY 50",
        "contract_id": "NIFTY26OCTFUT",
        "expiry": "2026-10-29",
        "spot": 24117.65,
        "futures_price": 24135.00,
        "price_change_pct": 0.76,
        "total_oi": 14200000.0,
        "oi_change_pct": 14.20,
        "source_id": "NSE_FUTURES_EOD",
        "freshness": FreshnessState.EOD,
        "quality_state": QualityState.VERIFIED
    }
    rec = fo_engine.normalize_futures_contract(raw_item)
    assert rec.underlying == "NIFTY 50"
    assert rec.contract_id == "NIFTY26OCTFUT"
    assert rec.expiry == "2026-10-29"
    assert rec.days_to_expiry >= 0
    assert rec.basis == round(24135.00 - 24117.65, 2)  # +17.35
    assert rec.basis_pct > 0.0
    assert rec.open_interest == 14200000.0
    assert rec.freshness in (FreshnessState.EOD, FreshnessState.DAILY)
    assert rec.quality_state == QualityState.VERIFIED


# ── 2. FOUR-QUADRANT POSITIONING CLASSIFICATION ───────────────────────────────

def test_four_quadrant_positioning_classification():
    # Long Buildup: Price ↑, OI ↑
    lb = fo_engine.classify_positioning(price_change=1.85, oi_change=8.4)
    assert lb["code"] == "LONG_BUILDUP"
    assert "hedging_disclaimer" in lb
    assert "not proof of guaranteed upside" in lb["institutional_nuance"]

    # Short Buildup: Price ↓, OI ↑
    sb = fo_engine.classify_positioning(price_change=-2.15, oi_change=11.2)
    assert sb["code"] == "SHORT_BUILDUP"
    assert "hedging_disclaimer" in sb
    assert "Consistent with" in sb["institutional_nuance"]

    # Short Covering: Price ↑, OI ↓
    sc = fo_engine.classify_positioning(price_change=1.45, oi_change=-5.8)
    assert sc["code"] == "SHORT_COVERING"
    assert "relief rather than fresh longs" in sc["institutional_nuance"]

    # Long Unwinding: Price ↓, OI ↓
    lu = fo_engine.classify_positioning(price_change=-1.90, oi_change=-6.2)
    assert lu["code"] == "LONG_UNWINDING"
    assert "liquidating existing exposures" in lu["institutional_nuance"]

    # Neutral Consolidation
    nc = fo_engine.classify_positioning(price_change=0.02, oi_change=0.4)
    assert nc["code"] == "NEUTRAL_CONSOLIDATION"


# ── 3. OPTIONS CHAIN NORMALIZATION & CE/PE SEPARATION ─────────────────────────

def test_options_chain_normalization_and_strikes():
    chain = fo_engine.build_normalized_option_chain("NIFTY-FUT", spot_price=24117.65, expiry="2026-10-29")
    assert chain.underlying == "NIFTY"
    assert chain.spot_price == 24117.65
    assert len(chain.strikes) == 15
    assert chain.atm_strike == 24100.0

    # Every strike must preserve call and put separation
    for s in chain.strikes:
        assert s.strike > 0
        assert s.call_oi >= 0
        assert s.put_oi >= 0
        assert s.call_volume >= 0
        assert s.put_volume >= 0
        assert s.call_iv is not None
        assert s.put_iv is not None

    # Max Pain calculation exists and is plausible
    assert chain.max_pain is not None
    assert 22000.0 <= chain.max_pain <= 26000.0


# ── 4. SEPARATE OI PCR AND VOLUME PCR ─────────────────────────────────────────

def test_separate_oi_and_volume_pcr():
    chain = fo_engine.build_normalized_option_chain("NIFTY-FUT", spot_price=24117.65)
    assert chain.oi_pcr > 0.0
    assert chain.volume_pcr > 0.0
    # Both ratios must be calculated separately without conflating metrics
    assert isinstance(chain.oi_pcr, float)
    assert isinstance(chain.volume_pcr, float)
    assert chain.pcr_regime in ("NORMAL", "ELEVATED_BULLISH_SUPPORT", "ELEVATED_BEARISH_OVERHANG")


# ── 5. BLACK-SCHOLES PRICING & IMPLIED VOLATILITY SOLVER ──────────────────────

def test_black_scholes_pricing_and_iv_solver():
    spot = 24000.0
    strike = 24000.0
    tte = 30.0 / 365.0
    vol = 0.16  # 16%
    r = DEFAULT_RISK_FREE_RATE

    call_p = black_scholes_price(spot, strike, tte, vol, r, OptionType.CE)
    assert call_p > 0.0

    # Solve IV from theoretical call price
    solved_iv = solve_implied_volatility(call_p, spot, strike, tte, r, OptionType.CE)
    assert solved_iv is not None
    assert abs(solved_iv - 16.0) < 0.1  # Accuracy within 0.1%

    # Missing / unviable input handling
    assert solve_implied_volatility(-10.0, spot, strike, tte) is None
    assert solve_implied_volatility(10.0, 0.0, strike, tte) is None
    assert solve_implied_volatility(10.0, spot, strike, 0.0) is None


# ── 6. VOLATILITY SURFACE & SKEW DIAGNOSTIC ───────────────────────────────────

def test_volatility_surface_and_skew():
    diag = fo_engine.get_volatility_surface_diagnostic("NIFTY-FUT")
    assert diag.underlying == "NIFTY"
    assert diag.spot_price > 0
    assert diag.atm_strike > 0
    assert diag.sample_strikes >= 10
    assert diag.status in ("SYNTHETIC", "OBSERVED")
    assert diag.iv_skew is not None
    assert "SKEW" in diag.skew_interpretation


# ── 7. POSITIONING CONFIRMATION & CONTRADICTION ───────────────────────────────

def test_positioning_confirmation_and_contradiction():
    # Normal confirmed long buildup: Price ↑, OI ↑, Basis > 0
    conf, is_contra, rat = fo_engine.determine_positioning_confirmation("LONG_BUILDUP", basis=12.5)
    assert conf == PositioningConfirmationState.CONFIRMED
    assert not is_contra

    # Contradicted long buildup: Price ↑, OI ↑, BUT Basis is discount (< -1.0)
    conf_c, is_contra_c, rat_c = fo_engine.determine_positioning_confirmation("LONG_BUILDUP", basis=-3.5)
    assert conf_c == PositioningConfirmationState.CONTRADICTED
    assert is_contra_c
    assert "Contradiction" in rat_c

    # Contradicted short buildup: Price ↓, OI ↑, BUT Basis maintains strong premium (> 2.0)
    conf_s, is_contra_s, rat_s = fo_engine.determine_positioning_confirmation("SHORT_BUILDUP", basis=4.2)
    assert conf_s == PositioningConfirmationState.CONTRADICTED
    assert is_contra_s


# ── 8. OFFICIAL PARTICIPANT POSITIONING ───────────────────────────────────────

def test_official_participant_positioning():
    p_data = fo_engine.get_participant_positioning_overview()
    assert "participants" in p_data
    categories = [p["participant_category"] for p in p_data["participants"]]
    assert "FII" in categories
    assert "DII" in categories
    assert "PRO" in categories
    assert "CLIENT" in categories

    fii_rec = next(p for p in p_data["participants"] if p["participant_category"] == "FII")
    assert fii_rec["future_index_long"] > 0
    assert fii_rec["future_index_short"] > 0
    assert fii_rec["net_index_future_oi"] < 0  # FII net short index in baseline


# ── 9. HISTORICAL PERCENTILES & POINT-IN-TIME LEAKAGE SAFETY ──────────────────

def test_fo_historical_percentiles_and_leakage_safety():
    evaluated = fo_engine.evaluate_item(fo_engine.universe[0])
    # Step 0 Data Integrity: Without a multi-session verified F&O history,
    # percentiles must be None (INSUFFICIENT_DATA), never arbitrary hardcoded constants.
    assert evaluated["basis_percentile_252"] is None
    assert evaluated["oi_percentile_252"] is None
    assert evaluated["delivery_percentile_252"] is None
    assert evaluated["is_synthetic"] is True

    # Ensure feature timestamp <= query timestamp (no future leakage)
    ts = evaluated["timestamp"]
    assert datetime.fromisoformat(ts) <= datetime.now(timezone.utc)


# ── 10. ANOMALY ENGINE & COMMODITY TRANSMISSION INTEGRATION ───────────────────

def test_anomaly_engine_fo_integration():
    # Evaluate anomaly with extreme F&O OI change and contradiction
    res = anomaly_engine.evaluate(
        symbol="NIFTY 50",
        price=24117.65,
        pct_change=-1.5,
        volume=1.0e7,
        fo_positioning_context={
            "oi_change_pct": 24.5,
            "basis": 5.2,
            "positioning_state": "SHORT_BUILDUP",
            "is_contradicted": True,
            "evidence_rationale": "Futures trade at premium despite short buildup"
        }
    )
    assert res["severity"] in ("HIGH", "CRITICAL")
    assert any("CONTRADICTION" in t or "EXTREME F&O" in t for t in res["triggers"])


def test_commodity_fo_transmission_enrichment():
    brent_ctx = transmission_engine.get_commodity_fo_transmission_enrichment("BRENT")
    assert brent_ctx["commodity_id"] == "BRENT"
    assert len(brent_ctx["monitored_contracts"]) >= 1
    assert any(c["symbol"] in ("BPCL", "RELIANCE") for c in brent_ctx["monitored_contracts"])


# ── 11. REST API ENDPOINTS & PROVENANCE ───────────────────────────────────────

def test_fo_rest_endpoints(client):
    # 1. /api/fo/positioning
    resp = client.get("/api/fo/positioning")
    assert resp.status_code == 200
    pos_data = resp.json()
    assert "contracts" in pos_data
    assert len(pos_data["contracts"]) >= 5

    # 2. /api/fo/participants
    p_resp = client.get("/api/fo/participants")
    assert p_resp.status_code == 200
    p_data = p_resp.json()
    assert "participants" in p_data

    # 3. /api/fo/chain/{symbol}
    c_resp = client.get("/api/fo/chain/NIFTY-FUT")
    assert c_resp.status_code == 200
    c_data = c_resp.json()
    assert "strikes" in c_data
    assert "oi_pcr" in c_data
    assert "volume_pcr" in c_data

    # 4. /api/fo/skew/{symbol}
    sk_resp = client.get("/api/fo/skew/NIFTY-FUT")
    assert sk_resp.status_code == 200
    sk_data = sk_resp.json()
    assert "iv_skew" in sk_data

    # 5. /api/fo/transmission/{commodity_id}
    t_resp = client.get("/api/fo/transmission/BRENT")
    assert t_resp.status_code == 200
    t_data = t_resp.json()
    assert t_data["commodity_id"] == "BRENT"
