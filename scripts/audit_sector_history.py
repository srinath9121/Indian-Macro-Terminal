"""Independently review the published first-parent ledger history, without market API access."""
import json
import math
import random
import subprocess
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from scripts.sector_review import SECTORS, maturity_session
from scripts.run_ledger import expected_session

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


def audit_comparisons(book, previous_rows, rows, previous_pairs):
    pairs = {}
    for pair in book.get("comparisons", []):
        session = pair["session"]
        if session in pairs:
            raise ValueError(f"{session}: duplicate comparison")
        pairs[session] = pair
    for session, old in previous_pairs.items():
        if pairs.get(session) != old:
            raise ValueError(f"{session}: published comparison changed or removed")
    for session, pair in pairs.items():
        if session not in previous_pairs:
            batch = [row for (_, day), row in rows.items() if day == session]
            if (not batch or any(day == session for _, day in previous_rows)
                    or recorded(pair["recorded_at"]).date().isoformat() != session
                    or any(row["recorded_at"] != pair["recorded_at"] or "outcome" in row
                           for row in batch)):
                raise ValueError(f"{session}: comparison was not frozen with its first batch")
            eligible = sorted((row for row in batch if row["residual"] != 0),
                              key=lambda row: (-abs(row["residual"]), row["symbol"]))
            leader = eligible[0]["symbol"] if eligible else None
            others = sorted(row["symbol"] for row in eligible[1:])
            baseline = random.Random(f"sector-baseline-v1:{session}").choice(others) if others else None
            if (pair["leader"], pair["baseline"]) != (leader, baseline):
                raise ValueError(f"{session}: invalid leader or random baseline")
        for symbol in (pair["leader"], pair["baseline"]):
            if symbol is None:
                continue
            outcome = rows[(symbol, session)].get("outcome")
            if outcome and outcome["session"] != maturity_session(session):
                raise ValueError(f"{session}: {symbol} outcome has wrong maturity session")
    return pairs


def main():
    revisions = git("log", "--first-parent", "--reverse", "--format=%H", "--", LEDGER).splitlines()
    previous = {}
    pairs = {}
    for revision in revisions:
        try:
            book = json.loads(git("show", f"{revision}:{LEDGER}"))
            current = index(book)
            check_frozen(previous, current)
            pairs = audit_comparisons(book, previous, current, pairs)
        except (ValueError, KeyError, TypeError) as exc:
            raise SystemExit(f"Ledger audit failed at {revision[:12]}: {exc}") from exc
        previous = current
    print("## Sector record review")
    if not previous:
        raise SystemExit("No published observations. Inspect the Sector research review recorder.")
    latest = max(day for _, day in previous)
    symbols = {symbol for symbol, day in previous if day == latest}
    coverage = len(symbols & SECTORS.keys())
    matured = sum("outcome" in row for row in previous.values())
    now = datetime.now(INDIA)
    target = expected_session(now)
    recent = sum(recorded(row["recorded_at"]).date() == now.date() for row in previous.values())
    print(f"Latest session: {latest} ({coverage}/{len(SECTORS)} sectors). New observations recorded today: {recent}.")
    print(f"Checked {len(previous)} observations and {matured} follow-ups across {len(revisions)} revisions.")
    if target is None:
        raise SystemExit("Cannot establish freshness outside the verified exchange calendar.")
    if latest != target.isoformat():
        raise SystemExit(f"Sector ledger stale or unexpected: expected {target}, observed {latest}. Check feed continuity.")
    if symbols != SECTORS.keys():
        missing = ", ".join(sorted(SECTORS.keys() - symbols)) or "none"
        unknown = ", ".join(sorted(symbols - SECTORS.keys())) or "none"
        raise SystemExit(f"Incomplete latest sector batch: {coverage}/{len(SECTORS)} sectors; missing {missing}; unexpected {unknown}.")


if __name__ == "__main__":
    main()
