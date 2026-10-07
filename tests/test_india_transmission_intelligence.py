"""
Phase 9 — India Transmission Engine Intelligence Tests
Validates graph boundaries, cycle prevention, directionality, evidence hierarchy,
broken chains, offsetting channels, contradictions, Phase 6/7/8 integrations,
and point-in-time methodology safeguards.
"""

import pytest
from fastapi.testclient import TestClient

from src.server import app
from src.transmission_engine import transmission_engine, TransmissionEngine
from src.contracts import (
    TransmissionNodeType,
    TransmissionChannelType,
    TransmissionDirection,
    TransmissionEvidenceHierarchy,
    IndiaExposureLevel,
    TransmissionChainStatus,
    TransmissionFailureState,
    CoefficientType,
)


@pytest.fixture
def client():
    return TestClient(app)


# ── TEST GROUP 1: GRAPH TOPOLOGY & BOUNDARIES ────────────────────────────────

def test_canonical_nodes_structure():
    """Validates that canonical transmission nodes are strictly formed and non-empty."""
    nodes = transmission_engine.get_canonical_nodes()
    assert len(nodes) >= 35, f"Expected at least 35 canonical nodes, got {len(nodes)}"

    # Ensure required node types exist
    types_found = {n["node_type"] for n in nodes}
    expected_types = {
        "EVENT", "CHANNEL", "RESOURCE", "MACRO_VARIABLE",
        "INDIA_EXPOSURE", "SECTOR", "COMPANY", "FINANCIAL_VARIABLE"
    }
    assert expected_types.issubset(types_found), f"Missing node types: {expected_types - types_found}"

    # Verify key canonical nodes
    assert transmission_engine.get_canonical_node("RES_BRENT") is not None
    assert transmission_engine.get_canonical_node("MACRO_USDINR") is not None
    assert transmission_engine.get_canonical_node("EXP_CRUDE_IMPORT") is not None
    assert transmission_engine.get_canonical_node("SEC_OMC") is not None
    assert transmission_engine.get_canonical_node("BPCL") is not None
    assert transmission_engine.get_canonical_node("FIN_EBITDA_MARGIN") is not None


def test_canonical_edges_structure():
    """Validates that canonical transmission edges maintain complete metadata and provenance."""
    edges = transmission_engine.get_canonical_edges()
    assert len(edges) >= 25, f"Expected at least 25 canonical edges, got {len(edges)}"

    for edge in edges:
        assert "edge_id" in edge
        assert "source_node" in edge
        assert "target_node" in edge
        assert "channel_type" in edge
        assert "mechanism" in edge
        assert "direction" in edge
        assert "evidence_state" in edge
        assert "methodology_version" in edge
        assert edge["methodology_version"] == "9.0.0"


def test_cycle_prevention_and_bounded_depth():
    """Verifies that cyclical graphs do not cause infinite recursion and depth is strictly bounded."""
    # Trace with default depth 4
    trace = transmission_engine.trace_transmission_chain("EVT_MIDEAST_ESC", max_depth=4)
    assert trace["depth"] <= 4
    assert trace["node_count"] > 0
    assert trace["edge_count"] > 0

    # Ensure no node is traversed cyclically within the same path
    visited_ids = [n["node_id"] for n in trace["nodes"]]
    assert len(visited_ids) == len(set(visited_ids)), "Duplicate nodes in returned traversal set"


# ── TEST GROUP 2: DIRECTION & MAGNITUDE SEPARATION ───────────────────────────

def test_direction_and_magnitude_distinction():
    """
    Confirms that direction is explicitly typed (POSITIVE, NEGATIVE, MIXED, UNKNOWN)
    and magnitude (exposure share) is not conflated with historical beta.
    """
    edge_brent_import = transmission_engine.get_canonical_edges(
        source_node="RES_BRENT", target_node="EXP_CRUDE_IMPORT"
    )[0]
    # Physical import dependency is 87.4%
    assert edge_brent_import["magnitude"] == 87.4
    assert edge_brent_import["coefficient_type"] == CoefficientType.EXPOSURE_SHARE.value
    assert edge_brent_import["direction"] == TransmissionDirection.NEGATIVE.value

    edge_omc_bpcl = transmission_engine.get_canonical_edges(
        source_node="SEC_OMC", target_node="BPCL"
    )[0]
    # Feedstock revenue share is 74%, while equity beta is -0.85
    assert edge_omc_bpcl["magnitude"] == 74.0
    assert edge_omc_bpcl["coefficient"] == -0.85
    assert edge_omc_bpcl["coefficient_type"] == CoefficientType.HISTORICAL_BETA.value
    assert edge_omc_bpcl["direction"] == TransmissionDirection.NEGATIVE.value


