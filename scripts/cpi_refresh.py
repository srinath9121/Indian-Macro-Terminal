"""Stage verified MoSPI CPI releases without writing to the public archive."""
from __future__ import annotations

import argparse
import calendar
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
import hashlib
import json
import os
from pathlib import Path
import re
from time import sleep
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from bs4 import BeautifulSoup

IST = timezone(timedelta(hours=5, minutes=30), "IST")
INDEX = "https://www.pib.gov.in/AllRelease.aspx?reg=3&lang=1"
ARCHIVE = Path(__file__).resolve().parents[1] / "frontend/public/data/economy-releases.json"
HOSTS = {"pib.gov.in", "www.pib.gov.in"}
RELEASE_PATHS = {
    "/pressreleasepage.aspx", "/pressreleasedetail.aspx",
    "/pressrelesedetail.aspx", "/pressrelesedetailm.aspx", "/pressreleaseiframepage.aspx",
}
MAX_BYTES = 8 * 1024 * 1024
MONTHS = {name.lower(): i for i, name in enumerate(calendar.month_name) if name}
MONTH_NAMES = "|".join(MONTHS)
NUM = r"[-+]?\d{1,3}(?:\.\d{1,2})?"
TITLE = re.compile(
    rf"press release of consumer price index on base\s*2024\s*=\s*100\s*for\s*"
    rf"({MONTH_NAMES})\s*,?\s*(20\d{{2}})[ .]*$", re.I
)
PERIOD = re.compile(rf"({MONTH_NAMES})\s*,?\s*(20\d{{2}})\s*\((final|provisional)\)", re.I)
POSTED = re.compile(r"posted on:\s*(\d{1,2})\s+([a-z]+)\s+(20\d{2})\s+(\d{1,2}):(\d{2})\s*(am|pm)\b", re.I)
NEXT = re.compile(
    rf"\bcpi for\s+({MONTH_NAMES})\s*,?\s*(20\d{{2}})\s+will be released on\s+"
    rf"(\d{{1,2}})\s*(?:st|nd|rd|th)?\s+({MONTH_NAMES})\s*,?\s*(20\d{{2}})\b", re.I
)


class Unverified(ValueError):
    """Missing or contradictory evidence; never invent a reading."""


@dataclass(frozen=True)
class Candidate:
    release: dict
    document_sha256: str
    passages: tuple[str, ...] = ()

    @property
    def current_period(self) -> str:
        return max(row["period"] for row in self.release["observations"])


def clean(value: str) -> str:
    return " ".join(value.translate(str.maketrans({"−": "-", "\u200b": "", "\ufeff": ""})).split())


def is_official(url: str) -> bool:
    try:
        parts = urlsplit(url)
        return (
            parts.scheme == "https" and parts.hostname in HOSTS
            and not (parts.username or parts.password or parts.port)
            and parts.path.lower() in (RELEASE_PATHS | {"/allrelease.aspx"})
        )
    except ValueError:
        return False


def release_id(url: str) -> str:
    if not is_official(url) or urlsplit(url).path.lower() not in RELEASE_PATHS:
        raise Unverified("Expected an HTTPS PIB press-release URL.")
    ids = [v for k, vs in parse_qs(urlsplit(url).query).items() if k.lower() == "prid" for v in vs]
    if len(ids) != 1 or not re.fullmatch(r"\d{6,10}", ids[0]):
        raise Unverified("Expected exactly one numeric official PRID.")
    return ids[0]


def canonical(url: str) -> str:
    return f"https://www.pib.gov.in/PressReleasePage.aspx?PRID={release_id(url)}&lang=1&reg=3"


class OfficialRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not is_official(newurl):
            raise Unverified("PIB redirected outside the allowed official pages.")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def load_official(loader, url):
    """Bound transient retries; defer rate limits that exceed the retry budget."""
    for attempt in range(3):
        delay = 2 ** attempt
        try:
            return loader(url)
        except HTTPError as error:
            if attempt == 2 or error.code not in {408, 429, 500, 502, 503, 504}:
                raise
            retry_after = error.headers.get("Retry-After") if error.headers else None
            if retry_after is not None:
                # Do not guess or shorten a provider's requested wait. A long
                # delay or HTTP-date is deferred to the following scheduled run.
                if not retry_after.isascii() or not retry_after.isdecimal() or len(retry_after) > 2:
                    raise
                requested = int(retry_after)
                if requested > 10:
                    raise
                delay = max(delay, requested)
            elif error.code == 429:
                raise
        except URLError as error:
            if attempt == 2 or not isinstance(error.reason, (TimeoutError, ConnectionError)):
                raise
        except (TimeoutError, ConnectionError):
            if attempt == 2:
                raise
        sleep(delay)


