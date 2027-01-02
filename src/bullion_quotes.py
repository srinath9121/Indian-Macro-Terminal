"""Read-only Indian digital-metal quotes; never treat them as MCX or spot prices."""
import json
import math
import time
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from threading import Lock

SOURCE_URL = "https://api.oropocket.com/public/prices"
SOURCE_NAME = "OroPocket"
REFRESH_SECONDS = 3600
STALE_AFTER = timedelta(hours=2)


def parse_quotes(payload, now):
    if not isinstance(payload, dict) or payload.get("statusCode") != 200:
        raise ValueError("Unexpected publisher status.")
    data = payload.get("data")
    if not isinstance(data, dict):
        raise ValueError("Missing quote data.")
    try:
        stamp = datetime.fromisoformat(data["timestamp"].replace("Z", "+00:00"))
    except (KeyError, TypeError, ValueError, AttributeError) as exc:
        raise ValueError("Invalid quote timestamp.") from exc
    if stamp.utcoffset() is None or stamp > now:
        raise ValueError("Quote must be dated and not in the future.")
    quotes = {}
    for metal in ("gold", "silver"):
        item = data.get(metal)
        if not isinstance(item, dict) or item.get("currency") != "INR" or item.get("unit") != "gram":
            raise ValueError("Missing metal, wrong currency, or wrong unit.")
        for field in ("buy", "sell", "gst"):
            number = item.get(field)
            if (type(number) not in (int, float) or not math.isfinite(number)
                    or number < 0 or (field != "gst" and number == 0)):
                raise ValueError("Invalid numeric quote.")
        quotes[metal] = {key: item[key] for key in ("buy", "sell", "gst", "currency", "unit")}
    return {"quoted_at": stamp.astimezone(timezone.utc).isoformat(), "quotes": quotes}


def fetch_quotes():
    import requests
    with requests.get(SOURCE_URL, timeout=(5, 6), stream=True, allow_redirects=False) as response:
        if response.status_code != 200:
            raise OSError(f"Quote source returned HTTP {response.status_code}.")
        body = bytearray()
        for chunk in response.iter_content(chunk_size=4096):
            body.extend(chunk)
            if len(body) > 16384:
                raise ValueError("Quote payload too large.")
        return json.loads(body)


class BullionCache:
    """One upstream attempt per process per hour, including failures."""
    def __init__(self, fetcher=fetch_quotes):
        self.fetcher = fetcher
        self.lock = Lock()
        self.last_attempt = None
        self._state = (None, None, None, False)

    def get(self, now=None, tick=None):
        clock = time.monotonic() if tick is None else tick
        with self.lock:
            if self.last_attempt is None or clock - self.last_attempt >= REFRESH_SECONDS:
                self.last_attempt = clock
                previous, _, success_at, _ = self._state
                try:
                    payload = self.fetcher()
                    checked = now or datetime.now(timezone.utc)
                    result = parse_quotes(payload, checked)
                    if previous and (result["quoted_at"] < previous["quoted_at"] or
                                     (result["quoted_at"] == previous["quoted_at"] and result != previous)):
                        raise ValueError("Quote chronology conflict.")
                    self._state = (result, checked.isoformat(), checked.isoformat(), False)
                except Exception:
                    checked = now or datetime.now(timezone.utc)
                    self._state = (previous, checked.isoformat(), success_at, True)
        return self.peek(now)

    def peek(self, now=None):
        # Reading the immutable state tuple never initiates provider traffic.
        quote, checked_at, success_at, failed = self._state
        now = now or datetime.now(timezone.utc)
        status = "unavailable" if quote is None else (
            "stale" if failed or now - datetime.fromisoformat(quote["quoted_at"]) > STALE_AFTER else "ready"
        )
        return {"source": SOURCE_NAME, "source_url": SOURCE_URL, "status": status,
                "checked_at": checked_at, "last_successful_fetch_at": success_at,
                "quoted_at": quote["quoted_at"] if quote else None,
                "quotes": deepcopy(quote["quotes"]) if quote else {}}


bullion_cache = BullionCache()
