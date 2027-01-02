"""Prepare official RBI repo and quarterly GDP updates for review, not publication."""
from __future__ import annotations

import argparse
from datetime import date, datetime, timedelta
from decimal import Decimal
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import parse_qs, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from bs4 import BeautifulSoup

from .cpi_refresh import (
    ARCHIVE, INDEX as GDP_INDEX, IST, MAX_BYTES, MONTHS, MONTH_NAMES,
    RELEASE_PATHS, Unverified, adjacent_month, canonical as pib_url, clean,
    fetch as pib_fetch, is_official as pib_page, load_official, month_end, preserve_evidence, when_posted, write_receipt,
)

RBI_INDEX = "https://rbi.org.in/functions/monetary-policy/monetary-policy-statements"
RBI_CLASSIC_INDEX = "/scripts/annualpolicy.aspx"
RBI_CURRENT_INDEX = urlsplit(RBI_INDEX).path
RBI_CURRENT_RELEASE = re.compile(r"/press-releases/monetary-policy-statement-[a-z0-9-]+-resolution-monetary-policy-committee-[a-z0-9-]+-(\d{4,8})$")
RBI_PATHS = {"/scripts/bs_pressreleasedisplay.aspx", "/scripts/fs_pressrelease.aspx"}
QUARTER = {"first": 1, "second": 2, "third": 3, "fourth": 4}
QUARTER_LABEL = {1: "Apr-Jun", 2: "Jul-Sep", 3: "Oct-Dec", 4: "Jan-Mar"}
GDP_TITLE = re.compile(
    r"quarterly estimates of gross domestic product for the (first|second|third|fourth) quarter"
    r"\s*\(([^)]+)\)\s*of\s*(20\d{2})\s*[-–]\s*(\d{2})\s*[.]*$", re.I
)
DATE_SPAN = rf"({MONTH_NAMES})\s+(\d{{1,2}})\s*(?:to|[-–])\s*(\d{{1,2}}),?\s+(20\d{{2}})"
MPC_TITLE = re.compile(rf"resolution of the monetary policy committee\s*(?:\(MPC\)\s*)?{DATE_SPAN}", re.I)
MPC_NEXT = re.compile(rf"the next meeting of the mpc is scheduled for\s+{DATE_SPAN}", re.I)
RATE = r"(\d{1,2}(?:\.\d{1,2})?)"
RATE_MOVE = re.compile(
    rf"\b(increase|reduce)\s+the policy repo rate under the liquidity adjustment facility\s*\(laf\)"
    rf"\s+by\s+(\d{{1,3}})\s*(?:bps|basis points)\s+to\s+{RATE}\s*(?:per cent|percent|%)", re.I
)
RATE_HOLD = re.compile(
    rf"\bkeep the policy repo rate under the liquidity adjustment facility\s*\(laf\)\s+unchanged at\s+"
    rf"{RATE}\s*(?:per cent|percent|%)", re.I
)


def is_rbi(url: str) -> bool:
    try:
        p = urlsplit(url)
        return (p.scheme == "https" and p.hostname in {"rbi.org.in", "www.rbi.org.in"}
                and not (p.username or p.password or p.port)
                and (p.path.lower() in (RBI_PATHS | {RBI_CLASSIC_INDEX, RBI_CURRENT_INDEX})
                     or RBI_CURRENT_RELEASE.fullmatch(p.path) is not None))
    except ValueError:
        return False


def rbi_release_id(url: str) -> str:
    if not is_rbi(url):
        raise Unverified("An official RBI monetary policy resolution URL is required.")
    parts = urlsplit(url)
    current = RBI_CURRENT_RELEASE.fullmatch(parts.path)
    if current:
        if parts.query or parts.fragment:
            raise Unverified("Unexpected query or fragment in the RBI resolution URL.")
        return current[1]
    if parts.path.lower() not in RBI_PATHS:
        raise Unverified("An official RBI monetary policy resolution URL is required.")
    ids = [v for k, vs in parse_qs(parts.query).items() if k.lower() == "prid" for v in vs]
    if len(ids) != 1 or not re.fullmatch(r"\d{4,8}", ids[0]):
        raise Unverified("An RBI release must have exactly one valid press release ID.")
    return ids[0]


