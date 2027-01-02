"""Regression checks for null values, dates, and public source provenance."""
from unittest.mock import patch
from fastapi.testclient import TestClient
from src import server


def test_missing_flows_are_not_zero_inflow_and_mismatched_sessions_stay_unavailable():
    rows = [{"category": "FII/FPI", "date": "22-Dec-2026"},
            {"category": "DII", "date": "21-Dec-2026", "netValue": "12"}]
    result = server.parse_institutional_flows(rows)
    assert result["fii"]["net_value"] is None
    assert result["fii"]["trend"] == "unavailable"
    assert result["dii"]["net_value"] == 12
    rows.append({"category": "FII", "date": "22-Dec-2026", "netValue": "0"})
    result = server.parse_institutional_flows(rows)
    assert result["fii"]["net_value"] == 0
    assert result["fii"]["trend"] == "neutral"
    assert result["dii"]["net_value"] is None


def test_provider_quote_never_uses_missing_values_or_refresh_timestamp():
    assert server.dated_provider_quote({"price": 83.5})["price"] is None
    row = server.dated_provider_quote({"quote_source": "yahoo_daily", "price": 99.0,
                                       "timestamp": "2026-12-22T19:30:00+05:30"})
    assert row["observed_on"] is None and row["pct_change"] is None
    assert row["source"] == "Yahoo Finance"
    assert row["freshness"] == "PROVIDER_SNAPSHOT"


def test_missing_market_flow_and_risk_fields_are_not_default_measurements():
    client = TestClient(server.app)
    with patch.object(server, "get_cached", return_value=None), patch.dict(server.GLOBAL_STATE, {"market": {}, "signals": {}}):
        overview = client.get("/api/market/overview").json()
        macro = client.get("/api/macro").json()
        assert overview["fiiFlows"]["netValue"] is None
        assert overview["fiiFlows"]["trend"] == "unavailable"
        assert overview["dataQuality"] == "UNAVAILABLE"
        assert macro["irs"]["score"] is None
        assert macro["brent_crude"]["price"] is None
        assert macro["usd_inr"]["pct_change"] is None
        assert client.get("/api/fii-history-chart").json() == []
    assert server.compute_smart_money("ADANIENT")["fii_holding_history"] == []
    assert server.compute_macro_pressure("ADANIENT")["macro_pressure_score"] is None


def test_admin_mutations_are_disabled_for_public_reader(monkeypatch):
    from src import security
    monkeypatch.setattr(security, "TERMINAL_ADMIN_KEY", "", raising=False)
    client = TestClient(server.app)
    for path in ("/api/fundamentals/restatement", "/api/baselines/eod-update", "/api/historical/compute"):
        # Do not let any real mutation run during a fail-before test.
        with patch.object(server.fundamental_engine, "save_restated_fact") as write_fact, \
             patch.object(server.baseline_store, "get_all_baselines", return_value=[]) as read_baselines, \
             patch.object(server.historical_engine, "build_and_persist_features") as compute:
            response = client.post(path, json={})
            assert response.status_code == 403, (path, response.status_code)
            assert not write_fact.called and not read_baselines.called and not compute.called


def test_admin_secret_not_accepted_from_query_or_wrong_header(monkeypatch):
    from src import security
    monkeypatch.setattr(security, "TERMINAL_ADMIN_KEY", "test-admin-secret", raising=False)
    client = TestClient(server.app)
    with patch.object(server.historical_engine, "build_and_persist_features", return_value={"success": True}) as compute:
        assert client.post("/api/historical/compute?api_key=test-admin-secret").status_code == 401
        assert client.post("/api/historical/compute", headers={"X-Terminal-Admin-Key": "wrong"}).status_code == 401
        assert not compute.called
        assert client.post("/api/historical/compute", headers={"X-Terminal-Admin-Key": "test-admin-secret"}).status_code == 200
        compute.assert_called_once()


def test_public_security_summary_never_exposes_incident_identifiers(monkeypatch):
    from src.security import SecurityAuditLedger
    ledger = SecurityAuditLedger()
    ledger.record_request("192.0.2.7", "GET", "/private-example", 400, 1,
                          cf_ray="private-ray", user_agent="private-agent")
    monkeypatch.setattr(server, "audit_ledger", ledger)
    result = TestClient(server.app).get("/api/security/audit")
    assert result.status_code == 200
    assert result.json()["recent_incident_count"] == 1
    for private in ("192.0.2.7", "/private-example", "private-ray", "private-agent"):
        assert private not in result.text


def test_unknown_api_is_real_404():
    response = TestClient(server.app).get("/api/nonexistent-release-probe")
    assert response.status_code == 404


def test_spa_file_guard_keeps_resolved_paths_inside_dist(tmp_path):
    from src.server import spa_response
    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.html").write_text("index")
    (dist / "data.json").write_text("{}")
    (tmp_path / "outside.txt").write_text("not public")
    assert spa_response("data.json", dist).path == dist / "data.json"
    assert spa_response("geo-map", dist).path == dist / "index.html"
    assert spa_response("../outside.txt", dist).status_code == 404
    (dist / "linked.txt").symlink_to(tmp_path / "outside.txt")
    assert spa_response("linked.txt", dist).status_code == 404


def test_opening_events_does_not_trigger_upstream_request():
    from unittest.mock import AsyncMock
    with patch.object(server.baseline_store, "list_structured_events", return_value=[]), \
         patch.object(server.event_engine, "process_and_sync_events", new_callable=AsyncMock) as refresh:
        result = TestClient(server.app).get("/api/events")
        assert result.status_code == 200
        assert result.json()["freshness"] == "UNAVAILABLE"
        refresh.assert_not_awaited()


