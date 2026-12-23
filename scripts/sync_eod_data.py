"""
scripts/sync_eod_data.py
Scheduled EOD Market Data Synchronizer for India Macro Terminal.
Fetches end-of-day market data, sector returns, indices, and macro proxies via yfinance / public APIs,
and serializes snapshots to frontend/public/data/*.json.
Runs via GitHub Actions post-market (4:15 PM & 7:45 PM IST Mon-Fri).
"""

import argparse
import os
import time
import csv
import math
from decimal import Decimal, InvalidOperation

import json
import datetime
import logging
from typing import Dict, Any

from scripts.run_ledger import IST, MARKET_CLOSE, expected_session, official_close_sources

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("eod_sync")

try:
    import yfinance as yf
except ImportError:
    logger.warning("yfinance not installed. Proceeding with standard library HTTP requests.")
    yf = None

try:
    import requests
except ImportError:
    requests = None

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRONTEND_DATA_DIR = os.path.join(ROOT_DIR, "frontend", "public", "data")

os.makedirs(FRONTEND_DATA_DIR, exist_ok=True)

NOW = datetime.datetime.now(datetime.timezone.utc)
NOW_ISO = NOW.isoformat()
# The regular session close alone does not make the official close report ready.
# The dated NSE report is still required after this conservative buffer.
CLOSE_FETCH_NOT_BEFORE = datetime.time(16, 0)
CLOSE_READ_TIMEOUTS = (20, 35, 50)

SECTOR_MAP = {
    "^CNXIT": "NIFTY IT",
    "^CNXAUTO": "NIFTY AUTO",
    "^CNXFMCG": "NIFTY FMCG",
    "^CNXMETAL": "NIFTY METAL",
    "^CNXPHARMA": "NIFTY PHARMA",
    "^CNXREALTY": "NIFTY REALTY",
    "^CNXENERGY": "NIFTY ENERGY",
}

MOVERS_TICKERS = [
    "RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "ICICIBANK.NS", "INFY.NS",
    "ITC.NS", "LT.NS", "SBIN.NS", "BHARTIARTL.NS", "TATAMOTORS.NS",
    "SUNPHARMA.NS", "ADANIENT.NS", "ADANIPORTS.NS", "TITAN.NS", "WIPRO.NS"
]


NSE_BENCHMARKS = {"NIFTY 50": "^NSEI", "NIFTY BANK": "^NSEBANK", "INDIA VIX": "^INDIAVIX"}


def parse_official_closes(report, session):
    rows = {}
    reader = csv.DictReader(report.lstrip("\ufeff").splitlines())
    for raw in reader:
        row = {key.strip(): value for key, value in raw.items() if key is not None}
        name = row.get("Index Name", "").strip().upper()
        if name not in NSE_BENCHMARKS:
            continue
        try:
            observed = datetime.datetime.strptime(row["Index Date"].strip(), "%d-%m-%Y").date()
            value, change, pct = (
                Decimal(row[field].strip())
                for field in ("Closing Index Value", "Points Change", "Change(%)")
            )
        except (KeyError, AttributeError, ValueError, InvalidOperation) as exc:
            raise ValueError(f"Malformed NSE close row for {name}") from exc
        if (observed != session or name in rows
                or not all(math.isfinite(number) for number in (value, change, pct))
                or value <= 0):
            raise ValueError(f"Invalid NSE close row for {name} in {session}")
        rows[name] = {
            "name": name, "symbol": NSE_BENCHMARKS[name], "session": session.isoformat(),
            "value": float(value), "change": float(change), "pChange": float(pct),
        }
    if rows.keys() != NSE_BENCHMARKS.keys():
        raise ValueError("Missing benchmark in NSE closing report")
    return list(rows.values())


def official_close_session(now, trigger_event):
    local = now.astimezone(IST)
    session = expected_session(now)
    if session == local.date():
        if local.time() < CLOSE_FETCH_NOT_BEFORE:
            raise RuntimeError("Official close fetch held until 16:00 IST")
        return session

    # A delayed GitHub schedule may start after IST midnight. Only recover
    # yesterday's verified trading session before today's regular close,
    # never an arbitrary older close.
    yesterday = local.date() - datetime.timedelta(days=1)
    if (trigger_event == "schedule" and local.time() < MARKET_CLOSE
            and session == yesterday):
        logger.info("Delayed scheduled run: targeting previous trading session %s", session)
        return session
    raise RuntimeError("No completed exchange session today in the verified calendar")


def fetch_indices_snapshot():
    session = official_close_session(NOW, os.environ.get("TRIGGER_EVENT"))
    if requests is None:
        raise RuntimeError("requests is required to fetch the official NSE closing report")
    sources = official_close_sources(session)
    last_error = None
    data = None
    for attempt, read_timeout in enumerate(CLOSE_READ_TIMEOUTS, start=1):
        for source in sources:
            try:
                response = requests.get(source, timeout=(5, read_timeout))
                response.raise_for_status()
                data = parse_official_closes(response.text, session)
                break
            except (requests.exceptions.ConnectionError, requests.exceptions.Timeout,
                    requests.exceptions.HTTPError, ValueError) as exc:
                status = exc.response.status_code if getattr(exc, "response", None) is not None else None
                logger.warning("NSE close %s: %s, round %s/%s failed (%s, HTTP %s)",
                               session, source, attempt, len(CLOSE_READ_TIMEOUTS),
                               type(exc).__name__, status)
                if status is not None and status not in (404, 429) and status < 500:
                    raise
                last_error = exc
                if status == 429:
                    # Respect the provider's rate limit: do not switch hosts on this round.
                    break
        if data is not None:
            break
        if attempt < len(CLOSE_READ_TIMEOUTS):
            time.sleep(10 * attempt)
    if data is None:
        raise RuntimeError(f"No valid official NSE close report for {session}") from last_error
    fetched_at = datetime.datetime.now(datetime.timezone.utc).isoformat()
    snapshot = {
        "data": data,
        "freshness": "EOD_SNAPSHOT",
        "verification": "official_close",
        "source": source,
        "fetched_at": fetched_at,
        "timestamp": fetched_at,
    }
    run_id = os.environ.get("GITHUB_RUN_ID")
    run_attempt = os.environ.get("GITHUB_RUN_ATTEMPT")
    if run_id and run_attempt:
        snapshot["publication"] = {"run_id": run_id, "run_attempt": run_attempt}
    return snapshot


