"""
India Strategic Economic & Market Intelligence Terminal — Phase 8 Global Event Intelligence Test Suite
Covers:
  1. Article vs Event deduplication & grouping
  2. Event parsing & malformed handling
  3. Taxonomy & Subtype classification
  4. Magnitude extraction (quantitative vs qualitative)
  5. Source authority & Conflicting sources handling
  6. Multi-factor India relevance scoring
  7. Novelty & lifecycle state tracking
  8. Non-causal market context & Co-movement disclaimer
  9. Phase 6 anomaly & Phase 7 scenario integration
  10. Historical analogue matching & Point-in-time discipline
  11. Resilience, snapshot fallback & zero-event handling
  12. Strict non-causal and no buy/sell signal verification
"""

import pytest
import os
import json
from datetime import datetime, timezone

from src.contracts import (
    EventTaxonomy,
    EventSubtype,
    EventNovelty,
    EventSeverity,
    EventSourceQuality,
    SourceConsensusState,
    IndiaRelevanceLevel,
    EventEvidenceState,
    EventLifecycleState,
    EventSourceCitation,
    StructuredEventRecord,
)
from src.event_engine import GlobalEventEngine, event_engine, event_report_snapshot, METHODOLOGY_VERSION
from src.baseline_store import baseline_store
from src.gdelt_fetcher import GDELTFetcher


@pytest.fixture
def test_engine():
    return GlobalEventEngine()


# ── 1. ARTICLE PARSING & NORMALIZATION ────────────────────────────────────────
def test_normalize_valid_article(test_engine):
    raw = {
        "title": "Federal Reserve raises target rate by 25 bps amid persistent inflation",
        "url": "https://www.federalreserve.gov/newsevents/pressreleases/monetary20240501a.htm",
        "domain": "federalreserve.gov",
        "seendate": "20240501T180000Z",
        "sourcecountry": "USA",
        "tone": -1.5
    }
    cit = test_engine.normalize_article(raw)
    assert cit.title == raw["title"]
    assert cit.quality == EventSourceQuality.PRIMARY
    assert cit.is_primary is True
    assert cit.domain == "federalreserve.gov"
    assert cit.tone == -1.5
    assert cit.published_at == "2024-05-01T18:00:00+00:00"


def test_normalize_malformed_article(test_engine):
    raw = {
        "title": "   Oil tankers divert from Red Sea chokepoint   ",
        "url": "",
        "domain": "",
        "tone": "corrupted_string"
    }
    cit = test_engine.normalize_article(raw)
    assert cit.title == "Oil tankers divert from Red Sea chokepoint"
    assert cit.tone == 0.0
    assert cit.quality == EventSourceQuality.AGGREGATOR
    assert cit.is_primary is False
    assert cit.published_at is None


@pytest.mark.parametrize("value", ["", "20260230T120000Z", "2026-02-30", "29990101T000000Z", "2026-02-01T10:00:00"])
def test_normalization_does_not_invent_report_date(test_engine, value):
    citation = test_engine.normalize_article({"title": "Undated report", "date": value})
    assert citation.published_at is None


def test_undated_primary_event_is_only_cached(test_engine):
    citation = test_engine.normalize_article({"title": "Undated report", "domain": "rbi.org.in"})
    event = test_engine.build_structured_event("undated", [citation])
    assert event.event_timestamp == ""
    assert event.first_seen_timestamp == ""
    assert event.last_seen_timestamp == ""
    assert event.freshness.value == "CACHED"


def test_legacy_event_does_not_expose_invented_datetime():
    event = event_report_snapshot({
        "methodology_version": "8.0.0",
        "event_timestamp": "2026-12-23T07:00:00+00:00",
        "freshness": "LIVE",
        "sources": [{"published_at": "2026-12-23T07:00:00+00:00"}],
    })
    assert event["event_timestamp"] == ""
    assert event["sources"][0]["published_at"] is None
    assert event["freshness"] == "CACHED"


def test_legacy_compact_and_new_iso_dates_are_preserved():
    for version, value in [("8.0.0", "20240501T180000Z"), (METHODOLOGY_VERSION, "2024-05-01T18:00:00+00:00")]:
        event = event_report_snapshot({"methodology_version": version, "freshness": "LIVE",
                                       "sources": [{"published_at": value}]})
        assert event["event_timestamp"] == "2024-05-01T18:00:00+00:00"
        assert event["freshness"] == "CACHED"


