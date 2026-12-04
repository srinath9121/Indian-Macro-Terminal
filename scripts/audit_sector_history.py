"""Independently review the published first-parent ledger history, without market API access."""
import json
import math
import subprocess
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

LEDGER = "frontend/public/data/sector-review.json"
INDIA = ZoneInfo("Asia/Kolkata")


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def recorded(value):
    stamp = datetime.fromisoformat(value)
    if stamp.utcoffset() is None:
        raise ValueError("recording time lacks a timezone")
    return stamp.astimezone(INDIA)


def index(book):
    if book["version"] != 1 or not isinstance(book["observations"], list):
        raise ValueError("unsupported ledger format")
    rows = {}
    for row in book["observations"]:
        key = row["symbol"], row["session"]
        if key in rows:
            raise ValueError(f"duplicate observation {key}")
        day = date.fromisoformat(row["session"])
        issued = recorded(row["recorded_at"])
        if issued.date() < day:
            raise ValueError(f"{key}: issued before session")
        for field in ("expected", "observed", "residual", "close", "market_close", "beta"):
            if not math.isfinite(row[field]):
                raise ValueError(f"{key}: invalid {field}")
        if abs(row["observed"] - row["expected"] - row["residual"]) > 0.00151:
            raise ValueError(f"{key}: residual disagrees with rounded inputs")
        if "outcome" in row:
            outcome = row["outcome"]
            maturity = date.fromisoformat(outcome["session"])
            if (maturity < day + timedelta(days=5) or issued.date() >= maturity
                    or recorded(outcome["recorded_at"]).date() < maturity
                    or not math.isfinite(outcome["excess"])):
                raise ValueError(f"{key}: invalid follow-up or recording time")
        rows[key] = row
    return rows


def check_frozen(previous, current):
    for key, old in previous.items():
        if key not in current:
            raise ValueError(f"{key}: published observation removed")
        new = current[key].copy()
        if "outcome" not in old:
            new.pop("outcome", None)
        if old != new:
            raise ValueError(f"{key}: published values changed")


def main():
    revisions = git("log", "--first-parent", "--reverse", "--format=%H", "--", LEDGER).splitlines()
    previous = {}
    for revision in revisions:
        try:
            current = index(json.loads(git("show", f"{revision}:{LEDGER}")))
            check_frozen(previous, current)
        except (ValueError, KeyError, TypeError) as exc:
            raise SystemExit(f"Ledger audit failed at {revision[:12]}: {exc}") from exc
        previous = current
    print("## Sector record review")
    if not previous:
        raise SystemExit("No published observations. Inspect the Sector research review recorder.")
    latest = max(day for _, day in previous)
    coverage = sum(day == latest for _, day in previous)
    matured = sum("outcome" in row for row in previous.values())
    today = datetime.now(INDIA).date()
    recent = sum(recorded(row["recorded_at"]).date() == today for row in previous.values())
    print(f"Latest session: {latest} ({coverage}/7 sectors). New observations recorded today: {recent}.")
    print(f"Checked {len(previous)} observations and {matured} follow-ups across {len(revisions)} revisions.")
    if (today - date.fromisoformat(latest)).days > 7:
        raise SystemExit("Latest session is over seven calendar days old. Check feed continuity.")


if __name__ == "__main__":
    main()
