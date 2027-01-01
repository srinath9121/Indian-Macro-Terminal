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
        source = Path(__file__).parents[1] / "frontend/public/data"
        quote = {"timestamp": saved_at, "fetched_at": saved_at, "verification": "official_close",
                 "freshness": "EOD_SNAPSHOT", "source": "https://archives.nseindia.com/content/indices/ind_close_all_15122026.csv",
                 "data": [{"symbol": symbol, "name": name, "session": session, "value": 100, "change": 0, "pChange": 0}
                          for symbol, name in (("^NSEI", "NIFTY 50"), ("^NSEBANK", "NIFTY BANK"), ("^INDIAVIX", "INDIA VIX"))]}
        (self.root / "indices.json").write_text(json.dumps(quote))
        economy = json.loads((source / "economy-releases.json").read_text())
        economy["checkedOn"] = "2026-12-15"
        economy["releases"] = [r for r in economy["releases"] if r["publishedOn"] <= economy["checkedOn"]]
        (self.root / "economy-releases.json").write_text(json.dumps(economy))
        ledger = json.loads((source / "sector-review.json").read_text())
        rows = [r for r in ledger["observations"] if r["session"] == "2026-12-24"]
        for row in rows:
            row["session"] = "2026-12-15"
            row["recorded_at"] = "2026-12-15T16:05:00+05:30"
        (self.root / "sector-review.json").write_text(json.dumps({"version": 1, "observations": rows}))
        return build_page_health(self.root, [], checked_at=self.now)

    def test_due_day_before_first_intake_is_pending(self):
        self.payload()
        for hour, status in [(5, "scheduled_today"), (15, "release_due")]:
            moment = datetime(2027, 1, 12, hour, 0, tzinfo=UTC)
            data = build_page_health(self.root, [], checked_at=moment)
            self.assertEqual(data["pages"]["economy"]["cpi"]["status"], status)

    def test_meeting_window_is_distinct_from_a_missing_policy_review(self):
        self.payload()
        for day, status in [(3, "meeting_due"), (8, "review_overdue")]:
            moment = datetime(2027, 2, day, 12, 0, tzinfo=UTC)
            data = build_page_health(self.root, [], checked_at=moment)
            self.assertEqual(data["pages"]["economy"]["repo"]["status"], status)

    def test_missing_schedule_never_counts_as_current(self):
        self.payload()
        file = self.root / "economy-releases.json"
        archive = json.loads(file.read_text())
        latest = next(r for r in archive["releases"] if r["id"] == "cpi-2026-12-14")
        del latest["next"]
        file.write_text(json.dumps(archive))
        data = build_page_health(self.root, [], checked_at=self.now)
        self.assertEqual(data["pages"]["economy"]["cpi"]["status"], "schedule_unknown")
        self.assertEqual(self.check("missing-next", data=data)["result"], "cpi_needs_review")

    def test_old_or_inconsistent_receipt_cannot_pass_the_next_close(self):
        data = self.payload()
        self.assertEqual(self.check("cached", data=data, offset=1)["result"], "market_check_failed")
        data["pages"]["markets"]["benchmarks"]["observed_on"] = "2026-12-14"
        self.assertEqual(self.check("wrong-date", data=data)["result"], "market_check_failed")

    def test_required_macro_readings_and_benchmark_set(self):
        for key in ("food", "gdp", "repo"):
            data = self.payload()
            data["pages"]["economy"][key]["status"] = "unavailable"
            self.assertEqual(self.check(key, data=data)["result"], "macro_needs_review")
        file = self.root / "indices.json"
        quote = json.loads(file.read_text())
        quote["data"].pop()
        file.write_text(json.dumps(quote))
        data = build_page_health(self.root, [], checked_at=self.now)
        self.assertEqual(self.check("single-index", data=data)["result"], "market_check_failed")
        self.assertEqual(data["pages"]["markets"]["benchmarks"]["status"], "invalid")

    def test_sector_guard_prevents_false_success_and_keeps_history(self):
        for failure in ("stale", "incomplete", "unavailable", "unexpected_session", "unknown"):
            data = self.payload()
            data["pages"]["markets"]["sectors"]["status"] = failure
            receipt = self.check(failure, data=data)
            self.assertEqual(receipt["result"], "market_check_failed")
            self.assertIn(failure, receipt["detail"])
        data = self.payload()
        del data["pages"]["markets"]["sectors"]
        self.assertEqual(self.check("absent", data=data)["result"], "invalid_response")
        self.assertEqual(self.check("recovered", data=self.payload())["result"], "recorded")
        self.assertEqual(self.rows("SELECT count(*) FROM health_checks"), [(7,)])

    def test_health_requires_seven_distinct_valid_rows_even_with_matching_date(self):
        self.payload()
        file = self.root / "sector-review.json"
        full = json.loads(file.read_text())["observations"]
        for bad in [full[:1], full[:-1] + full[:1], full + full[:1],
                    [*full[:-1], dict(full[-1], close=0)], [*full[:-1], dict(full[-1], observed=None)]]:
            file.write_text(json.dumps({"version": 1, "observations": bad}))
            data = build_page_health(self.root, [], checked_at=self.now)
            for page in ("home", "markets"):
                self.assertEqual(data["pages"][page]["sectors"]["status"], "incomplete")
            self.assertEqual(data["pages"]["markets"]["sectors"]["required"], 7)
        self.assertEqual(self.payload()["pages"]["markets"]["sectors"]["status"], "saved_research")

    def test_cli_records_cpi_review_as_failure(self):
        data = self.payload()
        data["pages"]["economy"]["cpi"]["status"] = "release_due"
        file = self.root / "health.json"
        file.write_text(json.dumps(data))
        result = subprocess.run([sys.executable, "-m", "scripts.page_health_history", "--db", str(self.db),
                                 "--response", str(file), "--run-id", "due", "--http-status", "200"],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 3, result.stdout)
        self.assertEqual(self.rows("SELECT result FROM health_checks"), [("cpi_needs_review",)])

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
        """), [("session_matches", "2026-12-15", "2026-12-15", "2026-12-15T16:15:00+05:30",
               "https://archives.nseindia.com/content/indices/ind_close_all_15122026.csv", "saved_snapshot")])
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