def rbi_url(url: str) -> str:
    identity = rbi_release_id(url)
    parts = urlsplit(url)
    if RBI_CURRENT_RELEASE.fullmatch(parts.path):
        return "https://rbi.org.in" + parts.path
    return f"https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid={identity}"


def rbi_page_date(element) -> date:
    if element is None or not element.has_attr("datetime"):
        raise Unverified("The dated RBI publication field is missing or ambiguous.")
    try:
        when = datetime.fromisoformat(element["datetime"])
        if when.utcoffset() != timedelta(hours=5, minutes=30):
            raise ValueError("Unexpected publication timezone")
        displayed = datetime.strptime(clean(element.get_text(" ", strip=True)), "%B %d, %Y").date()
    except (ValueError, TypeError) as exc:
        raise Unverified("Invalid RBI publication date.") from exc
    if when.date() != displayed:
        raise Unverified("RBI date text and timestamp conflict.")
    return displayed


class RbiRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not is_rbi(newurl):
            raise Unverified("RBI redirected outside the allowed official pages.")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def rbi_fetch(url: str) -> bytes:
    if not is_rbi(url):
        raise Unverified("Only official RBI resolution and policy listing pages may be fetched.")
    req = Request(url, headers={"User-Agent": "Indian Macro Terminal release check", "Accept": "text/html"})
    with build_opener(RbiRedirect()).open(req, timeout=15) as response:
        if response.headers.get_content_type() != "text/html":
            raise Unverified("Expected an HTML resolution, not another file type.")
        data = response.read(MAX_BYTES + 1)
    if not data or len(data) > MAX_BYTES:
        raise Unverified("RBI returned an empty or unexpectedly large page.")
    return data


def span(groups) -> tuple[date, date]:
    month, start, end, year = groups
    a, b = date(int(year), MONTHS[month.lower()], int(start)), date(int(year), MONTHS[month.lower()], int(end))
    if not a <= b <= a + timedelta(days=5):
        raise Unverified("Unexpected length of the published RBI meeting.")
    return a, b


def only(items, reason):
    distinct = set(items)
    if len(distinct) != 1:
        raise Unverified(reason)
    return distinct.pop()


def rbi_document(data):
    doc = BeautifulSoup(data, "html.parser")
    if doc.title and clean(doc.title.get_text()).casefold() == "request rejected":
        raise Unverified("RBI access rejected. Retain the approved release and review access.")
    return doc


