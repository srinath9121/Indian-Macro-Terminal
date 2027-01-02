from copy import deepcopy
from datetime import date, datetime
import json
from pathlib import Path
import unittest
from unittest.mock import Mock

from scripts.cpi_refresh import ARCHIVE, IST, Unverified
from scripts.macro_refresh import (
    GDP_INDEX, RBI_INDEX, find_gdp, find_rbi, propose, quarterly_gdp, repo_decision, review, rbi_url,
)

ROOT = Path(__file__).parent / "fixtures/macro"
RBI = "https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=64116"
GDP = "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2343758&lang=1&reg=3"
RBI_PAYLOAD = (ROOT / "rbi-december-2026.html").read_bytes()
GDP_PAYLOAD = (ROOT / "gdp-q2-2026.html").read_bytes()
NOW = datetime(2026, 12, 13, 20, 0, tzinfo=IST)
RBI_INDEX_FIXTURE = b"""
<table><tr><td>Resolution of the Monetary Policy Committee (MPC) December 2 to 4, 2026</td>
<td><a href="https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=64116">Full Document</a></td></tr></table>
"""
GDP_INDEX_FIXTURE = b"""
<ul><li><a href="/PressReleseDetail.aspx?PRID=2343758">QUARTERLY ESTIMATES OF GROSS DOMESTIC PRODUCT FOR THE SECOND QUARTER (JULY-SEPTEMBER) OF 2026-27</a></li></ul>
"""

NEW_RBI_PATH = "/press-releases/monetary-policy-statement-2026-27-resolution-monetary-policy-committee-december-2-4-2026-64116"
NEW_RBI = "https://rbi.org.in" + NEW_RBI_PATH
NEW_RBI_INDEX = f"""
<h1 id="doc-hero-title">Monetary Policy Statements</h1>
<li class="results__row"><div class="card__main">
<time class="card__date" datetime="2026-12-04T10:30:00+05:30">December 04, 2026</time>
<a class="card__link" href="{NEW_RBI_PATH}"><span>Resolution of the Monetary Policy Committee (MPC) December 2 to 4, 2026</span><span class="sr-only">December 04, 2026</span></a>
</div></li>""".encode()
NEW_RBI_PAYLOAD = b"""
<h1 id="doc-hero-title">Monetary Policy Statement, 2026-27 Resolution of the Monetary Policy Committee December 2 to 4, 2026</h1>
<p class="doc-hero__dateline"><time datetime="2026-12-04T00:00:01+0530">December 04, 2026</time></p>
<p class="release__date"><time datetime="2026-12-04T00:00:01+0530">December 4, 2026</time></p>
<div class="release__prose"><h2>Monetary Policy Decisions</h2>
<p>increase the policy repo rate under the liquidity adjustment facility (LAF) by 50 bps to 6.00 per cent</p>
<p>The next meeting of the MPC is scheduled for February 3 to 5, 2027</p></div>"""


