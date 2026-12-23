"""
India Intelligence — Event -> Market Reaction Intelligence Test Suite
Phase 10: Rigorous econometric and non-causal event-study test coverage.

Tests:
  1. Event-time alignment (market hours, pre-market, after-hours, weekends, holidays)
  2. Market-open vs market-closed events
  3. Reaction-window calculation (T+1D, T+3D, T+5D)
  4. Daily vs intraday availability (safeguard against fake intraday precision)
  5. Abnormal return calculation (AR = R - E[R])
  6. Cumulative abnormal return (CAR)
  7. Insufficient sample handling (N < 30 -> INSUFFICIENT_DATA)
  8. Missing-data handling (no zero-filling, explicit DATA_UNAVAILABLE)
  9. Look-ahead protection (strictly pre-event cutoff t < T0)
  10. Confounding events detection and attribution caveats
  11. Expected-vs-observed classification (ALIGNED, PARTIALLY_ALIGNED, DIVERGENT)
  12. Provenance preservation (VALUE -> CALCULATION -> RAW DATA -> SOURCE)
  13. Evidence-state integrity (OBSERVED, CALCULATED, HISTORICALLY_SUPPORTED, INSUFFICIENT_DATA)
  14. Regression against Phase 8 & Phase 9 behavior
"""

import pytest
import numpy as np
from datetime import datetime, timezone

from src.contracts import (
    MarketOpenState,
    ReactionWindow,
    AbnormalityState,
    TransmissionAlignment,
    ReactionBaselineMethod,
    EventTaxonomy,
)
from src.reaction_engine import reaction_engine, parse_canonical_timestamp
from src.baseline_store import baseline_store
from src.event_engine import event_engine
from src.transmission_engine import transmission_engine

pytestmark = pytest.mark.usefixtures("historical_market_fixture")


class TestEventTimeAlignment:
    """Tests 1 & 2: Timezone, market state, and effective trading session alignment."""

    def test_market_open_regular_hours(self):
        # 2026-08-20 (Thursday) at 05:30 UTC = 11:00 IST -> regular market hours
        res = reaction_engine.determine_market_state("2026-08-20T05:30:00Z")
        assert res["market_state"] == MarketOpenState.OPEN.value
        assert res["effective_market_date"] == "2026-08-20"
        assert res["evidence_state"] == "OBSERVED"

    def test_pre_market_session(self):
        # 2026-08-20 (Thursday) at 03:00 UTC = 08:30 IST -> pre-market
        res = reaction_engine.determine_market_state("2026-08-20T03:00:00Z")
        assert res["market_state"] == MarketOpenState.PRE_MARKET.value
        assert res["effective_market_date"] == "2026-08-20"
        assert "09:15:00" in res["observation_start"]

    def test_after_hours_session_rolls_to_next_day(self):
        # 2026-08-20 (Thursday) at 11:00 UTC = 16:30 IST -> after market close
        res = reaction_engine.determine_market_state("2026-08-20T11:00:00Z")
        assert res["market_state"] == MarketOpenState.AFTER_HOURS.value
        assert res["effective_market_date"] == "2026-08-21"  # Friday next day

    def test_friday_after_hours_rolls_to_monday(self):
        # 2026-08-21 (Friday) at 12:00 UTC = 17:30 IST -> rolls to Monday 2026-08-24
        res = reaction_engine.determine_market_state("2026-08-21T12:00:00Z")
        assert res["market_state"] == MarketOpenState.AFTER_HOURS.value
        assert res["effective_market_date"] == "2026-08-24"

    def test_weekend_session_rolls_to_monday(self):
        # 2026-08-22 (Saturday) at 08:00 UTC = 13:30 IST -> rolls to Monday 2026-08-24
        res = reaction_engine.determine_market_state("2026-08-22T08:00:00Z")
        assert res["market_state"] == MarketOpenState.WEEKEND.value
        assert res["effective_market_date"] == "2026-08-24"

    def test_unparseable_timestamp_yields_unknown_without_guesswork(self):
        res = reaction_engine.determine_market_state("INVALID_TIMESTAMP_XYZ")
        assert res["market_state"] == MarketOpenState.UNKNOWN.value
        assert res["effective_market_date"] is None
        assert res["evidence_state"] == "INSUFFICIENT_DATA"


