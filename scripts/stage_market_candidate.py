"""Stage market candidates in temporary storage without publishing anything."""
import argparse
from contextlib import redirect_stdout
from datetime import UTC, datetime, time
import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

from scripts.publication_candidate import DATA_PATHS, review_candidate
from scripts.run_ledger import IST, expected_session


def collect_candidate(kind, path):
    """Use the existing collectors, never their production publication paths."""
    if kind == "benchmarks":
        from scripts.sync_eod_data import fetch_indices_snapshot
        path.write_text(json.dumps(fetch_indices_snapshot(), indent=2, allow_nan=False) + "\n",
                        encoding="utf-8")
    elif kind == "sectors":
        from scripts.sector_review import main
        main(output=path)
    else:
        raise ValueError("Unknown candidate kind.")


def stage(kind, mode, repo, *, run_id, run_attempt, collector=collect_candidate,
          clock=lambda: datetime.now(UTC)):
    result = {
        "kind": kind, "stage_mode": mode, "stage_run_id": run_id,
        "stage_run_attempt": run_attempt, "collection_attempted": False,
        "production_published": False, "status": "rejected",
    }
    try:
        if kind not in DATA_PATHS or mode not in {"replay", "collect"}:
            raise ValueError("Unknown staging kind or mode.")
        if not all(isinstance(value, str) and re.fullmatch(r"[1-9][0-9]*", value)
                   for value in (run_id, run_attempt)):
            raise ValueError("Stage run ID and attempt must be positive integers.")
        repo = Path(repo)
        revision = subprocess.check_output(
            ["git", "-C", str(repo), "rev-parse", "HEAD"], text=True).strip()
        relative_path = DATA_PATHS[kind]
        saved = subprocess.check_output(["git", "-C", str(repo), "show", f"{revision}:{relative_path}"])
        published = repo / relative_path
        if published.read_bytes() != saved:
            raise ValueError("Checkout data differs from the committed base; no collection attempted.")
        result["base_commit"] = revision
        now = clock()
        target = expected_session(now)
        if target is None:
            raise ValueError("No verified session calendar covers this staging check.")
        result["expected_session"] = target.isoformat()
        if mode == "collect" and kind == "benchmarks":
            local = now.astimezone(IST)
            if local.date() != target or local.time() < time(16):
                result.update(status="not_due", detail="No same-day official market close due for collection.")
                return result

        with TemporaryDirectory(prefix="imt-shadow-") as directory:
            base = Path(directory) / "base.json"
            candidate = Path(directory) / "candidate.json"
            base.write_bytes(saved)
            candidate.write_bytes(saved)
            validate_run, validate_attempt = run_id, run_attempt
            if mode == "replay" and kind == "benchmarks":
                publication = json.loads(saved).get("publication") or {}
                validate_run = publication.get("run_id")
                validate_attempt = publication.get("run_attempt")
            if mode == "collect":
                result["collection_attempted"] = True
                try:
                    with redirect_stdout(sys.stderr):
                        collector(kind, candidate)
                except Exception as exc:
                    result.update(status="collection_failed", detail=type(exc).__name__ + ": " + str(exc)[:300])
                    return result
            if published.read_bytes() != saved:
                raise ValueError("Published checkout changed during shadow staging.")
            validation = review_candidate(
                kind, base, candidate, as_of=clock(), base_commit=revision,
                run_id=validate_run, run_attempt=validate_attempt, git_repo=repo)
            result.update(validation)
            # The raw candidate stays in this temporary directory and is deleted.
            result["stage_mode"] = mode
            result["stage_run_id"] = run_id
            result["stage_run_attempt"] = run_attempt
            return result
    except (OSError, ValueError, TypeError, KeyError, subprocess.CalledProcessError) as exc:
        result["detail"] = str(exc)
        return result


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kind", required=True, choices=tuple(DATA_PATHS))
    parser.add_argument("--mode", choices=("replay", "collect"), default="replay")
    parser.add_argument("--repo", type=Path, default=Path("."))
    parser.add_argument("--run-id", required=True)
    parser.add_argument("--run-attempt", required=True)
    args = parser.parse_args(argv)
    receipt = stage(args.kind, args.mode, args.repo, run_id=args.run_id, run_attempt=args.run_attempt)
    print(json.dumps(receipt, indent=2))
    return 0 if receipt["status"] in {"no_change", "validated_candidate", "not_due"} else 1


if __name__ == "__main__":
    raise SystemExit(main())
