import asyncio
from datetime import datetime
from unittest.mock import patch

from src import server


def test_adani_quotes_require_source_session_and_valid_price():
    date = datetime.now(server.IST).date().isoformat()
    rows = {
        "ADANIENT": {"price": 1234.5, "change": None, "pct": None, "quote_source": "yahoo_daily",
                     "observed_on": date, "danger_score": 25, "decision": "BUY", "causal_chain": "unsupported"},
        "NO_DATE": {"price": 120, "quote_source": "yahoo_daily"},
        "NO_SOURCE": {"price": 120, "observed_on": date},
        "BAD_PRICE": {"price": 0, "quote_source": "yahoo_daily", "observed_on": date},
        "FUTURE": {"price": 120, "quote_source": "yahoo_daily", "observed_on": "2099-01-01"},
    }
    with patch.dict(server.GLOBAL_STATE, {"adani_prices": rows}):
        response = asyncio.run(server.api_adani())
        alias = asyncio.run(server.api_adani_stocks())
    assert response["count"] == 1
    row, = response["stocks"]
    assert row == {"symbol": "ADANIENT", "price": 1234.5, "change": None, "pct_change": None,
                   "direction": None, "source": "Yahoo Finance", "kind": "daily_bar", "observed_on": date}
    assert alias["stocks"] == [{**row, "pctChange": None}]


def test_empty_adani_cache_is_empty_not_seeded():
    with patch.dict(server.GLOBAL_STATE, {"adani_prices": {}}):
        assert asyncio.run(server.api_adani())["stocks"] == []
        assert asyncio.run(server.api_adani_stocks())["stocks"] == []

def test_public_anomaly_endpoints_do_not_execute_seeded_engine():
    with patch.object(server.anomaly_engine, "scan_monitored_universe", side_effect=AssertionError("seed scan executed")), \
         patch.object(server.anomaly_engine, "get_anomaly_inspector", side_effect=AssertionError("seed inspector executed")), \
         patch.object(server.anomaly_engine, "evaluate_asset", side_effect=AssertionError("seed evaluation executed")):
        scan = asyncio.run(server.api_anomalies_scan())
        assert scan["status"] == "UNAVAILABLE" and scan["anomalies"] == [] and scan["diagnostics"] is None
        assert asyncio.run(server.api_anomalies_clusters())["status"] == "UNAVAILABLE"
        assert asyncio.run(server.api_anomalies_diagnostics())["base_rate_pct"] is None
        assert asyncio.run(server.api_anomalies_inspector("BPCL"))["status"] == "UNAVAILABLE"
        assert asyncio.run(server.api_anomaly_asset("BPCL"))["status"] == "UNAVAILABLE"


def test_public_fundamental_snapshot_withholds_seeded_financial_facts():
    from src.contracts import CompanyFundamentalSnapshot
    seed = CompanyFundamentalSnapshot(symbol="BPCL", company_id="ID", name="BPCL", sector="Energy",
        industry="Oil", as_of_date="2026-12-23", latest_period_end="2025-03-31",
        latest_publication_date="2025-05-15", staleness_days=10, is_financial=False,
        revenue_ttm_cr=1234.5, debt_to_equity=0, interest_coverage=99,
        source_id="NSE_OFFICIAL_FILINGS")
    with patch.object(server.fundamental_engine, "get_company_snapshot", return_value=seed):
        response = asyncio.run(server.api_fundamentals_snapshot("BPCL"))
    assert response["symbol"] == "BPCL"
    assert response["data_status"] == "ILLUSTRATIVE_UNVERIFIED"
    assert response["source_id"] == "UNVERIFIED_SEEDED" and response["quality_state"] == "UNKNOWN"
    assert response["revenue_ttm_cr"] is None and response["debt_to_equity"] is None and response["interest_coverage"] is None
    assert response["latest_publication_date"] is None and response["exposures"] == []
