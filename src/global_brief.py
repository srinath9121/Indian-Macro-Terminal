"""Small, source-linked economic brief. Never infer events or trade signals."""
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from csv import DictReader
from io import StringIO
from math import isfinite
import re
from email.utils import parsedate_to_datetime
from threading import Lock
from urllib.parse import parse_qs, urlsplit, urlunsplit
from xml.etree import ElementTree
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")
MAX_BYTES = 256 * 1024


@dataclass(frozen=True)
class Source:
    id: str
    name: str
    feed: str
    host: str
    path_prefix: str
    policy: str
    topic: str
    india_note: str


SOURCES = (
    Source("fed", "US Federal Reserve", "https://www.federalreserve.gov/feeds/press_monetary.xml",
           "www.federalreserve.gov", "/newsevents/pressreleases/monetary",
           "https://www.federalreserve.gov/disclaimer.htm", "Interest rates",
           "US interest rates → dollar → rupee and foreign investment."),
    Source("eia", "US Energy Information Administration", "https://www.eia.gov/rss/todayinenergy.xml",
           "www.eia.gov", "/todayinenergy/detail.php",
           "https://www.eia.gov/todayinenergy/about.php", "Energy",
           "Energy prices → India’s import costs → transport and industry."),
)

OIL_TERMS = re.compile(r"\b(crude|oil|diesel|petroleum|hormuz|opec)\b", re.IGNORECASE)
GAS_TERMS = re.compile(r"\b(natural gas|lng|liquefied natural gas)\b", re.IGNORECASE)
GLOBAL_TERMS = re.compile(r"\b(world|global|asia|india|qatar|middle east|international)\b", re.IGNORECASE)


def relevant_energy(title):
    return bool(OIL_TERMS.search(title) or (GAS_TERMS.search(title) and GLOBAL_TERMS.search(title)))


def official_link(value, source):
    try:
        parsed = urlsplit(value)
        if (parsed.scheme == "https" and parsed.hostname == source.host
                and not parsed.username and not parsed.password and parsed.port in (None, 443)
                and parsed.path.startswith(source.path_prefix)):
            if source.id == "eia":
                ids = parse_qs(parsed.query).get("id", [])
                if len(ids) != 1 or not ids[0].isdigit():
                    return None
                return f"https://{source.host}{source.path_prefix}?id={ids[0]}"
            return urlunsplit(("https", source.host, parsed.path, "", ""))
    except (ValueError, TypeError):
        pass
    return None


def parse_feed(payload, source, now):
    if len(payload) > MAX_BYTES or b"<!DOCTYPE" in payload.upper() or b"<!ENTITY" in payload.upper():
        raise ValueError("Feed is too large or contains an unsupported document type.")
    try:
        root = ElementTree.fromstring(payload)
    except ElementTree.ParseError as exc:
        raise ValueError("Invalid publisher RSS.") from exc
    channel = root.find("channel") if root.tag == "rss" else None
    if channel is None:
        raise ValueError("Expected a publisher RSS channel.")
    items = {}
    valid = 0
    for entry in channel.findall("item"):
        title = " ".join((entry.findtext("title") or "").split())
        link = official_link((entry.findtext("link") or "").strip(), source)
        try:
            published = parsedate_to_datetime(entry.findtext("pubDate") or "")
            if published.utcoffset() is None or published > now:
                continue
        except (ValueError, TypeError, OverflowError):
            continue
        if not title or len(title) > 300 or not link:
            continue
        valid += 1
        if source.id == "eia" and not relevant_energy(title):
            continue
        candidate = {
            "title": title, "url": link, "source": source.name, "source_id": source.id,
            "published_at": published.astimezone(UTC).isoformat(),
            "published_on": published.astimezone(IST).date().isoformat(),
            "topic": source.topic, "india_note": source.india_note,
        }
        if link not in items or candidate["published_at"] < items[link]["published_at"]:
            items[link] = candidate
    if channel.findall("item") and not valid:
        raise ValueError("No valid dated publisher items.")
    return list(items.values())


def fetch_feed(source):
    return fetch_bytes(source.feed)


def fetch_bytes(url):
    import requests
    # Fixed official endpoints; no redirects, no user-supplied URLs, no retries per request.
    with requests.get(url, timeout=(4, 6), stream=True, allow_redirects=False) as response:
        if response.status_code != 200:
            raise OSError(f"Publisher returned HTTP {response.status_code}.")
        payload = bytearray()
        for chunk in response.iter_content(chunk_size=8192):
            payload.extend(chunk)
            if len(payload) > MAX_BYTES:
                raise ValueError("Publisher feed exceeded size limit.")
        return bytes(payload)


FRED_SERIES = {
    "DCOILBRENTEU": ("Brent spot", "USD/barrel", "EIA via FRED"),
    "DEXINUS": ("USD/INR", "INR/USD", "Federal Reserve via FRED"),
}


def parse_observations(payload, today):
    """Keep only recent, finite positive daily observations. Missing cells stay missing."""
    if len(payload) > MAX_BYTES:
        raise ValueError("Observation file exceeds limit.")
    reader = DictReader(StringIO(payload.decode("utf-8-sig")))
    if reader.fieldnames != ["observation_date", "DEXINUS", "DCOILBRENTEU"]:
        raise ValueError("Unexpected FRED series header.")
    values = {key: {} for key in FRED_SERIES}
    seen = set()
    for row in reader:
        day = date.fromisoformat(row["observation_date"])
        if day in seen:
            raise ValueError("Duplicate observation date.")
        seen.add(day)
        if not today - timedelta(days=15) <= day < today:
            continue
        for series in values:
            try:
                price = float(row[series])
            except (ValueError, TypeError):
                continue
            if isfinite(price) and price > 0:
                values[series][day.isoformat()] = price
    return values


