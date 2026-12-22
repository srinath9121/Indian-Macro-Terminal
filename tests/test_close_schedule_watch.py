from datetime import UTC, datetime
import unittest

from scripts.close_schedule_watch import query_floor


class ScheduleWatchTests(unittest.TestCase):
    def test_evening_trading_day_has_utc_query_floor(self):
        self.assertEqual(query_floor(datetime(2026, 12, 17, 15, 7, tzinfo=UTC)),
                         "2026-12-17T10:30:00Z")
        self.assertEqual(query_floor(datetime(2027, 1, 4, 16, tzinfo=UTC)),
                         "2027-01-04T10:30:00Z")

    def test_early_holidays_weekends_and_unknown_calendar_do_not_alert(self):
        for moment in (datetime(2026, 12, 17, 14, 59, tzinfo=UTC),
                       datetime(2026, 12, 19, 16, tzinfo=UTC),
                       datetime(2026, 12, 25, 16, tzinfo=UTC),
                       datetime(2027, 1, 26, 16, tzinfo=UTC),
                       datetime(2028, 1, 4, 16, tzinfo=UTC)):
            with self.subTest(moment=moment):
                self.assertEqual(query_floor(moment), "")
