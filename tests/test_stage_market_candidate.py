"""Exercise the staging handoff with synthetic inputs and a real temporary Git repository."""
import json
import subprocess
import unittest
from datetime import UTC, datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

from scripts.stage_market_candidate import collect_candidate, stage
from scripts.publication_candidate import DATA_PATHS
from test_publication_candidate import benchmark, sectors, PRIOR, TODAY

FRIDAY = datetime(2027, 1, 1, 15, 0, tzinfo=UTC)
SATURDAY = datetime(2027, 1, 2, 3, 0, tzinfo=UTC)


class StageTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.repo = Path(tmp.name)
        old = {"benchmarks": benchmark(PRIOR),
               "sectors": {"version": 1, "observations": sectors(PRIOR), "comparisons": []}}
        self.write_commit(old)

    def write_commit(self, payloads):
        for kind, data in payloads.items():
            path = self.repo / DATA_PATHS[kind]
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(data), encoding="utf-8")
        subprocess.run(["git", "init", "-q", str(self.repo)], check=True)
        subprocess.run(["git", "-C", str(self.repo), "add", "."], check=True)
        subprocess.run(["git", "-C", str(self.repo), "-c", "user.name=Fixture",
                        "-c", "user.email=fixture@example.invalid", "commit", "-qm", "fixture"], check=True)

    def assert_clean(self):
        self.assertEqual(subprocess.check_output(
            ["git", "-C", str(self.repo), "status", "--porcelain"], text=True), "")

    def test_archive_replay_proves_no_change_without_collecting(self):
        self.write_commit({"benchmarks": benchmark(TODAY)})
        collector = Mock(side_effect=AssertionError("must not collect on replay"))
        result = stage("benchmarks", "replay", self.repo, run_id="99", run_attempt="1",
                       collector=collector, clock=lambda: SATURDAY)
        self.assertEqual(result["status"], "no_change")
        self.assertEqual(result["run_id"], "42")
        self.assertEqual(result["stage_run_id"], "99")
        self.assertTrue(result["base_commit_verified"])
        self.assertFalse(result["collection_attempted"])
        collector.assert_not_called()
        self.assert_clean()

    def test_collection_produces_candidate_only_in_temporary_directory(self):
        def collector(kind, path):
            self.assertEqual(kind, "benchmarks")
            self.assertNotIn(self.repo, path.parents)
            path.write_text(json.dumps(benchmark(TODAY)), encoding="utf-8")
        result = stage("benchmarks", "collect", self.repo, run_id="42", run_attempt="1",
                       collector=collector, clock=lambda: FRIDAY)
        self.assertEqual(result["status"], "validated_candidate")
        self.assertTrue(result["collection_attempted"])
        self.assertFalse(result["production_published"])
        self.assertTrue(result["base_commit_verified"])
        self.assert_clean()

    def test_provider_failure_does_not_pass_or_replace_published_files(self):
        result = stage("sectors", "collect", self.repo, run_id="42", run_attempt="1",
                       collector=Mock(side_effect=OSError("temporary failure")), clock=lambda: FRIDAY)
        self.assertEqual(result["status"], "collection_failed")
        self.assertFalse(result["production_published"])
        self.assert_clean()

    def test_weekend_benchmark_collection_is_not_due(self):
        collector = Mock()
        result = stage("benchmarks", "collect", self.repo, run_id="42", run_attempt="1",
                       collector=collector, clock=lambda: SATURDAY)
        self.assertEqual(result["status"], "not_due")
        collector.assert_not_called()
        self.assert_clean()

    def test_modified_checkout_is_rejected_before_fetch(self):
        (self.repo / DATA_PATHS["sectors"]).write_text("{}", encoding="utf-8")
        collector = Mock()
        result = stage("sectors", "collect", self.repo, run_id="42", run_attempt="1",
                       collector=collector, clock=lambda: FRIDAY)
        self.assertEqual(result["status"], "rejected")
        collector.assert_not_called()

    def test_sector_collector_uses_explicit_temporary_target(self):
        path = self.repo / "candidate.json"
        with patch("scripts.sector_review.main") as main:
            collect_candidate("sectors", path)
        main.assert_called_once_with(output=path)