def test_events_api_reports_cached_or_unavailable_without_live_claim(monkeypatch):
    import asyncio
    from unittest.mock import AsyncMock
    from src.server import get_global_events

    event = {"methodology_version": "8.0.0", "freshness": "LIVE",
             "event_timestamp": "2026-12-23T07:00:00+00:00",
             "sources": [{"published_at": "20240501T180000Z"}]}
    monkeypatch.setattr(baseline_store, "list_structured_events", lambda **_: [event])
    response = asyncio.run(get_global_events())
    assert response["freshness"] == "CACHED"
    assert response["events"][0]["event_timestamp"] == "2024-05-01T18:00:00+00:00"
    monkeypatch.setattr(baseline_store, "list_structured_events", lambda **_: [])
    monkeypatch.setattr(event_engine, "process_and_sync_events", AsyncMock(return_value=[]))
    response = asyncio.run(get_global_events())
    assert response["freshness"] == "UNAVAILABLE"
    assert response["events"] == []


# ── 2. ARTICLE VS EVENT DEDUPLICATION ─────────────────────────────────────────
def test_group_articles_into_events_deduplication(test_engine):
    # 3 distinct articles covering the same underlying Red Sea shipping event
    citations = [
        EventSourceCitation(
            source_id="s1",
            source_name="reuters.com",
            url="https://reuters.com/world/shipping-halt",
            quality=EventSourceQuality.HIGH_QUALITY_SECONDARY,
            title="Red Sea shipping attacks force maritime vessels to divert via Cape",
            domain="reuters.com"
        ),
        EventSourceCitation(
            source_id="s2",
            source_name="bloomberg.com",
            url="https://bloomberg.com/news/red-sea-freight",
            quality=EventSourceQuality.HIGH_QUALITY_SECONDARY,
            title="Red Sea shipping disruption diverts commercial vessels around Africa",
            domain="bloomberg.com"
        ),
        EventSourceCitation(
            source_id="s3",
            source_name="ft.com",
            url="https://ft.com/red-sea-crisis",
            quality=EventSourceQuality.HIGH_QUALITY_SECONDARY,
            title="Maritime freight rates soar as Red Sea shipping corridor remains closed",
            domain="ft.com"
        ),
        # Distinct unrelated event
        EventSourceCitation(
            source_id="s4",
            source_name="federalreserve.gov",
            url="https://federalreserve.gov/policy",
            quality=EventSourceQuality.PRIMARY,
            title="Federal Reserve holds benchmark rate steady at 5.25 percent",
            domain="federalreserve.gov",
            is_primary=True
        )
    ]

    groups = test_engine.group_articles_into_events(citations)
    # The 3 Red Sea articles should be grouped into 1 underlying event, Fed rate in another
    assert len(groups) == 2
    red_sea_group = [g for g in groups if any("Red Sea" in c.title for c in g)][0]
    fed_group = [g for g in groups if any("Federal Reserve" in c.title for c in g)][0]

    assert len(red_sea_group) == 3
    assert len(fed_group) == 1


# ── 3. TAXONOMY & SUBTYPE CLASSIFICATION ──────────────────────────────────────
def test_classify_monetary_policy(test_engine):
    tax, sub, conf = test_engine.classify_event("Federal Reserve hikes rate by 25 bps")
    assert tax == EventTaxonomy.MONETARY_POLICY
    assert sub == EventSubtype.RATE_HIKE
    assert conf >= 0.5


def test_classify_commodity_supply(test_engine):
    tax, sub, conf = test_engine.classify_event("OPEC announces surprise crude oil production cut")
    assert tax == EventTaxonomy.COMMODITY_SUPPLY
    assert sub == EventSubtype.OIL_SUPPLY_CUT


def test_classify_shipping_logistics(test_engine):
    tax, sub, conf = test_engine.classify_event("Drone strike on container vessel at Bab-el-Mandeb chokepoint")
    assert tax == EventTaxonomy.SHIPPING_LOGISTICS
    assert sub == EventSubtype.SHIPPING_ROUTE_DISRUPTION


