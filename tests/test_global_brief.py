"""Deterministic, offline tests for publisher briefs."""
import unittest
from datetime import UTC, datetime, timedelta
from unittest.mock import Mock
from xml.sax.saxutils import escape

from src.global_brief import BriefCache, SOURCES, parse_feed

NOW = datetime(2027, 1, 2, 3, 30, tzinfo=UTC)


def rss(*articles):
    body = "".join(f"<item><title>{escape(title)}</title><link>{escape(link)}</link>"
                   f"<pubDate>{escape(date)}</pubDate></item>" for title, link, date in articles)
    return f"<rss version='2.0'><channel>{body}</channel></rss>".encode()


FED_TODAY = ("Policy release example", "https://www.federalreserve.gov/newsevents/pressreleases/monetary20270101a.htm",
             "Fri, 01 Jan 2027 20:00:00 GMT")
FED_WEEK = ("Meeting notes example", "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261230a.htm",
            "Wed, 30 Dec 2026 19:00:00 GMT")
EIA_WEEK = ("Global crude oil example", "https://www.eia.gov/todayinenergy/detail.php?id=111",
            "Wed, 30 Dec 2026 09:00:00 EST")


class BriefTests(unittest.TestCase):
    def test_today_and_week_are_separate_india_date_windows(self):
        payloads = {"fed": rss(FED_TODAY, FED_WEEK), "eia": rss(EIA_WEEK)}
        fetch = Mock(side_effect=lambda source: payloads[source.id])
        cache = BriefCache(fetcher=fetch)
        today = cache.view("today", NOW)
        week = cache.view("week", NOW)
        self.assertEqual(today["start_on"], "2027-01-02")
        self.assertEqual(today["end_on"], "2027-01-02")
        self.assertEqual([row["title"] for row in today["items"]], [FED_TODAY[0]])
        self.assertEqual(week["start_on"], "2026-12-26")
        self.assertEqual(week["end_on"], "2027-01-01")
        self.assertEqual({row["title"] for row in week["items"]}, {FED_WEEK[0], EIA_WEEK[0]})
        self.assertEqual(fetch.call_count, 2)  # shared source cache, no duplicate requests

    def test_source_failure_preserves_good_source_and_last_valid_week(self):
        fetch = Mock(side_effect=[rss(FED_TODAY), rss(EIA_WEEK), rss(FED_TODAY), OSError("temporary")])
        cache = BriefCache(fetcher=fetch, success_ttl=timedelta(minutes=30))
        self.assertEqual(cache.view("week", NOW)["status"], "ready")
        later = NOW + timedelta(minutes=31)
        week = cache.view("week", later)
        self.assertEqual(week["status"], "partial")
        self.assertEqual([r["title"] for r in week["items"]], [EIA_WEEK[0]])
        self.assertTrue(week["items"][0]["cached"])
        self.assertEqual(cache.view("today", later)["status"], "partial")
        self.assertEqual(fetch.call_count, 4)

    def test_both_fail_no_claim_that_nothing_happened(self):
        cache = BriefCache(fetcher=Mock(side_effect=OSError("temporary")))
        self.assertEqual(cache.view("today", NOW)["status"], "unavailable")
        self.assertEqual(cache.view("week", NOW)["items"], [])

    def test_spoofed_links_future_dates_and_duplicates_are_excluded(self):
        invalid = ("Spoof", "https://federalreserve.gov.example/newsevents/pressreleases/monetary20270102a.htm",
                   FED_TODAY[2])
        future = ("Future", FED_WEEK[1], "Sun, 03 Jan 2027 12:00:00 GMT")
        bad = ("No date", FED_WEEK[1], "invalid")
        result = parse_feed(rss(FED_TODAY, FED_TODAY, invalid, future, bad), SOURCES[0], NOW)
        self.assertEqual([r["title"] for r in result], [FED_TODAY[0]])

    def test_non_rss_or_all_invalid_items_is_failure(self):
        for payload in (b"<html>Access denied</html>", rss(("bad", "https://example.com", "invalid"))):
            with self.assertRaises(ValueError):
                parse_feed(payload, SOURCES[0], NOW)

    def test_failed_source_has_bounded_retry(self):
        fetch = Mock(side_effect=OSError("unavailable"))
        cache = BriefCache(fetcher=fetch)
        cache.view("today", NOW)
        cache.view("week", NOW + timedelta(minutes=1))
        self.assertEqual(fetch.call_count, 2)