# ── TEST GROUP 3: OFFSETTING & COUNTERVAILING CHANNELS ────────────────────────

def test_offsetting_channels_usdinr():
    """
    Mandatory Phase 9 directive: confirms that USDINR shock produces
    both countervailing positive (export realization) and negative (import cost) channels.
    """
    offsetting = transmission_engine.get_offsetting_channels("MACRO_USDINR")
    assert len(offsetting) > 0
    data = offsetting[0]
    assert data["positive_channel_count"] >= 1, "Should have positive export channel"
    assert data["negative_channel_count"] >= 1, "Should have negative import drag channel"
    assert "Countervailing economic forces operate simultaneously" in data["analytical_interpretation"]

    pos_targets = [ch["target"] for ch in data["positive_channels"]]
    neg_targets = [ch["target"] for ch in data["negative_channels"]]
    assert "EXP_IT_EXPORT" in pos_targets
    assert "EXP_CRUDE_IMPORT" in neg_targets


# ── TEST GROUP 4: BROKEN CHAIN DETECTION ──────────────────────────────────────

def test_broken_chain_detection():
    """
    Confirms that when a company exposure is unmeasured (SYNTHETIC_BROKEN_CO),
    the traversal explicitly halts and reports BROKEN status with exact diagnostic reason.
    """
    trace = transmission_engine.trace_transmission_chain("SEC_AUTO")
    assert trace["status"] == TransmissionChainStatus.BROKEN.value
    assert trace["failure_state"] == TransmissionFailureState.BROKEN_CHAIN.value
    assert "SYNTHETIC_BROKEN_CO" in trace["broken_link_reason"]
    assert "company-level exposure not measured" in trace["broken_link_reason"]


# ── TEST GROUP 5: CONTRADICTION & HEDGING DETECTION ──────────────────────────

def test_contradiction_handling():
    """
    Confirms that when operational or financial hedging conflicts with gross exposure direction,
    is_contradicted is set to True and conflicting evidence is reported.
    """
    edge_reliance = transmission_engine.get_canonical_edges(
        source_node="RES_BRENT", target_node="RELIANCE"
    )[0]
    assert edge_reliance["is_contradicted"] is True
    assert "CONFLICTING EVIDENCE" in edge_reliance["offsetting_notes"]

    trace_mideast = transmission_engine.trace_transmission_chain("EVT_MIDEAST_ESC")
    assert len(trace_mideast["conflicting_evidence"]) >= 1


# ── TEST GROUP 6: WHY? INSPECTOR PAYLOAD ──────────────────────────────────────

def test_edge_why_inspector():
    """
    Verifies that get_edge_inspector returns full econometric provenance:
    sample size, confidence interval, raw source citation, calculation formula, and caveats.
    """
    inspector = transmission_engine.get_edge_inspector("EDGE_SEC_OMC_BPCL")
    assert inspector is not None
    assert inspector["edge_id"] == "EDGE_SEC_OMC_BPCL"
    assert inspector["source_node"]["id"] == "SEC_OMC"
    assert inspector["target_node"]["id"] == "BPCL"
    assert inspector["coefficient"] == -0.85
    assert inspector["sample_size"] == 252
    assert "lower_95" in inspector["confidence_interval"]
    assert "upper_95" in inspector["confidence_interval"]
    assert "Note 34" in inspector["source"]
    assert len(inspector["caveats"]) >= 2
    assert "Historical statistical beta represents conditional association" in inspector["caveats"][0]


# ── TEST GROUP 7: PHASE 6, 7, 8 INTEGRATIONS ─────────────────────────────────

def test_phase6_anomaly_enrichment():
    """Verifies that Phase 6 statistical anomalies are properly decorated onto canonical nodes."""
    res = transmission_engine.enrich_with_anomalies()
    assert res["enriched_node_count"] >= 35
    for node in res["nodes"]:
        assert "anomaly_zscore" in node
        assert "anomaly_severity" in node
        assert "anomaly_status" in node


