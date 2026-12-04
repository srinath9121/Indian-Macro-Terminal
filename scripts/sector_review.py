"""Freeze one market-model observation per sector/session and score subsequent returns."""
import json
import math
from datetime import datetime, timezone
from pathlib import Path
from statistics import mean, stdev

BENCHMARK = "^NSEI"
SECTORS = {"^CNXIT": "IT", "^CNXAUTO": "Auto", "^CNXFMCG": "FMCG",
           "^CNXMETAL": "Metal", "^CNXPHARMA": "Pharma", "^CNXREALTY": "Realty",
           "^CNXENERGY": "Energy"}
OUTPUT = Path(__file__).resolve().parents[1] / "frontend/public/data/sector-review.json"
WINDOW = 60
HORIZON = 5


def pct(new, old):
    return 100 * (new / old - 1)


def update(book, prices, recorded_at):
    market = prices[BENCHMARK]
    dates = sorted(market)
    if len(dates) < WINDOW + 2:
        raise ValueError("Insufficient benchmark history")
    day = dates[-1]
    for symbol, name in SECTORS.items():
        sector = prices.get(symbol, {})
        for row in book["observations"]:
            if row["symbol"] != symbol or "outcome" in row or row["session"] not in market:
                continue
            end = dates.index(row["session"]) + HORIZON
            if end >= len(dates) or dates[end] not in sector:
                continue
            maturity = dates[end]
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
    return book


def main():
    import yfinance as yf
    from zoneinfo import ZoneInfo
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