def fetch_sectors_snapshot() -> Dict[str, Any]:
    """Fetch NSE Sectoral performances."""
    logger.info("Fetching sectors snapshot...")
    sectors = []
    
    if yf:
        try:
            tickers = list(SECTOR_MAP.keys())
            data = yf.download(tickers, period="5d", interval="1d", progress=False, group_by="ticker")
            for symbol, name in SECTOR_MAP.items():
                try:
                    df = data[symbol] if symbol in data else None
                    if df is not None and not df.empty:
                        closes = df["Close"].dropna()
                        if len(closes) >= 2:
                            curr = float(closes.iloc[-1])
                            prev = float(closes.iloc[-2])
                            pct = round(((curr - prev) / prev) * 100, 2)
                            sectors.append({
                                "sector": name.replace("NIFTY ", ""),
                                "name": name,
                                "pChange": pct,
                                "value": round(curr, 2)
                            })
                except Exception as ex:
                    logger.warning(f"Failed to parse sector {symbol}: {ex}")
        except Exception as e:
            logger.error(f"yfinance download failed for sectors: {e}")

    if not sectors:
        raise RuntimeError("No provider sectors available; retaining prior snapshot")

    return {
        "sectors": sorted(sectors, key=lambda x: x["pChange"], reverse=True),
        "freshness": "PROVIDER_SNAPSHOT",
        "timestamp": NOW_ISO
    }


def fetch_movers_snapshot() -> Dict[str, Any]:
    """Fetch Top Gainers & Losers from monitored Nifty universe."""
    logger.info("Fetching movers snapshot...")
    stocks = []
    
    if yf:
        try:
            data = yf.download(MOVERS_TICKERS, period="5d", interval="1d", progress=False, group_by="ticker")
            for ticker in MOVERS_TICKERS:
                try:
                    df = data[ticker] if ticker in data else None
                    if df is not None and not df.empty:
                        closes = df["Close"].dropna()
                        volumes = df["Volume"].dropna() if "Volume" in df else []
                        if len(closes) >= 2:
                            curr = float(closes.iloc[-1])
                            prev = float(closes.iloc[-2])
                            pct = round(((curr - prev) / prev) * 100, 2)
                            vol = int(volumes.iloc[-1]) if len(volumes) > 0 else 0
                            stocks.append({
                                "symbol": ticker.replace(".NS", ""),
                                "price": round(curr, 2),
                                "change": round(curr - prev, 2),
                                "pChange": pct,
                                "volume": vol
                            })
                except Exception as ex:
                    logger.warning(f"Failed to parse ticker {ticker}: {ex}")
        except Exception as e:
            logger.error(f"yfinance download failed for movers: {e}")

    if not stocks:
        raise RuntimeError("No provider movers available; retaining prior snapshot")

    stocks.sort(key=lambda s: s["pChange"], reverse=True)
    gainers = [s for s in stocks if s["pChange"] > 0][:5]
    losers = sorted([s for s in stocks if s["pChange"] < 0], key=lambda s: s["pChange"])[:5]

    return {
        "gainers": gainers,
        "losers": losers,
        "universe": stocks,
        "freshness": "PROVIDER_SNAPSHOT",
        "timestamp": NOW_ISO
    }


def write_snapshot(filename, payload):
    path = os.path.join(FRONTEND_DATA_DIR, filename)
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, allow_nan=False)
    os.replace(path + ".tmp", path)


def save_official_close():
    logger.info("Starting official close sync (UTC: %s)", NOW_ISO)
    official = fetch_indices_snapshot()
    candidate = datetime.date.fromisoformat(official["data"][0]["session"])
    path = os.path.join(FRONTEND_DATA_DIR, "indices.json")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as existing_file:
            existing = json.load(existing_file)
        for row in existing["data"]:
            if datetime.date.fromisoformat(row["session"]) > candidate:
                raise RuntimeError(f"Refusing to replace a newer snapshot with {candidate}")
    write_snapshot("indices.json", official)
    logger.info("Saved verified NSE benchmark close from %s", official["source"])


def save_optional_snapshots():
    for filename, fetch in (
        ("sectors.json", fetch_sectors_snapshot),
        ("movers.json", fetch_movers_snapshot),
    ):
        try:
            write_snapshot(filename, fetch())
        except (RuntimeError, OSError, ValueError) as exc:
            logger.warning("Retaining prior %s: %s", filename, exc)

    write_snapshot("fii-dii.json", {"freshness": "UNAVAILABLE", "fii": {}, "dii": {}})
    logger.info("EOD Market Data Sync completed.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage", choices=("official", "optional", "all"), default="all")
    args = parser.parse_args(argv)
    if args.stage in ("official", "all"):
        save_official_close()
    if args.stage in ("optional", "all"):
        save_optional_snapshots()


if __name__ == "__main__":
    main()
