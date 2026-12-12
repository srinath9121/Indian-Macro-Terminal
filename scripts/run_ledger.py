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
    if expected is None:
        return outcome("unverified_calendar", "No verified trading calendar covers this check.")
    if observed < expected:
        return outcome("stale", "The row is older than the expected session.")
    if observed > expected:
        return outcome("unexpected_session", "The row is newer than the expected session.")
    return outcome("fresh", "The Nifty 50 row matches the expected session date.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot", type=Path, default=SNAPSHOT)
    parser.add_argument("--expected-session", type=parse_date,
                        help="Set an independently verified session for a manual replay.")
    parser.add_argument("--as-of", type=parse_time,
                        help="Compare as of this ISO timestamp, with timezone.")
    args = parser.parse_args()
    as_of = args.as_of or datetime.now(UTC)
    expected = args.expected_session or expected_session(as_of)
    receipt = audit(args.snapshot, expected, as_of)
    print(json.dumps(receipt, indent=2))
    return {"fresh": 0, "unverified_calendar": 2}.get(receipt["status"], 1)


if __name__ == "__main__":
    raise SystemExit(main())
