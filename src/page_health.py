"""Read-only health of the datasets behind the five priority pages."""
import json
from datetime import date, datetime, time, timedelta, timezone
from math import isfinite
from pathlib import Path

from scripts.run_ledger import IST, MARKET_CLOSE, audit, expected_session, parse_time, validate_official_snapshot
from scripts.sector_review import SECTORS

FUTURES = {
    "brent": "BZ=F", "wti": "CL=F", "natgas": "NG=F", "gold": "GC=F",
    "silver": "SI=F", "copper": "HG=F", "aluminium": "ALI=F", "zinc": None,
}


def _date(value):
    try:
        return date.fromisoformat(value) if len(value) == 10 else None
    except (TypeError, ValueError):
        return None


def _load(path):
    try:
        result = json.loads(path.read_text(encoding="utf-8"))
        return result if isinstance(result, dict) else {}
    except (OSError, ValueError):
        return {}


def _finite(value):
    return type(value) in (int, float) and isfinite(value)


def _positive(value):
    return _finite(value) and value > 0


def _sector_health(book, expected):
    rows = book.get("observations")
    if not isinstance(rows, list) or book.get("version") != 1:
        rows = []
    latest = max((day for row in rows if isinstance(row, dict)
                  and (day := _date(row.get("session")))), default=None)
    observed = latest.isoformat() if latest else None
    batch = [r for r in rows if isinstance(r, dict) and observed and r.get("session") == observed]
    symbols = {r["symbol"] for r in batch if isinstance(r.get("symbol"), str)
               and r["symbol"] in SECTORS and r.get("name") == SECTORS[r["symbol"]]
               and _positive(r.get("close")) and _positive(r.get("market_close"))
               and all(_finite(r.get(key)) for key in ("observed", "expected", "beta", "residual"))}
    if not latest:
        status = "unavailable"
    elif len(batch) != len(SECTORS) or symbols != SECTORS.keys():
        status = "incomplete"
    elif not expected:
        status = "calendar_unknown"
    elif latest != expected:
        status = "stale" if latest < expected else "unexpected_session"
    else:
        status = "saved_research"
    return _section(status, "Sector research ledger", observed=observed,
                    expected=expected.isoformat() if expected else None,
                    valid_sectors=len(symbols), required=len(SECTORS))


def _section(status, source, *, observed=None, expected=None, source_checked=None,
             fetched_at=None, saved_at=None, access="saved", **details):
    return {
        "status": status, "source": source, "access": access,
        "observed_on": observed, "expected_on": expected,
        "source_checked_on": source_checked, "last_successful_fetch_at": fetched_at,
        "saved_at": saved_at, **details,
    }


def _economy(data, local):
    today = local.date()
    releases = data.get("releases")
    releases = releases if isinstance(releases, list) else []
    archive_check = _date(data.get("checkedOn"))
    result = {}
    for series, provider in (("cpi", "MoSPI via PIB"), ("food", "MoSPI via PIB"),
                             ("gdp", "MoSPI via PIB"), ("repo", "RBI")):
        candidates = []
        for release in releases:
            if not isinstance(release, dict):
                continue
            published = _date(release.get("publishedOn"))
            if not published or published > today:
                continue
            observations = release.get("observations")
            for reading in observations if isinstance(observations, list) else []:
                if isinstance(reading, dict) and reading.get("series") == series:
                    period = _date(reading.get("period"))
                    if period and period <= today:
                        candidates.append((period, published, release, reading))
        if not candidates:
            result[series] = _section("unavailable", provider)
            continue
        period, published, release, reading = max(candidates, key=lambda x: x[:2])
        schedule = release.get("next")
        due = _date(schedule.get("date")) if isinstance(schedule, dict) else None
        if (not _finite(reading.get("value")) or period > published or not archive_check
                or not published <= archive_check <= today or (due and due <= published)):
            status = "invalid"
        elif not due:
            status = "schedule_unknown"
        elif due <= today:
            # These times describe intake windows. RBI supplies a meeting start date.
            intake = time(18, 55) if series == "gdp" else time(18, 45)
            status = "scheduled_today" if due == today and local.time() < intake else "release_due"
            if series == "repo":
                status = "review_overdue" if today >= due + timedelta(days=5) else "meeting_due"
        else:
            status = "saved_release"
        result[series] = _section(
            status,
            provider, observed=period.isoformat(), expected=due.isoformat() if due else None,
            source_checked=archive_check.isoformat() if archive_check and archive_check <= today else None,
            published_on=published.isoformat(), source_url=release.get("url"), release_status=reading.get("status"),
        )
    return result


