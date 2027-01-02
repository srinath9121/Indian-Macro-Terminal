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


def test_repeated_daily_observations_are_not_distinct_alerts():
    symbols = {"ADANIPOWER": 3.06, "ADANIGREEN": 2.45,
               "ADANIENSOL": 2.27, "ATGL": 2.70}
    rows = [
        {"stock": f"{symbol}.NS", "event": f"Daily price rose {pct:+.2f}%",
         "severity": "MEDIUM", "observed_on": "2026-12-31",
         "generated_at": f"2027-01-02T08:{i:02d}:00+05:30"}
        for i in range(13) for symbol, pct in symbols.items()
    ][:50]
    result = response({"minute_alerts": rows})
    assert result["total"] == 4
    assert result["medium_count"] == 4
    assert {a["category"] for a in result["alerts"]} == {"Market"}
    assert len({a["id"] for a in result["alerts"]}) == 4
    assert {a["id"] for a in response({"minute_alerts": rows[::-1]})["alerts"]} == {
        a["id"] for a in result["alerts"]
    }


def test_scans_preserve_first_record_and_allow_next_session():
    from src.alert_records import merge_alert_history, scan_daily_price_alerts

    first = "2027-01-02T07:48:01+05:30"
    later = "2027-01-02T08:03:43+05:30"
    prices = {"ADANIGREEN": {"pct": 2.45, "observed_on": "2026-12-31"},
              "ADANIENT": {"pct": -3.5, "observed_on": "2026-12-31"},
              "ACC": {"pct": 0.18, "observed_on": "2026-12-31"},
              "INVALID": {"pct": 3.0, "observed_on": "not-a-date"}}
    records, observed = scan_daily_price_alerts(prices, first)
    assert observed == 3
    assert len(records) == 2
    history = merge_alert_history([], records)
    for _ in range(20):
        repeated, _ = scan_daily_price_alerts(prices, later)
        history = merge_alert_history(history, repeated)
    assert history == records
    prices["ADANIGREEN"]["observed_on"] = "2027-01-01"
    next_records, _ = scan_daily_price_alerts(prices, later)
    history = merge_alert_history(history, next_records)
    assert len(history) == 3
    assert history[0]["observed_on"] == "2027-01-01"
    assert history[1]["generated_at"] == first
    result = response({"minute_alerts": history})
    assert result["high_count"] == 1
    assert {row["category"] for row in result["alerts"]} == {"Market"}


def test_alert_counts_match_the_bounded_returned_records():
    rows = [{"stock": f"STOCK{i}.NS",
             "event": "Daily price rose +2.00%",
             "severity": "MEDIUM", "observed_on": "2026-12-31"}
            for i in range(50)]
    result = response({"minute_alerts": rows,
                       "market": {"INDIAVIX": {"price": 23, "observed_on": "2026-12-31"}}})
    assert result["total"] == result["count"] == len(result["alerts"]) == 50
    assert result["high_count"] + result["medium_count"] + result["low_count"] == 50
