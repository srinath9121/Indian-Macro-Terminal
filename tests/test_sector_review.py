import copy
import unittest
from datetime import date, timedelta
from scripts.sector_review import BENCHMARK, update


class SectorReviewTests(unittest.TestCase):
    def test_freeze_retry_maturity_and_missing_sessions(self):
        days = [(date(2025, 1, 1) + timedelta(days=i)).isoformat() for i in range(70)]
        def prices(n):
            return {symbol: {d: 100 + i * slope + (i % 3) for i, d in enumerate(days[:n])}
                    for symbol, slope in [(BENCHMARK, 0.5), ("^CNXIT", 0.3)]}
        book = {"observations": []}
        update(book, prices(62), days[61] + "T14:00:00Z")
        frozen = copy.deepcopy(book["observations"][0])
        revised = prices(62)
        revised["^CNXIT"][days[61]] *= 1.1
        update(book, revised, days[61] + "T15:00:00Z")
        self.assertEqual(book["observations"], [frozen])
        update(book, prices(66), days[65] + "T14:00:00Z")
        self.assertNotIn("outcome", book["observations"][0])
        update(book, prices(67), days[66] + "T14:00:00Z")
        result = book["observations"][0].copy()
        self.assertEqual(result.pop("outcome")["session"], days[66])
        self.assertEqual(result, frozen)
        missing = prices(68)
        del missing["^CNXIT"][days[60]]
        with self.assertRaises(ValueError):
            update(book, missing, days[67] + "T14:00:00Z")
