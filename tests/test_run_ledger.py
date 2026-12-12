"""Run Ledger's checks are deterministic and need no market-data or AI credentials."""
import json
import subprocess
import sys
import unittest
from datetime import UTC, date, datetime
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts.run_ledger import audit, expected_session

FRIDAY = date(2026, 12, 11)
SATURDAY = datetime(2026, 12, 12, 13, 0, tzinfo=UTC)
SAVED = "2026-12-12T03:26:11+00:00"


class RunLedgerTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "indices.json"

    def check_row(self, session="2026-12-11", *, value=25921.8, copies=1,
                  timestamp=SAVED, expected=FRIDAY):
        self.path.write_text(json.dumps({
            "timestamp": timestamp,
            "data": [{"symbol": "^NSEI", "session": session, "value": value}] * copies,
        }), encoding="utf-8")
        return audit(self.path, expected, SATURDAY)

    def test_saturday_expects_last_completed_friday(self):
        self.assertEqual(expected_session(SATURDAY), FRIDAY)

    def test_friday_before_close_expects_thursday(self):
        instant = datetime(2026, 12, 11, 9, 59, tzinfo=UTC)
        self.assertEqual(expected_session(instant), date(2026, 12, 10))

    def test_friday_after_close_expects_friday(self):
        instant = datetime(2026, 12, 11, 10, 15, tzinfo=UTC)
        self.assertEqual(expected_session(instant), FRIDAY)

    def test_exchange_holiday_expects_previous_session(self):
        instant = datetime(2026, 12, 25, 13, 0, tzinfo=UTC)
        self.assertEqual(expected_session(instant), date(2026, 12, 24))

    def test_unverified_calendar_does_not_guess(self):
        self.assertIsNone(expected_session(datetime(2027, 1, 1, 13, tzinfo=UTC)))
        self.assertEqual(self.check_row(expected=None)["status"], "unverified_calendar")

    def test_fresh_friday_snapshot_can_be_saved_saturday(self):
        row = self.check_row()
        self.assertEqual(row["status"], "fresh")
        self.assertEqual(row["observed_session"], "2026-12-11")
        self.assertEqual(row["saved_at"], SAVED)

    def test_recent_save_does_not_make_old_prices_fresh(self):
        self.assertEqual(self.check_row("2026-12-10")["status"], "stale")

    def test_newer_session_is_not_accepted(self):
        self.assertEqual(self.check_row("2026-12-14")["status"], "unexpected_session")

    def test_duplicate_is_not_accepted(self):
        self.assertEqual(self.check_row(copies=2)["status"], "invalid")

    def test_missing_row_has_own_status(self):
        self.assertEqual(self.check_row(copies=0)["status"], "missing")

    def test_missing_file_has_own_status(self):
        self.assertEqual(audit(self.path, FRIDAY, SATURDAY)["status"], "missing")

    def test_broken_json_is_not_accepted(self):
        self.path.write_text("{not-json}", encoding="utf-8")
        self.assertEqual(audit(self.path, FRIDAY, SATURDAY)["status"], "invalid")

    def test_bad_dates_and_close_are_not_accepted(self):
        self.assertEqual(self.check_row("2012-13-45")["status"], "invalid")
        self.assertEqual(self.check_row(timestamp="2026-12-12T03:26:11")["status"], "invalid")
        for value in (None, False, -1, "not-measured", float("nan"), float("inf")):
            with self.subTest(value=value):
                self.assertEqual(self.check_row(value=value)["status"], "invalid")

    def test_cli_fails_for_stale_data_and_still_prints_receipt(self):
        self.check_row("2026-12-10")
        run = subprocess.run([sys.executable, "-m", "scripts.run_ledger",
                              "--snapshot", str(self.path),
                              "--expected-session", FRIDAY.isoformat()],
                             capture_output=True, text=True, check=False)
        self.assertEqual(run.returncode, 1, run.stderr)
        self.assertEqual(json.loads(run.stdout)["status"], "stale")


if __name__ == "__main__":
    unittest.main()
