"""
Test suite for Dynamic Global Risk HUD & Geospatial Transmission Map
Validates:
- GDELT Tension Index (GTI) calculation and non-zero mapping
- /api/gdelt/india-events response schema, geo_scores, and freshness
- /api/india-risk-score schema and factor breakdown
- Transmission corridor derivation from canonical events
- Non-causal co-movement attribution disclaimer
"""

import pytest
from starlette.testclient import TestClient
from src.server import app
from src.gdelt_fetcher import GDELTFetcher


@pytest.fixture
def client():
    return TestClient(app)


def test_gdelt_fetcher_tension_normalization():
    fetcher = GDELTFetcher()
    # Test neutral tone (0.0) -> should be 50.0 (moderate baseline, not 0.0)
    events_neutral = [{"country": "IN", "tone": 0.0}]
    score_neutral = fetcher.compute_india_gti(events_neutral, {})
    assert score_neutral == 50.0

    # Test negative tone (-5.0) -> elevated tension (75.0)
    events_negative = [{"country": "IN", "tone": -5.0}]
    score_negative = fetcher.compute_india_gti(events_negative, {})
    assert score_negative == 75.0

    # Test positive tone (+5.0) -> lower tension (25.0)
    events_positive = [{"country": "IN", "tone": 5.0}]
    score_positive = fetcher.compute_india_gti(events_positive, {})
    assert score_positive == 25.0


def test_api_gdelt_india_events_schema(client):
    res = client.get("/api/gdelt/india-events")
    assert res.status_code == 200
    data = res.json()
    assert "gti" in data
    assert "gti_label" in data
    assert "events" in data
    assert "geo_scores" in data
    assert "freshness" in data
    assert "timestamp" in data
    assert isinstance(data["geo_scores"], dict)
    assert data["freshness"] in ["LIVE", "RECENT", "STALE", "ERROR"]


def test_api_india_risk_score_schema(client):
    res = client.get("/api/india-risk-score")
    assert res.status_code == 200
    data = res.json()
    assert "irs" in data
    assert "zone" in data
    assert "mode" in data
    assert "factors" in data
    # No measured, calibrated IRS source is wired. A plausible default is not evidence.
    assert data["irs"] is None
    assert data["zone"] == "UNAVAILABLE"
    assert data["mode"] == "UNAVAILABLE"
    assert data["status"] == "UNAVAILABLE"
    assert data["updated_at"] is None


def test_transmission_graph_corridor_connectivity(client):
    res = client.get("/api/transmission/graph")
    assert res.status_code == 200
    data = res.json()
    assert "nodes" in data
    assert "edges" in data

    # Verify presence of essential geopolitical & resource nodes
    node_ids = {n["node_id"] for n in data["nodes"]}
    assert "EVT_MIDEAST_ESC" in node_ids
    assert "EVT_FED_TIGHTENING" in node_ids
    assert "RES_BRENT" in node_ids
    assert "MACRO_USDINR" in node_ids

    # Verify edge connecting Middle East to Brent crude
    mideast_edges = [
        e for e in data["edges"]
        if e["source_node"] == "EVT_MIDEAST_ESC" and e["target_node"] == "RES_BRENT"
    ]
    assert len(mideast_edges) >= 1
    edge = mideast_edges[0]
    assert edge["coefficient"] > 0
    assert "source" in edge
    assert "evidence_state" in edge


def test_structured_events_market_context_and_disclaimer(client):
    res = client.get("/api/events?limit=5")
    assert res.status_code == 200
    data = res.json()
    assert "events" in data
    assert "causal_disclaimer" in data
    assert "temporal" in data["causal_disclaimer"].lower()

    if data["events"]:
        evt = data["events"][0]
        assert "event_id" in evt
        assert "severity" in evt
        assert "evidence_state" in evt
