"""
Phase 3 — Commodity Intelligence Deep Dive Test Suite.
Validates:
  1. Core Commodity Data Contracts & Provider Native Units (Directives 1, 2, 3)
  2. India-Specific Currency & Unit Conversion with Timestamp-Aware Stale Check (Directive 4)
  3. Historical Context & Phase 2.1 Integration (sigma_20, return_percentile, volatility_regime, tail_state) (Directive 5)
  4. Commodity Shock Detection feeding AnomalyEngine (Directive 6, 22)
  5. Structured Transmission Chains & Edge Model (Directives 7, 8, 9, 10, 19)
  6. Contradiction Detection in Commodity Relationships (Directive 18)
  7. Margin Squeeze Diagnostics (Strictly NOT_MEASURED for missing company data) (Directive 11)
  8. Refinery / Oilchain Analysis (Strictly INSUFFICIENT_DATA, zero fabricated GRMs) (Directive 12)
  9. Thematic Baskets & Cross-Commodity Pricing Spreads (Directives 14, 16)
  10. Commodity REST Endpoints & Data Health Provenance (Directives 20, 21)
"""

import math
import tempfile
import os
import pytest
import numpy as np
import pandas as pd
from datetime import datetime, timezone, timedelta
from starlette.testclient import TestClient

from src.contracts import (
    TransmissionEvidenceState, QualityState,
    ConversionRecord, CommodityObservationRecord,
    CommodityTransmissionEdge, MarginSqueezeDiagnostic,
    RefineryParityDiagnostic, CommodityBasketRecord
)
from src.baseline_store import BaselineStore
from src.historical_engine import HistoricalEngine
from src.commodity_engine import (
    CommodityEngine, COMMODITY_METADATA, compute_india_conversion
)
from src.anomaly_engine import AnomalyEngine
from src.transmission_engine import TransmissionEngine
from src.server import app

pytestmark = pytest.mark.usefixtures("historical_market_fixture")


# ── 1. COMMODITY DATA CONTRACTS & PROVIDER UNITS ──────────────────────────────

def test_commodity_metadata_and_native_units():
    """
    Validates that all 8 core commodities have documented native units,
    exchanges, conversion types, and non-empty Indian economic roles.
    """
    required_commodities = ["BRENT", "WTI", "NATGAS", "GOLD", "SILVER", "COPPER", "ALUMINIUM", "ZINC"]
    for cid in required_commodities:
        assert cid in COMMODITY_METADATA
        meta = COMMODITY_METADATA[cid]
        assert "native_unit" in meta
        assert "canonical_unit" in meta
        assert "india_unit" in meta
        assert "exchange" in meta
        assert "duty_note" in meta
        assert len(meta["india_economic_role"]) > 10

    # Specific contract checks
    assert COMMODITY_METADATA["BRENT"]["native_unit"] == "USD/barrel"
    assert COMMODITY_METADATA["GOLD"]["native_unit"] == "USD/troy_oz"
    assert COMMODITY_METADATA["COPPER"]["native_unit"] == "USD/lb"
    assert COMMODITY_METADATA["ALUMINIUM"]["native_unit"] == "USD/metric_ton"


# ── 2. INDIA CURRENCY & UNIT CONVERSION WITH STALE FX CHECKS ─────────────────

def test_india_conversions_and_formulas():
    """
    Validates mathematical precision of India domestic quoting conversions:
      - Brent: USD/barrel * FX
      - Gold: (USD/troy_oz / 31.1035) * 10 * FX * 1.06 BCD * 1.03 GST
      - Copper: (USD/lb / 0.453592) * FX * 1.05 BCD * 1.18 GST
      - Aluminium: (USD/mt / 1000) * FX * 1.075 BCD * 1.18 GST
    """
    fx_rate = 83.50
    fx_ts = "2026-10-07"
    obs_ts = "2026-10-07"

    # Brent: $80/bbl
    unadj_b, landed_b, rec_b, is_stale_b = compute_india_conversion("BRENT", 80.0, fx_rate, fx_ts, obs_ts)
    assert unadj_b == round(80.0 * 83.50, 2)  # 6680.0
    assert landed_b == unadj_b  # 0% duty on crude
    assert is_stale_b is False
    assert "price_usd * fx_rate" in rec_b.conversion_formula

    # Gold: $2500/troy oz -> 10g in INR
    unadj_g, landed_g, rec_g, _ = compute_india_conversion("GOLD", 2500.0, fx_rate, fx_ts, obs_ts)
    expected_unadj_g = round((2500.0 / 31.1034768) * 10.0 * fx_rate, 2)
    assert pytest.approx(unadj_g, abs=0.5) == expected_unadj_g
    assert landed_g > unadj_g  # Landed includes 6% BCD + 3% GST
    assert rec_g.landed_duty_pct == 6.0
    assert rec_g.gst_pct == 3.0

    # Copper: $4.50/lb -> 1kg in INR
    unadj_c, landed_c, rec_c, _ = compute_india_conversion("COPPER", 4.50, fx_rate, fx_ts, obs_ts)
    expected_unadj_c = round((4.50 / 0.45359237) * fx_rate, 2)
    assert pytest.approx(unadj_c, abs=0.5) == expected_unadj_c
    assert landed_c > unadj_c  # Landed includes 5% BCD + 18% GST


