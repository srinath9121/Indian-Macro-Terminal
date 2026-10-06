"""
GDELT 2.0 Data Pipeline — Geopolitical Tension Index for India
Hardened with Phase 1 resilience:
  - 429/5xx/timeout detection with Retry-After honoring
  - Circuit-breaker backoff to prevent hammering upstream
  - Persistent restart-safe JSON snapshot storage (data/gdelt_snapshot.json)
  - Explicit freshness labeling (LIVE / RECENT / STALE / ERROR)
  - Preservation of original event timestamps (never represents stale as live)
"""

import logging
import asyncio
import os
import json
import time
from datetime import datetime, timezone
import pytz
import httpx
import random

IST = pytz.timezone('Asia/Kolkata')
logger = logging.getLogger(__name__)

SNAPSHOT_PATH = os.path.join(os.path.dirname(__file__), "../data/gdelt_snapshot.json")

INDIA_IMPACT_MAP = {
    'PK': 'Regional security risk. Defence sector impact.',
    'PAK': 'Regional security risk. Defence sector impact.',
    'CN': 'Trade tension. Tech supply chain risk. Nifty IT pressure.',
    'CHN': 'Trade tension. Tech supply chain risk. Nifty IT pressure.',
    'IR': 'Strait of Hormuz risk. Brent spike. India imports 80% crude.',
    'IRN': 'Strait of Hormuz risk. Brent spike. India imports 80% crude.',
    'US': 'Fed policy risk. FII outflows if USD strengthens.',
    'USA': 'Fed policy risk. FII outflows if USD strengthens.',
    'RU': 'Energy price volatility. Fertilizer supply chain.',
    'RUS': 'Energy price volatility. Fertilizer supply chain.',
    'SA': 'Oil price impact. Petrodollar flow changes.',
    'SAU': 'Oil price impact. Petrodollar flow changes.',
    'GB': 'Trade agreement impact. FPI flows.',
    'GBR': 'Trade agreement impact. FPI flows.',
    'YE': 'Red Sea shipping risk. Freight cost spike.',
    'YEM': 'Red Sea shipping risk. Freight cost spike.',
    'OM': 'Strait of Hormuz adjacency. Oil transit risk.',
    'OMN': 'Strait of Hormuz adjacency. Oil transit risk.',
}

WEIGHT_MAP = {
    'IN': 1.0, 'IND': 1.0,
    'PK': 0.7, 'PAK': 0.7,
    'CN': 0.7, 'CHN': 0.7,
    'IR': 0.7, 'IRN': 0.7,
    'SA': 0.7, 'SAU': 0.7,
    'YE': 0.7, 'YEM': 0.7,
    'OM': 0.7, 'OMN': 0.7,
    'US': 0.5, 'USA': 0.5,
    'GB': 0.5, 'GBR': 0.5,
    'RU': 0.5, 'RUS': 0.5,
}


