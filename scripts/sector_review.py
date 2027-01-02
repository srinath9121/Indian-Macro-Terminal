"""Freeze one market-model observation per sector/session and score subsequent returns."""
import csv
import json
import math
import random
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from statistics import mean, stdev
from urllib.request import urlopen
from zoneinfo import ZoneInfo

BENCHMARK = "^NSEI"
SECTORS = {"^CNXIT": "IT", "^CNXAUTO": "Auto", "^CNXFMCG": "FMCG",
           "^CNXMETAL": "Metal", "^CNXPHARMA": "Pharma", "^CNXREALTY": "Realty",
           "^CNXENERGY": "Energy"}
OUTPUT = Path(__file__).resolve().parents[1] / "frontend/public/data/sector-review.json"
WINDOW = 60
HORIZON = 5
# Enable only after written permission for public distribution is verified.
ALLOW_NSE_ARCHIVE_FALLBACK = False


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


def update(book, prices, recorded_at, close_source=None):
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
            if close_source and maturity == day:
                row["outcome"]["close_source"] = close_source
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
        if close_source:
            book["observations"][-1]["close_source"] = close_source
            book["observations"][-1]["history_source"] = "Yahoo Finance"
    if not any(r["session"] == day for r in book["observations"]):
        raise ValueError("No sectors have aligned closes for latest benchmark session")
    if not already_recorded:
        freeze_comparison(book, book["observations"][prior_count:], day, recorded_at)
    return book


def missing_session_sectors(book, session):
    recorded = {row["symbol"] for row in book["observations"] if row["session"] == session}
    return [name for symbol, name in SECTORS.items() if symbol not in recorded]


def official_sector_closes(report, target):
    """Require every index from a single dated NSE closing report."""
    names = {"NIFTY 50": BENCHMARK, **{f"NIFTY {name.upper()}": symbol
                                        for symbol, name in SECTORS.items()}}
    closes = {}
    for raw in csv.DictReader(report.lstrip("\ufeff").splitlines()):
        row = {k.strip(): v for k, v in raw.items() if k is not None}
        name = row.get("Index Name", "").strip().upper()
        if name not in names:
            continue
        symbol = names[name]
        day = datetime.strptime(row["Index Date"].strip(), "%d-%m-%Y").date()
        close, change = (float(row[field]) for field in ("Closing Index Value", "Points Change"))
        previous = close - change
        if (day != target or symbol in closes or not all(math.isfinite(v) for v in (close, change, previous))
                or close <= 0 or previous <= 0):
            raise ValueError(f"Invalid NSE closing row: {name}")
        closes[symbol] = (close, previous)
    if closes.keys() != set(names.values()):
        raise ValueError("NSE report does not contain all eight research indices")
    return closes


def fetch_official_sector_closes(target):
    from scripts.run_ledger import official_close_sources

    # The archive is the same official feed used by the benchmark close job.
    source = official_close_sources(target)[1]
    with urlopen(source, timeout=20) as response:
        report = response.read().decode("utf-8-sig")
    return official_sector_closes(report, target), source


def bridge_official_session(prices, target):
    """Append today's official closes only when provider history joins cleanly."""
    from scripts.run_ledger import IST, expected_session

    previous_day = expected_session(datetime.combine(target, datetime.min.time(), tzinfo=IST))
    if previous_day is None:
        raise ValueError("No verified preceding exchange session")
    previous = previous_day.isoformat()
    closes, source = fetch_official_sector_closes(target)
    # Check the previous close stated by the official report against Yahoo's
    # unadjusted close. Allow only small rounding differences, never a missing day.
    for symbol, (_, reference) in closes.items():
        old = prices.get(symbol, {}).get(previous)
        if old is None or not math.isclose(old, reference, rel_tol=0, abs_tol=0.05):
            raise ValueError(f"Provider history does not match NSE previous close for {symbol} on {previous}")
    updated = {symbol: dict(values) for symbol, values in prices.items()}
    for symbol, (close, _) in closes.items():
        updated[symbol][target.isoformat()] = close
    return updated, source


def main(output=None):
    output = OUTPUT if output is None else Path(output)
    import yfinance as yf
    from scripts.run_ledger import expected_session

    now = datetime.now(timezone.utc)
    local = now.astimezone(ZoneInfo("Asia/Kolkata"))
    target = expected_session(now)
    if target is None:
        raise ValueError("Sector review not published: outside verified exchange calendar")
    if target == local.date() and local.hour < 16:
        print(f"NOT_DUE: waiting until 16:00 IST for {target}")
        return
    expected = target.isoformat()
    frame = yf.download([BENCHMARK, *SECTORS], period="1y", interval="1d",
                        group_by="ticker", auto_adjust=False, progress=False, threads=False)
    prices = {}
    for symbol in [BENCHMARK, *SECTORS]:
        if symbol not in frame:
            continue
        prices[symbol] = {i.date().isoformat(): float(v) for i, v in frame[symbol]["Close"].dropna().items()
                          if math.isfinite(v) and v > 0 and
                          (i.date() < local.date() or (i.date() == local.date() and local.hour >= 16))}
    book = json.loads(output.read_text(encoding="utf-8"))
    latest = max(prices.get(BENCHMARK, {}), default=None)
    missing = missing_session_sectors(book, expected)
    close_source = None
    missing_closes = [name for symbol, name in SECTORS.items()
                      if name in missing and expected not in prices.get(symbol, {})]
    if latest != expected or missing_closes:
        if not missing and (latest is None or latest < expected):
            print(f"ALREADY_RECORDED: {expected} ({len(SECTORS)} sectors); "
                  f"latest provider session {latest or 'missing'}; no new publication")
            return
        detail = (f"latest provider session {latest or 'missing'}; "
                  f"missing sector observations: {', '.join(missing) or 'none'}; "
                  f"missing sector closes: {', '.join(missing_closes) or 'none'}")
        if latest is not None and latest > expected:
            raise ValueError(f"Sector review not published: expected {expected}; {detail}")
        if not ALLOW_NSE_ARCHIVE_FALLBACK:
            raise ValueError(f"Sector review not published: expected {expected}; {detail}; "
                             "NSE archive fallback disabled pending redistribution permission")
        try:
            prices, close_source = bridge_official_session(prices, target)
        except (OSError, ValueError, KeyError, TypeError) as exc:
            raise ValueError(f"Sector review not published: expected {expected}; {detail}; "
                             f"NSE fallback unavailable: {exc}") from exc
        print(f"OFFICIAL_CLOSE_FALLBACK: {expected}; {close_source}")
    before = json.dumps(book, sort_keys=True, allow_nan=False)
    try:
        update(book, prices, now.isoformat(), close_source=close_source)
    except ValueError as exc:
        missing = missing_session_sectors(book, expected)
        raise ValueError(f"Sector review not published: expected {expected}; "
                         f"missing aligned sector observations: {', '.join(missing) or 'none'}; {exc}") from exc
    missing = missing_session_sectors(book, expected)
    if missing:
        raise ValueError(f"Sector review not published: expected {expected}; "
                         f"missing aligned sector observations: {', '.join(missing)}")
    if json.dumps(book, sort_keys=True, allow_nan=False) == before:
        status = "ALREADY_RECORDED" if target == local.date() else "NO_NEW_SESSION"
        print(f"{status}: {expected}; no new observations or outcomes")
        return
    tmp = output.with_suffix(".tmp")
    tmp.write_text(json.dumps(book, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    tmp.replace(output)
    print(f"RECORDED: {expected} ({len(SECTORS)} sectors); ready for publication")


if __name__ == "__main__":
    main()