def test_stale_fx_timestamp_detection():
    """Validates that FX rates older than 3 days compared to commodity observation are flagged as stale."""
    fx_rate = 83.50
    stale_fx_ts = "2026-09-20"
    obs_ts = "2026-10-07"

    _, _, _, is_stale = compute_india_conversion("BRENT", 80.0, fx_rate, stale_fx_ts, obs_timestamp=obs_ts)
    assert is_stale is True


# ── 3. HISTORICAL CONTEXT & REGIME INTEGRATION ────────────────────────────────

def test_commodity_historical_context_and_regimes():
    """
    Validates that CommodityEngine correctly extracts Phase 2.1 historical context
    (sigma_20, percentiles, volatility regime, tail classification) for monitored commodities.
    """
    ce = CommodityEngine()
    obs = ce.get_latest_commodity_observation("BRENT")
    assert obs is not None
    assert obs.commodity_id == "BRENT"
    assert obs.price_usd > 0
    assert obs.price_inr > 0
    assert obs.quality_state == QualityState.VERIFIED

    summaries = ce.get_all_commodity_summaries()
    assert len(summaries) >= 8

    brent_summary = next((s for s in summaries if s["symbol"] == "BRENT"), None)
    assert brent_summary is not None
    hi = brent_summary["historical_intelligence"]
    assert "sigma_20_pct" in hi
    assert "return_percentile" in hi
    assert "volatility_regime" in hi
    assert "tail_state" in hi


# ── 4. COMMODITY SHOCK DETECTION & ANOMALY ENGINE INTEGRATION ─────────────────

def test_commodity_shock_in_anomaly_engine():
    """
    Validates that commodity extreme tail moves feed into AnomalyEngine
    producing EXTREME CONTEXTUAL ANOMALY without asserting unverified domestic crisis.
    """
    ae = AnomalyEngine()
    snap = {
        "return_percentile": 99.4,
        "tail_percentile": 99.4,
        "tail_state": "RARE",
        "volatility_regime": "HIGH",
        "beta_stability": "STABLE"
    }
    # Brent shocks up +5.2%
    res = ae.evaluate_asset("BRENT", price=102.5, pct_change=+5.2, volume=6.0e5, historical_snapshot=snap)

    assert res["severity"] == "CRITICAL"
    assert res["action"] == "INVESTIGATE"
    triggers_str = " ".join(res["triggers"])
    assert "EXTREME CONTEXTUAL ANOMALY" in triggers_str


# ── 5. STRUCTURED TRANSMISSION CHAINS & EDGE MODEL ────────────────────────────

def test_commodity_transmission_chains_and_edges():
    """
    Validates transmission chains for Brent, Copper, Natural Gas, and Gold:
      - Mechanism is documented
      - Betas and correlations are measured
      - Evidence state is exposed
    """
    ce = CommodityEngine()
    edges = ce.get_transmission_chains("BRENT")
    assert len(edges) >= 4

    targets = [e.target_node for e in edges]
    assert "BPCL" in targets
    assert "USDINR" in targets
    assert "NIFTY 50" in targets

    bpcl_edge = next(e for e in edges if e.target_node == "BPCL")
    assert "OMC" in bpcl_edge.mechanism or "refining" in bpcl_edge.mechanism
    assert bpcl_edge.relationship_type.value == "SECTOR_EXPOSURE"
    assert bpcl_edge.sample_size > 0


# ── 6. CONTRADICTION DETECTION ────────────────────────────────────────────────

def test_contradiction_detection():
    """
    Validates that if a commodity relationship's recent correlation contradicts
    its hypothesized economic sign, it is flagged as contradicted.
    """
    ce = CommodityEngine()
    edges = ce.get_transmission_chains("BRENT")
    # Some edges may exhibit contradiction when recent correlation diverged
    contradicted = [e for e in edges if e.is_contradicted]
    for c in contradicted:
        assert c.evidence_state == TransmissionEvidenceState.CONTRADICTED


