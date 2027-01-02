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


def test_global_brief_routes_are_independent_and_unknown_windows_rejected():
    client = TestClient(server.app)
    daily = {"window": "today", "status": "unavailable", "items": []}
    weekly = {"window": "week", "status": "ready", "items": [{"title": "Dated example"}]}
    with patch.object(server.brief_cache, "view", side_effect=lambda window: daily if window == "today" else weekly) as view:
        assert client.get("/api/global-brief/today").json() == daily
        assert client.get("/api/global-brief/week").json() == weekly
        assert client.get("/api/global-brief/invalid").status_code == 404
        assert [call.args for call in view.call_args_list] == [("today",), ("week",)]
