import json
import unittest
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory

from src.page_health import build_page_health


class PageHealthTests(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.data = Path(temporary.name)
        self.at = datetime.fromisoformat("2026-12-15T21:00:00+05:30")

    def put(self, name, value):
        (self.data / name).write_text(json.dumps(value), encoding="utf-8")

    def view(self, rows=None):
        return build_page_health(self.data, rows or [], checked_at=self.at)["pages"]

    def test_bad_saved_close_never_gets_fresh_label(self):
        self.put("indices.json", {
            "timestamp": "2026-12-15T13:13:00+05:30",
            "data": [{"symbol": "^NSEI", "session": "2026-12-15", "value": 25968.65}],
        })
        market = self.view()["markets"]["nifty_close"]
        self.assertEqual(market["status"], "pre_close")
        self.assertEqual(market["observed_on"], "2026-12-15")
        self.assertIsNone(market["last_successful_fetch_at"])
        self.assertFalse(market["verified_exchange_close"])

    def test_saved_archive_keeps_declared_source_and_fetch_timestamp(self):
        url = "https://www.niftyindices.com/Daily_Snapshot/ind_close_all_15122026.csv"
        self.put("indices.json", {
            "timestamp": "2026-12-15T16:15:00+05:30",
            "fetched_at": "2026-12-15T16:14:00+05:30",
            "verification": "official_close",
            "source": url,
            "data": [{"symbol": "^NSEI", "session": "2026-12-15", "value": 25900.6}],
        })
        quote = self.view()["markets"]["nifty_close"]
        self.assertEqual(quote["source"], url)
        self.assertEqual(quote["last_successful_fetch_at"], "2026-12-15T16:14:00+05:30")
        self.assertEqual(quote["declared_verification"], "official_close")
        self.assertFalse(quote["verified_exchange_close"])

    def test_past_valid_close_is_stale_after_next_session(self):
        self.put("indices.json", {
            "timestamp": "2026-12-14T16:00:00+05:30",
            "data": [{"symbol": "^NSEI", "session": "2026-12-14", "value": 25968.65}],
        })
        market = self.view()["home"]["nifty_close"]
        self.assertEqual(market["status"], "stale")
        self.assertEqual(market["expected_on"], "2026-12-15")

    def test_year_rollover_and_holiday_health(self):
        self.put("indices.json", {
            "timestamp": "2026-12-31T16:00:00+05:30",
            "data": [{"symbol": "^NSEI", "session": "2026-12-31", "value": 25000}],
        })
        self.at = datetime.fromisoformat("2027-01-01T10:00:00+05:30")
        self.assertEqual(self.view()["home"]["nifty_close"]["status"], "session_matches")
        self.at = datetime.fromisoformat("2027-01-01T17:00:00+05:30")
        self.assertEqual(self.view()["home"]["nifty_close"]["status"], "stale")
        self.assertEqual(self.view()["markets"]["nifty_close"]["expected_on"], "2027-01-01")
        self.put("indices.json", {
            "timestamp": "2027-01-25T16:00:00+05:30",
            "data": [{"symbol": "^NSEI", "session": "2027-01-25", "value": 25000}],
        })
        self.at = datetime.fromisoformat("2027-01-26T17:00:00+05:30")
        self.assertEqual(self.view()["home"]["nifty_close"]["status"], "session_matches")

    def test_due_release_and_archive_check_are_distinct(self):
        self.put("economy-releases.json", {"checkedOn": "2026-12-13", "releases": [
            {"publishedOn": "2026-11-12", "next": {"date": "2026-12-14"},
             "observations": [{"series": "cpi", "period": "2026-10-31", "status": "provisional", "value": 6.09}]},
            {"publishedOn": "2026-12-16",
             "observations": [{"series": "cpi", "period": "2026-11-30", "status": "provisional"}]},
        ]})
        reading = self.view()["economy"]["cpi"]
        self.assertEqual(reading["status"], "release_due")
        self.assertEqual(reading["observed_on"], "2026-10-31")
        self.assertEqual(reading["expected_on"], "2026-12-14")
        self.assertEqual(reading["source_checked_on"], "2026-12-13")
        self.assertIsNone(reading["last_successful_fetch_at"])

    def test_replay_and_provider_data_not_presented_as_live(self):
        pages = self.view([
            {"id": "gold", "benchmark": "COMEX (GC=F)", "usd_price": 3500, "as_of": "2026-12-05"},
            {"id": "zinc", "benchmark": "Unverified proxy", "usd_price": 25, "as_of": "2026-12-15"},
        ])
        self.assertEqual(pages["global_risk"]["oil_replay"]["status"], "historical")
        self.assertEqual(pages["global_risk"]["oil_replay"]["observed_on"], "2026-12-10")
        self.assertEqual(pages["global_risk"]["oil_replay"]["first_observed_on"], "2026-12-07")
        self.assertEqual(pages["commodities"]["futures"]["gold"]["status"], "stale")
        self.assertEqual(pages["commodities"]["futures"]["zinc"]["status"], "unavailable")
        self.assertEqual(pages["commodities"]["domestic_quotes"]["status"], "unavailable")

    def test_missing_files_remain_missing(self):
        pages = self.view()
        self.assertEqual(pages["home"]["nifty_close"]["status"], "missing")
        self.assertEqual(pages["markets"]["sectors"]["status"], "unavailable")
        self.assertEqual(pages["economy"]["repo"]["status"], "unavailable")


if __name__ == "__main__":
    unittest.main()