class GDELTFetcher:
    """Fetches GDELT 2.0 data and computes India Geopolitical Tension Index with circuit breaker and snapshot persistence."""

    def __init__(self, snapshot_path: str = SNAPSHOT_PATH):
        self._client = None
        self.snapshot_path = snapshot_path
        self._circuit_open_until = 0
        self._consecutive_failures = 0
        self._last_freshness = "RECENT"
        self._last_status_message = "Operational"
        self._load_snapshot_metadata()

    def _get_client(self):
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(timeout=10.0)
        return self._client

    def _load_snapshot_metadata(self):
        if not os.path.exists(self.snapshot_path):
            return
        try:
            with open(self.snapshot_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                ts = data.get("snapshot_timestamp")
                if ts:
                    age_hours = (time.time() - data.get("epoch", time.time())) / 3600
                    self._last_freshness = "STALE" if age_hours > 6 else "RECENT"
        except Exception as e:
            logger.warning(f"Failed to read GDELT snapshot metadata: {e}")

    def save_snapshot(self, events: list, geo_scores: dict):
        """Persists the last successful GDELT response to disk."""
        try:
            os.makedirs(os.path.dirname(self.snapshot_path), exist_ok=True)
            payload = {
                "snapshot_timestamp": datetime.now(timezone.utc).isoformat(),
                "epoch": time.time(),
                "events_count": len(events),
                "events": events,
                "geo_scores": geo_scores
            }
            with open(self.snapshot_path, "w", encoding="utf-8") as f:
                json.dump(payload, f, indent=2)
            logger.info(f"GDELT: Saved {len(events)} events to snapshot at {self.snapshot_path}")
        except Exception as e:
            logger.error(f"Failed to save GDELT snapshot: {e}")

    def load_snapshot(self) -> dict:
        """Loads persistent snapshot if available."""
        if not os.path.exists(self.snapshot_path):
            return {"events": [], "geo_scores": {}, "freshness": "UNAVAILABLE", "is_fallback": True}
        try:
            with open(self.snapshot_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                age_hours = (time.time() - data.get("epoch", 0)) / 3600
                freshness = "RECENT" if age_hours <= 6 else "STALE"
                return {
                    "events": data.get("events", []),
                    "geo_scores": data.get("geo_scores", {}),
                    "freshness": freshness,
                    "snapshot_timestamp": data.get("snapshot_timestamp"),
                    "is_fallback": True
                }
        except Exception as e:
            logger.error(f"Failed to load GDELT snapshot: {e}")
            return {"events": [], "geo_scores": {}, "freshness": "UNAVAILABLE", "is_fallback": True}

    async def fetch_events(self, max_records=25):
        """Fetch India-related events with 429/circuit-breaker resilience."""
        # 1. Circuit breaker check
        now = time.time()
        if now < self._circuit_open_until:
            wait_rem = int(self._circuit_open_until - now)
            logger.info(f"GDELT: Circuit breaker active ({wait_rem}s remaining). Using snapshot cache.")
            return []

        url = "http://api.gdeltproject.org/api/v2/doc/doc"
        params = {
            'query': 'India',
            'mode': 'artlist',
            'maxrecords': str(max_records),
            'format': 'json',
        }

        for attempt in range(3):
            try:
                client = self._get_client()
                resp = await client.get(url, params=params)

                # Explicit Rate-Limit Detection (429)
                if resp.status_code == 429:
                    retry_after = resp.headers.get("Retry-After")
                    cooloff = int(retry_after) if (retry_after and retry_after.isdigit()) else 60
                    self._circuit_open_until = time.time() + cooloff
                    self._consecutive_failures += 1
                    self._last_freshness = "ERROR"
                    self._last_status_message = f"Rate limited (HTTP 429). Circuit open for {cooloff}s."
                    logger.warning(f"GDELT 429 hit. Pausing requests for {cooloff}s.")
                    return []

                # Server errors (5xx)
                if 500 <= resp.status_code < 600:
                    self._consecutive_failures += 1
                    logger.warning(f"GDELT server error HTTP {resp.status_code}")
                    if attempt < 2:
                        await asyncio.sleep(2 * (attempt + 1))
                        continue
                    return []

                resp.raise_for_status()
                data = resp.json()

                articles = data.get('articles', [])
                events = []
                for art in articles:
                    tone_val = art.get('tone', 0)
                    if isinstance(tone_val, str):
                        try:
                            tone_val = float(tone_val.split(',')[0])
                        except (ValueError, IndexError):
                            tone_val = 0.0

                    events.append({
                        'title': art.get('title', ''),
                        'url': art.get('url', ''),
                        'domain': art.get('domain', ''),
                        'date': art.get('seendate', ''),
                        'country': art.get('sourcecountry', ''),
                        'tone': float(tone_val),
                    })

                self._consecutive_failures = 0
                self._last_freshness = "LIVE"
                self._last_status_message = "Operational"
                logger.info(f"GDELT: Successfully fetched {len(events)} live events")
                return events

            except (httpx.TimeoutException, httpx.ConnectError) as e:
                logger.warning(f"GDELT connection/timeout attempt {attempt+1}: {e}")
                self._consecutive_failures += 1
                if attempt < 2:
                    await asyncio.sleep(2 * (attempt + 1))
            except Exception as e:
                logger.warning(f"GDELT fetch_events unexpected error: {e}")
                self._consecutive_failures += 1
                break

        # If all retries failed, trigger short cooldown
        self._circuit_open_until = time.time() + 30
        self._last_freshness = "ERROR"
        return []

    async def fetch_geo_scores(self):
        """Fetch per-country tension scores with backoff."""
        if time.time() < self._circuit_open_until:
            return {}

        url = "http://api.gdeltproject.org/api/v2/geo/geo"
        params = {
            'query': 'conflict OR tension OR military OR sanctions',
            'format': 'geojson',
            'mode': 'PointData',
        }

        try:
            client = self._get_client()
            resp = await client.get(url, params=params)
            if resp.status_code == 429:
                self._circuit_open_until = time.time() + 60
                return {}
            resp.raise_for_status()
            data = resp.json()

            country_tones = {}
            country_counts = {}

            features = data.get('features', [])
            for feat in features:
                props = feat.get('properties', {})
                country = props.get('countrycode', '')
                tone = props.get('tone', 0)
                if isinstance(tone, str):
                    try:
                        tone = float(tone.split(',')[0])
                    except (ValueError, IndexError):
                        tone = 0.0

                if country:
                    country_tones.setdefault(country, []).append(float(tone))
                    country_counts[country] = country_counts.get(country, 0) + 1

            geo_scores = {}
            for country, tones in country_tones.items():
                avg_tone = sum(tones) / len(tones)
                tension = max(0, min(100, ((-avg_tone + 10) / 20) * 100))
                geo_scores[country] = round(tension, 1)

            return geo_scores

        except Exception as e:
            logger.warning(f"GDELT fetch_geo_scores failed: {e}")
            return {}

    def compute_india_gti(self, events, geo_scores):
        """Compute India Geopolitical Tension Index."""
        if not events and not geo_scores:
            return 50.0

        weighted_stress_sum = 0.0
        weight_sum = 0.0

        for evt in events:
            country = evt.get('country', '')
            tone = evt.get('tone', 0)
            stress = max(0, -tone) / 10 * 100
            stress = min(100, stress)
            weight = WEIGHT_MAP.get(country, 0.3)
            weighted_stress_sum += stress * weight
            weight_sum += weight

        key_countries = ['IN', 'IND', 'PK', 'PAK', 'CN', 'CHN', 'IR', 'IRN',
                         'US', 'USA', 'SA', 'SAU', 'RU', 'RUS']
        for code in key_countries:
            if code in geo_scores:
                score = geo_scores[code]
                weight = WEIGHT_MAP.get(code, 0.3)
                weighted_stress_sum += score * weight
                weight_sum += weight

        if weight_sum == 0:
            return 50.0

        gti = weighted_stress_sum / weight_sum
        return round(max(0, min(100, gti)), 1)

    def get_india_impact(self, country_code):
        return INDIA_IMPACT_MAP.get(country_code, 'Monitor for indirect macro spillover.')

    async def fetch_events_with_fallback(self, max_records=25):
        """
        Fetches live events. If upstream fails or rate-limits,
        seamlessly reuses the persistent local snapshot.
        Never fabricates new events; retains historical timestamps and marks freshness.
        """
        events = await self.fetch_events(max_records)
        geo_scores = {}

        if events:
            # Live success: fetch geo scores and update disk snapshot
            geo_scores = await self.fetch_geo_scores()
            self.save_snapshot(events, geo_scores)
            for e in events:
                e['headline'] = e['title']
                e['bias'] = 'bullish' if e['tone'] > 1 else ('bearish' if e['tone'] < -1 else 'neutral')
                e['source'] = e['domain']
                e['freshness'] = "LIVE"
            return events

        # Upstream failed / throttled: load persistent snapshot
        logger.info("GDELT: Upstream degraded. Reusing persistent local snapshot.")
        snapshot = self.load_snapshot()
        snap_events = snapshot.get("events", [])

        if snap_events:
            for e in snap_events:
                e['headline'] = e.get('title', '')
                e['bias'] = 'bullish' if e.get('tone', 0) > 1 else ('bearish' if e.get('tone', 0) < -1 else 'neutral')
                e['source'] = e.get('domain', '')
                e['freshness'] = snapshot.get("freshness", "RECENT")
                e['is_snapshot'] = True
            return snap_events

        # Fallback to empty if even snapshot does not exist
        return []


# Global singleton
gdelt_fetcher = GDELTFetcher()