def _futures(rows, today):
    by_id = {r.get("id"): r for r in rows if isinstance(r, dict) and isinstance(r.get("id"), str)} if isinstance(rows, list) else {}
    result = {}
    for name, ticker in FUTURES.items():
        row = by_id.get(name, {})
        observed = _date(row.get("as_of"))
        benchmark = row.get("benchmark")
        usable = (ticker and isinstance(benchmark, str) and ticker in benchmark
                  and observed and observed <= today and _positive(row.get("usd_price"))
                  and row.get("status") != "UNAVAILABLE")
        if not usable:
            result[name] = _section("unavailable", None, access="cached_provider")
            continue
        status = "stale" if "STALE" in (row.get("status"), row.get("freshness")) or today - observed > timedelta(days=4) else "provider_snapshot"
        result[name] = _section(status, "Yahoo Finance", observed=observed.isoformat(),
                                access="cached_provider", provider_label=row.get("freshness"), symbol=ticker)
    return result


def build_page_health(data_dir: Path, commodities, *, checked_at: datetime | None = None):
    """Report what was observed without a new provider fetch or mutation."""
    now = checked_at if checked_at is not None else datetime.now(timezone.utc)
    if now.utcoffset() is None:
        raise ValueError("checked_at must include a timezone")
    today = now.astimezone(IST).date()
    expected = expected_session(now)
    snapshot_path = data_dir / "indices.json"
    snapshot = _load(snapshot_path)
    quote = audit(snapshot_path, expected, now)
    observed, saved = _date(quote["observed_session"]), quote["saved_at"]
    try:
        save_instant = parse_time(saved)
        # A pre-close archive is invalid even when the session is now stale.
        pre_close = observed and save_instant < datetime.combine(observed, MARKET_CLOSE, IST)
        ahead = save_instant > now
    except (TypeError, ValueError):
        pre_close = ahead = False
    status = "invalid" if ahead else ("pre_close" if pre_close else quote["status"])
    source = snapshot.get("source")
    source = source if isinstance(source, str) and source.strip() else None
    fetched_at = None
    try:
        recorded_fetch = parse_time(snapshot.get("fetched_at"))
        if recorded_fetch <= now:
            fetched_at = recorded_fetch.isoformat()
    except (TypeError, ValueError):
        pass
    market = _section(
        "session_matches" if status == "fresh" else status, source,
        observed=quote["observed_session"], expected=quote["expected_session"],
        saved_at=saved, fetched_at=fetched_at, access="saved_snapshot",
        declared_verification=snapshot.get("verification"), verified_exchange_close=False,
    )
    try:
        session = validate_official_snapshot(snapshot_path)
        valid = (fetched_at and parse_time(fetched_at) >= datetime.combine(session, MARKET_CLOSE, IST)
                 and session == observed)
        benchmarks = {**market, "status": market["status"] if valid else "invalid"}
    except (OSError, TypeError, ValueError, KeyError):
        benchmarks = {**market, "status": "missing" if not snapshot_path.exists() else "invalid"}
    sector = _sector_health(_load(data_dir / "sector-review.json"), expected)
    archive = _economy(_load(data_dir / "economy-releases.json"), now.astimezone(IST))
    return {
        "schema_version": 1, "checked_at": now.isoformat(),
        "pages": {
            "home": {"economy": archive, "nifty_close": market, "sectors": sector},
            "markets": {"nifty_close": market, "benchmarks": benchmarks, "sectors": sector},
            "economy": archive,
            "global_risk": {"oil_replay": _section("historical", "EIA, Federal Reserve and RBI",
                            observed="2022-02-25", access="bundled_replay", first_observed_on="2022-02-23")},
            "commodities": {"futures": _futures(commodities, today),
                            "domestic_quotes": _section("unavailable", None, access="reference_links_only")},
        },
        "limits": [
            "Session checks do not independently verify an exchange close.",
            "No live provider probes; null fetch timestamps mean no verified per-source fetch time.",
            "Expected dates are exchange sessions or release dates printed in the saved archive, depending on the dataset.",
        ],
    }
