"""Read-only market quote view using the existing cache."""
from datetime import date, time
from math import isfinite

from scripts.run_ledger import IST, expected_session
from scripts.sector_review import CALENDAR_END, CALENDAR_START

BENCHMARKS = {"NIFTY": "^NSEI", "BANKNIFTY": "^NSEBANK", "INDIAVIX": "^INDIAVIX"}
SOURCES = {"yahoo_daily": ("Yahoo Finance", "daily_bar"), "nse_snapshot": ("NSE", "provider_snapshot")}


def _finite(value):
    return type(value) in (float, int) and isfinite(value)


def build_quote_view(market, now):
    local = now.astimezone(IST)
    today = local.date()
    expected = expected_session(now)
    state = "unknown"
    if CALENDAR_START <= today <= CALENDAR_END:
        trading_today = expected_session(local.replace(hour=16, minute=0)) == today
        state = "open" if trading_today and time(9, 15) <= local.time() < time(15, 30) else "closed"
    quotes = []
    for key, symbol in BENCHMARKS.items():
        row = market.get(key)
        if not isinstance(row, dict):
            continue
        source = SOURCES.get(row.get("quote_source"))
        value = row.get("price")
        if not source or not _finite(value) or value <= 0:
            continue
        observed = row.get("observed_on")
        try:
            day = date.fromisoformat(observed)
            observed = observed if observed == day.isoformat() and day <= today else None
        except (TypeError, ValueError):
            observed = None
        change = row.get("pChange")
        quotes.append({"symbol": symbol, "price": value, "pct_change": change if _finite(change) else None,
                       "source": source[0], "kind": source[1], "observed_on": observed, "quote_time": None})
    return {"market_state": state, "expected_close_session": expected.isoformat() if expected else None, "quotes": quotes}