def repo_decision(data: bytes, url: str, today: date, *, passages=None) -> tuple[dict, dict]:
    url = rbi_url(url)
    doc = rbi_document(data)
    if RBI_CURRENT_RELEASE.fullmatch(urlsplit(url).path):
        headers = [clean(t.get_text(" ", strip=True)) for t in doc.select("h1#doc-hero-title")]
        meeting = only((span(m.groups()) for h in headers for m in MPC_TITLE.finditer(h)),
                       "No unambiguous Monetary Policy Committee resolution heading.")
        date_nodes = [doc.select(selector) for selector in (".doc-hero__dateline time", ".release__date time")]
        if any(len(nodes) != 1 for nodes in date_nodes):
            raise Unverified("The dated RBI publication field is missing or ambiguous.")
        dates = [rbi_page_date(nodes[0]) for nodes in date_nodes]
        if only(dates, "Conflicting RBI publication dates.") != meeting[1]:
            raise Unverified("The RBI publication date conflicts with the decision date.")
        content = doc.select(".release__prose")
        if len(content) != 1:
            raise Unverified("The official RBI resolution body is missing or ambiguous.")
        body = clean(content[0].get_text(" ", strip=True))
    else:
        # Classic official pages remain available for explicit historical replay.
        headers = [clean(t.get_text(" ", strip=True)) for t in doc.select("td.tableheader")]
        meeting = only((span(m.groups()) for h in headers for m in MPC_TITLE.finditer(h)),
                       "No unambiguous Monetary Policy Committee resolution heading.")
        posted_parts = (
            (month.lower(), int(day), int(year))
            for header in headers
            for month, day, year in re.findall(r"^Date\s*:\s*([a-z]{3})\s+(\d{1,2}),\s+(20\d{2})$", header, re.I)
        )
        month, day, year = only(posted_parts, "The dated RBI publication field is missing or ambiguous.")
        month_no = only((value for key, value in MONTHS.items() if key[:3] == month), "Unknown RBI publication month.")
        if date(year, month_no, day) != meeting[1]:
            raise Unverified("The RBI publication date conflicts with the decision date.")
        body = clean(doc.get_text(" ", strip=True))
    if meeting[1] > today:
        raise Unverified("RBI decision date is in the future.")
    if "monetary policy decisions" not in body.lower():
        raise Unverified("The official Monetary Policy Decisions section is missing.")
    moves = [(int(bp) * (1 if action.lower() == "increase" else -1), Decimal(value))
             for action, bp, value in RATE_MOVE.findall(body)]
    moves += [(0, Decimal(value)) for value in RATE_HOLD.findall(body)]
    change, value = only(moves, "Missing or conflicting RBI policy repo rate decisions.")
    if abs(change) > 500 or not 0 < value <= 30:
        raise Unverified("Unusually large policy rate or move; review before publishing.")
    if passages is not None:
        match = RATE_MOVE.search(body) or RATE_HOLD.search(body)
        passages.append(match[0])
    day = meeting[1].isoformat()
    release = {"id": f"repo-{day}", "publishedOn": day, "publisher": "RBI", "url": url,
               "title": f"{meeting[1]:%B %Y} MPC decision", "observations": [
                   {"series": "repo", "period": day, "label": f"{meeting[1].day} {meeting[1]:%b %Y}",
                    "value": float(value), "status": "decision"}
               ]}
    following = {span(m.groups())[0] for m in MPC_NEXT.finditer(body)}
    if following:
        start = only(following, "Conflicting next RBI meeting dates.")
        if not meeting[1] < start <= meeting[1] + timedelta(days=150):
            raise Unverified("Unexpected official date for the next RBI meeting.")
        release["next"] = {"date": start.isoformat(), "label": f"{start:%B} MPC meeting"}
    return release, {"basisPoints": change, "decisionDate": day, "meetingStart": meeting[0].isoformat()}


def quarter_period(start_year: int, quarter: int) -> date:
    return month_end(start_year + (quarter == 4), {1: 6, 2: 9, 3: 12, 4: 3}[quarter])