def test_classify_unknown(test_engine):
    tax, sub, conf = test_engine.classify_event("Local community library opens new reading wing")
    assert tax == EventTaxonomy.OTHER
    assert sub == EventSubtype.UNKNOWN


# ── 4. MAGNITUDE EXTRACTION ───────────────────────────────────────────────────
def test_extract_observable_magnitude(test_engine):
    val, unit, basis = test_engine.extract_magnitude("RBI hikes repo rate by 50 bps")
    assert val == 50.0
    assert unit == "bps"
    assert basis == "OBSERVED_IN_STATEMENT"

    val_oil, unit_oil, basis_oil = test_engine.extract_magnitude("OPEC+ agrees on 500k bpd supply reduction")
    assert val_oil == 500_000.0
    assert unit_oil == "bpd"

    val_qual, unit_qual, basis_qual = test_engine.extract_magnitude("Tensions simmer along maritime navigation lines")
    assert val_qual is None
    assert basis_qual == "QUALITATIVE_MAGNITUDE"


# ── 5. SOURCE QUALITY & CONFLICTING SOURCES ───────────────────────────────────
def test_source_consensus_confirmed(test_engine):
    citations = [
        EventSourceCitation(
            source_id="c1", source_name="reuters.com", url="http://r.com",
            quality=EventSourceQuality.HIGH_QUALITY_SECONDARY,
            title="OPEC agrees to roll over existing oil quotas", domain="reuters.com", tone=-1.0
        ),
        EventSourceCitation(
            source_id="c2", source_name="bloomberg.com", url="http://b.com",
            quality=EventSourceQuality.HIGH_QUALITY_SECONDARY,
            title="OPEC ministers confirm rollover of current oil quotas", domain="bloomberg.com", tone=-1.2
        )
    ]
    evt = test_engine.build_structured_event("evt_001", citations)
    assert evt.consensus_state == SourceConsensusState.CONSENSUS_CONFIRMED
    assert evt.source_count == 2
    assert evt.source_quality == EventSourceQuality.HIGH_QUALITY_SECONDARY


def test_conflicting_sources_marked(test_engine):
    # Two reports with contradictory sentiment/tone
    citations = [
        EventSourceCitation(
            source_id="c1", source_name="sourceA.com", url="http://a.com",
            quality=EventSourceQuality.SECONDARY,
            title="Peace talks resume with strong ceasefire prospects", domain="sourceA.com", tone=6.5
        ),
        EventSourceCitation(
            source_id="c2", source_name="sourceB.com", url="http://b.com",
            quality=EventSourceQuality.SECONDARY,
            title="Ceasefire talks collapse into renewed artillery strikes", domain="sourceB.com", tone=-6.5
        )
    ]
    evt = test_engine.build_structured_event("evt_002", citations)
    assert evt.consensus_state == SourceConsensusState.CONFLICTING_SOURCES
    assert evt.evidence_state == EventEvidenceState.CONFLICTING_SOURCES


# ── 6. INDIA RELEVANCE SCORING ────────────────────────────────────────────────
def test_india_relevance_high_crude_shipping(test_engine):
    title = "Maritime strikes in Red Sea cause Brent crude price spike and shipping reroute"
    rel = test_engine.compute_india_relevance(
        taxonomy=EventTaxonomy.SHIPPING_LOGISTICS,
        subtype=EventSubtype.SHIPPING_ROUTE_DISRUPTION,
        text=title,
        countries=["YE", "IN"]
    )
    assert rel.score >= 60.0
    assert rel.level in [IndiaRelevanceLevel.HIGH, IndiaRelevanceLevel.MEDIUM]
    assert "BRENT" in rel.commodity_linkage
    assert "MARITIME_CHOKEPOINTS" in rel.trade_linkage
    assert len(rel.affected_sectors) > 0
    assert "CAD" in rel.rationale or "crude" in rel.rationale.lower()