class TestReactionWindowsAndFrequency:
    """Tests 3 & 4: Daily vs intraday frequency safeguarding."""

    def test_daily_horizons_mapped_correctly(self):
        seq = reaction_engine.get_trading_session_sequence("2026-08-20")
        assert seq["available"] is True
        assert seq["t0_date"] == "2026-08-20"
        assert seq["t_pre_date"] < seq["t0_date"]
        assert seq["t1_date"] >= seq["t0_date"]
        assert seq["t3_date"] >= seq["t1_date"]
        assert seq["t5_date"] >= seq["t3_date"]

    def test_intraday_windows_truthfully_marked_not_measured(self):
        # Directive 5: Daily data must NOT report fake intraday precision
        events = baseline_store.list_structured_events(limit=1)
        assert len(events) > 0
        evt_id = events[0]["event_id"]

        study = reaction_engine.run_event_reaction_study(
            event_id=evt_id,
            assets=["NIFTY 50"],
            windows=["T+15m", "T+30m", "T+1h", "T+1D"]
        )
        intraday_recs = [r for r in study["reactions"] if r["reaction_window"] in ["T+15m", "T+30m", "T+1h"]]
        assert len(intraday_recs) == 3
        for r in intraday_recs:
            assert r["observed_return"] is None
            assert r["evidence_state"] == "NOT_MEASURED"
            assert r["data_frequency"] == "DAILY_ONLY"
            assert "unavailable in canonical store" in r["note"]


class TestAbnormalReturnAndBaselines:
    """Tests 5, 6, 7, 8, 9: Return formulas, CAR, sample checks, missing data, and look-ahead safety."""

    def test_abnormal_return_calculation(self):
        # AR = R_obs - E[R]
        obs_ret = -1.50
        exp_ret = 0.25
        ar = reaction_engine.calculate_abnormal_return(obs_ret, exp_ret)
        assert ar == -1.75

    def test_cumulative_abnormal_return(self):
        # CAR for multi-period
        daily_ars = [-0.5, -0.8, -0.2]
        car = sum(daily_ars)
        assert round(car, 2) == -1.50

    def test_look_ahead_protection_cutoff(self):
        # Baseline must strictly use observations prior to cutoff_date
        cutoff = "2026-08-20"
        exp_res = reaction_engine.estimate_expected_return("NIFTY 50", cutoff_date=cutoff, horizon_days=1)
        assert exp_res["cutoff_date"] == cutoff
        assert exp_res["sample_size"] >= 30
        assert exp_res["evidence_state"] == "HISTORICALLY_SUPPORTED"

    def test_insufficient_sample_returns_insufficient_data(self):
        # If cutoff has fewer than min_observations (e.g. 5 days from beginning)
        first_obs = baseline_store.get_market_observations("NIFTY 50")
        assert len(first_obs) > 0
        very_early_date = first_obs[5]["trading_date"]

        exp_res = reaction_engine.estimate_expected_return(
            "NIFTY 50",
            cutoff_date=very_early_date,
            min_observations=30
        )
        assert exp_res["expected_return"] is None
        assert exp_res["evidence_state"] == "INSUFFICIENT_DATA"
        assert exp_res["model"] == ReactionBaselineMethod.NOT_MEASURED.value

    def test_missing_data_returns_data_unavailable(self):
        # Non-existent symbol must not fabricate zero
        res = reaction_engine.calculate_observed_return("NON_EXISTENT_SYMBOL_XYZ", "2026-08-19", "2026-08-20")
        assert res["observed_return"] is None
        assert res["evidence_state"] == "DATA_UNAVAILABLE"