def test_explicit_event_refresh_timeout_keeps_unavailable_and_respects_cooldown(monkeypatch):
    import asyncio
    from unittest.mock import AsyncMock
    monkeypatch.setattr(server, "_event_refresh_checked_at", None, raising=False)
    monkeypatch.setattr(server, "EVENT_REFRESH_TIMEOUT", 0.01, raising=False)
    async def slow(**kwargs):
        await asyncio.sleep(1)
    with patch.object(server.baseline_store, "list_structured_events", return_value=[]), \
         patch.object(server.event_engine, "process_and_sync_events", new=AsyncMock(side_effect=slow)) as refresh:
        client = TestClient(server.app)
        first = client.get("/api/events?refresh=true")
        assert first.status_code == 200
        assert first.json()["refresh_status"] == "timeout"
        assert first.json()["freshness"] == "UNAVAILABLE"
        second = client.get("/api/events?refresh=true")
        assert second.json()["refresh_status"] == "cooldown"
        refresh.assert_awaited_once()


def test_configured_reader_key_is_checked_from_header(monkeypatch):
    from src import security
    monkeypatch.setattr(security, "TERMINAL_API_KEY", "test-reader-key")
    client = TestClient(server.app)
    assert client.get("/api/events/clusters").status_code == 401
    assert client.get("/api/events/clusters", headers={"X-API-KEY": "wrong"}).status_code == 401
    assert client.get("/api/events/clusters", headers={"X-API-KEY": "test-reader-key"}).status_code == 200


def test_digital_metals_api_and_health_use_same_cached_quote():
    quote = {"source": "OroPocket", "source_url": "https://api.oropocket.com/public/prices",
             "status": "ready", "checked_at": "2027-01-02T04:15:00+00:00",
             "last_successful_fetch_at": "2027-01-02T04:15:00+00:00",
             "quoted_at": "2027-01-02T04:14:00+00:00",
             "quotes": {"gold": {"buy": 12900, "sell": 12500, "currency": "INR", "unit": "gram"},
                        "silver": {"buy": 155, "sell": 147, "currency": "INR", "unit": "gram"}}}
    client = TestClient(server.app)
    with patch.object(server.bullion_cache, "get", return_value=quote) as fetch, \
         patch.object(server.bullion_cache, "peek", return_value=quote):
        assert client.get("/api/commodities/digital-metals").json() == quote
        health = client.get("/api/health/pages").json()["pages"]["commodities"]
        assert health["domestic_quotes"]["status"] == "unavailable"
        assert health["digital_metals"]["status"] == "provider_quote"
        assert health["digital_metals"]["source_timestamp"] == quote["quoted_at"]
        fetch.assert_called_once()


def test_unvalidated_legacy_macro_endpoints_never_emit_fake_observations():
    """These are compatibility routes, not approved data feeds."""
    client = TestClient(server.app)
    routes = {
        "/api/macro/gst": ("gross_crore", "net_crore", "yoy_pct"),
        "/api/macro/power": ("peak_demand_gw", "peak_met_gw", "deficit_gw", "yoy_pct"),
        "/api/macro/monsoon": ("all_india_pct_of_normal", "districts_excess", "districts_deficient"),
        "/api/macro/fii-derivatives": ("index_futures_long", "index_futures_short", "net_contracts"),
        "/api/macro/max-pain": ("max_pain_strike", "spot_price", "distance_pct"),
    }
    with patch("requests.get", side_effect=OSError("offline")) as network, \
         patch("src.nse_session.nse_session_manager.get_session", side_effect=OSError("offline")) as session:
        for path, fields in routes.items():
            result = client.get(path).json()
            assert result["status"] == "UNAVAILABLE"
            assert result["is_live"] is False
            assert all(result.get(field) is None for field in fields)
        assert not network.called and not session.called


def test_public_audit_endpoint_enforces_local_rate_limit():
    """Isolated in-process requests: never send a production load test."""
    server.limiter.reset()
    try:
        client = TestClient(server.app)
        statuses = [client.get("/api/security/audit").status_code for _ in range(21)]
        assert statuses[:20] == [200] * 20
        assert statuses[-1] == 429
    finally:
        server.limiter.reset()


def test_public_research_requests_validate_input_before_computation():
    client = TestClient(server.app, raise_server_exceptions=False)
    with patch.object(server.investigator_engine, "investigate") as investigate, \
         patch.object(server.evidence_retrieval_engine, "retrieve") as retrieve:
        assert client.get("/api/investigator/query", params={"q": "x"*1001}).status_code == 400
        assert client.post("/api/evidence/retrieve", json={"query": "a", "top_k": "bad"}).status_code == 400
        assert client.post("/api/evidence/retrieve", json={"query": "a", "top_k": 5000}).status_code == 400
        assert not investigate.called and not retrieve.called


def test_investigator_get_has_same_bounded_rate_as_post():
    server.limiter.reset()
    try:
        client = TestClient(server.app)
        with patch.object(server.investigator_engine, "investigate", return_value={}) as engine:
            statuses = [client.get("/api/investigator/query", params={"q":"test"}).status_code for _ in range(16)]
            assert statuses[:15] == [200]*15 and statuses[-1] == 429
            assert engine.call_count == 15
    finally:
        server.limiter.reset()
