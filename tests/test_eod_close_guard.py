import datetime
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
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

    def test_after_regular_close_still_waits_for_official_report_window(self):
        instant = datetime.datetime(2026, 12, 15, 15, 59, tzinfo=sync.IST)
        with patch.object(sync, "NOW", instant), patch.object(sync, "requests") as provider:
            with self.assertRaisesRegex(RuntimeError, "held until 16:00 IST"):
                sync.fetch_indices_snapshot()
            provider.get.assert_not_called()

    def test_post_close_uses_dated_exchange_report(self):
        provider = Mock()
        provider.get.return_value.text = REPORT
        instant = datetime.datetime(2026, 12, 15, 16, 15, tzinfo=sync.IST)
        with patch.object(sync, "NOW", instant), patch.object(sync, "requests", provider), \
             patch.dict(sync.os.environ, {"GITHUB_RUN_ID": "42", "GITHUB_RUN_ATTEMPT": "2"}), \
             patch.object(sync.datetime, "datetime", wraps=datetime.datetime) as clock:
            clock.now.return_value = instant.astimezone(datetime.UTC)
            snapshot = sync.fetch_indices_snapshot()
        self.assertEqual(snapshot["verification"], "official_close")
        self.assertEqual(snapshot["publication"], {"run_id": "42", "run_attempt": "2"})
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

    def test_provider_failure_does_not_block_official_close(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "sectors.json").write_text('{"prior":true}', encoding="utf-8")
            official = {"source": "https://example.test/official", "data": [{"value": 25001.25}]}
            with patch.object(sync, "FRONTEND_DATA_DIR", folder), \
                 patch.object(sync, "fetch_indices_snapshot", return_value=official), \
                 patch.object(sync, "fetch_sectors_snapshot", side_effect=RuntimeError("no sectors")), \
                 patch.object(sync, "fetch_movers_snapshot", side_effect=RuntimeError("no movers")):
                sync.main([])
            self.assertEqual(json.loads((root / "indices.json").read_text(encoding="utf-8")), official)
            self.assertEqual(json.loads((root / "sectors.json").read_text(encoding="utf-8")), {"prior": True})
            self.assertFalse((root / "movers.json").exists())

    def test_unverified_official_close_does_not_touch_saved_files(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "indices.json"
            path.write_text('{"prior":true}', encoding="utf-8")
            with patch.object(sync, "FRONTEND_DATA_DIR", folder), \
                 patch.object(sync, "fetch_indices_snapshot", side_effect=ValueError("missing index")), \
                 patch.object(sync, "fetch_sectors_snapshot") as optional:
                with self.assertRaisesRegex(ValueError, "missing index"):
                    sync.main([])
                optional.assert_not_called()
            self.assertEqual(path.read_text(encoding="utf-8"), '{"prior":true}')

    def test_official_stage_does_not_run_optional_code(self):
        with patch.object(sync, "save_official_close") as official, \
             patch.object(sync, "save_optional_snapshots") as optional:
            sync.main(["--stage", "official"])
        official.assert_called_once_with()
        optional.assert_not_called()

    def test_transient_exchange_failure_retries(self):
        class ConnectionError(Exception):
            pass

        class Timeout(Exception):
            pass

        class HTTPError(Exception):
            pass

        provider = Mock()
        provider.exceptions.ConnectionError = ConnectionError
        provider.exceptions.Timeout = Timeout
        provider.exceptions.HTTPError = HTTPError
        response = Mock()
        response.text = REPORT
        provider.get.side_effect = [Timeout(), response]
        instant = datetime.datetime(2026, 12, 15, 16, 15, tzinfo=sync.IST)
        with patch.object(sync, "NOW", instant), patch.object(sync, "requests", provider), \
             patch.object(sync.time, "sleep") as sleep:
            snapshot = sync.fetch_indices_snapshot()
        self.assertEqual(snapshot["data"][0]["value"], 25001.25)
        self.assertEqual(provider.get.call_count, 2)
        sleep.assert_called_once_with(10)
