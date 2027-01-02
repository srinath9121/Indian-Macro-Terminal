"""Read-only shadow validator for proposed market publications.

This produces a structural receipt, not publication permission or source
certification. A future publisher must verify the base against the current
main revision, revalidate the bytes, and check redistribution rights.
"""
import argparse
import hashlib
import json
import math
import re
import subprocess
from datetime import UTC, datetime
from pathlib import Path

from scripts.audit_sector_history import audit_comparisons, check_frozen, index
from scripts.run_ledger import IST, MARKET_CLOSE, expected_session, parse_date, parse_time, validate_official_snapshot
from scripts.sector_review import SECTORS, maturity_session


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _benchmark_review(base, candidate, expected, as_of, run_id, run_attempt):
    old_session = validate_official_snapshot(base)
    session = validate_official_snapshot(candidate)
    old = json.loads(base.read_text(encoding="utf-8"))
    new = json.loads(candidate.read_text(encoding="utf-8"))
    if session != expected or old_session > session:
        raise ValueError("Candidate session does not equal the latest completed session.")
    if parse_time(new["timestamp"]) > as_of or parse_time(new["fetched_at"]) > as_of:
        raise ValueError("Candidate contains a future retrieval or save timestamp.")
    if parse_time(new["fetched_at"]) < datetime.combine(session, MARKET_CLOSE, tzinfo=IST):
        raise ValueError("Candidate was retrieved before its trading session closed.")
    if parse_time(new["timestamp"]) < parse_time(new["fetched_at"]):
        raise ValueError("Candidate save timestamp precedes retrieval.")
    if new.get("publication") != {"run_id": run_id, "run_attempt": run_attempt}:
        raise ValueError("Candidate run and attempt do not match the receipt.")
    old_rows = sorted(old["data"], key=lambda row: row["symbol"])
    new_rows = sorted(new["data"], key=lambda row: row["symbol"])
    if session == old_session and old_rows != new_rows:
        raise ValueError("Same-session close revision requires review; no replacement allowed.")
    status = "no_change" if session == old_session else "validated_candidate"
    return status, session.isoformat(), {"observed": 3, "expected": 3}, new["source"]


def _sector_review(base, candidate, expected, as_of):
    old = json.loads(base.read_text(encoding="utf-8"))
    new = json.loads(candidate.read_text(encoding="utf-8"))
    previous, rows = index(old), index(new)
    check_frozen(previous, rows)
    old_pairs = {pair["session"]: pair for pair in old.get("comparisons", [])}
    if len(old_pairs) != len(old.get("comparisons", [])):
        raise ValueError("Duplicate published sector comparison.")
    audit_comparisons(new, previous, rows, old_pairs)

    session = expected.isoformat()
    if not rows or max(day for _, day in rows) != session:
        raise ValueError("Sector candidate session does not match the expected session.")
    latest = {symbol for symbol, day in rows if day == session}
    if latest != set(SECTORS):
        raise ValueError("Incomplete or unexpected sector coverage.")
    for (symbol, day), row in rows.items():
        if symbol not in SECTORS or row.get("name") != SECTORS[symbol]:
            raise ValueError("Unknown or mislabeled sector.")
        if parse_date(day) > expected or parse_time(row["recorded_at"]) > as_of:
            raise ValueError("Sector observation contains future information.")
        for field in ("close", "market_close", "expected", "observed", "residual", "beta"):
            if type(row[field]) not in (int, float) or not math.isfinite(row[field]):
                raise ValueError("Sector numeric fields must be finite numbers, not booleans.")
            if field in ("close", "market_close") and row[field] <= 0:
                raise ValueError("Sector closes must be positive.")
        if (symbol, day) not in previous:
            if day != session:
                raise ValueError("Candidate attempts to backfill unrecorded historical observations.")
            if parse_time(row["recorded_at"]) < datetime.combine(expected, MARKET_CLOSE, tzinfo=IST):
                raise ValueError("New sector record was issued before its trading session closed.")
        if "outcome" in row and "outcome" not in previous.get((symbol, day), {}):
            outcome = row["outcome"]
            if (outcome["session"] != maturity_session(day)
                    or parse_date(outcome["session"]) > expected
                    or parse_time(outcome["recorded_at"]) > as_of):
                raise ValueError("New sector follow-up has invalid maturity or recording time.")
    status = "no_change" if old == new else "validated_candidate"
    sources = sorted({row["close_source"] for (symbol, day), row in rows.items()
                      if day == session and isinstance(row.get("close_source"), str)})
    # Legacy sector records do not declare a source URL; never invent one.
    return status, session, {"observed": len(latest), "expected": len(SECTORS)}, sources or None