class MacroRefreshTests(unittest.TestCase):
    def setUp(self):
        archive = json.loads(ARCHIVE.read_text(encoding="utf-8-sig"))
        self.archive = {**archive, "checkedOn": "2026-12-13",
                        "releases": [r for r in archive["releases"] if r["publishedOn"] <= "2026-12-13"]}

    def baseline(self, id_to_remove):
        return {**self.archive, "releases": [r for r in self.archive["releases"] if r["id"] != id_to_remove]}

    def test_current_official_rbi_site_replay_matches_classic_archive(self):
        self.assertEqual(find_rbi(NEW_RBI_INDEX, date(2026, 10, 7), NOW.date()), NEW_RBI)
        self.assertIsNone(find_rbi(NEW_RBI_INDEX, date(2026, 12, 4), NOW.date()))
        receipt, proposal = review(self.archive, "rbi", NOW, url=NEW_RBI, cached=NEW_RBI_PAYLOAD)
        self.assertEqual(receipt["status"], "already_verified", receipt)
        self.assertIsNone(proposal)
        self.assertEqual(receipt["release"]["url"], NEW_RBI)
        receipt, proposal = review(self.baseline("repo-2026-12-04"), "rbi", NOW,
                                   loader=Mock(side_effect=lambda url: {RBI_INDEX: NEW_RBI_INDEX, NEW_RBI: NEW_RBI_PAYLOAD}[url]))
        self.assertEqual(receipt["status"], "candidate_for_review", receipt)
        self.assertEqual(proposal["releases"][-1]["url"], NEW_RBI)

    def test_current_site_wrong_host_date_and_identity_rejected(self):
        for url, payload in [
            (NEW_RBI.replace("rbi.org.in", "rbi.org.in.example"), NEW_RBI_PAYLOAD),
            (NEW_RBI.replace("64116", "64117"), NEW_RBI_PAYLOAD),
            (NEW_RBI, NEW_RBI_PAYLOAD.replace(b"2026-12-04T00:00:01+0530", b"2026-12-05T00:00:01+0530", 1)),
            (NEW_RBI, NEW_RBI_PAYLOAD.replace(b"release__prose", b"unrelated")),
        ]:
            receipt, proposal = review(self.archive, "rbi", NOW, url=url, cached=payload)
            self.assertEqual(receipt["status"], "review_required", receipt)
            self.assertIsNone(proposal)

    def test_real_rbi_decision_excludes_deposit_and_bank_rates(self):
        result, evidence = repo_decision(RBI_PAYLOAD, RBI, NOW.date())
        self.assertEqual(result["observations"][0]["value"], 6)
        self.assertEqual(evidence["basisPoints"], 50)
        self.assertEqual(result["publishedOn"], "2026-12-04")
        self.assertEqual(result["next"]["date"], "2027-02-03")
        self.assertNotIn("publishedAt", result)

    def test_real_gdp_uses_constant_prices_and_year_ago_comparison(self):
        result, evidence = quarterly_gdp(GDP_PAYLOAD, GDP, NOW)
        self.assertEqual(result["observations"][0]["value"], 7.9)
        self.assertEqual(result["observations"][0]["period"], "2026-09-30")
        self.assertEqual(result["publishedAt"], "2026-11-30T16:00:00+05:30")
        self.assertEqual(evidence, {"currentLakhCrore": "81.39", "previousYearLakhCrore": "75.41", "base": "2022-23"})
        self.assertEqual(result["next"]["date"], "2027-02-26")

    def test_both_index_paths_stage_only_candidates_and_preserve_archive(self):
        for kind, old_id, index, index_fixture, url, page in [
            ("rbi", "repo-2026-12-04", RBI_INDEX, RBI_INDEX_FIXTURE, RBI, RBI_PAYLOAD),
            ("gdp", "gdp-2026-11-30", GDP_INDEX, GDP_INDEX_FIXTURE, GDP, GDP_PAYLOAD),
        ]:
            with self.subTest(kind=kind):
                before = self.baseline(old_id)
                copied = deepcopy(before)
                loader = Mock(side_effect=lambda req: {index: index_fixture, url: page}[req])
                receipt, proposed = review(before, kind, NOW, loader=loader)
                self.assertEqual(receipt["status"], "candidate_for_review", receipt)
                self.assertEqual(proposed["releases"][:-1], copied["releases"])
                self.assertEqual(proposed["releases"][-1]["provenance"], {
                    "checkedAt": receipt["checkedAt"], "documentSha256": receipt["documentSha256"], "mode": "official"})
                self.assertNotIn("provenance", copied["releases"][-1])
                self.assertEqual(before, copied)
                self.assertEqual([call.args[0] for call in loader.call_args_list], [index, url])

    def test_rbi_move_must_reconcile_to_previous_verified_rate(self):
        before = self.baseline("repo-2026-12-04")
        receipt, proposal = review(before, "rbi", NOW, url=RBI, cached=RBI_PAYLOAD.replace(b"by 50 bps", b"by 25 bps"))
        self.assertEqual(receipt["status"], "review_required")
        self.assertIn("prior verified rate", receipt["reason"])
        self.assertIsNone(proposal)

    def test_bad_gdp_basis_math_and_period_fail_closed(self):
        for page in [
            GDP_PAYLOAD.replace(b"2022-23", b"2011-12"),
            GDP_PAYLOAD.replace(b"7.9%", b"8.5%"),
            GDP_PAYLOAD.replace(b"JULY-SEPTEMBER", b"APRIL-JUNE"),
            GDP_PAYLOAD.replace(b"75.41", b"0.00"),
        ]:
            self.assertNotEqual(page, GDP_PAYLOAD)
            with self.assertRaises(Unverified):
                quarterly_gdp(page, GDP, NOW)

    def test_future_or_inconsistent_source_date_is_not_accepted(self):
        with self.assertRaises(Unverified):
            repo_decision(RBI_PAYLOAD, RBI, date(2026, 12, 3))
        with self.assertRaises(Unverified):
            repo_decision(RBI_PAYLOAD.replace(b"Dec 04, 2026", b"Dec 05, 2026"), RBI, NOW.date())
        with self.assertRaises(Unverified):
            quarterly_gdp(GDP_PAYLOAD, GDP, datetime(2026, 11, 30, 15, 0, tzinfo=IST))

    def test_replays_are_idempotent_and_changed_numbers_do_not_replace_the_past(self):
        for kind, url, page in [("rbi", RBI, RBI_PAYLOAD), ("gdp", GDP, GDP_PAYLOAD)]:
            result, update = review(self.archive, kind, NOW, url=url, cached=page)
            self.assertEqual(result["status"], "already_verified", result)
            self.assertIsNone(update)
            release = deepcopy(result["release"])
            release["observations"][0]["value"] += 0.1
            with self.assertRaisesRegex(Unverified, "conflicts"):
                propose(self.archive, release, result["evidence"], NOW.date())

    def test_gdp_does_not_skip_a_quarter(self):
        release, evidence = quarterly_gdp(GDP_PAYLOAD, GDP, NOW)
        before = self.baseline("gdp-2026-11-30")
        release["observations"][0]["period"] = "2026-12-31"
        with self.assertRaisesRegex(Unverified, "skip"):
            propose(before, release, evidence, NOW.date())

    def test_discovery_is_official_and_quiet_when_no_new_release(self):
        self.assertEqual(find_rbi(RBI_INDEX_FIXTURE, date(2026, 10, 7), NOW.date()), RBI)
        self.assertIsNone(find_rbi(RBI_INDEX_FIXTURE, date(2026, 12, 4), NOW.date()))
        self.assertEqual(find_gdp(GDP_INDEX_FIXTURE, date(2026, 9, 30)), GDP)
        with self.assertRaises(Unverified):
            rbi_url("https://www.rbi.org.in.example/Scripts/BS_PressReleaseDisplay.aspx?prid=64116")
        loader = Mock()
        receipt, proposal = review(self.archive, "gdp", NOW, loader=loader)
        self.assertEqual(receipt["status"], "not_due")
        self.assertIsNone(proposal)
        loader.assert_not_called()

    def test_rbi_rejection_is_not_a_normal_no_update_or_parser_change(self):
        denied = b"<html><title>Request Rejected</title><body>The requested URL was rejected.</body></html>"
        for url in (None, RBI):
            loader = Mock(return_value=denied)
            receipt, proposal = review(self.archive, "rbi", NOW, url=url, loader=loader)
            self.assertEqual(receipt["status"], "review_required")
            self.assertIn("access rejected", receipt["reason"])
            self.assertEqual(loader.call_count, 1)
            self.assertIsNone(proposal)

    def test_reviewer_gets_matched_words_without_republishing_documents(self):
        receipt, proposal = review(self.baseline("repo-2026-12-04"), "rbi", NOW, url=RBI, cached=RBI_PAYLOAD)
        self.assertIn("50 bps to 6.00", receipt["passages"][0])
        self.assertNotIn("passages", proposal["releases"][-1])

    def test_source_identity_and_units_fail_closed(self):
        for url, payload in [(RBI.replace("64116", "64117"), RBI_PAYLOAD),
                             (RBI, RBI_PAYLOAD.replace(b"50 bps", b"50 percent")),
                             (RBI, RBI_PAYLOAD.replace(b"February 3", b"February 4"))]:
            receipt, proposal = review(self.archive, "rbi", NOW, url=url, cached=payload)
            self.assertEqual(receipt["status"], "review_required")
            self.assertIsNone(proposal)
        before = self.baseline("repo-2026-12-04")
        receipt, proposal = review(before, "rbi", NOW, url=RBI.replace("64116", "63287"), cached=RBI_PAYLOAD)
        self.assertEqual(receipt["status"], "review_required")
        self.assertIsNone(proposal)

    def test_missing_schedule_cannot_wait_forever(self):
        for kind, key, page in [("rbi", "repo-2026-12-04", RBI_INDEX_FIXTURE),
                                ("gdp", "gdp-2026-11-30", GDP_INDEX_FIXTURE)]:
            archive = deepcopy(self.archive)
            del next(r for r in archive["releases"] if r["id"] == key)["next"]
            receipt, proposal = review(archive, kind, NOW, loader=Mock(return_value=page))
            self.assertEqual(receipt["status"], "review_required")
            self.assertIsNone(proposal)

    def test_failure_receipts_are_not_candidate_archives(self):
        receipt, proposal = review(self.archive, "rbi", NOW, loader=Mock(side_effect=TimeoutError("RBI timed out")))
        self.assertEqual(receipt["status"], "review_required")
        self.assertTrue(receipt["archiveUnchanged"])
        self.assertIsNone(proposal)


if __name__ == "__main__":
    unittest.main()
