"""Synthetic tests: the OroPocket endpoint is never contacted by these tests."""
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import Mock

from src.bullion_quotes import BullionCache, parse_quotes

NOW = datetime(2027, 1, 2, 4, 15, tzinfo=timezone.utc)


def payload(timestamp="2027-01-02T04:14:00Z"):
    return {"statusCode": 200, "data": {
        "gold": {"buy": 12900.0, "sell": 12500.0, "gst": 387.0, "currency": "INR", "unit": "gram"},
        "silver": {"buy": 155.0, "sell": 147.0, "gst": 4.65, "currency": "INR", "unit": "gram"},
        "timestamp": timestamp,
    }}


class BullionTests(unittest.TestCase):
    def test_valid_pair_keeps_provider_timestamp_and_units(self):
        quote = parse_quotes(payload(), NOW)
        self.assertEqual(quote["quoted_at"], "2027-01-02T04:14:00+00:00")
        self.assertEqual(quote["quotes"]["gold"]["buy"], 12900.0)
        self.assertEqual(quote["quotes"]["silver"]["unit"], "gram")
        self.assertEqual(quote["quotes"]["silver"]["currency"], "INR")

    def test_rejects_future_missing_or_wrong_unit_and_nonfinite_values(self):
        for item in ("2027-01-02T04:16:00Z", "2027-01-02T04:14:00", "bad"):
            with self.assertRaises(ValueError):
                parse_quotes(payload(item), NOW)
        for field, value in (("unit", "ounce"), ("currency", "USD"), ("sell", 0), ("buy", float("nan")), ("buy", True), ("gst", -1)):
            obj = payload()
            obj["data"]["gold"][field] = value
            with self.assertRaises(ValueError):
                parse_quotes(obj, NOW)
        obj = payload()
        del obj["data"]["silver"]
        with self.assertRaises(ValueError):
            parse_quotes(obj, NOW)

    def test_shared_hourly_cache_and_peek_do_not_fetch(self):
        fetch = Mock(return_value=payload())
        cache = BullionCache(fetcher=fetch)
        self.assertEqual(cache.peek(NOW)["status"], "unavailable")
        first = cache.get(NOW, tick=0)
        self.assertEqual(first["status"], "ready")
        self.assertEqual(cache.get(NOW + timedelta(minutes=59), tick=3540)["quoted_at"], first["quoted_at"])
        cache.peek(NOW + timedelta(minutes=59))
        fetch.assert_called_once()

    def test_failure_preserves_last_quote_and_retries_at_most_hourly(self):
        fetch = Mock(side_effect=[payload(), OSError("timeout")])
        cache = BullionCache(fetcher=fetch)
        cache.get(NOW, tick=0)
        result = cache.get(NOW + timedelta(hours=1), tick=3600)
        self.assertEqual(result["status"], "stale")
        self.assertEqual(result["quoted_at"], "2027-01-02T04:14:00+00:00")
        self.assertEqual(result["quotes"]["gold"]["buy"], 12900.0)
        cache.get(NOW + timedelta(hours=1, minutes=10), tick=4200)
        self.assertEqual(fetch.call_count, 2)

    def test_old_or_repeated_timestamp_is_not_relabelled(self):
        cache = BullionCache(fetcher=Mock(return_value=payload("2027-01-01T00:00:00Z")))
        result = cache.get(NOW, tick=0)
        self.assertEqual(result["status"], "stale")
        self.assertEqual(result["quoted_at"], "2027-01-01T00:00:00+00:00")

    def test_no_valid_quote_does_not_use_zero_or_retry_in_window(self):
        fetch = Mock(side_effect=OSError("offline"))
        cache = BullionCache(fetcher=fetch)
        result = cache.get(NOW, tick=0)
        self.assertEqual(result["status"], "unavailable")
        self.assertEqual(result["quotes"], {})
        cache.get(NOW + timedelta(minutes=1), tick=60)
        fetch.assert_called_once()