def test_phase7_scenario_propagation():
    """Verifies that transmission edges feed into Phase 7 scenario propagation parameters."""
    res = transmission_engine.to_scenario_propagation("BRENT", 20.0)
    assert res["scenario_integration_status"] == "READY_FOR_PHASE_7"
    assert res["shock_magnitude"] == 20.0
    assert "connected_edge_count" in res
    assert "propagated_company_shocks" in res


def test_phase8_event_mapping():
    """Verifies that detected global events map to candidate transmission chains."""
    trace = transmission_engine.map_event_to_transmission_chains("EVT_MIDEAST_ESC")
    assert trace["event_id"] == "EVT_MIDEAST_ESC"
    assert trace["status"] in ("COMPLETE", "PARTIALLY_SUPPORTED")
    assert trace["node_count"] > 0


# ── TEST GROUP 8: RESEARCH LEADS & NON-TRADE DISCLAIMER ───────────────────────

def test_research_leads_strict_non_signal():
    """
    Mandatory safety rule: Leads must have status RESEARCH_LEAD,
    and must never produce BUY/SELL signals or trade advice.
    """
    leads = transmission_engine.generate_transmission_leads()
    assert len(leads) >= 3

    for lead in leads:
        assert lead["lead_status"] == "RESEARCH_LEAD"
        assert "BUY" not in lead["lead_status"]
        assert "SELL" not in lead["lead_status"]
        assert "not a trade signal" in lead["disclaimer"].lower()
        assert "target_entity" in lead
        assert "shock_variable" in lead
        assert "direction" in lead


# ── TEST GROUP 9: FASTAPI HTTP API INTEGRATION ────────────────────────────────

def test_api_transmission_graph(client):
    """GET /api/transmission/graph returns nodes and edges with version 9.0.0."""
    res = client.get("/api/transmission/graph")
    assert res.status_code == 200
    data = res.json()
    assert data["node_count"] >= 35
    assert data["edge_count"] >= 25
    assert data["methodology_version"] == "9.0.0"


def test_api_transmission_chain(client):
    """GET /api/transmission/chain/{event_id} returns full trace."""
    res = client.get("/api/transmission/chain/EVT_MIDEAST_ESC")
    assert res.status_code == 200
    data = res.json()
    assert data["event_id"] == "EVT_MIDEAST_ESC"
    assert data["status"] in ("COMPLETE", "PARTIALLY_SUPPORTED")
    assert len(data["nodes"]) > 0


def test_api_transmission_node(client):
    """GET /api/transmission/node/{node_id} retrieves node attributes or 404."""
    res = client.get("/api/transmission/node/RES_BRENT")
    assert res.status_code == 200
    assert res.json()["node_id"] == "RES_BRENT"

    res_404 = client.get("/api/transmission/node/NON_EXISTENT_NODE")
    assert res_404.status_code == 404


def test_api_transmission_inspector(client):
    """GET /api/transmission/inspector/{edge_id} returns Why? inspector audit."""
    res = client.get("/api/transmission/inspector/EDGE_SEC_OMC_BPCL")
    assert res.status_code == 200
    data = res.json()
    assert data["edge_id"] == "EDGE_SEC_OMC_BPCL"
    assert data["sample_size"] == 252
    assert "confidence_interval" in data


def test_api_transmission_leads(client):
    """GET /api/transmission/leads returns structured institutional leads."""
    res = client.get("/api/transmission/leads")
    assert res.status_code == 200
    data = res.json()
    assert data["count"] >= 3
    assert data["status"] == "RESEARCH_LEAD"


def test_api_transmission_offsetting(client):
    """GET /api/transmission/offsetting/{shock_node} returns countervailing channels."""
    res = client.get("/api/transmission/offsetting/MACRO_USDINR")
    assert res.status_code == 200
    data = res.json()
    assert len(data["offsetting_channels"]) > 0


def test_api_transmission_diagnostics(client):
    """GET /api/transmission/diagnostics returns telemetry and system health."""
    res = client.get("/api/transmission/diagnostics")
    assert res.status_code == 200
    data = res.json()
    assert data["total_canonical_nodes"] >= 35
    assert data["total_canonical_edges"] >= 25
    assert data["system_health"] == "VERIFIED_OPERATIONAL"
