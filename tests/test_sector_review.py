import copy
import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from datetime import date, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from scripts import sector_review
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

    def prices_through(self, end):
        days = []
        day = date(2026, 9, 1)
        while day <= date.fromisoformat(end):
            if day.weekday() < 5:
                days.append(day.isoformat())
            day += timedelta(days=1)
        return {symbol: {d: 100 + i * slope + (i % 3)
                           for i, d in enumerate(days)}
                  for symbol, slope in [(BENCHMARK, 0.5), *[(symbol, 0.3 + i * 0.1)
                                           for i, symbol in enumerate(sector_review.SECTORS)]]}

    def test_history_audit_fails_when_last_session_is_stale_or_partial(self):
        from scripts import audit_sector_history

        def audit(session, as_of, missing=None):
            prices = self.prices_through(session)
            if missing:
                prices.pop(missing)
            book = {"version": 1, "observations": []}
            update(book, prices, session + "T14:30:00+00:00")
            with patch.object(audit_sector_history, "git",
                              side_effect=["test-revision", json.dumps(book)]), \
                    patch.object(audit_sector_history, "datetime", wraps=datetime) as clock, \
                    redirect_stdout(io.StringIO()):
                clock.now.return_value = datetime.fromisoformat(as_of)
                audit_sector_history.main()

        with self.assertRaisesRegex(SystemExit, "expected 2026-12-23"):
            audit("2026-12-22", "2026-12-23T21:00:00+05:30")
        with self.assertRaisesRegex(SystemExit, "6/7"):
            audit("2026-12-23", "2026-12-23T21:00:00+05:30", missing="^CNXIT")
        audit("2026-12-23", "2026-12-23T21:00:00+05:30")
        audit("2026-12-23", "2026-12-24T07:47:00+05:30")
        with self.assertRaisesRegex(SystemExit, "calendar"):
            audit("2026-12-23", "2028-01-03T21:00:00+05:30")

    def test_main_rejects_stale_provider_session_without_publication(self):
        prices = self.prices_through("2026-12-21")
        book = {"observations": []}
        update(book, prices, "2026-12-21T14:45:00+00:00")
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "sector-review.json"
            output.write_text(json.dumps(book, indent=2) + "\n", encoding="utf-8")
            before = output.read_bytes()
            with self.assertRaisesRegex(ValueError, "expected 2026-12-23; latest provider session 2026-12-21"):
                self.run_main(output, prices, "2026-12-23T14:45:00+00:00")
            self.assertEqual(output.read_bytes(), before)

    def test_delayed_provider_recovers_before_next_open_without_retroactive_comparison(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "sector-review.json"
            output.write_text('{"observations": []}', encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "expected 2026-12-31; latest provider session 2026-12-30"):
                self.run_main(output, self.prices_through("2026-12-30"), "2026-12-31T21:03:00+00:00")
            self.assertEqual(json.loads(output.read_text())["observations"], [])
            prices = self.prices_through("2026-12-31")
            self.assertIn("RECORDED", self.run_main(output, prices, "2027-01-01T02:17:00+00:00"))
            saved = output.read_bytes()
            self.assertEqual(len(json.loads(saved)["observations"]), 7)
            self.assertFalse(json.loads(saved).get("comparisons"))
            self.assertIn("NO_NEW_SESSION", self.run_main(output, prices, "2027-01-01T03:17:00+00:00"))
            self.assertEqual(output.read_bytes(), saved)

    def test_main_records_fresh_session_and_handles_retry(self):
        prices = self.prices_through("2026-12-23")
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "sector-review.json"
            output.write_text('{"observations": []}', encoding="utf-8")
            self.assertIn("RECORDED: 2026-12-23", self.run_main(
                output, prices, "2026-12-23T14:45:00+00:00"))
            saved = output.read_bytes()
            self.assertEqual(json.loads(saved)["observations"][0]["session"], "2026-12-23")
            self.assertIn("ALREADY_RECORDED", self.run_main(
                output, prices, "2026-12-23T15:00:00+00:00"))
            self.assertIn("NO_NEW_SESSION", self.run_main(
                output, prices, "2026-12-24T00:30:00+00:00"))
            self.assertIn("ALREADY_RECORDED", self.run_main(
                output, self.prices_through("2026-12-21"), "2026-12-23T15:00:00+00:00"))
            self.assertEqual(output.read_bytes(), saved)

    def test_main_holiday_targets_previous_session_and_waits_for_close(self):
        prices = self.prices_through("2026-12-24")
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "sector-review.json"
            output.write_text('{"observations": []}', encoding="utf-8")
            self.assertIn("NOT_DUE", self.run_main(
                output, prices, "2026-12-24T10:15:00+00:00"))
            self.assertEqual(json.loads(output.read_bytes())["observations"], [])
            self.assertIn("RECORDED: 2026-12-24", self.run_main(
                output, prices, "2026-12-24T14:45:00+00:00"))
            saved = output.read_bytes()
            self.assertIn("NO_NEW_SESSION", self.run_main(
                output, prices, "2026-12-25T14:45:00+00:00"))
            self.assertEqual(output.read_bytes(), saved)

    def test_main_rejects_missing_benchmark_and_uncovered_date(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "sector-review.json"
            output.write_text('{"observations": []}', encoding="utf-8")
            saved = output.read_bytes()
            with self.assertRaisesRegex(ValueError, "latest provider session missing"):
                self.run_main(output, {}, "2026-12-23T14:45:00+00:00")
            with self.assertRaisesRegex(ValueError, "outside verified exchange calendar"):
                self.run_main(output, {}, "2028-01-03T14:45:00+00:00")
            self.assertEqual(output.read_bytes(), saved)

    def test_main_rejects_missing_sector_close_or_history(self):
        for missing_date in ("2026-12-23", "2026-12-22", "all_history"):
            with self.subTest(missing_date=missing_date), tempfile.TemporaryDirectory() as folder:
                prices = self.prices_through("2026-12-23")
                if missing_date == "all_history":
                    for symbol in sector_review.SECTORS:
                        del prices[symbol]["2026-12-22"]
                else:
                    del prices["^CNXIT"][missing_date]
                output = Path(folder) / "sector-review.json"
                output.write_text('{"observations": []}', encoding="utf-8")
                saved = output.read_bytes()
                with self.assertRaisesRegex(ValueError, "missing.*IT"):
                    self.run_main(output, prices, "2026-12-23T14:45:00+00:00")
                self.assertEqual(output.read_bytes(), saved)

    def test_main_rejects_partial_existing_session_when_provider_stale(self):
        prices = self.prices_through("2026-12-23")
        book = {"observations": []}
        update(book, {BENCHMARK: prices[BENCHMARK], "^CNXIT": prices["^CNXIT"]},
               "2026-12-23T14:45:00+00:00")
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "sector-review.json"
            output.write_text(json.dumps(book), encoding="utf-8")
            saved = output.read_bytes()
            with self.assertRaisesRegex(ValueError, "missing.*Auto"):
                self.run_main(output, self.prices_through("2026-12-21"), "2026-12-23T15:00:00+00:00")
            self.assertEqual(output.read_bytes(), saved)
            self.assertIn("RECORDED: 2026-12-23 (7 sectors)", self.run_main(
                output, prices, "2026-12-23T15:00:00+00:00"))
            rows = json.loads(output.read_bytes())["observations"]
            self.assertEqual({row["symbol"] for row in rows}, set(sector_review.SECTORS))
            self.assertEqual(len(rows), 7)

    def test_archive_fallback_is_disabled_by_default(self):
        prices = self.prices_through("2026-12-23")
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "sector-review.json"
            output.write_text('{"observations": []}', encoding="utf-8")
            before = output.read_bytes()
            closes = {symbol: (values["2026-12-23"] + 1, values["2026-12-23"])
                      for symbol, values in prices.items()}
            with patch.object(sector_review, "bridge_official_session",
                              wraps=sector_review.bridge_official_session) as bridge:
                with self.assertRaisesRegex(ValueError, "archive fallback disabled pending redistribution permission"):
                    self.run_main(output, prices, "2026-12-25T14:45:00+00:00", (closes, "test-source"))
                bridge.assert_not_called()
            self.assertEqual(output.read_bytes(), before)

    @patch.object(sector_review, "ALLOW_NSE_ARCHIVE_FALLBACK", True)
    def test_official_fallback_recovers_all_sectors_with_source(self):
        target = date(2026, 12, 24)
        prices = self.prices_through("2026-12-23")
        closes = {symbol: (values["2026-12-23"] + 1, values["2026-12-23"])
                  for symbol, values in prices.items()}
        source = "https://archives.nseindia.com/content/indices/ind_close_all_24122026.csv"
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "sector-review.json"
            output.write_text('{"observations": []}', encoding="utf-8")
            self.assertIn("OFFICIAL_CLOSE_FALLBACK", self.run_main(
                output, prices, "2026-12-24T20:15:00+00:00", (closes, source)))
            book = json.loads(output.read_text())
            self.assertEqual(len(book["observations"]), 7)
            self.assertEqual({r["session"] for r in book["observations"]}, {target.isoformat()})
            self.assertEqual({r["close_source"] for r in book["observations"]}, {source})
            self.assertEqual({r["history_source"] for r in book["observations"]}, {"Yahoo Finance"})
            self.assertEqual(book.get("comparisons", []), [])  # no retrospective pair
            self.assertEqual({r["market_close"] for r in book["observations"]}, {closes[BENCHMARK][0]})
            self.assertNotIn(target.isoformat(), prices[BENCHMARK])
            for row in book["observations"]:
                self.assertEqual(row["close"], closes[row["symbol"]][0])

    @patch.object(sector_review, "ALLOW_NSE_ARCHIVE_FALLBACK", True)
    def test_official_fallback_rejects_mismatched_history(self):
        prices = self.prices_through("2026-12-23")
        closes = {symbol: (values["2026-12-23"] + 1, values["2026-12-23"])
                  for symbol, values in prices.items()}
        closes["^CNXIT"] = (500, 499)
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "sector-review.json"
            output.write_text('{"observations": []}', encoding="utf-8")
            before = output.read_bytes()
            with self.assertRaisesRegex(ValueError, "Provider history does not match NSE previous close"):
                self.run_main(output, prices, "2026-12-24T20:15:00+00:00", (closes, "test-source"))
            self.assertEqual(output.read_bytes(), before)

    def test_official_report_rejects_incomplete_mixed_date_or_invalid_rows(self):
        target = date(2026, 12, 24)
        header = "Index Name,Index Date,Closing Index Value,Points Change\n"
        rows = [f"{name},24-12-2026,101,1" for name in
                ["Nifty 50", *[f"Nifty {name}" for name in sector_review.SECTORS.values()]]]
        self.assertEqual(len(sector_review.official_sector_closes(header + "\n".join(rows), target)), 8)
        bad_reports = [rows[:-1], rows + [rows[0]], [rows[0].replace("24-12-2026", "23-12-2026"), *rows[1:]],
                       [rows[0].replace(",101,1", ",NaN,1"), *rows[1:]]]
        for bad in bad_reports:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                sector_review.official_sector_closes(header + "\n".join(bad), target)

    def run_main(self, output, prices, stamp, official=None):
        class Series(dict):
            def dropna(self):
                return self

        frame = {symbol: {"Close": Series({datetime.fromisoformat(d): v
                                         for d, v in values.items()})}
                 for symbol, values in prices.items()}
        provider = SimpleNamespace(download=lambda *args, **kwargs: frame)
        log = io.StringIO()
        with patch.dict(sys.modules, {"yfinance": provider}), \
                patch.object(sector_review, "OUTPUT", output), \
                patch.object(sector_review, "fetch_official_sector_closes", \
                             return_value=official, side_effect=None if official else OSError("test: unavailable")), \
                patch.object(sector_review, "datetime", wraps=datetime) as clock, \
                redirect_stdout(log):
            clock.now.return_value = datetime.fromisoformat(stamp)
            sector_review.main()
        return log.getvalue()
