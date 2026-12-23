"""Check the date on the published Nifty 50 snapshot; never fetch or edit data."""
import argparse
import json
import math
from datetime import UTC, date, datetime, time, timedelta, timezone
from pathlib import Path

from scripts.sector_review import CALENDAR_END, CALENDAR_START, CLOSED

SNAPSHOT = Path("frontend/public/data/indices.json")
SYMBOL = "^NSEI"
IST = timezone(timedelta(hours=5, minutes=30))
MARKET_CLOSE = time(15, 30)


def official_close_sources(session):
    """The two official exchange locations for the same dated index report."""
    filename = f"ind_close_all_{session:%d%m%Y}.csv"
    return (
        f"https://www.niftyindices.com/Daily_Snapshot/{filename}",
        f"https://archives.nseindia.com/content/indices/{filename}",
    )


def parse_date(value):
    parsed = date.fromisoformat(value)
    if parsed.isoformat() != value:
        raise ValueError("expected YYYY-MM-DD")
    return parsed


def parse_time(value):
    parsed = datetime.fromisoformat(value)
    if parsed.utcoffset() is None:
        raise ValueError("timestamp must include a timezone")
    return parsed


def validate_official_snapshot(snapshot):
    """Validate the complete saved close, independently of today's freshness."""
    payload = json.loads(snapshot.read_text(encoding="utf-8"))
    if not isinstance(payload, dict) or not isinstance(payload.get("data"), list):
        raise ValueError("Snapshot needs a data array.")
    names = {"^NSEI": "NIFTY 50", "^NSEBANK": "NIFTY BANK", "^INDIAVIX": "INDIA VIX"}
    rows = payload["data"]
    if len(rows) != len(names):
        raise ValueError("Snapshot must contain exactly Nifty 50, Bank Nifty and India VIX.")
    seen = set()
    session = None
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError("Invalid benchmark row.")
        symbol = row.get("symbol")
        if symbol not in names or symbol in seen or row.get("name") != names[symbol]:
            raise ValueError("Unexpected, mislabeled or duplicate benchmark.")
        seen.add(symbol)
        observed = parse_date(row["session"])
        if session is not None and observed != session:
            raise ValueError("Benchmark session dates do not match.")
        session = observed
        for field in ("value", "change", "pChange"):
            value = row.get(field)
            if type(value) not in (int, float) or not math.isfinite(value):
                raise ValueError(f"{symbol} {field} must be a finite number.")
            if field == "value" and value <= 0:
                raise ValueError(f"{symbol} close must be positive.")
    expected_sources = official_close_sources(session)
    if (payload.get("verification") != "official_close"
            or payload.get("freshness") != "EOD_SNAPSHOT"
            or payload.get("source") not in expected_sources):
        raise ValueError("Snapshot must declare the dated official close source.")
    parse_time(payload["timestamp"])
    parse_time(payload["fetched_at"])
    return session


def expected_session(as_of):
    """Return the latest completed NSE session within verified calendar coverage."""
    local = as_of.astimezone(IST)
    day = local.date()
    if not CALENDAR_START <= day <= CALENDAR_END:
        return None
    if local.time() < MARKET_CLOSE:
        day -= timedelta(days=1)
    while day >= CALENDAR_START:
        if day.weekday() < 5 and day not in CLOSED:
            return day
        day -= timedelta(days=1)
    return None