def fetch_observations(now):
    # FRED labels these two original US government series public domain.
    url = ("https://fred.stlouisfed.org/graph/fredgraph.csv?id=DEXINUS,DCOILBRENTEU"
           f"&cosd={(now.astimezone(IST).date() - timedelta(days=15)).isoformat()}"
           f"&coed={now.astimezone(IST).date().isoformat()}")
    return parse_observations(fetch_bytes(url), now.astimezone(IST).date())


def compare_evidence(event, values):
    """An adjacent-date comparison, not a causal event study or trading signal."""
    if event["source_id"] == "fed":
        series = "DEXINUS"
    elif OIL_TERMS.search(event["title"]):
        series = "DCOILBRENTEU"
    else:
        return {"status": "not_tracked"}
    name, unit, publisher = FRED_SERIES[series]
    result = {"series": series, "name": name, "unit": unit, "publisher": publisher,
              "url": f"https://fred.stlouisfed.org/series/{series}"}
    if values is None:
        return {**result, "status": "unavailable"}
    points = values.get(series, {})
    day = date.fromisoformat(event["published_on"])
    before = max((d for d in points if day - timedelta(days=7) <= date.fromisoformat(d) < day), default=None)
    after = min((d for d in points if day < date.fromisoformat(d) <= day + timedelta(days=7)), default=None)
    if before is None or after is None:
        return {**result, "status": "awaiting",
                "latest_on": max(points, default=None)}
    change = round((points[after] / points[before] - 1) * 100, 2)
    return {**result, "status": "observed",
            "before": {"date": before, "value": points[before]},
            "after": {"date": after, "value": points[after]},
            "change_pct": change, "direction": "rose" if change > 0 else "fell" if change < 0 else "unchanged"}


class BriefCache:
    """Share bounded upstream checks; retain the last successful source on failure."""
    def __init__(self, fetcher=fetch_feed, success_ttl=timedelta(hours=1),
                 failure_ttl=timedelta(hours=1), evidence_fetcher=None):
        self.fetcher = fetcher
        self.success_ttl = success_ttl
        self.failure_ttl = failure_ttl
        self.lock = Lock()
        self.cache = {}
        self.evidence_fetcher = evidence_fetcher
        self.evidence = None

    def view(self, window, now=None):
        if window not in ("today", "week"):
            raise ValueError("Unknown brief window.")
        now = now or datetime.now(UTC)
        today = now.astimezone(IST).date()
        start = today if window == "today" else today - timedelta(days=7)
        end = today if window == "today" else today - timedelta(days=1)
        from_day, to_day = start.isoformat(), end.isoformat()
        rows, sources = [], []
        with self.lock:
            for source in SOURCES:
                prev = self.cache.get(source.id)
                ttl = self.success_ttl if prev and prev["status"] == "ready" else self.failure_ttl
                if prev is None or now - prev["checked"] >= ttl:
                    try:
                        entries = parse_feed(self.fetcher(source), source, now)
                        # Retain dated releases across a rolling window and ignore relisting.
                        # Old publisher URLs never become new stories just because the feed reorders them.
                        prior = {row["url"]: row for row in (prev["items"] if prev else [])
                                 if row["published_on"] >= (today - timedelta(days=7)).isoformat()}
                        for entry in entries:
                            if entry["published_on"] >= (today - timedelta(days=7)).isoformat():
                                old = prior.get(entry["url"])
                                if old is None or entry["published_at"] < old["published_at"]:
                                    prior[entry["url"]] = entry
                        entries = list(prior.values())
                        prev = {"items": entries, "checked": now, "success": now, "status": "ready"}
                    except Exception:
                        # Keep prior dated items; never generate a substitute headline or date.
                        prev = {"items": prev["items"] if prev else [], "checked": now,
                                "success": prev["success"] if prev else None, "status": "unavailable"}
                    self.cache[source.id] = prev
                rows.extend({**row, "cached": prev["status"] != "ready"}
                            for row in prev["items"] if from_day <= row["published_on"] <= to_day)
                sources.append({
                    "name": source.name, "id": source.id, "policy": source.policy,
                    "status": prev["status"], "checked_at": prev["checked"].isoformat(),
                    "last_success_at": prev["success"].isoformat() if prev["success"] else None,
                })
            if rows and self.evidence_fetcher is not None:
                if self.evidence is None or now - self.evidence["checked"] >= self.success_ttl:
                    try:
                        values = self.evidence_fetcher(now)
                    except Exception:
                        values = None
                    self.evidence = {"checked": now, "values": values}
                for row in rows:
                    row["evidence"] = compare_evidence(row, self.evidence["values"])
        healthy = sum(src["status"] == "ready" for src in sources)
        status = "ready" if healthy == len(sources) else "partial" if healthy or rows else "unavailable"
        rows.sort(key=lambda row: row["published_at"], reverse=True)
        return {"window": window, "start_on": from_day, "end_on": to_day,
                "status": status, "sources": sources, "items": rows[:12]}


brief_cache = BriefCache(evidence_fetcher=fetch_observations)