def quarterly_gdp(data: bytes, url: str, now: datetime) -> tuple[dict, dict]:
    url = pib_url(url)
    doc = BeautifulSoup(data, "html.parser")
    heading = doc.find("h1", id="Titleh2")
    match = GDP_TITLE.fullmatch(clean(heading.get_text(" ", strip=True))) if heading else None
    if not match:
        raise Unverified("Unsupported GDP bulletin title; select the official quarterly release.")
    name, months, start_year, suffix = match.groups()
    year, quarter = int(start_year), QUARTER[name.lower()]
    periods = {1: "april-june", 2: "july-september", 3: "october-december", 4: "january-march"}
    named_period = re.sub(r"\s*[-–]\s*", "-", months.strip().lower())
    if int(suffix) != (year + 1) % 100 or named_period != periods[quarter]:
        raise Unverified("Inconsistent fiscal year in GDP title.")
    fiscal = rf"{year}\s*[-–]\s*{suffix}"
    prior_fiscal = rf"{year-1}\s*[-–]\s*{year%100:02}"
    latest = quarter_period(year, quarter)
    body = clean(doc.get_text(" ", strip=True))
    if not re.search(r"Ministry of Statistics\s*(?:&|and)\s*Programme Implementation", body, re.I) or not re.search(
        r"at Constant\s*\(\s*2022\s*[-–]\s*23\s*\)\s*and Current prices", body, re.I
    ):
        raise Unverified("2022-23 constant-price MoSPI series not verified. Do not splice changing bases.")
    posted = when_posted(body)
    if not latest < posted.date() <= latest + timedelta(days=120) or posted > now.astimezone(IST):
        raise Unverified("GDP is not public yet or its reporting dates are inconsistent.")
    level = r"(?:₹\s*|Rs\.?\s*)?([\d,.]+)\s+lakh\s+crore"
    ptn = (
        rf"\bReal GDP or GDP at Constant Prices in Q{quarter} of FY {fiscal}\s+is estimated at\s+{level}"
        rf",?\s+against\s+{level}\s+in Q{quarter} of FY {prior_fiscal},?\s+showing a growth rate of\s+(-?\d{{1,3}}(?:\.\d)?)\s*%"
    )
    values = [tuple(Decimal(x.replace(",", "")) for x in m) for m in re.findall(ptn, body, re.I)]
    current, prior, growth = only(values, "The quarterly real GDP figure and year-ago level could not be verified.")
    if not 0 < prior or not 0 < current:
        raise Unverified("GDP levels must be positive.")
    # Lakh-crore levels are shown rounded to 0.01; test the entire rounding interval.
    half_level = Decimal("0.005")
    half_rate = Decimal("0.05")
    if prior <= half_level:
        raise Unverified("Year-ago GDP level is too small to verify the ratio.")
    lower = ((current - half_level) / (prior + half_level) - 1) * 100
    upper = ((current + half_level) / (prior - half_level) - 1) * 100
    if lower > growth + half_rate or upper < growth - half_rate:
        raise Unverified("The stated real GDP growth does not match the constant-price levels.")
    published = posted.date().isoformat()
    release = {"id": f"gdp-{published}", "publishedOn": published, "publishedAt": posted.isoformat(),
               "publisher": "MoSPI", "url": url, "title": f"Q{quarter} FY {year}-{suffix} GDP estimates", "observations": [
                   {"series": "gdp", "period": latest.isoformat(), "label": f"{QUARTER_LABEL[quarter]} {latest.year}",
                    "value": float(growth), "status": "estimate"}
               ]}
    next_q = quarter % 4 + 1
    pattern = (
        rf"next release of quarterly GDP estimates for the \w+ quarter\s*\([^)]*\)\s+of\s+FY\s+20\d{{2}}[-–]\d{{2}}"
        rf"\s*\(Q{next_q},[^)]*\)\s+is scheduled on\s+(\d{{1,2}})\s*(?:st|nd|rd|th)?\s+"
        rf"({MONTH_NAMES})\s*,?\s*(20\d{{2}})\b"
    )
    dates = {date(int(y), MONTHS[m.lower()], int(d)) for d, m, y in re.findall(pattern, body, re.I)}
    if dates:
        next_day = only(dates, "Conflicting next-quarter GDP release dates.")
        cutoff = adjacent_month(latest, 3)
        if not cutoff < next_day <= cutoff + timedelta(days=120):
            raise Unverified("Next GDP release does not follow the end of the next reporting quarter.")
        release["next"] = {"date": next_day.isoformat(), "label": f"Q{next_q} GDP release"}
    return release, {"currentLakhCrore": str(current), "previousYearLakhCrore": str(prior), "base": "2022-23"}


def find_rbi(data: bytes, after: date, today: date):
    doc = rbi_document(data)
    documents = set()
    cards = doc.select("li.results__row")
    if cards:
        for card in cards:
            for anchor in card.select("a.card__link[href]"):
                title = clean(anchor.get_text(" ", strip=True)).replace("( MPC )", "(MPC)")
                match = MPC_TITLE.search(title)
                if not match:
                    continue
                meeting = span(match.groups())
                if rbi_page_date(card.select_one("time.card__date")) != meeting[1]:
                    raise Unverified("RBI index date conflicts with the decision date.")
                documents.add((meeting[1], rbi_url(urljoin(RBI_INDEX, anchor["href"]))))
    else:
        for node in doc.find_all(string=MPC_TITLE):
            meeting = span(MPC_TITLE.search(clean(str(node))).groups())
            row = node.find_parent("tr")
            if row is None:
                raise Unverified("Unknown RBI policy index layout.")
            links = {rbi_url(urljoin(RBI_INDEX, a["href"])) for a in row.find_all("a", href=True)
                     if clean(a.get_text(" ", strip=True)).lower() == "full document"}
            if len(links) != 1:
                raise Unverified("RBI index did not identify one official resolution per meeting.")
            documents.add((meeting[1], links.pop()))
    if not documents:
        raise Unverified("No recognizable RBI resolution entries on the official index.")
    eligible = [(day, url) for day, url in sorted(documents) if after < day <= today]
    if not eligible:
        return None
    return only((url for day, url in eligible if day == eligible[0][0]), "RBI has conflicting resolutions for one date.")


