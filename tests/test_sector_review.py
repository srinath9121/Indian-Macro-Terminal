import copy
import unittest
from datetime import date, timedelta
from unittest.mock import patch
from scripts.sector_review import BENCHMARK, comparison_spread, freeze_comparison, maturity_session, reversal_amount, update


class SectorReviewTests(unittest.TestCase):
    @patch("scripts.sector_review.maturity_session",
           side_effect=lambda day: (date.fromisoformat(day) + timedelta(days=5)).isoformat())
    def test_freeze_retry_maturity_and_missing_sessions(self, _calendar):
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
        self.assertEqual(len(book["comparisons"]), 1)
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

    def test_same_day_baseline_and_signed_outcomes(self):
        day = "2026-12-04"
        stamp = day + "T16:00:00+00:00"
        leader = {"symbol": "A", "session": day, "residual": -3, "outcome": {"excess": 2, "session": "2026-12-11"}}
        baseline = {"symbol": "B", "session": day, "residual": 1, "outcome": {"excess": -0.5, "session": "2026-12-11"}}
        zero = {"symbol": "C", "residual": 0}
        book = {}
        freeze_comparison(book, [baseline, zero, leader], day, stamp)
        self.assertEqual(book["comparisons"], [
            {"session": day, "recorded_at": stamp, "leader": "A", "baseline": "B"}
        ])
        self.assertEqual(reversal_amount(leader) - reversal_amount(baseline), 1.5)
        self.assertEqual(comparison_spread(book["comparisons"][0], [leader, baseline]), 1.5)
        self.assertIsNone(comparison_spread(book["comparisons"][0], [leader]))
        self.assertIsNone(reversal_amount({"residual": 1}))

    def test_missing_benchmark_bar_does_not_shift_maturity(self):
        self.assertEqual(maturity_session("2026-12-04"), "2026-12-11")
        self.assertEqual(maturity_session("2026-12-21"), "2026-12-29")
        self.assertEqual(maturity_session("2026-12-28"), "2027-01-04")
        self.assertEqual(maturity_session("2027-01-22"), "2027-02-01")
        self.assertIsNone(maturity_session("2027-12-28"))
        dates = [(date(2026, 8, 1) + timedelta(days=i)).isoformat() for i in range(136)]
        market = {day: 100 + i for i, day in enumerate(dates)}
        sector = {day: 200 + i for i, day in enumerate(dates)}
        row = dict(symbol="^CNXIT", session="2026-12-04", close=320,
                   market_close=220, recorded_at="2026-12-04T16:00:00+00:00")
        book = {"observations": [row]}
        del market["2026-12-08"]
        maturity_price = market.pop("2026-12-11")
        update(book, {BENCHMARK: market, "^CNXIT": sector}, "2026-12-14T16:00:00+00:00")
        self.assertNotIn("outcome", row)
        market["2026-12-11"] = maturity_price
        update(book, {BENCHMARK: market, "^CNXIT": sector}, "2026-12-14T17:00:00+00:00")
        self.assertEqual(row["outcome"]["session"], "2026-12-11")

    def test_audit_rejects_rewritten_late_and_mistimed_pairs(self):
        from scripts.audit_sector_history import audit_comparisons

        day = "2026-12-04"
        stamp = day + "T16:00:00+00:00"
        rows = {(symbol, day): dict(symbol=symbol, residual=residual, recorded_at=stamp)
                for symbol, residual in [("A", -3), ("B", 1)]}
        pair = dict(session=day, recorded_at=stamp, leader="A", baseline="B")
        book = {"comparisons": [pair]}
        pairs = audit_comparisons(book, {}, rows, {})
        self.assertEqual(pairs, {day: pair})
        with self.assertRaisesRegex(ValueError, "changed or removed"):
            audit_comparisons({}, rows, rows, pairs)
        with self.assertRaisesRegex(ValueError, "first batch"):
            audit_comparisons(book, rows, rows, {})
        with self.assertRaisesRegex(ValueError, "invalid leader or random baseline"):
            audit_comparisons({"comparisons": [dict(pair, baseline="A")]}, {}, rows, {})
        rows[("A", day)]["outcome"] = {"session": "2026-12-10"}
        with self.assertRaisesRegex(ValueError, "wrong maturity"):
            audit_comparisons(book, rows, rows, pairs)
