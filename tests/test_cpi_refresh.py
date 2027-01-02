import hashlib
import json
from copy import deepcopy
from datetime import date, datetime
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch
from urllib.error import HTTPError

from scripts.cpi_refresh import (
    ARCHIVE, INDEX, IST, Candidate, Unverified, canonical, discover, load_official, parse_release, review, stage,
)

FIXTURES = Path(__file__).parent / "fixtures/cpi"
OCT_URL = "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2335416&lang=1&reg=3"
SEP_URL = "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2322244&lang=1&reg=3"
NOW = datetime(2026, 12, 13, 20, tzinfo=IST)
OCT = (FIXTURES / "october-2026.html").read_bytes()
SEP = (FIXTURES / "september-2026.html").read_bytes()
INDEX_OCT = b"""
<html><body><ul>
  <li><a href="/PressReleseDetail.aspx?PRID=2335416">PRESS RELEASE OF CONSUMER PRICE INDEX ON BASE 2024=100 FOR OCTOBER, 2026</a></li>
  <li><a href="/PressReleseDetail.aspx?PRID=2322244">PRESS RELEASE OF CONSUMER PRICE INDEX ON BASE 2024=100 FOR SEPTEMBER, 2026</a></li>
</ul></body></html>
"""


class CpiRefreshTests(unittest.TestCase):
    def setUp(self):
        # Future releases added to the public archive must not rewrite these fixtures.
        a = json.loads(ARCHIVE.read_text(encoding="utf-8"))
        self.archive = {**a, "checkedOn": "2026-12-13",
                        "releases": [r for r in a["releases"] if r["publishedOn"] <= "2026-12-13"]}

    def earlier(self, cutoff):
        return {**self.archive, "releases": [r for r in self.archive["releases"] if r["publisher"] != "MoSPI"
                or not r["id"].startswith("cpi-") or r["publishedOn"] < cutoff]}

    def test_october_uses_combined_inflation_not_rural_urban_or_index(self):
        c = parse_release(OCT, OCT_URL, NOW)
        self.assertEqual(c.current_period, "2026-10-31")
        self.assertEqual(c.document_sha256, hashlib.sha256(OCT).hexdigest())
        self.assertEqual(c.release["publishedAt"], "2026-11-12T16:00:00+05:30")
        self.assertEqual(c.release["next"]["date"], "2026-12-14")
        self.assertEqual([(x["series"], x["value"], x["status"]) for x in c.release["observations"]],
                         [("cpi", 5.54, "final"), ("food", 7.74, "final"),
                          ("cpi", 6.09, "provisional"), ("food", 8.94, "provisional")])

    def test_identical_tables_are_ok_but_conflicting_copies_are_not(self):
        start = OCT.index(b"<table>")
        end = OCT.index(b"</table>") + len(b"</table>")
        table = OCT[start:end]
        self.assertEqual(parse_release(OCT[:end] + table + OCT[end:], OCT_URL, NOW).current_period, "2026-10-31")
        with self.assertRaises(Unverified):
            parse_release(OCT[:end] + table.replace(b">5.54<", b">5.55<") + OCT[end:], OCT_URL, NOW)

    def test_two_real_vintages_are_preserved_without_mutating_input(self):
        before = self.earlier("2026-10-12")
        baseline = deepcopy(before)
        c = parse_release(SEP, SEP_URL, NOW)
        after = stage(before, c, NOW.date())
        self.assertEqual(before, baseline)
        self.assertEqual(after["releases"][:-1], before["releases"])
        values = [(r["publishedOn"], o["value"], o["status"]) for r in after["releases"] for o in r["observations"]
                  if o["series"] == "cpi" and o["period"] == "2026-08-31"]
        self.assertEqual(values, [("2026-09-14", 4.82, "provisional"), ("2026-10-12", 4.83, "final")])

    def test_discovery_and_candidate_work_end_to_end(self):
        before = self.earlier("2026-11-12")
        loader = Mock(side_effect=lambda url: {INDEX: INDEX_OCT, OCT_URL: OCT}[url])
        receipt, proposal = review(before, NOW, loader=loader)
        self.assertEqual(receipt["status"], "candidate_for_review")
        self.assertEqual([call.args[0] for call in loader.call_args_list], [INDEX, OCT_URL])
        self.assertEqual(proposal["releases"][:-1], before["releases"])
        evidence = proposal["releases"][-1]["provenance"]
        self.assertEqual(evidence, {"documentSha256": hashlib.sha256(OCT).hexdigest(),
                                    "checkedAt": NOW.isoformat(), "mode": "official"})
        self.assertEqual(receipt["revisions"][0]["deltaPP"], "0.00")

    def test_cpi_retry_recovers_and_records_delta_without_altering_old_history(self):
        before = self.earlier("2026-10-12")
        loader = Mock(side_effect=[TimeoutError("temporary"), SEP])
        receipt, proposal = review(before, NOW, url=SEP_URL, loader=loader)
        self.assertEqual(receipt["status"], "candidate_for_review")
        self.assertEqual(loader.call_count, 2)
        self.assertEqual(receipt["revisions"][0]["deltaPP"], "0.01")
        self.assertEqual(len(receipt["passages"]), 2)
        self.assertIn("5.54%", receipt["passages"][0])
        self.assertIn("7.74%", receipt["passages"][1])
        self.assertEqual(proposal["releases"][:-1], before["releases"])
        _, replay = review(before, NOW, url=SEP_URL, cached=SEP)
        self.assertEqual(replay["releases"][-1]["provenance"]["mode"], "offline_replay")
        self.assertNotIn("retrievedAt", replay["releases"][-1]["provenance"])


    def test_transient_http_failures_use_bounded_backoff(self):
        loader = Mock(side_effect=[
            HTTPError(INDEX, 500, "temporary", {}, None),
            HTTPError(INDEX, 503, "temporary", {}, None),
            b"ok",
        ])
        with patch("scripts.cpi_refresh.sleep") as delay:
            self.assertEqual(load_official(loader, INDEX), b"ok")
        self.assertEqual(loader.call_count, 3)
        self.assertEqual([call.args[0] for call in delay.call_args_list], [1, 2])

    def test_retry_after_is_respected_or_deferred(self):
        for header, should_retry in [("4", True), ("120", False), (None, False)]:
            with self.subTest(retry_after=header):
                headers = {"Retry-After": header} if header else {}
                error = HTTPError(INDEX, 429, "limited", headers, None)
                loader = Mock(side_effect=[error, b"ok"])
                with patch("scripts.cpi_refresh.sleep") as delay:
                    if should_retry:
                        self.assertEqual(load_official(loader, INDEX), b"ok")
                        delay.assert_called_once_with(4)
                    else:
                        with self.assertRaises(HTTPError):
                            load_official(loader, INDEX)
                        delay.assert_not_called()
                self.assertEqual(loader.call_count, 2 if should_retry else 1)

    def test_nontransient_access_denial_is_not_retried(self):
        for status in (401, 403, 404):
            with self.subTest(status=status):
                loader = Mock(side_effect=HTTPError(INDEX, status, "rejected", {}, None))
                with patch("scripts.cpi_refresh.sleep") as delay:
                    with self.assertRaises(HTTPError):
                        load_official(loader, INDEX)
                    delay.assert_not_called()
                loader.assert_called_once_with(INDEX)

    def test_retry_budget_stops_after_three_attempts(self):
        loader = Mock(side_effect=HTTPError(INDEX, 503, "unavailable", {}, None))
        with patch("scripts.cpi_refresh.sleep") as delay:
            with self.assertRaises(HTTPError):
                load_official(loader, INDEX)
        self.assertEqual(loader.call_count, 3)
        self.assertEqual([call.args[0] for call in delay.call_args_list], [1, 2])

    def test_archive_check_protects_provenance_and_rejects_replay_promotion(self):
        import subprocess
        base = self.earlier("2026-10-12")
        _, draft = review(base, NOW, url=SEP_URL, loader=lambda _: SEP)
        with TemporaryDirectory() as tmp:
            previous = Path(tmp) / "previous.json"
            candidate = Path(tmp) / "candidate.json"

            def check(old, new):
                previous.write_text(json.dumps(old))
                candidate.write_text(json.dumps(new))
                return subprocess.run(["node", "frontend/checks/economy-releases.mjs",
                                       "--input", str(candidate), "--previous", str(previous)],
                                      capture_output=True, text=True)

            self.assertEqual(check(base, draft).returncode, 0)
            edited = deepcopy(draft)
            edited["releases"][-1].pop("provenance", None)
            self.assertNotEqual(check(base, edited).returncode, 0)
            edited = deepcopy(draft)
            edited["releases"][-1]["provenance"]["documentSha256"] = "f" * 64
            self.assertIn("edited or removed", check(draft, edited).stderr)
            _, offline = review(base, NOW, url=SEP_URL, cached=SEP)
            self.assertNotEqual(check(base, offline).returncode, 0)

    def test_exact_replay_is_idempotent_and_conflict_is_reported(self):
        c = parse_release(OCT, OCT_URL, NOW)
        self.assertIsNone(stage(self.archive, c, NOW.date()))
        different = deepcopy(c.release)
        different["observations"][0]["value"] = 5.55
        with self.assertRaisesRegex(Unverified, "conflicts"):
            stage(self.archive, Candidate(different, c.document_sha256), NOW.date())

    def test_cannot_skip_a_month_without_the_missing_release(self):
        with self.assertRaisesRegex(Unverified, "skip or backfill"):
            stage(self.earlier("2026-10-12"), parse_release(OCT, OCT_URL, NOW), NOW.date())

    def test_fails_closed_on_markup_base_numbers_or_publication(self):
        for source in [
            OCT.replace(b"2024=100", b"2012=100"),
            OCT.replace(b">Combined<", b">Mixed<"),
            OCT.replace(b">6.09<", b">6.90<"),
            OCT.replace(b">8.94<", b">--<"),
            OCT.replace(b"November 2026 will", b"December 2026 will"),
        ]:
            with self.subTest(source_hash=hashlib.sha256(source).hexdigest()[:10]):
                self.assertNotEqual(source, OCT)
                receipt, proposal = review(self.archive, NOW, url=OCT_URL, cached=source)
                self.assertEqual(receipt["status"], "review_required")
                self.assertIsNone(proposal)
        with self.assertRaisesRegex(Unverified, "already public"):
            parse_release(OCT, OCT_URL, datetime(2026, 11, 12, 15, tzinfo=IST))

    def test_missing_or_changed_schedule_requires_review(self):
        broken = deepcopy(self.archive)
        old = next(r for r in broken["releases"] if r["id"] == "cpi-2026-11-12")
        del old["next"]
        receipt, candidate = review(broken, NOW, loader=Mock(return_value=INDEX_OCT))
        self.assertEqual(receipt["status"], "review_required")
        self.assertIsNone(candidate)
        changed = OCT.replace(b"14 th December", b"15 th December")
        self.assertNotEqual(changed, OCT)
        self.assertEqual(review(self.archive, NOW, url=OCT_URL, cached=changed)[0]["status"], "review_required")

    def test_scheduled_check_discloses_delay_separately_from_publication(self):
        from scripts.cpi_refresh import run_context
        now = datetime(2027, 1, 2, 1, 15, tzinfo=IST)
        run = run_context(now, "15 13 * * *")
        self.assertEqual(run["latestSlotIST"], "2027-01-01T18:45:00+05:30")
        self.assertEqual(run["minutesSinceSlot"], 390)
        self.assertEqual(run_context(now, "25 13 * * 1-5")["minutesSinceSlot"], 380)
        monday = datetime(2027, 1, 4, 10, 0, tzinfo=IST)
        self.assertEqual(run_context(monday, "25 13 * * 1-5")["latestSlotIST"], "2027-01-01T18:55:00+05:30")
        self.assertNotIn("latestSlotIST", run_context(now, ""))

    def test_failed_receipt_preserves_the_snapshot_and_reports_timing(self):
        import os
        from unittest.mock import patch
        from contextlib import redirect_stdout
        from io import StringIO
        from scripts.cpi_refresh import main

        with TemporaryDirectory() as tmp, redirect_stdout(StringIO()):
            root = Path(tmp)
            archive = root / "verified.json"
            archive.write_bytes(ARCHIVE.read_bytes())
            summary = root / "summary.md"
            with patch.dict(os.environ, IMT_SCHEDULE="15 13 * * *", GITHUB_STEP_SUMMARY=str(summary)):
                code = main(["--archive", str(archive), "--output", str(root), "--release-url", OCT_URL,
                             "--html", str(FIXTURES / "september-2026.html")])
            receipt = json.loads((root / "cpi-refresh-receipt.json").read_text())
            self.assertEqual(code, 1)
            self.assertEqual(receipt["status"], "review_required")
            self.assertEqual(receipt["mode"], "offline_replay")
            self.assertIn(receipt["latestSlotIST"], summary.read_text())
            self.assertIn("review_required", summary.read_text())
            self.assertFalse(list(root.glob("*-candidate-*.json")))
            self.assertEqual(archive.read_bytes(), ARCHIVE.read_bytes())

    def test_schedule_pending_overdue_and_unreachable_have_distinct_receipts(self):
        loader = Mock(return_value=INDEX_OCT)
        receipt, proposal = review(self.archive, NOW, loader=loader)
        self.assertEqual(receipt["status"], "not_due")
        self.assertIsNone(proposal)
        loader.assert_not_called()
        for today, status in [(14, "awaiting_release"), (18, "overdue")]:
            receipt, proposal = review(self.archive, NOW.replace(day=today), loader=loader)
            self.assertEqual(receipt["status"], status)
            self.assertIsNone(proposal)
        receipt, proposal = review(self.archive, NOW, scan_now=True, loader=Mock(side_effect=TimeoutError("PIB timeout")))
        self.assertEqual(receipt["status"], "review_required")
        self.assertIsNone(proposal)

    def test_discovery_requires_a_real_unambiguous_pib_url(self):
        self.assertEqual(discover(INDEX_OCT, date(2026, 10, 31)), OCT_URL)
        self.assertIsNone(discover(INDEX_OCT, date(2026, 11, 30)))
        offsite = "https://pib.gov.in.example.com/PressReleasePage.aspx?PRID=2335416"
        with self.assertRaises(Unverified):
            canonical(offsite)
        with self.assertRaises(Unverified):
            discover(INDEX_OCT + INDEX_OCT.replace(b"2335416", b"2335417"), date(2026, 10, 31))
        with self.assertRaises(Unverified):
            discover(b"<html>Please try again later.</html>", date(2026, 10, 31))

    def test_cli_stages_only_an_ignored_candidate_and_keeps_source_bytes(self):
        from contextlib import redirect_stdout
        from io import StringIO
        from scripts.cpi_refresh import main

        with TemporaryDirectory() as scratch, redirect_stdout(StringIO()):
            root = Path(scratch)
            archive_path = root / "economy-releases.json"
            original = json.dumps(self.earlier("2026-11-12")).encode("utf-8")
            archive_path.write_bytes(original)
            self.assertEqual(main(["--archive", str(archive_path), "--output", str(root / "out"),
                                   "--release-url", OCT_URL, "--html", str(FIXTURES / "october-2026.html")]), 0)
            self.assertEqual(archive_path.read_bytes(), original)
            receipt = json.loads((root / "out/cpi-refresh-receipt.json").read_text())
            self.assertEqual(receipt["status"], "candidate_for_review")
            self.assertTrue((root / "out" / receipt["candidate"]).is_file())


if __name__ == "__main__":
    unittest.main()
