import asyncio
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx

from src.gdelt_fetcher import GDELTFetcher


class GDELTProviderTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.fetcher = GDELTFetcher(str(Path(self.directory.name) / "snapshot.json"))
        self.clock = 0.0
        self.requests = []

    def reply(self, statuses):
        async def get(url, params):
            self.requests.append((self.clock, url))
            status, data, headers = statuses.pop(0)
            return httpx.Response(status, json=data, headers=headers,
                                  request=httpx.Request("GET", url, params=params))
        self.fetcher._get_client = lambda: type("Client", (), {"get": staticmethod(get)})()

    async def advance(self, seconds):
        self.clock += seconds

    async def test_doc_and_geo_share_five_second_request_spacing(self):
        self.reply([
            (200, {"articles": [{"title": "Example", "url": "https://example.org"}]}, {}),
            (200, {"features": []}, {}),
        ])
        with patch("src.gdelt_fetcher.monotonic", side_effect=lambda: self.clock, create=True), \
             patch("src.gdelt_fetcher.asyncio.sleep", side_effect=self.advance):
            await self.fetcher.fetch_events()
            await self.fetcher.fetch_geo_scores()
        self.assertEqual([t for t, _ in self.requests], [0.0, 5.0])
        self.assertTrue(all(url.startswith("https://") for _, url in self.requests))

    async def test_final_503_marks_error_and_prevents_immediate_retry(self):
        self.reply([(503, {}, {})] * 3)
        with patch("src.gdelt_fetcher.monotonic", side_effect=lambda: self.clock, create=True), \
             patch("src.gdelt_fetcher.asyncio.sleep", side_effect=self.advance):
            self.assertEqual(await self.fetcher.fetch_events(), [])
            self.assertEqual(await self.fetcher.fetch_events(), [])
        self.assertEqual(len(self.requests), 3)
        self.assertEqual(self.fetcher._last_freshness, "ERROR")
        self.assertIn("503", self.fetcher._last_status_message)

    async def test_429_cooldown_applies_to_both_endpoints(self):
        self.reply([(429, {}, {"Retry-After": "120"})])
        with patch("src.gdelt_fetcher.monotonic", side_effect=lambda: self.clock, create=True):
            self.assertEqual(await self.fetcher.fetch_events(), [])
            self.assertEqual(await self.fetcher.fetch_geo_scores(), {})
        self.assertEqual(len(self.requests), 1)
        self.assertEqual(self.fetcher._last_freshness, "ERROR")

    async def test_concurrent_doc_and_geo_stop_after_rate_limit(self):
        self.reply([(429, {}, {"Retry-After": "120"})])
        events, geo = await asyncio.gather(
            self.fetcher.fetch_events(), self.fetcher.fetch_geo_scores()
        )
        self.assertEqual((events, geo), ([], {}))
        self.assertEqual(len(self.requests), 1)

    async def test_failed_snapshot_write_preserves_previous_cache(self):
        old = [{"title": "previous", "date": "20261230T120000Z"}]
        self.fetcher.save_snapshot(old, {})
        def partial_write(payload, handle, **kwargs):
            handle.write('{"events":')
            raise OSError("simulated interrupted write")
        with patch("src.gdelt_fetcher.json.dump", side_effect=partial_write):
            self.fetcher.save_snapshot([{"title": "new"}], {})
        self.assertEqual(self.fetcher.load_snapshot()["events"], old)

    async def test_empty_start_does_not_claim_freshness(self):
        self.assertEqual(self.fetcher._last_freshness, "UNAVAILABLE")
