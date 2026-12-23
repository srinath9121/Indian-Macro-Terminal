"""Alert snapshots must describe scan coverage without inventing event time."""
import asyncio
from unittest.mock import patch

from src import server


def response(state):
    with patch.object(server, "GLOBAL_STATE", state):
        return asyncio.run(server.api_alerts())


def test_unavailable_scan_not_quiet_even_with_market_batch_time():
    result = response({"last_sync": "2026-12-22T16:30:00+05:30"})
    assert result["scan_status"] == "unavailable"
    assert result["scan_at"] is None
    assert result["alerts"] == []


def test_partial_scan_and_retained_alert_keep_generation_and_observation():
    result = response({
        "last_sync": "2026-12-22T16:30:00+05:30",
        "alert_scan_at": "2026-12-22T16:29:00+05:30",
        "alert_scan_observed": 3, "alert_scan_expected": 10,
        "minute_alerts": [
            {"stock": "ADANIENT.NS", "event": "Fell -2.4%", "severity": "HIGH",
             "generated_at": "2026-12-21T16:29:00+05:30", "observed_on": "2026-12-21"},
            {"stock": "ADANIPORTS.NS", "event": "Fell -2.4%", "severity": "MEDIUM", "time": "16:29"},
        ],
    })
    assert result["scan_status"] == "partial"
    assert result["observed_stocks"] == 3
    assert result["alerts"][0]["timestamp"] == "2026-12-21T16:29:00+05:30"
    assert result["alerts"][0]["observed_on"] == "2026-12-21"
    assert result["alerts"][1]["timestamp"] is None


def test_complete_scan_with_no_alerts_is_distinct_from_unknown_scan():
    result = response({
        "last_sync": "2026-12-22T16:30:00+05:30",
        "alert_scan_at": "2026-12-22T16:29:00+05:30",
        "alert_scan_observed": 10, "alert_scan_expected": 10,
    })
    assert result["scan_status"] == "complete"
    assert result["total"] == 0