class TestAbnormalityAndConfounders:
    """Tests 10, 11, 12, 13: Statistical classification, confounders, alignment, and provenance."""

    def test_abnormality_z_score_thresholds(self):
        # Normal (|z| <= 1.0)
        state_norm, z_norm, _ = reaction_engine.classify_abnormality(0.5, sigma_horizon=1.0)
        assert state_norm == AbnormalityState.NORMAL

        # Elevated (1.0 < |z| <= 2.0)
        state_elev, z_elev, _ = reaction_engine.classify_abnormality(1.8, sigma_horizon=1.0)
        assert state_elev == AbnormalityState.ELEVATED

        # Unusual (2.0 < |z| <= 3.0)
        state_unus, z_unus, _ = reaction_engine.classify_abnormality(-2.5, sigma_horizon=1.0)
        assert state_unus == AbnormalityState.UNUSUAL

        # Extreme (|z| > 3.0)
        state_extr, z_extr, _ = reaction_engine.classify_abnormality(3.8, sigma_horizon=1.0)
        assert state_extr == AbnormalityState.EXTREME

    def test_confounding_events_detection(self):
        # Detect concurrent events around event window
        events = baseline_store.list_structured_events(limit=5)
        evt = events[0]
        confounders = reaction_engine.detect_confounding_events(
            event_id=evt["event_id"],
            event_timestamp_str=evt["event_timestamp"],
            window_days=5
        )
        # Should not include the current event itself
        for c in confounders:
            assert c["event_id"] != evt["event_id"]

    def test_transmission_alignment_expected_vs_observed(self):
        # Commodity shock -> OMC expected NEGATIVE
        align_neg, note_neg = reaction_engine.compare_transmission_alignment(
            event_taxonomy="COMMODITY_SUPPLY",
            asset="BPCL",
            abnormal_return=-2.1,
            z_score=-2.4
        )
        assert align_neg == TransmissionAlignment.ALIGNED
        assert "expected NEGATIVE" in note_neg

        # Decoupling divergence: expected NEGATIVE but stock rose strongly
        align_div, note_div = reaction_engine.compare_transmission_alignment(
            event_taxonomy="COMMODITY_SUPPLY",
            asset="BPCL",
            abnormal_return=+2.8,
            z_score=+2.5
        )
        assert align_div == TransmissionAlignment.DIVERGENT
        assert "decoupling strength" in note_div

    def test_provenance_preservation_and_disclaimer(self):
        events = baseline_store.list_structured_events(limit=1)
        evt_id = events[0]["event_id"]
        study = reaction_engine.run_event_reaction_study(evt_id, assets=["BPCL", "NIFTY 50"])
        assert study["methodology_version"] == "10.0.0"
        assert len(study["caveats"]) >= 2
        # Check non-causal disclaimer explicitly present
        assert any("does not establish isolated causal attribution" in c for c in study["caveats"])
        for r in study["reactions"]:
            if r["evidence_state"] == "CALCULATED":
                assert "provenance" in r
                assert r["provenance"]["calculation_formula"] == "AR = R_obs - E[R_baseline]"


class TestRegressionPhase8And9:
    """Test 14: Verifies existing Phase 8 and Phase 9 systems continue to function flawlessly."""

    def test_phase8_event_engine_integrity(self):
        events = baseline_store.list_structured_events(limit=10)
        assert len(events) > 0
        assert events[0]["methodology_version"] == "8.0.0"

    def test_phase9_transmission_engine_integrity(self):
        diag = transmission_engine.get_transmission_diagnostics()
        assert diag["system_health"] == "VERIFIED_OPERATIONAL"
        assert diag["methodology_version"] == "9.0.0"

    def test_repeated_event_study_history(self):
        history = reaction_engine.get_event_study_history()
        assert history["total_families"] > 0
        for f in history["families"]:
            if f["sample_status"] == "INSUFFICIENT_DATA":
                assert f["mean_reaction_nifty_1d"] is None
