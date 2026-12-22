"""Freeze one market-model observation per sector/session and score subsequent returns."""
import json
import math
import random
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from statistics import mean, stdev
from zoneinfo import ZoneInfo

BENCHMARK = "^NSEI"
SECTORS = {"^CNXIT": "IT", "^CNXAUTO": "Auto", "^CNXFMCG": "FMCG",
           "^CNXMETAL": "Metal", "^CNXPHARMA": "Pharma", "^CNXREALTY": "Realty",
           "^CNXENERGY": "Energy"}
OUTPUT = Path(__file__).resolve().parents[1] / "frontend/public/data/sector-review.json"
WINDOW = 60
HORIZON = 5


# NSE Capital Market circulars: CMTR/71775 (2026), CMTR/78111 (2027).
# https://nsearchives.nseindia.in/content/circulars/CMTR78111.pdf
# Coverage begins with the first published ledger session.
# Regular-session calendar only. Oct 29, 2027 Muhurat trading times are
# pending a separate NSE circular; do not assume a normal 15:30 close.
CALENDAR_START = date(2026, 12, 4)
CALENDAR_END = date(2027, 12, 31)
CLOSED = {
    date(2026, 12, 25),
    date(2027, 1, 26),
    date(2027, 3, 10), date(2027, 3, 22), date(2027, 3, 26),
    date(2027, 4, 14), date(2027, 4, 15), date(2027, 4, 19),
    date(2027, 5, 17), date(2027, 6, 16), date(2027, 10, 29),
}


def maturity_session(session):
    day = date.fromisoformat(session)
    if not CALENDAR_START <= day <= CALENDAR_END:
        return None
    remaining = HORIZON
    while remaining:
        day += timedelta(days=1)
        if day > CALENDAR_END:
            return None
        if day.weekday() < 5 and day not in CLOSED:
            remaining -= 1
    return day.isoformat()


def pct(new, old):
    return 100 * (new / old - 1)


def freeze_comparison(book, rows, day, recorded_at):
    """Choose the pair from the first same-day batch, before outcomes are known."""
    stamp = datetime.fromisoformat(recorded_at)
    if stamp.astimezone(ZoneInfo("Asia/Kolkata")).date().isoformat() != day:
        return
    eligible = sorted((row for row in rows if row["residual"] != 0),
                      key=lambda row: (-abs(row["residual"]), row["symbol"]))
    comparison = {"session": day, "recorded_at": recorded_at, "leader": None, "baseline": None}
    if eligible:
        comparison["leader"] = eligible[0]["symbol"]
    if len(eligible) >= 2:
        others = sorted(row["symbol"] for row in eligible[1:])
        comparison["baseline"] = random.Random(f"sector-baseline-v1:{day}").choice(others)
    book.setdefault("comparisons", []).append(comparison)


def reversal_amount(row):
    """Positive means reversal, negative means continuation, in percentage points."""
    if "outcome" in row:
        return -math.copysign(1, row["residual"]) * row["outcome"]["excess"]
    return None


def comparison_spread(comparison, observations):
    """Return leader minus baseline reversal only for a matched, completed pair."""
    rows = {row["symbol"]: row for row in observations
            if row["session"] == comparison["session"]}
    leader = rows.get(comparison["leader"], {})
    baseline = rows.get(comparison["baseline"], {})
    if ("outcome" not in leader or "outcome" not in baseline
            or leader["outcome"]["session"] != baseline["outcome"]["session"]):
        return None
    return reversal_amount(leader) - reversal_amount(baseline)


def update(book, prices, recorded_at):
    market = prices[BENCHMARK]
    dates = sorted(market)
    if len(dates) < WINDOW + 2:
        raise ValueError("Insufficient benchmark history")
    day = dates[-1]
    prior_count = len(book["observations"])
    already_recorded = any(row["session"] == day for row in book["observations"])
    for symbol, name in SECTORS.items():
        sector = prices.get(symbol, {})
        for row in book["observations"]:
            if row["symbol"] != symbol or "outcome" in row:
                continue
            maturity = maturity_session(row["session"])
            if maturity is None or maturity not in market or maturity not in sector:
                continue
            # Outcomes start at the frozen close. Only score records issued before maturity.
            if row["recorded_at"][:10] >= maturity:
                continue
            row["outcome"] = {
                "session": maturity,
                "excess": round(pct(sector[maturity], row["close"])
                               - pct(market[maturity], row["market_close"]), 3),
                "recorded_at": recorded_at,
            }
        if any(r["symbol"] == symbol and r["session"] == day for r in book["observations"]):
            continue
        sample = dates[-(WINDOW + 2):]
        if any(d not in sector for d in sample):
            continue
        x = [pct(market[b], market[a]) for a, b in zip(sample, sample[1:])]
        y = [pct(sector[b], sector[a]) for a, b in zip(sample, sample[1:])]
        mx, my = mean(x[:-1]), mean(y[:-1])
        variance = sum((v - mx) ** 2 for v in x[:-1])
        if variance == 0:
            continue
        beta = sum((a - mx) * (b - my) for a, b in zip(x[:-1], y[:-1])) / variance
        expected = my + beta * (x[-1] - mx)
        residual = y[-1] - expected
        scale = stdev(b - my - beta * (a - mx) for a, b in zip(x[:-1], y[:-1]))
        book["observations"].append(dict(symbol=symbol, name=name, session=day,
            recorded_at=recorded_at, close=sector[day], market_close=market[day],
            observed=round(y[-1], 3), expected=round(expected, 3),
            residual=round(residual, 3), beta=round(beta, 4),
            standardized=round(residual / scale, 2) if scale > 1e-8 else None))
    if not any(r["session"] == day for r in book["observations"]):
        raise ValueError("No sectors have aligned closes for latest benchmark session")
    if not already_recorded:
        freeze_comparison(book, book["observations"][prior_count:], day, recorded_at)
    return book


def main():
    import yfinance as yf
    now = datetime.now(timezone.utc)
    local = now.astimezone(ZoneInfo("Asia/Kolkata"))
    frame = yf.download([BENCHMARK, *SECTORS], period="1y", interval="1d",
                        group_by="ticker", auto_adjust=False, progress=False, threads=False)
    prices = {}
    for symbol in [BENCHMARK, *SECTORS]:
        if symbol not in frame:
            continue
        prices[symbol] = {i.date().isoformat(): float(v) for i, v in frame[symbol]["Close"].dropna().items()
                          if math.isfinite(v) and v > 0 and
                          (i.date() < local.date() or (i.date() == local.date() and local.hour >= 16))}
    book = json.loads(OUTPUT.read_text(encoding="utf-8"))
    update(book, prices, now.isoformat())
    tmp = OUTPUT.with_suffix(".tmp")
    tmp.write_text(json.dumps(book, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    tmp.replace(OUTPUT)


if __name__ == "__main__":
    main()
