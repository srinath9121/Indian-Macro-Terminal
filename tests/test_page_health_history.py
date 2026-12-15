import json
import sqlite3
import subprocess
import sys
import unittest
from contextlib import closing
from datetime import UTC, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts.page_health_history import record_check
from src.page_health import build_page_health


class PageHealthHistoryTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.db = self.root / "page-health.sqlite3"
        self.now = datetime(2026, 12, 15, 15, 0, tzinfo=UTC)

    def payload(self, *, session="2026-12-15", saved_at="2026-12-15T16:15:00+05:30"):
        (self.root / "indices.json").write_text(json.dumps({
            "timestamp": saved_at, "source": "Yahoo Finance", "data": [{"symbol": "^NSEI", "session": session, "value": 25900.6}],
        }), encoding="utf-8")
        (self.root / "economy-releases.json").write_text(json.dumps({
            "checkedOn": "2026-12-15",
            "releases": [{"publishedOn": "2026-12-14",
                          "next": {"date": "2027-01-12"},
                          "observations": [{"series": "cpi", "period": "2026-11-30", "status": "provisional"}]}],
        }), encoding="utf-8")
        return build_page_health(self.root, [], checked_at=self.now)

    def check(self, run_id, *, offset=0, data=None, status=200, curl=0):
        return record_check(self.db, run_id=run_id, captured_at=self.now + timedelta(days=offset),
                            payload=data, http_status=status, curl_exit=curl)

    def rows(self, sql, args=()):
        with closing(sqlite3.connect(self.db)) as db:
            return db.execute(sql, args).fetchall()

    def test_stores_dates_separately_and_does_not_invent_fetch_time(self):
        receipt = self.check("run.1", data=self.payload())
        self.assertEqual(receipt["result"], "recorded")
        self.assertEqual(self.rows("""
            SELECT status, expected_on, observed_on, last_successful_fetch_at, source, access
            FROM dataset_health WHERE page='markets' AND dataset='nifty_close'
        """), [("session_matches", "2026-12-15", "2026-12-15", None, "Yahoo Finance", "saved_snapshot")])
        self.assertEqual(self.rows("SELECT count(DISTINCT page) FROM dataset_health"), [(5,)])
        self.assertEqual(self.rows("""
            SELECT observed_on, expected_on FROM dataset_health WHERE page='economy' AND dataset='cpi'
        """), [("2026-11-30", "2027-01-12")])

    def test_older_than_thirty_days_are_deleted_with_child_rows(self):
        payload = self.payload()
        self.check("expired", offset=-31, data=payload)
        self.check("at-cutoff", offset=-30, data=payload)
        self.check("today", data=payload)
        self.assertEqual(self.rows("SELECT run_id FROM health_checks ORDER BY run_id"),
                         [("at-cutoff",), ("today",)])
        self.assertEqual(self.rows("SELECT DISTINCT run_id FROM dataset_health ORDER BY run_id"),
                         [("at-cutoff",), ("today",)])

    def test_preclose_and_transport_failure_both_leave_a_receipt(self):
        receipt = self.check("preclose", data=self.payload(saved_at="2026-12-15T13:13:00+05:30"))
        self.assertEqual(receipt["result"], "market_check_failed")
        receipt = self.check("offline", data=None, status=None, curl=28)
        self.assertEqual(receipt["result"], "request_failed")
        self.assertEqual(self.rows("SELECT count(*) FROM dataset_health WHERE run_id='offline'"), [(0,)])
        self.assertEqual(self.rows("SELECT server_checked_at FROM health_checks WHERE run_id='offline'"), [(None,)])

    def test_repeating_an_attempt_does_not_duplicate_or_restamp_it(self):
        self.check("attempt", data=self.payload())
        second = self.check("attempt", offset=1, status=503)
        self.assertEqual(second["result"], "recorded")
        self.assertEqual(self.rows("SELECT count(*), min(captured_at) FROM health_checks"),
                         [(1, "2026-12-15T15:00:00+00:00")])

    def test_bad_schema_is_a_failure_not_a_fake_page_record(self):
        receipt = self.check("wrong-schema", data={"schema_version": 1, "checked_at": self.now.isoformat(), "pages": {}})
        self.assertEqual(receipt["result"], "invalid_response")
        self.assertEqual(self.rows("SELECT count(*) FROM dataset_health"), [(0,)])

    def test_cli_failure_exit_still_saves_sqlite_and_summary(self):
        summary = self.root / "summary.md"
        run = subprocess.run([sys.executable, "-m", "scripts.page_health_history",
                              "--db", str(self.db), "--response", str(self.root / "no-response.json"),
                              "--run-id", "transport.1", "--http-status", "503", "--summary", str(summary)],
                             capture_output=True, text=True)
        self.assertEqual(run.returncode, 3, run.stderr)
        self.assertEqual(self.rows("SELECT result FROM health_checks"), [("request_failed",)])
        self.assertIn("Stored audit attempts: **1**", summary.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