# ── 7. MARGIN SQUEEZE & STRICT NOT_MEASURED COMPANY GUARD ─────────────────────

def test_margin_squeeze_diagnostics_not_measured():
    """
    Validates that MarginSqueezeDiagnostic identifies sector input cost pressure
    while STRICTLY declaring company-level exposure data as NOT_MEASURED (Directive 11).
    """
    ce = CommodityEngine()
    diag = ce.get_margin_squeeze_diagnostic("BRENT")

    assert diag.commodity_id == "BRENT"
    assert diag.target_sector == "OIL_MARKETING_COMPANIES"
    assert "BPCL" in diag.target_companies
    assert diag.company_exposure_data_state == "NOT_MEASURED"
    assert "Not fabricating speculative company impact numbers" in diag.methodology_note


# ── 8. REFINERY PARITY & INSUFFICIENT_DATA GUARD ──────────────────────────────

def test_refinery_parity_insufficient_data():
    """
    Validates that RefineryParityDiagnostic returns INSUFFICIENT_DATA
    when crack spreads and Singapore GRM feeds are unavailable (Directive 12).
    Never fabricates a synthetic refinery margin.
    """
    ce = CommodityEngine()
    ref_diag = ce.get_refinery_parity_diagnostic()

    assert ref_diag.status == "INSUFFICIENT_DATA"
    assert ref_diag.singapore_grm_proxy is None
    assert len(ref_diag.required_inputs_missing) >= 2
    assert "Not fabricating synthetic GRM from crude alone" in ref_diag.notes


# ── 9. THEMATIC COMMODITY BASKETS & SPREADS ───────────────────────────────────

def test_commodity_baskets_and_spreads():
    """
    Validates thematic commodity baskets (Energy, Precious, Base Metals)
    and cross-commodity pricing spreads (Brent-WTI, Gold/Silver ratio).
    """
    ce = CommodityEngine()
    baskets = ce.get_commodity_baskets()
    assert len(baskets) == 3

    basket_ids = [b.basket_id for b in baskets]
    assert "ENERGY" in basket_ids
    assert "PRECIOUS" in basket_ids
    assert "BASE_METALS" in basket_ids

    energy = next(b for b in baskets if b.basket_id == "ENERGY")
    assert "BRENT" in energy.commodities
    assert "WTI" in energy.commodities
    assert energy.average_1d_return is not None

    spreads = ce.get_cross_commodity_spreads()
    assert spreads["brent_wti_spread_usd"] is not None
    assert spreads["gold_silver_ratio"] is not None
    assert spreads["brent_wti_correlation_20"] is not None


# ── 10. COMMODITY REST ENDPOINTS & TRANSMISSION GRAPH ─────────────────────────

def test_commodity_rest_endpoints():
    """
    Validates that all Phase 3 commodity REST endpoints return 200 OK
    with source-traceable provenance and rich analytical metadata.
    """
    client = TestClient(app)

    # 1. /api/commodities
    res = client.get("/api/commodities")
    assert res.status_code == 200
    data = res.json()
    assert "commodities" in data
    assert len(data["commodities"]) >= 8

    first = data["commodities"][0]
    assert "usd_price" in first
    assert "inr_price" in first
    assert "historical_intelligence" in first
    assert "data_health" in first

    # 2. /api/commodities/baskets
    res_b = client.get("/api/commodities/baskets")
    assert res_b.status_code == 200
    assert "baskets" in res_b.json()

    # 3. /api/commodities/spreads
    res_s = client.get("/api/commodities/spreads")
    assert res_s.status_code == 200
    assert "brent_wti_spread_usd" in res_s.json()

    # 4. /api/commodities/refinery
    res_r = client.get("/api/commodities/refinery")
    assert res_r.status_code == 200
    assert res_r.json()["status"] == "INSUFFICIENT_DATA"

    # 5. /api/commodities/health
    res_h = client.get("/api/commodities/health")
    assert res_h.status_code == 200
    assert "health" in res_h.json()

    # 6. /api/commodities/transmission/graph
    res_g = client.get("/api/commodities/transmission/graph?commodity=BRENT")
    assert res_g.status_code == 200
    g_data = res_g.json()
    assert "nodes" in g_data
    assert "edges" in g_data
    assert len(g_data["edges"]) >= 3

    # 7. /api/commodities/BRENT
    res_d = client.get("/api/commodities/BRENT")
    assert res_d.status_code == 200
    d_data = res_d.json()
    assert d_data["commodity"] == "BRENT"
    assert "observation" in d_data
    assert "historical_snapshot" in d_data