def test_india_relevance_low_isolated(test_engine):
    title = "Municipal election results announced in Reykjavik Iceland"
    rel = test_engine.compute_india_relevance(
        taxonomy=EventTaxonomy.ELECTION,
        subtype=EventSubtype.GENERAL_POLICY,
        text=title,
        countries=["IS"]
    )
    assert rel.score < 20.0
    assert rel.level in [IndiaRelevanceLevel.LOW, IndiaRelevanceLevel.NONE, IndiaRelevanceLevel.UNKNOWN]


# ── 7. NON-CAUSAL MARKET CONTEXT ──────────────────────────────────────────────
def test_market_context_non_causal(test_engine):
    citations = [
        EventSourceCitation(
            source_id="c1", source_name="reuters.com", url="http://r.com",
            quality=EventSourceQuality.HIGH_QUALITY_SECONDARY,
            title="Brent crude surges amid supply pipeline shutdown in Middle East",
            domain="reuters.com"
        )
    ]
    evt = test_engine.build_structured_event("evt_003", citations)
    mkt = evt.market_context
    assert mkt is None
    assert "not measured" in evt.why_breakdown["market_co_movement_note"].lower()
    assert "causal proof" in evt.why_breakdown["uncertainty_and_limitations"][0].lower()

    # Verify no BUY/SELL recommendations anywhere in event
    dumped = json.dumps(evt.why_breakdown)
    assert "buy" not in dumped.lower()
    assert "sell" not in dumped.lower()


# ── 8. PHASE 6 ANOMALY & PHASE 7 SCENARIO INTEGRATION ─────────────────────────
def test_cross_phase_integrations(test_engine):
    citations = [
        EventSourceCitation(
            source_id="c1", source_name="bloomberg.com", url="http://b.com",
            quality=EventSourceQuality.HIGH_QUALITY_SECONDARY,
            title="OPEC crude oil supply outage impacts global spot markets",
            domain="bloomberg.com"
        )
    ]
    evt = test_engine.build_structured_event("evt_004", citations)
    # Check Phase 6 anomaly context
    assert evt.anomaly_context is None

    # Check Phase 7 scenario context
    assert evt.scenario_relevance is not None
    assert evt.scenario_relevance["applicable_scenario_variable"] == "BRENT_CRUDE"

    # Check Historical Analogue
    assert evt.historical_analogue is not None
    assert "limitations" in evt.historical_analogue


# ── 9. PERSISTENCE & SQLITE RETRIEVAL ─────────────────────────────────────────
def test_baseline_store_persistence(test_engine):
    citations = [
        EventSourceCitation(
            source_id="cit_pers_1", source_name="rbi.org.in", url="https://rbi.org.in/press",
            quality=EventSourceQuality.PRIMARY,
            title="RBI Monetary Policy Committee keeps repo rate unchanged at 6.50%",
            domain="rbi.org.in", is_primary=True
        )
    ]
    evt = test_engine.build_structured_event("evt_test_pers_101", citations)

    evt_dict = {
        "event_id": evt.event_id,
        "title": evt.title,
        "description": evt.description,
        "event_type": evt.event_type.value,
        "event_subtype": evt.event_subtype.value,
        "novelty": evt.novelty.value,
        "severity": evt.severity.value,
        "event_timestamp": evt.event_timestamp,
        "first_seen_timestamp": evt.first_seen_timestamp,
        "last_seen_timestamp": evt.last_seen_timestamp,
        "geography": evt.geography,
        "countries": evt.countries,
        "entities": evt.entities,
        "commodities": evt.commodities,
        "currencies": evt.currencies,
        "sectors": evt.sectors,
        "magnitude": 6.50,
        "magnitude_unit": "%",
        "magnitude_basis": "OBSERVED",
        "source_count": evt.source_count,
        "source_quality": evt.source_quality.value,
        "consensus_state": evt.consensus_state.value,
        "india_relevance": {
            "level": evt.india_relevance.level.value,
            "score": evt.india_relevance.score,
            "commodity_linkage": evt.india_relevance.commodity_linkage,
            "fx_linkage": evt.india_relevance.fx_linkage,
            "trade_linkage": evt.india_relevance.trade_linkage,
            "policy_linkage": evt.india_relevance.policy_linkage,
            "affected_sectors": evt.india_relevance.affected_sectors,
            "rationale": evt.india_relevance.rationale,
            "methodology": evt.india_relevance.methodology
        },
        "lifecycle_state": evt.lifecycle_state.value,
        "persistence_note": evt.persistence_note,
        "market_context": {
            "brent_return_1d": 0.0,
            "usdinr_return_1d": 0.0,
            "causal_disclaimer": "Non-causal temporal co-movement only."
        },
        "anomaly_context": evt.anomaly_context,
        "scenario_relevance": evt.scenario_relevance,
        "historical_analogue": evt.historical_analogue,
        "cluster_id": None,
        "evidence_state": evt.evidence_state.value,
        "freshness": evt.freshness.value,
        "methodology_version": "8.0.0",
        "why_breakdown": evt.why_breakdown,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "sources": [
            {
                "source_id": s.source_id,
                "source_name": s.source_name,
                "url": s.url,
                "quality": s.quality.value,
                "published_at": s.published_at,
                "title": s.title,
                "domain": s.domain,
                "tone": s.tone,
                "is_primary": s.is_primary
            } for s in evt.sources
        ]
    }

    # Save
    saved = baseline_store.save_structured_event(evt_dict)
    assert saved is True

    # Retrieve
    retrieved = baseline_store.get_structured_event("evt_test_pers_101")
    assert retrieved is not None
    assert retrieved["event_id"] == "evt_test_pers_101"
    assert retrieved["title"] == evt.title
    assert len(retrieved["sources"]) == 1
    assert retrieved["sources"][0]["domain"] == "rbi.org.in"

    # List
    listed = baseline_store.list_structured_events(limit=10, event_type=EventTaxonomy.MONETARY_POLICY.value)
    assert len(listed) >= 1
    assert any(e["event_id"] == "evt_test_pers_101" for e in listed)