def find_gdp(data: bytes, expected: date):
    doc = BeautifulSoup(data, "html.parser")
    links = [(clean(a.get_text(" ", strip=True)), urljoin(GDP_INDEX, a["href"])) for a in doc.find_all("a", href=True)]
    if not any(pib_page(url) and urlsplit(url).path.lower() in RELEASE_PATHS for _, url in links):
        raise Unverified("No recognizable PIB release links in the official listing.")
    found = set()
    for title, url in links:
        m = GDP_TITLE.fullmatch(title)
        if m and quarter_period(int(m[3]), QUARTER[m[1].lower()]) == expected:
            found.add(pib_url(url))
    return only(found, "PIB has conflicting quarterly GDP bulletins.") if found else None


def ledger_rows(archive: dict, series: str):
    if not isinstance(archive, dict) or archive.get("schemaVersion") != 1 or not isinstance(archive.get("releases"), list):
        raise Unverified("The economy archive schema is unsupported.")
    result = [(date.fromisoformat(o["period"]), r, o)
              for r in archive["releases"] for o in r["observations"] if o["series"] == series]
    if not result:
        raise Unverified("No verified baseline for this series in the economy archive.")
    return sorted(result, key=lambda x: (x[0], x[1]["publishedOn"]))


def propose(archive, release, evidence, today):
    current = release["observations"][0]
    series = current["series"]
    when = date.fromisoformat(current["period"])
    history = ledger_rows(archive, series)
    if series == "repo":
        for _, saved, _ in history:
            # Older releases may cite a liquidity notification without a resolution ID.
            if (urlsplit(saved["url"]).path.lower() in RBI_PATHS
                    or RBI_CURRENT_RELEASE.fullmatch(urlsplit(saved["url"]).path)):
                same_source = rbi_release_id(saved["url"]) == rbi_release_id(release["url"])
                if same_source != (saved["id"] == release["id"]):
                    raise Unverified("RBI resolution ID conflicts with the saved decision date.")
    same = [r for _, r, _ in history if r["id"] == release["id"]]
    if same:
        old = same[0]
        fields = ("series", "period", "value", "status")
        saved_actuals = [tuple(row[k] for k in fields) for row in old["observations"]]
        found_actuals = [tuple(row[k] for k in fields) for row in release["observations"]]
        same_number = (len(same) == 1 and saved_actuals == found_actuals and old["publisher"] == release["publisher"]
                       and old.get("next", {}).get("date") == release.get("next", {}).get("date")
                       and old["publishedOn"] == release["publishedOn"] and old.get("publishedAt") == release.get("publishedAt"))
        # Older saved repo rows may cite the official liquidity notification;
        # the MPC resolution independently corroborates the same reading.
        if not same_number or (series == "gdp" and pib_url(old["url"]) != release["url"]):
            raise Unverified("An existing release conflicts; no historical value was overwritten.")
        return None
    latest_day, latest, previous = history[-1]
    if release["publishedOn"] <= latest["publishedOn"] or when <= latest_day:
        raise Unverified("An older or same-period reading needs explicit archive review.")
    if series == "gdp" and when != adjacent_month(latest_day, 3):
        raise Unverified("This GDP release would skip a quarter.")
    if series == "repo":
        calculated = (Decimal(str(current["value"])) - Decimal(str(previous["value"]))) * 100
        if calculated != Decimal(evidence["basisPoints"]):
            raise Unverified("RBI's stated rate move does not reconcile to the prior verified rate.")
    if not release["publishedOn"] <= today.isoformat() or archive["checkedOn"] > today.isoformat():
        raise Unverified("A publication date or source-check date is in the future.")
    return {**archive, "checkedOn": today.isoformat(), "releases": [*archive["releases"], release]}


