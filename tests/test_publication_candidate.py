"""Synthetic candidates only; never fetch or publish market observations."""
import hashlib
import json
import subprocess
import sys
import unittest
from copy import deepcopy
from datetime import UTC, date, datetime
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts.publication_candidate import review_candidate
from scripts.run_ledger import official_close_sources
from scripts.sector_review import SECTORS

AS_OF = datetime(2027, 1, 2, 3, 0, tzinfo=UTC)
PRIOR = "2026-12-31"
TODAY = "2027-01-01"
BASE_COMMIT = "a" * 40
RUN_ID = "42"
ATTEMPT = "1"


def benchmark(session, *, offset=0):
    stamp = f"{session}T14:30:00+00:00"
    return {
        "data": [
            {"symbol": symbol, "name": name, "session": session,
             "value": 100 + index + offset, "change": 1, "pChange": 1}
            for index, (symbol, name) in enumerate([
                ("^NSEI", "NIFTY 50"), ("^NSEBANK", "NIFTY BANK"),
                ("^INDIAVIX", "INDIA VIX")])
        ],
        "source": official_close_sources(date.fromisoformat(session))[0],
        "verification": "official_close", "freshness": "EOD_SNAPSHOT",
        "timestamp": stamp, "fetched_at": stamp,
        "publication": {"run_id": RUN_ID, "run_attempt": ATTEMPT},
    }


def sectors(session):
    return [
        {"symbol": symbol, "name": name, "session": session,
         "recorded_at": f"{session}T14:30:00+00:00",
         "observed": 1, "expected": 0.5, "residual": 0.5,
         "close": 100, "market_close": 100, "beta": 1, "standardized": 1}
        for symbol, name in SECTORS.items()
    ]


class CandidateTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name) / "base.json"
        self.candidate = Path(tmp.name) / "candidate.json"

    def review(self, kind, previous, candidate, **kwargs):
        self.base.write_text(json.dumps(previous), encoding="utf-8")
        self.candidate.write_text(json.dumps(candidate), encoding="utf-8")
        original = self.base.read_bytes(), self.candidate.read_bytes()
        receipt = review_candidate(kind, self.base, self.candidate,
                                   as_of=kwargs.get("as_of", AS_OF),
                                   base_commit=kwargs.get("base_commit", BASE_COMMIT),
                                   run_id=RUN_ID, run_attempt=ATTEMPT, git_repo=kwargs.get("git_repo"))
        self.assertEqual(original, (self.base.read_bytes(), self.candidate.read_bytes()))
        return receipt

    def test_complete_new_close_creates_read_only_hashed_receipt(self):
        receipt = self.review("benchmarks", benchmark(PRIOR), benchmark(TODAY))
        self.assertEqual(receipt["status"], "validated_candidate")
        self.assertEqual(receipt["observed_session"], TODAY)
        self.assertEqual(receipt["coverage"], {"observed": 3, "expected": 3})
        self.assertEqual(receipt["candidate_sha256"], hashlib.sha256(self.candidate.read_bytes()).hexdigest())
        self.assertEqual(receipt["base_sha256"], hashlib.sha256(self.base.read_bytes()).hexdigest())
        self.assertEqual(receipt["base_commit"], BASE_COMMIT)
        self.assertFalse(receipt["production_published"])

    def test_stale_missing_duplicate_and_future_close_are_rejected(self):
        missing, duplicate = benchmark(TODAY), benchmark(TODAY)
        missing["data"].pop()
        duplicate["data"][2] = duplicate["data"][0]
        for candidate in (benchmark(PRIOR), missing, duplicate, benchmark("2027-01-04")):
            with self.subTest(candidate=candidate):
                self.assertEqual(self.review("benchmarks", benchmark(PRIOR), candidate)["status"], "rejected")

    def test_same_session_replay_is_no_change_but_revision_requires_review(self):
        saved = benchmark(TODAY)
        replay = deepcopy(saved)
        replay["timestamp"] = replay["fetched_at"] = "2027-01-01T15:00:00+00:00"
        self.assertEqual(self.review("benchmarks", saved, replay)["status"], "no_change")
        self.assertEqual(self.review("benchmarks", saved, benchmark(TODAY, offset=1))["status"], "rejected")

    def test_run_identity_and_known_at_gate(self):
        wrong = benchmark(TODAY)
        wrong["publication"]["run_id"] = "41"
        self.assertEqual(self.review("benchmarks", benchmark(PRIOR), wrong)["status"], "rejected")
        late = benchmark(TODAY)
        late["fetched_at"] = late["timestamp"] = "2027-01-02T04:00:00+00:00"
        self.assertEqual(self.review("benchmarks", benchmark(PRIOR), late)["status"], "rejected")
        self.assertEqual(self.review("benchmarks", benchmark(PRIOR), benchmark(TODAY), base_commit="not-a-sha")["status"], "rejected")

    def test_unknown_calendar_never_validates(self):
        self.assertEqual(self.review("benchmarks", benchmark(PRIOR), benchmark(TODAY),
                                     as_of=datetime(2028, 1, 1, tzinfo=UTC))["status"], "rejected")

    def test_complete_sector_candidate_preserves_previous_records(self):
        old = {"version": 1, "observations": sectors(PRIOR), "comparisons": []}
        new = {"version": 1, "observations": sectors(PRIOR) + sectors(TODAY), "comparisons": []}
        receipt = self.review("sectors", old, new)
        self.assertEqual(receipt["status"], "validated_candidate")
        self.assertEqual(receipt["coverage"], {"observed": 7, "expected": 7})
        self.assertEqual(self.review("sectors", new, new)["status"], "no_change")

    def test_sector_coverage_duplicate_and_mutated_history_are_rejected(self):
        old = {"version": 1, "observations": sectors(PRIOR), "comparisons": []}
        new = {"version": 1, "observations": sectors(PRIOR) + sectors(TODAY), "comparisons": []}
        incomplete = deepcopy(new); incomplete["observations"].pop()
        duplicate = deepcopy(new); duplicate["observations"].append(duplicate["observations"][-1])
        rewritten = deepcopy(new); rewritten["observations"][0]["close"] = 200
        invalid = deepcopy(new); invalid["observations"][-1]["close"] = True
        for candidate in (incomplete, duplicate, rewritten, invalid):
            self.assertEqual(self.review("sectors", old, candidate)["status"], "rejected")

    def test_cli_receipt_is_machine_readable_and_does_not_modify_inputs(self):
        self.review("benchmarks", benchmark(PRIOR), benchmark(TODAY))
        original = self.base.read_bytes(), self.candidate.read_bytes()
        command = [sys.executable, "-m", "scripts.publication_candidate", "--kind", "benchmarks",
                   "--base", str(self.base), "--candidate", str(self.candidate),
                   "--as-of", AS_OF.isoformat(), "--base-commit", BASE_COMMIT,
                   "--run-id", RUN_ID, "--run-attempt", ATTEMPT]
        result = subprocess.run(command, text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)["status"], "validated_candidate")
        self.assertEqual(original, (self.base.read_bytes(), self.candidate.read_bytes()))
        self.candidate.write_text("{}", encoding="utf-8")
        result = subprocess.run(command, text=True, capture_output=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(json.loads(result.stdout)["status"], "rejected")

    def test_base_revision_can_be_verified_without_publishing(self):
        repo = self.base.parent / "repo"
        repo.mkdir()
        path = repo / "frontend/public/data/indices.json"
        path.parent.mkdir(parents=True)
        prior = benchmark(PRIOR)
        path.write_text(json.dumps(prior), encoding="utf-8")
        subprocess.run(["git", "init", "-q", str(repo)], check=True)
        subprocess.run(["git", "-C", str(repo), "add", "."], check=True)
        subprocess.run(["git", "-C", str(repo), "-c", "user.name=Fixture",
                        "-c", "user.email=fixture@example.invalid", "commit", "-qm", "fixture"], check=True)
        sha = subprocess.check_output(["git", "-C", str(repo), "rev-parse", "HEAD"], text=True).strip()
        receipt = self.review("benchmarks", prior, benchmark(TODAY), base_commit=sha, git_repo=repo)
        self.assertEqual(receipt["status"], "validated_candidate")
        self.assertTrue(receipt["base_commit_verified"])
        altered = deepcopy(prior)
        altered["data"][0]["value"] += 1
        receipt = self.review("benchmarks", altered, benchmark(TODAY), base_commit=sha, git_repo=repo)
        self.assertEqual(receipt["status"], "rejected")
        self.assertFalse(receipt["base_commit_verified"])

    def test_preclose_candidate_is_rejected_even_with_valid_shape(self):
        early = benchmark(TODAY)
        early["fetched_at"] = early["timestamp"] = "2027-01-01T09:00:00+00:00"
        self.assertEqual(self.review("benchmarks", benchmark(PRIOR), early)["status"], "rejected")
