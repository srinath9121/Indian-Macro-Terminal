import datetime
import unittest
from unittest.mock import Mock, patch

from scripts import sync_eod_data as sync


SESSION = datetime.date(2026, 12, 15)
REPORT = """Index Name,Index Date,Closing Index Value,Points Change,Change(%)
Nifty 50,15-12-2026,25001.25,-25.25,-0.10
Nifty Bank,15-12-2026,64000,30,0.05
India VIX,15-12-2026,14.29,0.13,0.92
"""


class OfficialCloseGuardTests(unittest.TestCase):
    def test_pre_close_does_not_request_or_publish(self):
        with patch.object(sync, "NOW", datetime.datetime(2026, 12, 15, 13, 13, tzinfo=sync.IST)), \
             patch.object(sync, "requests") as provider:
            with self.assertRaisesRegex(RuntimeError, "No completed exchange session"):
                sync.fetch_indices_snapshot()
            provider.get.assert_not_called()

    def test_post_close_uses_dated_exchange_report(self):
        provider = Mock()
        provider.get.return_value.text = REPORT
        instant = datetime.datetime(2026, 12, 15, 15, 45, tzinfo=sync.IST)
        with patch.object(sync, "NOW", instant), patch.object(sync, "requests", provider), \
             patch.object(sync.datetime, "datetime", wraps=datetime.datetime) as clock:
            clock.now.return_value = instant.astimezone(datetime.UTC)
            snapshot = sync.fetch_indices_snapshot()
        self.assertEqual(snapshot["verification"], "official_close")
        self.assertTrue(snapshot["source"].endswith("_15122026.csv"))
        self.assertEqual(snapshot["data"][0]["value"], 25001.25)
        self.assertEqual({row["session"] for row in snapshot["data"]}, {SESSION.isoformat()})

    def test_bad_or_incomplete_report_is_rejected(self):
        for report in (
            REPORT.replace("15-12-2026", "14-12-2026", 1),
            REPORT.replace("25001.25", "NaN"),
            REPORT.replace("Nifty Bank", "Another Index"),
            REPORT + REPORT.splitlines()[1] + "\n",
        ):
            with self.subTest(report=report):
                with self.assertRaises(ValueError):
                    sync.parse_official_closes(report, SESSION)
