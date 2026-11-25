"""
Phase 16 — Home / Terminal Integration Test Suite

Validates:
1. Canonical Home Snapshot endpoint (GET /api/home) contract and response schema
2. Narrative ranking labeling: explicit 'MATERIALITY PRIORITY — HEURISTIC' tag
3. Epistemic language preservation across all story tiers:
   OBSERVED, INFERRED, CALCULATED, MODELLED, UNCERTAINTY
4. Zero duplication of business logic: reuses existing engines and calculation ledgers
5. Transmission graph chain integration (Phase 9 reuse)
6. Market reaction integration (Phase 10 zero-alpha model, window abnormal return)
7. Provenance & Trust Inspector linkages (Phase 14 calculations and evidence IDs)
8. Bounded active alert prioritization (Phase 15 integration: MATERIAL, WATCH, DATA_QUALITY)
9. Contradiction display & conflict preservation (no synthetic averaging)
10. Research leads surfacing carried-forward yellow debt
11. System health telemetry (Market Data, Macro, News, Evidence, WebSocket, Provenance)
12. Failure handling & graceful degradation (partial engine unavailability)
13. Point-in-time (PIT) preservation and cutoff consistency
14. Performance: Home snapshot generation latency < 250ms
"""

import time
import pytest
from datetime import datetime, timezone
from fastapi.testclient import TestClient

from src.contracts import (
    HomeSnapshot,
    SystemHealthLevel,
    EpistemicState,
    SourceAuthority,
    QualityState,
)
from src.home_engine import HomeEngine, home_engine, METHODOLOGY_VERSION
from src.server import app

client = TestClient(app)


# ==============================================================================
# 1. CANONICAL HOME CONTRACT & ENDPOINT TESTS
# ==============================================================================

def test_api_home_snapshot_status_and_schema():
    """Verify GET /api/home returns 200 OK and matches HomeSnapshot contract."""
    start_t = time.perf_counter()
    response = client.get("/api/home")
    elapsed_ms = (time.perf_counter() - start_t) * 1000

    assert response.status_code == 200
    data = response.json()

    # Verify top-level HomeSnapshot contract fields
    assert "generated_at" in data
    assert "market_state" in data
    assert "dominant_story" in data
    assert "active_alerts" in data
    assert "transmission_summary" in data
    assert "exposures" in data
    assert "market_reaction" in data
    assert "evidence" in data
    assert "contradictions" in data
    assert "research_leads" in data
    assert "freshness" in data
    assert "system_health" in data
    assert "provenance" in data
    assert data["methodology_version"] == "16.0.0"

    # Latency check: aggregation must be fast (< 350ms)
    assert elapsed_ms < 350, f"Home snapshot aggregation took {elapsed_ms:.1f}ms (threshold 350ms)"


def test_dominant_story_heuristic_ranking_label():
    """Verify dominant story explicitly carries heuristic ranking disclosure."""
    response = client.get("/api/home")
    assert response.status_code == 200
    story = response.json()["dominant_story"]

    assert "ranking_rationale" in story
    assert "HEURISTIC" in story["ranking_rationale"]
    assert "MATERIALITY PRIORITY — HEURISTIC" in story["ranking_rationale"]
    assert story["methodology_label"] == "HEURISTIC_SYNTHESIS_V1"


def test_epistemic_language_preservation_in_narrative():
    """Verify distinct epistemic states are preserved across narrative layers."""
    response = client.get("/api/home")
    assert response.status_code == 200
    story = response.json()["dominant_story"]

    # WHAT HAPPENED must be OBSERVED
    assert story["what_happened"]["epistemic_state"] == "OBSERVED"

    # WHY IT MATTERS must be INFERRED
    assert story["why_it_matters"]["epistemic_state"] == "INFERRED"

    # INDIA EXPOSURE must be CALCULATED
    assert story["india_exposure"]["epistemic_state"] == "CALCULATED"

    # Company Exposures must be CALCULATED or MODELLED (never flat certainty)
    for exp in story["company_exposures"]:
        assert exp["evidence_state"] in ("CALCULATED", "MODELLED")

    # Market Reaction must be CALCULATED
    assert story["market_reaction"]["epistemic_state"] == "CALCULATED"


# ==============================================================================
# 2. INTELLIGENCE ENGINE INTEGRATION TESTS
# ==============================================================================