def review(archive, kind, now, *, url=None, cached=None, scan_now=False, loader=None):
    if kind not in {"gdp", "rbi"}:
        raise ValueError("Choose gdp or rbi")
    receipt = {"kind": kind, "checkedAt": now.astimezone(IST).isoformat(), "archiveUnchanged": True}
    today = now.astimezone(IST).date()
    try:
        is_rbi_kind = kind == "rbi"
        latest, release, _ = ledger_rows(archive, "repo" if is_rbi_kind else "gdp")[-1]
        next_check = release.get("next", {}).get("date")
        due = date.fromisoformat(next_check) if next_check else None
        expected = adjacent_month(latest, 3) if not is_rbi_kind else None
        receipt.update(lastVerifiedPeriod=latest.isoformat(), scheduledOn=next_check)
        if expected:
            receipt["expectedPeriod"] = expected.isoformat()
        if not loader:
            loader = rbi_fetch if is_rbi_kind else pib_fetch
        if not url:
            if not due:
                raise Unverified("No verified next date. Review the official release calendar.")
            if not scan_now and not is_rbi_kind and today < due:
                return {**receipt, "status": "not_due"}, None
            index = RBI_INDEX if is_rbi_kind else GDP_INDEX
            receipt["listing"] = index
            page = load_official(loader, index)
            url = find_rbi(page, latest, today) if is_rbi_kind else find_gdp(page, expected)
            if not url:
                if due and today >= due + timedelta(days=5):
                    status = "overdue"
                else:
                    status = "awaiting_release" if not due or today >= due else "not_due"
                return {**receipt, "status": status, "reason": "No new matching release in the official index."}, None
        receipt["source"] = rbi_url(url) if is_rbi_kind else pib_url(url)
        payload = cached if cached is not None else load_official(loader, receipt["source"])
        if is_rbi_kind:
            passages = []
            draft, evidence = repo_decision(payload, url, today, passages=passages)
            receipt["passages"] = passages
        else:
            draft, evidence = quarterly_gdp(payload, url, now)
        receipt.update(release=draft, evidence=evidence, documentSha256=hashlib.sha256(payload).hexdigest())
        if not draft.get("next"):
            raise Unverified("The publication has no verified next date.")
        proposed = propose(archive, draft, evidence, today)
        if "listing" in receipt and proposed is None:
            raise Unverified("The expected listing returned a previously saved edition.")
        preserve_evidence(proposed, receipt, cached is not None)
        return {**receipt, "status": "candidate_for_review" if proposed is not None else "already_verified"}, proposed
    except (ValueError, OSError, KeyError, TypeError) as exc:
        return {**receipt, "status": "review_required", "reason": str(exc)}, None


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kind", choices=["rbi", "gdp"])
    parser.add_argument("--archive", type=Path, default=ARCHIVE)
    parser.add_argument("--output", type=Path, default=Path("outputs"))
    parser.add_argument("--release-url")
    parser.add_argument("--html", type=Path)
    parser.add_argument("--scan-now", action="store_true")
    args = parser.parse_args(argv)
    if args.html and not args.release_url:
        parser.error("--html requires the original official --release-url")
    out = args.output
    out.mkdir(parents=True, exist_ok=True)
    receipt_path = out / f"{args.kind}-refresh-receipt.json"
    if receipt_path.resolve() == args.archive.resolve():
        parser.error("The receipt must be separate from the public archive.")
    now = datetime.now(IST)
    try:
        archive = json.loads(args.archive.read_text(encoding="utf-8-sig"))
        given_html = args.html.read_bytes() if args.html else None
        receipt, candidate = review(archive, args.kind, now, url=args.release_url, cached=given_html, scan_now=args.scan_now)
    except (ValueError, OSError) as exc:
        receipt, candidate = {"kind": args.kind, "checkedAt": now.isoformat(), "status": "review_required",
                              "archiveUnchanged": True, "reason": str(exc)}, None
    if args.html:
        receipt["mode"] = "offline_replay"
    if candidate is not None:
        name = f"{args.kind}-candidate-{receipt['release']['publishedOn']}.json"
        path = out / name
        if path.resolve() == args.archive.resolve():
            parser.error("The candidate must be separate from the public archive.")
        path.write_text(json.dumps(candidate, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        receipt["candidate"] = name
    return write_receipt(receipt_path, receipt, now, args.kind)


if __name__ == "__main__":
    raise SystemExit(main())