def audit(snapshot, expected, as_of):
    receipt = {
        "symbol": SYMBOL,
        "snapshot": snapshot.as_posix(),
        "as_of": as_of.astimezone(UTC).isoformat(),
        "expected_session": expected.isoformat() if expected else None,
        "observed_session": None,
        "saved_at": None,
        "close": None,
        "verification": None,
        "source": None,
        "publication": None,
    }

    def outcome(status, detail):
        return {**receipt, "status": status, "detail": detail}

    try:
        payload = json.loads(snapshot.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return outcome("missing", "Snapshot file not found.")
    except (OSError, UnicodeError, ValueError):
        return outcome("invalid", "Snapshot could not be read as JSON.")

    if not isinstance(payload, dict) or not isinstance(payload.get("data"), list):
        return outcome("invalid", "Snapshot needs a data array.")

    receipt["verification"] = payload.get("verification")
    receipt["source"] = payload.get("source")
    publication = payload.get("publication")
    if isinstance(publication, dict):
        receipt["publication"] = {
            "run_id": publication.get("run_id"),
            "run_attempt": publication.get("run_attempt"),
        }

    rows = [row for row in payload["data"]
            if isinstance(row, dict) and row.get("symbol") == SYMBOL]
    if not rows:
        return outcome("missing", "Nifty 50 row not found.")
    if len(rows) != 1:
        return outcome("invalid", "Snapshot contains duplicate Nifty 50 rows.")
    row = rows[0]
    try:
        observed = parse_date(row["session"])
        receipt["observed_session"] = observed.isoformat()
        receipt["saved_at"] = parse_time(payload["timestamp"]).astimezone(UTC).isoformat()
    except (KeyError, TypeError, ValueError):
        return outcome("invalid", "Trading session or save timestamp is missing or invalid.")

    value = row.get("value")
    if type(value) not in (float, int) or value <= 0 or (isinstance(value, float) and not math.isfinite(value)):
        return outcome("invalid", "Nifty 50 close must be a finite, positive number.")
    receipt["close"] = value
    if expected is None:
        return outcome("unverified_calendar", "No verified trading calendar covers this check.")
    if observed < expected:
        return outcome("stale", "The row is older than the expected session.")
    if observed > expected:
        return outcome("unexpected_session", "The row is newer than the expected session.")
    return outcome("fresh", "The Nifty 50 row matches the expected session date.")


def publication_status(receipt, as_of, conclusion, run_id, run_attempt):
    """Distinguish a valid saved file from a new publication by a specific run."""
    if conclusion != "success":
        return "upstream_not_successful"
    if receipt["status"] != "fresh":
        return "snapshot_not_fresh"
    if not run_id or not run_attempt:
        return "missing_run_identity"
    if receipt["publication"] != {"run_id": run_id, "run_attempt": run_attempt}:
        return "run_not_matched"
    session = parse_date(receipt["observed_session"])
    expected_sources = official_close_sources(session)
    if receipt["verification"] != "official_close" or receipt["source"] not in expected_sources:
        return "unverified_source"
    if parse_time(receipt["saved_at"]) < as_of:
        return "snapshot_predates_run"
    return "published_by_run"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot", type=Path, default=SNAPSHOT)
    parser.add_argument("--validate-structure", action="store_true",
                        help="Validate all three official benchmarks without a freshness check.")
    parser.add_argument("--expected-session", type=parse_date,
                        help="Set an independently verified session for a manual replay.")
    parser.add_argument("--as-of", type=parse_time,
                        help="Compare as of this ISO timestamp, with timezone.")
    parser.add_argument("--snapshot-commit", help="Git commit that supplied the snapshot.")
    parser.add_argument("--sync-conclusion", help="Conclusion of the triggering market sync.")
    parser.add_argument("--sync-run-id", help="GitHub run ID of the triggering market sync.")
    parser.add_argument("--sync-run-attempt", help="GitHub attempt of the triggering market sync.")
    args = parser.parse_args()
    if args.validate_structure:
        try:
            session = validate_official_snapshot(args.snapshot)
        except (OSError, UnicodeError, KeyError, TypeError, ValueError, OverflowError) as exc:
            print(f"FAIL: invalid official snapshot: {exc}")
            return 1
        print(f"PASS: all three official benchmarks for {session} are structurally valid.")
        return 0
    as_of = args.as_of or datetime.now(UTC)
    expected = args.expected_session or expected_session(as_of)
    receipt = audit(args.snapshot, expected, as_of)
    if args.snapshot_commit:
        receipt["snapshot_commit"] = args.snapshot_commit
    if args.sync_conclusion is not None:
        receipt["sync_conclusion"] = args.sync_conclusion
        receipt["sync_run_id"] = args.sync_run_id
        receipt["sync_run_attempt"] = args.sync_run_attempt
        receipt["publication_status"] = publication_status(
            receipt, as_of, args.sync_conclusion, args.sync_run_id, args.sync_run_attempt,
        )
        if receipt["publication_status"] == "published_by_run" and not args.snapshot_commit:
            receipt["publication_status"] = "missing_data_commit"
        print(json.dumps(receipt, indent=2))
        return 0 if receipt["publication_status"] == "published_by_run" else 3

    print(json.dumps(receipt, indent=2))
    return {"fresh": 0, "unverified_calendar": 2}.get(receipt["status"], 1)


if __name__ == "__main__":
    raise SystemExit(main())
