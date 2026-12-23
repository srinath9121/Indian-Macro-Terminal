"""Run Ledger's checks are deterministic and need no market-data or AI credentials."""
import json
import subprocess
import sys
import unittest
from datetime import UTC, date, datetime
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts.run_ledger import audit, expected_session, publication_status, validate_official_snapshot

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

    def test_2027_rollover_and_weekend(self):
        for day, hour, expected in (
            (1, 9, date(2026, 12, 31)),
            (1, 13, date(2027, 1, 1)),
            (2, 13, date(2027, 1, 1)),
            (4, 13, date(2027, 1, 4)),
        ):
            with self.subTest(day=day, hour=hour):
                self.assertEqual(expected_session(datetime(2027, 1, day, hour, tzinfo=UTC)), expected)

    def test_2027_exchange_holidays_expect_last_regular_session(self):
        for month, day, expected_day in (
            (1, 26, 25), (3, 10, 9), (3, 22, 19), (3, 26, 25),
            (4, 14, 13), (4, 15, 13), (4, 19, 16), (5, 17, 14),
            (6, 16, 15), (10, 29, 28),
        ):
            with self.subTest(month=month, day=day):
                self.assertEqual(expected_session(datetime(2027, month, day, 13, tzinfo=UTC)),
                                 date(2027, month, expected_day))

    def test_unverified_calendar_does_not_guess(self):
        self.assertIsNone(expected_session(datetime(2028, 1, 1, 13, tzinfo=UTC)))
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

    def test_workflow_receipt_requires_current_run_identity_and_official_source(self):
        as_of = datetime(2026, 12, 11, 11, 0, tzinfo=UTC)
        row = self.check_row()
        row.update(
            publication={"run_id": "42", "run_attempt": "2"},
            verification="official_close",
            source="https://www.niftyindices.com/Daily_Snapshot/ind_close_all_11122026.csv",
        )
        for args, changes, status in [
            (("success", "42", "2"), {}, "published_by_run"),
            (("success", "42", "2"), {"source": "https://archives.nseindia.com/content/indices/ind_close_all_11122026.csv"}, "published_by_run"),
            (("success", "42", "2"), {"source": "https://archives.nseindia.com/content/indices/ind_close_all_10122026.csv"}, "unverified_source"),
            (("success", "42", "1"), {}, "run_not_matched"),
            (("success", "43", "2"), {}, "run_not_matched"),
            (("success", "42", "2"), {"publication": None}, "run_not_matched"),
            (("success", "", "2"), {}, "missing_run_identity"),
            (("success", "42", "2"), {"status": "unverified_calendar"}, "snapshot_not_fresh"),
            (("success", "42", "2"), {"status": "stale"}, "snapshot_not_fresh"),
            (("success", "42", "2"), {"source": "https://example.test/close.csv"}, "unverified_source"),
            (("success", "42", "2"), {"saved_at": "2026-12-11T10:59:59+00:00"}, "snapshot_predates_run"),
            (("failure", "42", "2"), {}, "upstream_not_successful"),
            (("cancelled", "42", "2"), {}, "upstream_not_successful"),
        ]:
            with self.subTest(args=args, changes=changes):
                self.assertEqual(publication_status({**row, **changes}, as_of, *args), status)

    def test_publication_cli_requires_commit_and_reports_price(self):
        self.path.write_text(json.dumps({
            "timestamp": SAVED,
            "data": [{"symbol": "^NSEI", "session": "2026-12-11", "value": 25921.8}],
            "publication": {"run_id": "42", "run_attempt": "2"},
            "verification": "official_close",
            "source": "https://www.niftyindices.com/Daily_Snapshot/ind_close_all_11122026.csv",
        }), encoding="utf8")
        cmd = [sys.executable, "-m", "scripts.run_ledger", "--snapshot", str(self.path),
               "--as-of", "2026-12-11T11:00:00+00:00", "--sync-conclusion", "success",
               "--sync-run-id", "42", "--sync-run-attempt", "2"]
        without = subprocess.run(cmd, capture_output=True, text=True, check=False)
        self.assertEqual(without.returncode, 3)
        self.assertEqual(json.loads(without.stdout)["publication_status"], "missing_data_commit")
        with_commit = subprocess.run(cmd + ["--snapshot-commit", "a" * 40],
                                     capture_output=True, text=True, check=False)
        self.assertEqual(with_commit.returncode, 0)
        receipt = json.loads(with_commit.stdout)
        self.assertEqual(receipt["close"], 25921.8)
        self.assertEqual(receipt["snapshot_commit"], "a" * 40)

    def test_failed_sync_can_have_a_fresh_file_without_publishing(self):
        self.check_row()
        run = subprocess.run(
            [sys.executable, "-m", "scripts.run_ledger", "--snapshot", str(self.path),
             "--expected-session", FRIDAY.isoformat(), "--sync-conclusion", "failure",
             "--sync-run-id", "42", "--sync-run-attempt", "1"],
            capture_output=True, text=True, check=False,
        )
        self.assertEqual(run.returncode, 3, run.stderr)
        receipt = json.loads(run.stdout)
        self.assertEqual(receipt["status"], "fresh")
        self.assertEqual(receipt["publication_status"], "upstream_not_successful")

    def test_cli_fails_for_stale_data_and_still_prints_receipt(self):
        self.check_row("2026-12-10")
        run = subprocess.run([sys.executable, "-m", "scripts.run_ledger",
                              "--snapshot", str(self.path),
                              "--expected-session", FRIDAY.isoformat()],
                             capture_output=True, text=True, check=False)
        self.assertEqual(run.returncode, 1, run.stderr)
        self.assertEqual(json.loads(run.stdout)["status"], "stale")


class OfficialSnapshotStructureTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "indices.json"

    def candidate(self):
        return {
            "data": [
                {"symbol": "^NSEI", "name": "NIFTY 50", "session": FRIDAY.isoformat(),
                 "value": 25000, "change": -10, "pChange": -0.04},
                {"symbol": "^NSEBANK", "name": "NIFTY BANK", "session": FRIDAY.isoformat(),
                 "value": 64000, "change": 30, "pChange": 0.05},
                {"symbol": "^INDIAVIX", "name": "INDIA VIX", "session": FRIDAY.isoformat(),
                 "value": 14.29, "change": 0.13, "pChange": 0.92},
            ],
            "source": "https://www.niftyindices.com/Daily_Snapshot/ind_close_all_11122026.csv",
            "freshness": "EOD_SNAPSHOT",
            "verification": "official_close",
            "timestamp": SAVED,
            "fetched_at": SAVED,
        }

    def write(self, candidate):
        self.path.write_text(json.dumps(candidate), encoding="utf-8")

    def test_valid_historical_snapshot_is_allowed(self):
        self.write(self.candidate())
        self.assertEqual(validate_official_snapshot(self.path), FRIDAY)

    def test_official_archive_snapshot_must_match_exact_session(self):
        candidate = self.candidate()
        candidate["source"] = "https://archives.nseindia.com/content/indices/ind_close_all_11122026.csv"
        self.write(candidate)
        self.assertEqual(validate_official_snapshot(self.path), FRIDAY)
        candidate["source"] = candidate["source"].replace("11122026", "10122026")
        self.write(candidate)
        with self.assertRaisesRegex(ValueError, "dated official close source"):
            validate_official_snapshot(self.path)

    def test_rejects_missing_bank_nifty_even_if_nifty_is_fresh(self):
        candidate = self.candidate()
        candidate["data"].pop(1)
        self.write(candidate)
        self.assertEqual(audit(self.path, FRIDAY, SATURDAY)["status"], "fresh")
        with self.assertRaisesRegex(ValueError, "exactly Nifty 50"):
            validate_official_snapshot(self.path)

    def test_rejects_mismatched_duplicate_or_invalid_benchmarks(self):
        for change in (
            lambda c: c["data"][1].update(session="2026-12-10"),
            lambda c: c["data"].__setitem__(1, dict(c["data"][0])),
            lambda c: c["data"][2].update(name="NIFTY 50"),
            lambda c: c["data"][1].update(value=0),
            lambda c: c["data"][1].update(value=True),
            lambda c: c["data"][2].update(pChange=float("nan")),
            lambda c: c["data"][2].update(change=None),
            lambda c: c.update(source="https://www.niftyindices.com/Daily_Snapshot/ind_close_all_10122026.csv"),
            lambda c: c.update(verification="provider_snapshot"),
            lambda c: c.update(timestamp="2026-12-12T03:26:11"),
        ):
            candidate = self.candidate()
            change(candidate)
            self.write(candidate)
            with self.subTest(candidate=repr(candidate)):
                with self.assertRaises(ValueError):
                    validate_official_snapshot(self.path)

    def test_structure_cli_returns_nonzero_for_corrupt_data(self):
        cmd = [sys.executable, "-m", "scripts.run_ledger",
               "--snapshot", str(self.path), "--validate-structure"]
        candidate = self.candidate()
        self.write(candidate)
        passed = subprocess.run(cmd, capture_output=True, text=True, check=False)
        self.assertEqual(passed.returncode, 0, passed.stdout)
        candidate["data"].pop()
        self.write(candidate)
        failed = subprocess.run(cmd, capture_output=True, text=True, check=False)
        self.assertEqual(failed.returncode, 1, failed.stdout)
        self.assertIn("FAIL: invalid official snapshot", failed.stdout)


if __name__ == "__main__":
    unittest.main()