DATA_PATHS = {
    "benchmarks": "frontend/public/data/indices.json",
    "sectors": "frontend/public/data/sector-review.json",
}


def review_candidate(kind, base, candidate, *, as_of, base_commit, run_id, run_attempt, git_repo=None):
    receipt = {
        "schema_version": 1,
        "kind": kind,
        "status": "rejected",
        "production_published": False,
        "validation_scope": "structural_and_temporal_only",
        "base_commit": base_commit,
        "base_commit_verified": False,
        "run_id": run_id,
        "run_attempt": run_attempt,
        "base_sha256": None,
        "candidate_sha256": None,
        "expected_session": None,
        "observed_session": None,
        "coverage": None,
        "source": None,
    }
    try:
        if as_of.utcoffset() is None:
            raise ValueError("Receipt timestamp must include a timezone.")
        receipt["as_of"] = as_of.astimezone(UTC).isoformat()
        if not isinstance(base_commit, str) or not re.fullmatch(r"[0-9a-f]{40}", base_commit):
            raise ValueError("Base revision must be a full Git commit identifier.")
        if not all(isinstance(value, str) and re.fullmatch(r"[1-9][0-9]*", value)
                   for value in (run_id, run_attempt)):
            raise ValueError("Run ID and attempt must be positive integers.")
        receipt["base_sha256"], receipt["candidate_sha256"] = digest(base), digest(candidate)
        if git_repo is not None:
            if kind not in DATA_PATHS:
                raise ValueError("Unknown candidate kind.")
            saved = subprocess.check_output(
                ["git", "-C", str(git_repo), "show", f"{base_commit}:{DATA_PATHS[kind]}"],
                stderr=subprocess.PIPE,
            )
            if hashlib.sha256(saved).hexdigest() != receipt["base_sha256"]:
                raise ValueError("Base bytes differ from the specified Git revision.")
            receipt["base_commit_verified"] = True
        target = expected_session(as_of)
        if target is None:
            raise ValueError("No verified exchange calendar covers this check.")
        receipt["expected_session"] = target.isoformat()
        if kind == "benchmarks":
            status, session, coverage, source = _benchmark_review(base, candidate, target, as_of, run_id, run_attempt)
        elif kind == "sectors":
            status, session, coverage, source = _sector_review(base, candidate, target, as_of)
        else:
            raise ValueError("Unknown candidate kind.")
        if (digest(base), digest(candidate)) != (receipt["base_sha256"], receipt["candidate_sha256"]):
            raise ValueError("Input bytes changed during validation.")
        receipt.update(status=status, observed_session=session, coverage=coverage, source=source)
    except (OSError, UnicodeError, ValueError, TypeError, KeyError, OverflowError, subprocess.CalledProcessError) as exc:
        receipt["detail"] = str(exc)
    return receipt


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kind", choices=("benchmarks", "sectors"), required=True)
    parser.add_argument("--base", type=Path, required=True)
    parser.add_argument("--candidate", type=Path, required=True)
    parser.add_argument("--as-of", type=parse_time, required=True)
    parser.add_argument("--base-commit", required=True)
    parser.add_argument("--run-id", required=True)
    parser.add_argument("--run-attempt", required=True)
    parser.add_argument("--git-repo", type=Path, help="Verify base bytes against the named Git commit (read-only).")
    args = parser.parse_args(argv)
    result = review_candidate(args.kind, args.base, args.candidate, as_of=args.as_of,
                              base_commit=args.base_commit, run_id=args.run_id,
                              run_attempt=args.run_attempt, git_repo=args.git_repo)
    print(json.dumps(result, indent=2))
    return 1 if result["status"] == "rejected" else 0


if __name__ == "__main__":
    raise SystemExit(main())
