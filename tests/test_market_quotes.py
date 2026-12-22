from datetime import datetime, UTC
import unittest

from src.market_quotes import build_quote_view


class QuoteViewTests(unittest.TestCase):
    def setUp(self):
        self.at = datetime(2026, 12, 17, 14, 30, tzinfo=UTC)
        self.row = {"quote_source": "yahoo_daily", "price": 25660.25, "observed_on": "2026-12-17"}

    def test_date_is_not_a_quote_time_or_live_claim(self):
        view = build_quote_view({"NIFTY": self.row}, self.at)
        row = view["quotes"][0]
        self.assertEqual((row["source"], row["kind"], row["observed_on"]), ("Yahoo Finance", "daily_bar", "2026-12-17"))
        self.assertIsNone(row["quote_time"])
        self.assertIsNone(row["pct_change"])
        self.assertEqual(view["market_state"], "closed")
        self.assertEqual(view["expected_close_session"], "2026-12-17")

    def test_pre_close_weekend_and_unknown_calendar(self):
        for at, state, session in [
            (datetime(2026, 12, 17, 5, tzinfo=UTC), "open", "2026-12-16"),
            (datetime(2026, 12, 19, 5, tzinfo=UTC), "closed", "2026-12-18"),
            (datetime(2027, 1, 4, 5, tzinfo=UTC), "open", "2027-01-01"),
            (datetime(2027, 1, 26, 5, tzinfo=UTC), "closed", "2027-01-25"),
            (datetime(2028, 1, 4, 5, tzinfo=UTC), "unknown", None),
        ]:
            with self.subTest(at=at):
                view = build_quote_view({}, at)
                self.assertEqual((view["market_state"], view["expected_close_session"]), (state, session))

    def test_never_displays_unknown_or_invalid_quote_values(self):
        for row in [{"price": 26000}, {**self.row, "price": False}, {**self.row, "price": float("inf")}]:
            self.assertEqual(build_quote_view({"NIFTY": row}, self.at)["quotes"], [])

    def test_nse_without_clock_time_and_future_session(self):
        row = {"quote_source": "nse_snapshot", "price": 25660.25, "observed_on": "2026-12-18",
               "timestamp": "2026-12-17T19:55:00+05:30"}
        quote = build_quote_view({"NIFTY": row}, self.at)["quotes"][0]
        self.assertIsNone(quote["observed_on"])
        self.assertIsNone(quote["quote_time"])