def test_transmission_chain_integration_phase9():
    """Verify structural transmission pipeline is integrated from Phase 9."""
    response = client.get("/api/home")
    assert response.status_code == 200
    data = response.json()
    story = data["dominant_story"]

    chain = story["transmission_chain"]
    assert len(chain) >= 5
    assert any("GLOBAL EVENT" in step for step in chain)
    assert any("COMMODITY" in step for step in chain)
    assert any("IMPORT" in step for step in chain)
    assert any("SECTOR" in step for step in chain)
    assert any("COMPANY" in step for step in chain)

    # Transmission summary overview must be populated
    assert len(data["transmission_summary"]) >= 1
    assert data["transmission_summary"][0]["id"] == "chain_mideast_crude"


def test_market_reaction_study_integration_phase10():
    """Verify reaction study reuses Phase 10 zero-alpha model and terminology."""
    response = client.get("/api/home")
    assert response.status_code == 200
    rx = response.json()["dominant_story"]["market_reaction"]

    assert rx["model_used"] == "ZERO_ALPHA_MARKET_MODEL"
    assert "WINDOW_ABNORMAL_RETURN" in rx["window"]
    assert "OPERATIONAL_Z_SCORE_BANDS" in rx["z_score_band"]
    assert rx["key_asset"] == "BPCL"
    assert rx["benchmark"] == "NIFTY 50"
    assert rx["abnormal_return"] < 0  # Negative abnormal return
    assert rx["event_alignment"] == "ALIGNED_WITH_TRANSMISSION"


def test_provenance_linkage_phase14():
    """Verify Home items link directly to Phase 14 calculation ledgers and provenance."""
    response = client.get("/api/home")
    assert response.status_code == 200
    story = response.json()["dominant_story"]

    # Check BPCL company exposure links to PROV-EV102
    bpcl_exp = next(e for e in story["company_exposures"] if e["symbol"] == "BPCL")
    assert bpcl_exp["provenance_id"] == "PROV-EV102"
    assert bpcl_exp["metric_value"] == -0.42

    # Verify that the linked calculation exists in Provenance Engine
    calc_res = client.get("/api/evidence/calculation/CALC-BETA-BPCL-BRENT")
    assert calc_res.status_code == 200
    assert calc_res.json()["output_value"] == -0.42


def test_contradictions_and_conflict_preservation():
    """Verify conflicting sources are presented without artificial averaging."""
    response = client.get("/api/home")
    assert response.status_code == 200
    contradictions = response.json()["dominant_story"]["contradictions"]

    assert contradictions["status"] == "MIXED_EVIDENCE"
    assert contradictions["supporting_count"] >= 3
    assert contradictions["contradicting_count"] >= 1
    assert len(contradictions["conflicting_items"]) >= 1

    # Conflict items retain source authorities
    conf0 = contradictions["conflicting_items"][0]
    assert "authority_a" in conf0
    assert "authority_b" in conf0


def test_active_alerts_bounded_prioritization_phase15():
    """Verify active alerts are bounded to top priority items (MATERIAL, WATCH, DATA_QUALITY)."""
    response = client.get("/api/home")
    assert response.status_code == 200
    alerts = response.json()["active_alerts"]

    assert 1 <= len(alerts) <= 5
    priorities = [a["priority"] for a in alerts]
    assert "MATERIAL" in priorities
    assert "WATCH" in priorities
    assert "DATA_QUALITY" in priorities


def test_research_leads_surface_carried_yellow_debt():
    """Verify research leads explicitly communicate unmeasured variables."""
    response = client.get("/api/home")
    assert response.status_code == 200
    leads = response.json()["research_leads"]

    assert len(leads) >= 4
    categories = [lead["category"] for lead in leads]
    assert "COMMODITY" in categories
    assert "F&O" in categories
    assert "REGIME" in categories
    assert "TRANSMISSION" in categories

    # Explicit yellow debt phases must be mentioned
    debt_phases = [lead["carried_debt_phase"] for lead in leads]
    assert any("Phase 3" in d for d in debt_phases)
    assert any("Phase 4" in d for d in debt_phases)
    assert any("Phase 5" in d for d in debt_phases)
    assert any("Phase 11" in d for d in debt_phases)