class EvidenceTests(unittest.TestCase):
    def test_comparison_uses_last_before_and_first_after_not_same_day(self):
        from src.global_brief import parse_observations, compare_evidence
        data = parse_observations(b"observation_date,DEXINUS,DCOILBRENTEU\n2026-12-28,91,90\n2026-12-30,92,100\n2026-12-31,93,88\n2027-01-01,94,95\n", NOW.date())
        event = {"published_on": "2026-12-30", "source_id": "eia", "title": "Crude oil update"}
        result = compare_evidence(event, data)
        self.assertEqual(result["before"], {"date": "2026-12-28", "value": 90.0})
        self.assertEqual(result["after"], {"date": "2026-12-31", "value": 88.0})
        self.assertEqual(result["direction"], "fell")
        self.assertAlmostEqual(result["change_pct"], -2.22, places=2)

    def test_no_post_observation_does_not_look_like_zero_change(self):
        from src.global_brief import parse_observations, compare_evidence
        data = parse_observations(b"observation_date,DEXINUS,DCOILBRENTEU\n2026-12-24,92.84,90.11\n2026-12-29,,88.09\n2027-01-02,93,100\n", NOW.date())
        event = {"published_on": "2026-12-30", "source_id": "eia", "title": "Oil update"}
        self.assertEqual(compare_evidence(event, data)["status"], "awaiting")
        event["source_id"] = "fed"
        self.assertEqual(compare_evidence(event, data)["status"], "awaiting")
        event.update(source_id="eia", title="Natural gas pipeline")
        self.assertEqual(compare_evidence(event, data)["status"], "not_tracked")

    def test_bad_or_duplicate_observation_is_not_used(self):
        from src.global_brief import parse_observations, compare_evidence
        with self.assertRaises(ValueError):
            parse_observations(b"wrong,header\n2026-12-31,1", NOW.date())
        with self.assertRaises(ValueError):
            parse_observations(b"observation_date,DEXINUS,DCOILBRENTEU\n2026-12-31,1,2\n2026-12-31,2,3", NOW.date())
        data = parse_observations(b"observation_date,DEXINUS,DCOILBRENTEU\n2026-12-30,NaN,-1\n2026-12-31,,\n", NOW.date())
        self.assertEqual(data, {"DEXINUS": {}, "DCOILBRENTEU": {}})

    def test_relisted_same_release_does_not_become_todays_news(self):
        relisted = (FED_WEEK[0], FED_WEEK[1], FED_TODAY[2])
        fetch = Mock(side_effect=[rss(FED_WEEK), rss(EIA_WEEK), rss(relisted), rss()])
        cache = BriefCache(fetcher=fetch, success_ttl=timedelta(minutes=1))
        cache.view("week", NOW)
        later = NOW + timedelta(minutes=2)
        self.assertEqual(cache.view("today", later)["items"], [])
        self.assertEqual({r["title"] for r in cache.view("week", later)["items"]}, {FED_WEEK[0], EIA_WEEK[0]})

    def test_evidence_failure_does_not_hide_releases(self):
        fetch = Mock(side_effect=[rss(FED_TODAY), rss(EIA_WEEK)])
        cache = BriefCache(fetcher=fetch, evidence_fetcher=Mock(side_effect=OSError("down")))
        result = cache.view("today", NOW)
        self.assertEqual(result["status"], "ready")
        self.assertEqual(result["items"][0]["evidence"]["status"], "unavailable")

    def test_irrelevant_local_gas_story_is_not_a_global_signal(self):
        local = ("US natural gas pipeline exports to Mexico", "https://www.eia.gov/todayinenergy/detail.php?id=222", EIA_WEEK[2])
        global_gas = ("Global LNG exports increase", "https://www.eia.gov/todayinenergy/detail.php?id=333", EIA_WEEK[2])
        rows = parse_feed(rss(local, global_gas), SOURCES[1], NOW)
        self.assertEqual([row["title"] for row in rows], [global_gas[0]])

    def test_feed_duplicate_variants_keep_original_date(self):
        relisted = (EIA_WEEK[0], EIA_WEEK[1] + "&utm_source=news", FED_TODAY[2])
        rows = parse_feed(rss(relisted, EIA_WEEK), SOURCES[1], NOW)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["published_on"], "2026-12-30")