# ── 10. SYSTEM DIAGNOSTICS & TELEMETRY ────────────────────────────────────────
def test_event_diagnostics():
    diag = baseline_store.get_event_diagnostics()
    assert "total_events" in diag
    assert "india_relevant_count" in diag
    assert "events_per_category" in diag
    assert "events_per_source_quality" in diag
    assert isinstance(diag["total_events"], int)


@pytest.mark.parametrize("version", ["8.0.0", METHODOLOGY_VERSION])
def test_cached_event_routes_strip_unverified_context_without_mutating_store(monkeypatch, version):
    import asyncio
    from src.server import get_global_events, get_event_inspector, get_event_by_id, get_india_relevant_events

    source = {"published_at": "20240501T180000Z", "title": "Source report"}
    event = {
        "event_id": "legacy", "title": "Oil supply report", "methodology_version": version,
        "sources": [source], "india_relevance": {"level": "HIGH"},
        "market_context": {"vix_level": 14.8, "brent_return_1d": 1.85,
                           "temporal_co_movement_note": "Observed Brent +1.85%"},
        "anomaly_context": {"asset": "GENERAL", "composite_score": 1.25, "severity": "WATCH"},
        "why_breakdown": {"market_co_movement_note": "Observed Brent +1.85%",
                          "classification_basis": "Supply report"},
        "scenario_relevance": {"applicable_scenario_variable": "BRENT_CRUDE"},
    }
    monkeypatch.setattr(baseline_store, "list_structured_events", lambda **_: [event])
    monkeypatch.setattr(baseline_store, "get_structured_event", lambda _: event)
    outputs = [
        asyncio.run(get_global_events())["events"][0],
        asyncio.run(get_india_relevant_events())["events"][0],
        asyncio.run(get_event_inspector("legacy")),
        asyncio.run(get_event_by_id("legacy")),
    ]
    for result in [event_report_snapshot(event), *outputs]:
        assert result["market_context"] is None
        assert result["anomaly_context"] is None
        assert "not measured" in result["why_breakdown"]["market_co_movement_note"].lower()
        assert result["why_breakdown"]["classification_basis"] == "Supply report"
        assert result["sources"][0]["title"] == "Source report"
        assert result["scenario_relevance"]["applicable_scenario_variable"] == "BRENT_CRUDE"
    assert event["market_context"]["vix_level"] == 14.8
    assert event["anomaly_context"]["composite_score"] == 1.25
    assert event["why_breakdown"]["market_co_movement_note"] == "Observed Brent +1.85%"
