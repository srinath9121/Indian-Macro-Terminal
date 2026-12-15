"""Record the rolling history of public page health checks, not market quotes."""
import argparse
import json
import sqlite3
from collections.abc import Mapping
from contextlib import closing
from datetime import UTC, datetime, timedelta
from pathlib import Path

PAGES = {"home", "markets", "economy", "global_risk", "commodities"}
RETENTION = timedelta(days=30)
FIELDS = ("status", "expected_on", "observed_on", "last_successful_fetch_at",
          "source", "access", "source_checked_on", "saved_at")
SCHEMA = """
CREATE TABLE IF NOT EXISTS health_checks (
  run_id TEXT PRIMARY KEY,
  captured_at TEXT NOT NULL,
  server_checked_at TEXT,
  http_status INTEGER,
  result TEXT NOT NULL,
  detail TEXT
);
CREATE INDEX IF NOT EXISTS health_checks_captured_at ON health_checks(captured_at);
CREATE TABLE IF NOT EXISTS dataset_health (
  run_id TEXT NOT NULL REFERENCES health_checks(run_id) ON DELETE CASCADE,
  page TEXT NOT NULL,
  dataset TEXT NOT NULL,
  status TEXT NOT NULL,
  expected_on TEXT,
  observed_on TEXT,
  last_successful_fetch_at TEXT,
  source TEXT,
  access TEXT,
  source_checked_on TEXT,
  saved_at TEXT,
  PRIMARY KEY (run_id, page, dataset)
);
"""


def _text(value):
    return value if isinstance(value, str) else None


def _utc(value):
    if value.utcoffset() is None:
        raise ValueError("capture time must include a timezone")
    return value.astimezone(UTC).isoformat(timespec="seconds")


def _datasets(section, prefix=""):
    for name, value in section.items():
        if not isinstance(value, Mapping):
            continue
        path = f"{prefix}.{name}" if prefix else name
        if isinstance(value.get("status"), str):
            yield path, value
        else:
            yield from _datasets(value, path)


def _inspect(payload, http_status, curl_exit):
    if curl_exit or http_status != 200:
        return "request_failed", f"HTTP {http_status or 'unavailable'}; curl exit {curl_exit}", None, {}
    if not isinstance(payload, dict) or payload.get("schema_version") != 1:
        return "invalid_response", "Missing or unsupported health schema.", None, {}
    checked_at = _text(payload.get("checked_at"))
    try:
        if not checked_at or datetime.fromisoformat(checked_at).utcoffset() is None:
            raise ValueError
    except (TypeError, ValueError):
        return "invalid_response", "Server check timestamp is missing or invalid.", None, {}
    pages = payload.get("pages")
    if not isinstance(pages, dict) or set(pages) != PAGES or not all(isinstance(v, dict) for v in pages.values()):
        return "invalid_response", "The response does not contain five page records.", checked_at, {}
    inventory = {page: dict(_datasets(readings)) for page, readings in pages.items()}
    if not all(inventory.values()) or "nifty_close" not in inventory["markets"] or "cpi" not in inventory["economy"]:
        return "invalid_response", "Expected dataset health records are missing.", checked_at, {}
    nifty = inventory["markets"]["nifty_close"]["status"]
    cpi = inventory["economy"]["cpi"]["status"]
    if nifty != "session_matches":
        return "market_check_failed", f"Nifty: {nifty}; CPI: {cpi}.", checked_at, inventory
    if cpi in {"unavailable", "release_due"}:
        return "cpi_needs_review", f"Nifty: {nifty}; CPI: {cpi}.", checked_at, inventory
    return "recorded", f"Nifty: {nifty}; CPI: {cpi}.", checked_at, inventory


def record_check(db_path, *, run_id, captured_at, http_status, curl_exit=0, payload=None):
    """Store one actual audit attempt and delete observations more than 30 days old."""
    captured = _utc(captured_at)
    cutoff = _utc(captured_at - RETENTION)
    result, detail, server_at, inventory = _inspect(payload, http_status, curl_exit)
    db_path = Path(db_path)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(db_path)) as db, db:
        db.execute("PRAGMA foreign_keys = ON")
        db.executescript(SCHEMA)
        db.execute("DELETE FROM health_checks WHERE captured_at < ?", (cutoff,))
        # A retry of the same attempt must not add another row or refresh its time.
        count = db.execute("""
            INSERT INTO health_checks(run_id, captured_at, server_checked_at, http_status, result, detail)
            VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(run_id) DO NOTHING
        """, (run_id, captured, server_at, http_status, result, detail)).rowcount
        if count:
            entries = [(run_id, page, dataset, *(_text(value.get(key)) for key in FIELDS))
                       for page, readings in inventory.items() for dataset, value in readings.items()]
            db.executemany("""
                INSERT INTO dataset_health(run_id, page, dataset, status, expected_on, observed_on,
                                           last_successful_fetch_at, source, access, source_checked_on, saved_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, entries)
        receipt = db.execute("SELECT result, detail FROM health_checks WHERE run_id = ?", (run_id,)).fetchone()
        total = db.execute("SELECT count(*) FROM health_checks").fetchone()[0]
    return {"result": receipt[0], "detail": receipt[1], "retained_checks": total}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", required=True, type=Path)
    parser.add_argument("--run-id", required=True)
    parser.add_argument("--response", required=True, type=Path)
    parser.add_argument("--http-status", type=int, default=0)
    parser.add_argument("--curl-exit", type=int, default=0)
    parser.add_argument("--summary", type=Path)
    args = parser.parse_args()
    try:
        payload = json.loads(args.response.read_text(encoding="utf-8"))
    except (OSError, UnicodeError, ValueError):
        payload = None
    receipt = record_check(args.db, run_id=args.run_id, captured_at=datetime.now(UTC),
                           http_status=args.http_status or None, curl_exit=args.curl_exit, payload=payload)
    print(json.dumps(receipt, indent=2))
    if args.summary:
        with args.summary.open("a", encoding="utf-8") as summary:
            summary.write("## Rolling 30-day health history\n\n")
            summary.write(f"Latest check: **{receipt['result']}**. {receipt['detail']}\n\n")
            summary.write(f"Stored audit attempts: **{receipt['retained_checks']}**.\n")
    if receipt["result"] == "cpi_needs_review":
        print("::warning::CPI archive needs review.")
    return 0 if receipt["result"] in {"recorded", "cpi_needs_review"} else 3


if __name__ == "__main__":
    raise SystemExit(main())