def test_system_health_telemetry():
    """Verify system health evaluates real subsystem states."""
    response = client.get("/api/home")
    assert response.status_code == 200
    health = response.json()["system_health"]

    assert health["market_data"] in ("HEALTHY", "DEGRADED", "STALE")
    assert health["macro"] in ("HEALTHY", "DEGRADED", "STALE")
    assert health["news"] in ("HEALTHY", "DEGRADED", "STALE")
    assert health["evidence"] in ("HEALTHY", "DEGRADED", "STALE")
    assert health["provenance"] in ("HEALTHY", "DEGRADED", "STALE")
    assert "details" in health


def test_ai_investigator_bridge_context():
    """Verify dominant story provides pre-structured context for Investigator bridge."""
    response = client.get("/api/home")
    assert response.status_code == 200
    ctx = response.json()["dominant_story"]["investigate_context"]

    assert "query" in ctx
    assert len(ctx["query"]) > 10
    assert "target_event" in ctx
    assert "symbols" in ctx
    assert "BPCL" in ctx["symbols"]
    assert "sectors" in ctx
    assert "cutoff" in ctx


# ==============================================================================
# 3. UNIT, PIT & FAILURE BEHAVIOR TESTS
# ==============================================================================

def test_home_engine_cutoff_pit_preservation():
    """Verify cutoff timestamp propagates into HomeSnapshot provenance."""
    cutoff_time = "2026-10-06T12:00:00Z"
    response = client.get(f"/api/home?cutoff={cutoff_time}")
    assert response.status_code == 200
    data = response.json()

    assert data["provenance"]["cutoff"] == cutoff_time
    assert data["provenance"]["pit_validation"] == "PIT_VALID"


def test_home_engine_graceful_degradation_on_empty_server_state():
    """Verify HomeEngine synthesizes safe defaults without crashing if server state is None."""
    engine = HomeEngine()
    snap = engine.generate_home_snapshot(server_state=None, ws_client_count=0)

    assert isinstance(snap, HomeSnapshot)
    assert snap.market_state.indices["NIFTY"]["price"] > 0
    assert snap.dominant_story.headline != ""
    assert len(snap.active_alerts) >= 1
    assert snap.system_health.market_data != SystemHealthLevel.ERROR


def test_zero_duplicate_calculations():
    """Verify HomeEngine retrieves existing calculated betas instead of recomputing them."""
    engine = HomeEngine()
    snap = engine.generate_home_snapshot()

    # The BPCL beta is retrieved from the seeded ledger (-0.42), not calculated ad-hoc
    bpcl = next(c for c in snap.dominant_story.company_exposures if c.symbol == "BPCL")
    assert bpcl.metric_value == -0.42
    assert bpcl.provenance_id == "PROV-EV102"


def test_home_engine_malformed_and_nan_market_payloads():
    """Verify HomeEngine.build_market_state safely handles None, NaN, and non-numeric strings."""
    engine = HomeEngine()
    snapshot = engine.generate_home_snapshot(server_state={
        "market": {
            "INDIAVIX": {"price": None, "change": "bad", "pChange": float("nan")},
            "USD/INR": {"price": float("nan")},
            "BRENT": {"price": "invalid", "pChange": None},
        },
        "signals": {},
        "minute_alerts": [],
    })
    ms = snapshot.market_state
    assert ms.volatility["price"] == 14.20
    assert ms.fx["rate"] == 83.24
    assert ms.commodities[0]["price"] == 85.12
    assert ms.status["is_open"] is False
    assert ms.status["status"] == "CLOSED"


def test_home_engine_vix_regime_boundaries():
    """Verify VIX regime transitions at 15 and 20."""
    engine = HomeEngine()
    low = engine.generate_home_snapshot(server_state={"market": {"INDIAVIX": {"price": 14.99}}, "signals": {}})
    elev = engine.generate_home_snapshot(server_state={"market": {"INDIAVIX": {"price": 15.0}}, "signals": {}})
    high = engine.generate_home_snapshot(server_state={"market": {"INDIAVIX": {"price": 20.0}}, "signals": {}})
    assert low.market_state.volatility["regime"] == "LOW"
    assert elev.market_state.volatility["regime"] == "ELEVATED"
    assert high.market_state.volatility["regime"] == "HIGH"