def run_context(now, cron):
    """Report the last eligible workflow slot, never an invented queue or publication time."""
    if not cron:
        return {}
    slots = {"15 13 * * *": (13, 15), "25 13 * * 1-5": (13, 25)}
    if cron not in slots:
        return {"cronUTC": cron}
    hour, minute = slots[cron]
    utc = now.astimezone(timezone.utc)
    slot = utc.replace(hour=hour, minute=minute, second=0, microsecond=0)
    while slot > utc or (cron.endswith("1-5") and slot.weekday() >= 5):
        slot -= timedelta(days=1)
    return {"cronUTC": cron, "latestSlotIST": slot.astimezone(IST).isoformat(),
            "minutesSinceSlot": (utc - slot) // timedelta(minutes=1)}


def write_receipt(path, receipt, now, kind):
    context = run_context(now, os.getenv("IMT_SCHEDULE"))
    receipt.update(context)
    encoded = json.dumps(receipt, ensure_ascii=True, indent=2)
    path.write_text(encoded + "\n", encoding="utf-8")
    print(encoded)
    if "IMT_SCHEDULE" in os.environ and (summary := os.getenv("GITHUB_STEP_SUMMARY")):
        with open(summary, "a", encoding="utf-8") as out:
            out.write(f"### {kind.upper()} · {receipt['status']}\n\nCheck started {receipt['checkedAt']}. ")
            if "latestSlotIST" in context:
                out.write(f"Latest scheduled slot {context['latestSlotIST']} "
                          f"({context['minutesSinceSlot']} min before check). ")
            out.write("Public archive unchanged. See the receipt for source details.\n\n")
    if receipt["status"] == "awaiting_release":
        print("::warning::No matching release yet. The last verified edition is still in use.")
    return 0 if receipt["status"] in {"not_due", "awaiting_release", "already_verified", "candidate_for_review"} else 1


def preserve_evidence(proposal, receipt, offline):
    """Bind the source check to just the new edition, including during review."""
    if proposal is None:
        return
    proof = {"mode": "offline_replay" if offline else "official",
             "documentSha256": receipt["documentSha256"], "checkedAt": receipt["checkedAt"]}
    proposal["releases"][-1] = {**proposal["releases"][-1], "provenance": proof}


def cpi_revisions(archive, release):
    """Compare this bulletin's final values with the preceding provisional edition."""
    revisions = []
    for row in release["observations"]:
        if row["status"] != "final":
            continue
        previous = [(old, saved) for old in archive["releases"] for saved in old["observations"]
                    if saved["period"] == row["period"] and saved["series"] == row["series"]]
        if len(previous) != 1 or previous[0][1]["status"] != "provisional":
            raise Unverified("An unambiguous earlier provisional reading is required.")
        old, saved = previous[0]
        if old["publisher"] != "MoSPI" or release_id(old["url"]) == release_id(release["url"]):
            raise Unverified("The previous reading needs a distinct official bulletin.")
        change = Decimal(str(row["value"])) - Decimal(str(saved["value"]))
        revisions.append({"series": row["series"], "period": row["period"], "previousId": old["id"],
                          "previous": saved["value"], "current": row["value"], "deltaPP": f"{change:.2f}"})
    return revisions


def fetch(url: str) -> bytes:
    if not is_official(url):
        raise Unverified("Only the official PIB listing and release pages may be fetched.")
    request = Request(url, headers={"User-Agent": "Indian Macro Terminal release check", "Accept": "text/html"})
    with build_opener(OfficialRedirect()).open(request, timeout=15) as response:
        if response.headers.get_content_type() != "text/html":
            raise Unverified("Expected an official HTML page, not a file or feed.")
        payload = response.read(MAX_BYTES + 1)
    if not payload or len(payload) > MAX_BYTES:
        raise Unverified("PIB returned an empty or unexpectedly large page.")
    return payload


def month_end(year: int, month: int) -> date:
    return date(year, month, calendar.monthrange(year, month)[1])


def adjacent_month(period: date, offset: int) -> date:
    index = period.year * 12 + period.month - 1 + offset
    year, month = divmod(index, 12)
    return month_end(year, month + 1)


def amount(text: str) -> Decimal:
    if not re.fullmatch(NUM, text):
        raise Unverified("An inflation cell is blank, nonnumeric or has changed format.")
    value = Decimal(text)
    if not -100 <= value <= 100:
        raise Unverified("Inflation exceeded the review range of -100% to 100%.")
    return value


def cells_by_row(table):
    for tr in table.find_all("tr"):
        if tr.find_parent("table") is table:
            cells = tr.find_all(["th", "td"], recursive=False)
            if cells:
                yield [(clean(cell.get_text(" ", strip=True)), cell) for cell in cells]


def national_table(doc, latest: date):
    # PIB can render identical desktop and mobile tables in the same document.
    tables = set()
    for table in doc.find_all("table"):
        rows = [[text for text, _ in row] for row in cells_by_row(table)]
        rows = [[x for x in row if x] for row in rows if any(row)]
        # A release with changed publisher markup is safer to review than to guess.
        areas = ["Rural", "Urban", "Combined"] * 2
        for i, row in enumerate(rows):
            if row != areas or i == 0 or len(rows) <= i + 2:
                continue
            headers = [PERIOD.fullmatch(h) for h in rows[i - 1]]
            if len(headers) != 2 or not all(headers):
                continue
            periods = [month_end(int(h[2]), MONTHS[h[1].lower()]) for h in headers]
            statuses = [h[3].lower() for h in headers]
            if periods != [adjacent_month(latest, -1), latest] or statuses != ["final", "provisional"]:
                continue
            headline, food = rows[i + 1], rows[i + 2]
            if headline[:2] != ["Inflation (%)", "CPI (General)"] or len(headline) != 8:
                continue
            if food[:1] != ["CFPI"] or len(food) != 7:
                continue
            # Validate every cell before choosing the two Combined columns.
            cpi_values = list(map(amount, headline[2:]))
            food_values = list(map(amount, food[1:]))
            tables.add((tuple(periods), tuple(statuses), tuple(cpi_values), tuple(food_values)))
    if len(tables) != 1:
        raise Unverified("Exactly one national CPI/CFPI inflation table with two dated Combined columns is required.")
    return tables.pop()


def headline_check(text: str, period: date, cpi: Decimal, food: Decimal):
    name = calendar.month_name[period.month]
    month = rf"{name}\s*,?\s*{period.year}\s+over\s+{name}\s*,?\s*{period.year - 1}"
    passages = []
    for measure, code, expected in [
        ("Consumer Price Index", "CPI", cpi),
        ("Consumer Food Price Index", "CFPI", food),
    ]:
        pattern = (
            rf"All India {measure}\s*\({code}\)\s*(?:with base year 2024\s*)?"
            rf"for the month of\s+{month}\s+is\s+({NUM})\s*%\s*\(Provisional\)"
        )
        matches = list(re.finditer(pattern, text, re.I))
        if {amount(m[1]) for m in matches} != {expected}:
            raise Unverified(f"The national {code} narrative does not independently match the Combined table.")
        # Literal context from the normalized publication, only for the reviewer.
        passages.append(" ".join(matches[0][0].split()[-10:]))
    return tuple(passages)


def when_posted(text: str) -> datetime:
    found = set()
    for d, month, y, h, m, ap in POSTED.findall(text):
        month_no = next((i for n, i in MONTHS.items() if n[:3] == month.lower()[:3]), None)
        if month_no is None or not 1 <= int(h) <= 12:
            raise Unverified("Invalid publication timestamp in the PIB page.")
        found.add(datetime(int(y), month_no, int(d), int(h) % 12 + (12 if ap.lower()=="pm" else 0), int(m), tzinfo=IST))
    if len(found) != 1:
        raise Unverified("Exactly one official publication time is required.")
    return found.pop()


def parse_release(payload: bytes, url: str, now: datetime) -> Candidate:
    url = canonical(url)
    doc = BeautifulSoup(payload, "html.parser")
    heading = doc.find("h1", id="Titleh2")
    title = TITLE.fullmatch(clean(heading.get_text(" ", strip=True))) if heading else None
    if not title:
        raise Unverified("This is not a recognized 2024-base MoSPI CPI bulletin.")
    latest = month_end(int(title[2]), MONTHS[title[1].lower()])
    text = clean(doc.get_text(" ", strip=True))
    if not re.search(r"Ministry of Statistics\s*(?:&|and)\s*Programme Implementation", text, re.I):
        raise Unverified("The PIB ministry label is missing.")
    posted = when_posted(text)
    if posted > now.astimezone(IST) or not latest < posted.date() <= latest + timedelta(days=75):
        raise Unverified("Publication must be after the observation period and already public.")
    periods, statuses, cpi, food = national_table(doc, latest)
    passages = headline_check(text, latest, cpi[5], food[5])
    release = {
        "id": f"cpi-{posted.date().isoformat()}",
        "publishedOn": posted.date().isoformat(),
        "publishedAt": posted.isoformat(),
        "publisher": "MoSPI",
        "url": url,
        "title": f"{latest:%B %Y} CPI release",
        "observations": [
            {"series": series, "period": period.isoformat(), "label": f"{period:%b %Y}",
             "value": float(values[2 + 3 * i]), "status": statuses[i]}
            for i, period in enumerate(periods)
            for series, values in [("cpi", cpi), ("food", food)]
        ],
    }
    next_dates = set(NEXT.findall(text))
    if next_dates:
        if len(next_dates) != 1:
            raise Unverified("The bulletin gives conflicting next-release dates.")
        month, year, day, release_month, release_year = next_dates.pop()
        expected = month_end(int(year), MONTHS[month.lower()])
        scheduled = date(int(release_year), MONTHS[release_month.lower()], int(day))
        if expected != adjacent_month(latest, 1) or not expected < scheduled <= expected + timedelta(days=75):
            raise Unverified("The next-release date does not match the next observation month.")
        release["next"] = {"date": scheduled.isoformat(), "label": f"{expected:%B} CPI release"}
    return Candidate(release, hashlib.sha256(payload).hexdigest(), passages)


def latest_verified(archive: dict):
    if not isinstance(archive, dict) or archive.get("schemaVersion") != 1 or not isinstance(archive.get("releases"), list):
        raise Unverified("The public economy archive has an unsupported schema.")
    entries = [
        (date.fromisoformat(row["period"]), release)
        for release in archive["releases"]
        for row in release.get("observations", [])
        if row.get("series") == "cpi" and row.get("status") == "provisional"
    ]
    if not entries:
        raise Unverified("No verified provisional CPI release to build from.")
    return max(entries, key=lambda item: (item[0], item[1]["publishedOn"]))


def discover(payload: bytes, expected: date):
    doc = BeautifulSoup(payload, "html.parser")
    links = [
        (clean(link.get_text(" ", strip=True)), urljoin(INDEX, link["href"]))
        for link in doc.find_all("a", href=True)
    ]
    if not any(is_official(url) and urlsplit(url).path.lower() in RELEASE_PATHS for _, url in links):
        raise Unverified("The official listing no longer has recognizable release links.")
    matches = set()
    for title, url in links:
        if not title.lower().startswith("press release of consumer price index"):
            continue
        ends_with_period = re.search(rf"\b{expected:%B}\s*,?\s*{expected.year}\b", title, re.I)
        if not ends_with_period:
            continue
        if not TITLE.fullmatch(title):
            raise Unverified("An expected CPI notice exists but its title or base year changed.")
        matches.add(canonical(url))
    if len(matches) > 1:
        raise Unverified("PIB listed multiple CPI bulletins for the requested period.")
    return next(iter(matches), None)


def stage(archive: dict, candidate: Candidate, checked_on: date):
    """Return a new archive or None for an exact replay; do not mutate the input."""
    r = candidate.release
    previous = next((old for old in archive["releases"] if old["id"] == r["id"]), None)
    if previous is not None:
        if (
            release_id(previous["url"]) != release_id(r["url"])
            or previous.get("publishedAt") != r["publishedAt"]
            or previous["observations"] != r["observations"]
            or previous.get("next", {}).get("date") != r.get("next", {}).get("date")
        ):
            raise Unverified("A saved release now conflicts with its official source. Review before changing history.")
        return None

    last_period, last_release = latest_verified(archive)
    expected_period = adjacent_month(last_period, 1).isoformat()
    if candidate.current_period != expected_period:
        raise Unverified(f"Expected {expected_period}; {candidate.current_period} would skip or backfill a CPI period.")
    if r["publishedOn"] <= last_release["publishedOn"]:
        raise Unverified("The candidate publication date is not newer than the last verified CPI.")
    cutoff = checked_on.isoformat()
    if not r["publishedOn"] <= cutoff or cutoff < archive["checkedOn"]:
        raise Unverified("The source check and release dates are inconsistent.")
    return {**archive, "checkedOn": cutoff, "releases": [*archive["releases"], r]}


def review(archive: dict, now: datetime, *, url=None, cached=None, scan_now=False, loader=fetch):
    """Return (receipt, proposed archive). Failures are receipts, never public edits."""
    today = now.astimezone(IST).date()
    receipt = {"checkedAt": now.astimezone(IST).isoformat(), "archiveUnchanged": True}
    try:
        latest, saved = latest_verified(archive)
        expected = adjacent_month(latest, 1)
        scheduled_raw = saved.get("next", {}).get("date")
        scheduled = date.fromisoformat(scheduled_raw) if scheduled_raw else None
        receipt.update(lastVerifiedRelease=saved["publishedOn"], expectedPeriod=expected.isoformat(), scheduledOn=scheduled_raw)
        if not url and not scheduled:
            raise Unverified("No verified next CPI date. Review the release calendar.")
        if not url and not scan_now and today < scheduled:
            return {**receipt, "status": "not_due"}, None
        if not url:
            receipt["listing"] = INDEX
            url = discover(load_official(loader, INDEX), expected)
            if not url:
                late = bool(scheduled and today >= scheduled + timedelta(days=3))
                return {**receipt, "status": "overdue" if late else "awaiting_release",
                        "reason": "The expected bulletin is not on the official listing."}, None

        receipt["source"] = canonical(url)
        candidate = parse_release(cached if cached is not None else load_official(loader, receipt["source"]), url, now)
        receipt.update(release=candidate.release, documentSha256=candidate.document_sha256,
                       passages=candidate.passages, evidence="PIB national table and bulletin text agree")
        if not candidate.release.get("next"):
            raise Unverified("No next CPI date found in the bulletin.")
        proposal = stage(archive, candidate, today)
        if "listing" in receipt and proposal is None:
            raise Unverified("The expected CPI listing returned an earlier bulletin.")
        if proposal:
            receipt["revisions"] = cpi_revisions(archive, candidate.release)
            preserve_evidence(proposal, receipt, cached is not None)
        return {**receipt, "status": "candidate_for_review" if proposal else "already_verified"}, proposal
    except (ValueError, OSError, KeyError, TypeError) as exc:
        return {**receipt, "status": "review_required", "reason": str(exc)}, None


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, default=ARCHIVE)
    parser.add_argument("--output", type=Path, default=Path("outputs"))
    parser.add_argument("--release-url", help="Recheck a known official PIB URL instead of discovering the next one.")
    parser.add_argument("--html", type=Path, help="Replay a local copy of a known bulletin; requires --release-url.")
    parser.add_argument("--scan-now", action="store_true", help="Check the official listing even before the expected date.")
    args = parser.parse_args(argv)
    if args.html and not args.release_url:
        parser.error("--html requires the original official --release-url")
    args.output.mkdir(parents=True, exist_ok=True)
    receipt_path = args.output / "cpi-refresh-receipt.json"
    if receipt_path.resolve() == args.archive.resolve():
        parser.error("The receipt must be separate from the public archive")
    now = datetime.now(IST)
    try:
        archive = json.loads(args.archive.read_text(encoding="utf-8-sig"))
        cached = args.html.read_bytes() if args.html else None
        receipt, proposal = review(archive, now, url=args.release_url, cached=cached, scan_now=args.scan_now)
    except (ValueError, OSError) as exc:
        receipt, proposal = {"status": "review_required", "checkedAt": now.isoformat(), "archiveUnchanged": True, "reason": str(exc)}, None
    if args.html:
        receipt["mode"] = "offline_replay"
    if proposal is not None:
        name = f"cpi-candidate-{receipt['release']['publishedOn']}.json"
        target = args.output / name
        if target.resolve() == args.archive.resolve():
            parser.error("The candidate must be separate from the public archive")
        target.write_text(json.dumps(proposal, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        receipt["candidate"] = name
    return write_receipt(receipt_path, receipt, now, "cpi")


if __name__ == "__main__":
    raise SystemExit(main())
