"""Stable identities and bounded history for dated daily price alerts."""

import math
from datetime import date


def price_alert_id(row):
    """Identify one direction-specific threshold event per asset and session."""
    symbol = row.get("stock")
    observed_on = row.get("observed_on")
    event = row.get("event", "")
    try:
        if date.fromisoformat(observed_on).isoformat() != observed_on:
            return None
    except (TypeError, ValueError):
        return None
    if not isinstance(symbol, str) or not symbol or not isinstance(event, str):
        return None
    if event.startswith("Daily price rose "):
        direction = "rise"
    elif event.startswith("Crossed -1.5% alert threshold: Fell "):
        direction = "fall"
    else:
        return None
    return f"daily-price-{direction}:{symbol}:{observed_on}"


def merge_alert_history(existing, new=(), limit=50):
    """Retain the recorded event rather than reinsert it on every scan."""
    retained = []
    seen = set()
    for record in existing:
        key = price_alert_id(record)
        if key is not None and key in seen:
            continue
        if key is not None:
            seen.add(key)
        retained.append(record)

    added = []
    for record in new:
        key = price_alert_id(record)
        if key is not None and key in seen:
            continue
        if key is not None:
            seen.add(key)
        added.append(record)
    return (added + retained)[:limit]


def scan_daily_price_alerts(prices, scan_at):
    """Build dated threshold records and report how many inputs were observed."""
    records = []
    observed = 0
    for symbol, data in prices.items():
        pct = data.get("pct")
        if type(pct) not in (int, float) or not math.isfinite(pct):
            continue
        session = data.get("observed_on")
        try:
            if date.fromisoformat(session).isoformat() != session:
                continue
        except (TypeError, ValueError):
            continue
        observed += 1
        if pct < -1.5:
            event = f"Crossed -1.5% alert threshold: Fell {pct:+.2f}%"
            severity = "HIGH" if pct < -3.0 else "MEDIUM"
        elif pct > 1.5:
            event = f"Daily price rose {pct:+.2f}%"
            severity = "MEDIUM"
        else:
            continue
        records.append({
            "time": scan_at[11:16],
            "generated_at": scan_at,
            "observed_on": session,
            "stock": symbol + ".NS",
            "event": event,
            "severity": severity,
        })
    return records, observed
