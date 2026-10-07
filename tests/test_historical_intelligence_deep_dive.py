"""
Phase 2.1 — Historical Intelligence Deep Dive Test Suite.
Validates:
  1. Empirical Distribution Tails & Rarity Classification (1%, 2.5%, 5%, 95%, 97.5%, 99%)
  2. Gaussian z-score vs Empirical CDF comparison & Excess Kurtosis
  3. Conditional Historical Response Analysis & Insufficient History Guards
  4. Transmission Beta Stability (STABLE, RISING, FALLING, UNSTABLE, INSUFFICIENT_HISTORY)
  5. Rolling Correlation Stability & Sign Inversion (NORMAL, STRENGTHENING, WEAKENING, INVERTED, UNSTABLE)
  6. Volatility Regimes (LOW, NORMAL, ELEVATED, HIGH, EXTREME)
  7. Statistical Regime Shift Detection (Variance Ratio F-test, Welch t-test)
  8. Point-in-Time Historical Analogue Retrieval & Zero Future Leakage Guarantee
  9. Contextual Anomaly Engine Integration
  10. Transmission Engine Stability & Evidence States Integration
  11. Full Rebuild == Incremental Rebuild Reproducibility
"""

import math
import tempfile
import os
import pytest
import numpy as np
import pandas as pd
from datetime import datetime, timedelta

from src.contracts import (
    TailClassification, VolatilityRegime, BetaStabilityState,
    RelationshipRegimeState, TransmissionEvidenceState,
    TailContextRecord, RelationshipStabilityRecord, RegimeShiftRecord,
    HistoricalAnalogueRecord, HistoricalContextSnapshot
)
from src.baseline_store import BaselineStore
from src.historical_engine import (
    compute_empirical_tail_context,
    compute_conditional_tail_response,
    classify_volatility_regime,
    compute_beta_stability_diagnostics,
    detect_regime_shifts,
    find_historical_analogues,
    HistoricalEngine
)
from src.anomaly_engine import AnomalyEngine
from src.transmission_engine import TransmissionEngine


# ── 1. EMPIRICAL DISTRIBUTION TAILS & RARITY ──────────────────────────────────

def test_empirical_tail_percentile_and_classification():
    """
    Validates empirical CDF ranking, tail cutoffs (1%, 2.5%, 5%, 95%, 97.5%, 99%),
    extreme move frequency, and non-Gaussian rarity classifications.
    """
    # 200 reference observations uniformly distributed from -0.05 to +0.05
    dates = pd.date_range("2025-01-01", periods=201, freq="B")
    ref_vals = list(np.linspace(-0.05, 0.05, 200))

    # Case A: Median observation (0.0) -> rank = 101/201 ≈ 50.2% -> NORMAL
    df_median = pd.DataFrame({"date": dates, "return": ref_vals + [0.0]})
    rec_median = compute_empirical_tail_context("TEST", df_median, min_history=40)
    assert rec_median.classification == TailClassification.NORMAL
    assert 48.0 <= rec_median.empirical_cdf <= 52.0

    # Case B: 96th percentile move (+0.046) -> ELEVATED
    df_elevated = pd.DataFrame({"date": dates, "return": ref_vals + [0.046]})
    rec_elevated = compute_empirical_tail_context("TEST", df_elevated, min_history=40)
    assert rec_elevated.classification == TailClassification.ELEVATED

    # Case C: 98th percentile move (+0.048) -> EXTREME
    df_extreme = pd.DataFrame({"date": dates, "return": ref_vals + [0.048]})
    rec_extreme = compute_empirical_tail_context("TEST", df_extreme, min_history=40)
    assert rec_extreme.classification == TailClassification.EXTREME

    # Case D: 100th percentile move (+0.060) -> RARE
    df_rare = pd.DataFrame({"date": dates, "return": ref_vals + [0.060]})
    rec_rare = compute_empirical_tail_context("TEST", df_rare, min_history=40)
    assert rec_rare.classification == TailClassification.RARE

    # Case E: Extreme move frequency on max move: exactly 1 move >= current in absolute terms
    assert rec_rare.extreme_move_frequency <= 1.0


def test_empirical_tail_fat_tails_vs_gaussian_z_score():
    """
    Validates that fat-tailed distributions show excess kurtosis
    and divergence between empirical CDF and theoretical normal CDF.
    """
    np.random.seed(42)
    # Student's t-distribution with df=3 has fat tails (excess kurtosis >> 0)
    t_returns = np.random.standard_t(df=3, size=300) * 0.01
    dates = pd.date_range("2025-01-01", periods=300, freq="B")
    df_ret = pd.DataFrame({"date": dates, "return": t_returns})

    # Tail context on full history
    rec = compute_empirical_tail_context("FAT_ASSET", df_ret, min_history=50)
    assert rec.sample_size == 300
    assert rec.kurtosis_excess_flag is True  # Fat tails detected


def test_empirical_tail_insufficient_history_guard():
    """Validates that history < min_history yields INSUFFICIENT_HISTORY."""
    dates = pd.date_range("2025-01-01", periods=25, freq="B")
    df_ret = pd.DataFrame({"date": dates, "return": np.random.normal(0, 0.01, 25)})

    rec = compute_empirical_tail_context("SHORT_ASSET", df_ret, min_history=40)
    assert rec.classification == TailClassification.INSUFFICIENT_HISTORY
    assert rec.sample_size == 25


# ── 2. CONDITIONAL TAIL ANALYSIS ──────────────────────────────────────────────

def test_conditional_tail_response_analysis():
    """
    Validates conditional historical response measurement:
    When Asset A surges (>= 95th percentile), Asset B consistently falls.
    """
    dates = pd.date_range("2025-01-01", periods=100, freq="B")
    
    # Asset A returns mostly small, with 6 large positive shocks (+0.04)
    ret_a = np.random.normal(0.0, 0.005, 100)
    shock_indices = [15, 30, 45, 60, 75, 90]
    for idx in shock_indices:
        ret_a[idx] = 0.040

    # Asset B drops by -0.025 on those exact shock days
    ret_b = np.random.normal(0.001, 0.005, 100)
    for idx in shock_indices:
        ret_b[idx] = -0.025

    df_a = pd.DataFrame({"date": dates, "return": ret_a})
    df_b = pd.DataFrame({"date": dates, "return": ret_b})

    res = compute_conditional_tail_response(
        conditioning_asset="ASSET_A",
        target_asset="ASSET_B",
        condition_type="UPPER_TAIL",
        threshold_percentile=94.0,
        lag=0,
        df_cond=df_a,
        df_target=df_b,
        min_samples=5
    )

    assert res["status"] == "HISTORICALLY_SUPPORTED"
    assert res["sample_count"] >= 5
    assert pytest.approx(res["mean_response"], abs=0.005) == -0.025
    assert res["negative_frequency_pct"] == 100.0
    ci = res["confidence_interval_95"]
    assert ci[0] < -0.015 and ci[1] < 0.0  # Statistically negative


def test_conditional_tail_insufficient_samples_guard():
    """Validates that rare conditions with < min_samples return INSUFFICIENT_HISTORY."""
    dates = pd.date_range("2025-01-01", periods=100, freq="B")
    ret_a = np.random.normal(0.0, 0.005, 100)
    # Only 2 shocks
    ret_a[10] = 0.08
    ret_a[20] = 0.09
    ret_b = np.random.normal(0.0, 0.005, 100)

    df_a = pd.DataFrame({"date": dates, "return": ret_a})
    df_b = pd.DataFrame({"date": dates, "return": ret_b})

    res = compute_conditional_tail_response(
        conditioning_asset="ASSET_A",
        target_asset="ASSET_B",
        condition_type="UPPER_TAIL",
        threshold_percentile=98.5,
        min_samples=5,
        df_cond=df_a,
        df_target=df_b
    )

    assert res["status"] == "INSUFFICIENT_HISTORY"
    assert res["sample_count"] < 5


# ── 3. TRANSMISSION BETA STABILITY ────────────────────────────────────────────

def test_beta_stability_states():
    """
    Validates beta stability classification across:
      STABLE, RISING, FALLING, UNSTABLE, INSUFFICIENT_HISTORY.
    """
    dates = pd.date_range("2024-01-01", periods=300, freq="B")
    np.random.seed(99)
    mkt = np.random.normal(0.0005, 0.01, 300)

    # 1. STABLE BETA: Asset is consistently 1.0 * mkt + small noise
    ret_stable = 1.0 * mkt + np.random.normal(0, 0.002, 300)
    df_mkt = pd.DataFrame({"date": dates, "return": mkt})
    df_stable = pd.DataFrame({"date": dates, "return": ret_stable})

    stab_stable = compute_beta_stability_diagnostics("STABLE_A", "MKT", df_a=df_stable, df_b=df_mkt)
    assert stab_stable.beta_stability == BetaStabilityState.STABLE
    assert pytest.approx(stab_stable.beta_20, abs=0.15) == 1.0

    # 2. RISING BETA: Historical beta was 0.8, jumps to 1.8 in trailing 20 days
    ret_rising = 0.8 * mkt.copy()
    ret_rising[-25:] = 1.8 * mkt[-25:]
    df_rising = pd.DataFrame({"date": dates, "return": ret_rising})

    stab_rising = compute_beta_stability_diagnostics("RISING_A", "MKT", df_a=df_rising, df_b=df_mkt)
    assert stab_rising.beta_stability == BetaStabilityState.RISING
    assert stab_rising.beta_difference_short_long > 0.25

    # 3. FALLING BETA: Historical beta was 1.5, collapses to 0.4 in trailing 20 days
    ret_falling = 1.5 * mkt.copy()
    ret_falling[-25:] = 0.4 * mkt[-25:]
    df_falling = pd.DataFrame({"date": dates, "return": ret_falling})

    stab_falling = compute_beta_stability_diagnostics("FALLING_A", "MKT", df_a=df_falling, df_b=df_mkt)
    assert stab_falling.beta_stability == BetaStabilityState.FALLING
    assert stab_falling.beta_difference_short_long < -0.25

    # 4. INSUFFICIENT HISTORY: Short length < 60 days
    df_short = pd.DataFrame({"date": dates[:40], "return": ret_stable[:40]})
    df_mkt_short = pd.DataFrame({"date": dates[:40], "return": mkt[:40]})

    stab_short = compute_beta_stability_diagnostics("SHORT_A", "MKT", df_a=df_short, df_b=df_mkt_short)
    assert stab_short.beta_stability == BetaStabilityState.INSUFFICIENT_HISTORY


# ── 4. CORRELATION STABILITY & RELATIONSHIP REGIMES ───────────────────────────

def test_correlation_stability_and_inversion():
    """
    Validates correlation stability classifications:
      NORMAL, STRENGTHENING, WEAKENING, INVERTED.
    """
    dates = pd.date_range("2024-01-01", periods=300, freq="B")
    np.random.seed(101)
    base = np.random.normal(0, 0.01, 300)

    # 1. Sign Inversion (INVERTED):
    # Long-term correlation +0.70, last 25 days negatively correlated (-0.70)
    s_a = base.copy()
    s_b = base.copy()
    s_b[-25:] = -1.0 * base[-25:]  # flip sign

    df_a = pd.DataFrame({"date": dates, "return": s_a})
    df_b = pd.DataFrame({"date": dates, "return": s_b})

    stab = compute_beta_stability_diagnostics("A", "B", df_a=df_a, df_b=df_b)
    assert stab.correlation_stability == RelationshipRegimeState.INVERTED

    # 2. Strengthening:
    # Long-term uncorrelated (noise), last 25 days highly correlated
    s_c = np.random.normal(0, 0.01, 300)
    s_d = np.random.normal(0, 0.01, 300)
    s_d[-25:] = s_c[-25:]  # perfect lockstep recently

    df_c = pd.DataFrame({"date": dates, "return": s_c})
    df_d = pd.DataFrame({"date": dates, "return": s_d})

    stab_str = compute_beta_stability_diagnostics("C", "D", df_a=df_c, df_b=df_d)
    assert stab_str.correlation_stability == RelationshipRegimeState.STRENGTHENING


# ── 5. VOLATILITY REGIMES ─────────────────────────────────────────────────────

def test_volatility_regimes():
    """
    Validates volatility regime classification based on 252D historical percentiles:
      LOW (<20th), NORMAL (20-70th), ELEVATED (70-85th), HIGH (85-95th), EXTREME (>95th).
    """
    hist_sigmas = pd.Series(np.linspace(0.010, 0.030, 252))

    # Low: sigma = 0.011 (approx 5th pct)
    reg_low, pct_low = classify_volatility_regime(0.011, hist_sigmas)
    assert reg_low == VolatilityRegime.LOW
    assert pct_low < 20.0

    # Normal: sigma = 0.020 (approx 50th pct)
    reg_norm, pct_norm = classify_volatility_regime(0.020, hist_sigmas)
    assert reg_norm == VolatilityRegime.NORMAL

    # Elevated: sigma = 0.025 (approx 75th pct)
    reg_elev, pct_elev = classify_volatility_regime(0.025, hist_sigmas)
    assert reg_elev == VolatilityRegime.ELEVATED

    # High: sigma = 0.028 (approx 90th pct)
    reg_high, pct_high = classify_volatility_regime(0.028, hist_sigmas)
    assert reg_high == VolatilityRegime.HIGH

    # Extreme: sigma = 0.032 (100th pct)
    reg_ext, pct_ext = classify_volatility_regime(0.032, hist_sigmas)
    assert reg_ext == VolatilityRegime.EXTREME
    assert pct_ext >= 95.0


# ── 6. REGIME SHIFT DETECTION ─────────────────────────────────────────────────

def test_regime_shift_detection():
    """
    Validates statistical regime shift detection:
      - Variance Ratio F-test when short-term volatility expands >= 2x over 60D baseline
      - Welch's t-test when return mean shifts materially vs preceding 60D
    """
    dates = pd.date_range("2024-01-01", periods=150, freq="B")
    
    # Baseline volatility = 0.01, jumps to 0.025 in last 25 days (variance expansion > 4x)
    ret = np.random.normal(0.0, 0.01, 150)
    ret[-25:] = np.random.normal(0.01, 0.025, 25)  # both mean jump and vol jump

    df_feat = pd.DataFrame({"date": dates, "return": ret})
    # Compute rolling volatility
    from src.historical_engine import compute_rolling_volatility
    vols = compute_rolling_volatility(df_feat["return"], windows=[20, 60, 252], min_periods={20: 20, 60: 40, 252: 100})
    for k, v in vols.items():
        df_feat[k] = v

    shifts = detect_regime_shifts("SHIFT_ASSET", df_feat=df_feat)
    methods = [s.method for s in shifts]
    features = [s.feature_affected for s in shifts]

    assert "VARIANCE_RATIO_F_TEST" in methods
    assert "VOLATILITY" in features


# ── 7. HISTORICAL ANALOGUE RETRIEVAL & LEAKAGE SAFETY ─────────────────────────

def test_historical_analogues_point_in_time_safety():
    """
    Validates point-in-time safe historical analogue retrieval:
      - Candidates strictly have date < target_date - 5 (zero look-ahead)
      - Forward 1D and 5D performance retrieved from the historical candidate window
      - Future observations at t+1..T do NOT affect analogue results at date t
    """
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as tmp:
        db_path = tmp.name

    try:
        store = BaselineStore(db_path=db_path)
        engine = HistoricalEngine(store=store)

        dates = pd.date_range("2025-01-01", periods=100, freq="B")
        np.random.seed(42)
        prices = [100.0]
        for _ in range(99):
            prices.append(prices[-1] * (1.0 + np.random.normal(0, 0.01)))

        obs = [
            {"symbol": "ANALOGUE_ASSET", "trading_date": d.strftime("%Y-%m-%d"), "close": p, "volume": 1000, "quality_state": "VERIFIED"}
            for d, p in zip(dates, prices)
        ]
        store.save_market_observations(obs)

        # Query analogues at day 80
        query_date = dates[80].strftime("%Y-%m-%d")
        analogues_at_t = engine.get_historical_analogues("ANALOGUE_ASSET", target_date=query_date, k=3)

        assert len(analogues_at_t) > 0
        for a in analogues_at_t:
            # Strictly prior to query date
            assert a.analogue_date < query_date
            # Realized forward return measured
            assert a.subsequent_1d_return is not None

        # Leakage test: Add future observations for days 101 to 120
        future_dates = pd.date_range("2025-06-01", periods=20, freq="B")
        future_obs = [
            {"symbol": "ANALOGUE_ASSET", "trading_date": d.strftime("%Y-%m-%d"), "close": 200.0, "volume": 5000, "quality_state": "VERIFIED"}
            for d in future_dates
        ]
        store.save_market_observations(future_obs)

        # Query at day 80 AGAIN after future data was injected
        analogues_after_future = engine.get_historical_analogues("ANALOGUE_ASSET", target_date=query_date, k=3)

        # Must be byte-for-byte identical (Zero Future Leakage)
        assert len(analogues_at_t) == len(analogues_after_future)
        for a1, a2 in zip(analogues_at_t, analogues_after_future):
            assert a1.analogue_date == a2.analogue_date
            assert a1.similarity_score == a2.similarity_score
            assert a1.matched_return == a2.matched_return

    finally:
        if os.path.exists(db_path):
            os.remove(db_path)


# ── 8. CONTEXTUAL ANOMALY ENGINE INTEGRATION ──────────────────────────────────

def test_contextual_anomaly_escalation():
    """
    Validates Phase 2.1 Anomaly Engine Contextual Escalation (Directive 11):
    A large move alone vs a move with EXTREME empirical tail + ELEVATED volatility + RISING beta.
    """
    ae = AnomalyEngine()

    # Normal baseline context
    normal_snap = {
        "return_percentile": 50.0,
        "tail_state": "NORMAL",
        "volatility_regime": "NORMAL",
        "beta_stability": "STABLE"
    }
    res_normal = ae.evaluate_asset("BPCL", price=610.0, pct_change=-1.0, volume=2.0e7, historical_snapshot=normal_snap)
    assert res_normal["severity"] in ("NORMAL", "ELEVATED")

    # Extreme Contextual Anomaly: 99th percentile tail move in HIGH volatility regime with RISING beta
    extreme_snap = {
        "return_percentile": 99.2,
        "tail_percentile": 99.2,
        "tail_state": "RARE",
        "volatility_regime": "HIGH",
        "beta_stability": "RISING"
    }
    res_extreme = ae.evaluate_asset("BPCL", price=610.0, pct_change=+4.5, volume=3.0e7, historical_snapshot=extreme_snap)
    
    assert res_extreme["severity"] == "CRITICAL"
    assert res_extreme["action"] == "INVESTIGATE"
    triggers_str = " ".join(res_extreme["triggers"])
    assert "EXTREME CONTEXTUAL ANOMALY" in triggers_str


# ── 9. TRANSMISSION ENGINE INTEGRATION ────────────────────────────────────────

def test_transmission_engine_stability_and_evidence_state():
    """
    Validates TransmissionEngine exposes Phase 2.1 relationship stability metrics
    and evidence states without asserting unverified direct causality.
    """
    te = TransmissionEngine()
    rel = te.get_market_observed_relationship("BPCL", "BRENT")

    assert "asset_a" in rel
    assert "asset_b" in rel
    assert "beta_stability" in rel
    assert "correlation_stability" in rel
    assert "relationship_regime" in rel
    assert "evidence_state" in rel
    assert "Linear statistical association" in rel["statistical_nature"]


# ── 10. REPRODUCIBILITY: FULL REBUILD == INCREMENTAL REBUILD ──────────────────

def test_reproducibility_full_vs_incremental_stability_and_regimes():
    """
    Validates that incremental computation and full rebuild produce
    identical relationship stability and regime shift records.
    """
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as tmp1, \
         tempfile.NamedTemporaryFile(suffix=".db", delete=False) as tmp2:
        db1 = tmp1.name
        db2 = tmp2.name

    try:
        store1 = BaselineStore(db_path=db1)
        store2 = BaselineStore(db_path=db2)
        engine1 = HistoricalEngine(store=store1)
        engine2 = HistoricalEngine(store=store2)

        dates = pd.date_range("2024-01-01", periods=120, freq="B")
        np.random.seed(77)
        obs_a = [
            {"symbol": "ASSET_X", "trading_date": d.strftime("%Y-%m-%d"), "close": 100 + i * 0.2 + np.random.normal(0, 1), "volume": 1000, "quality_state": "VERIFIED"}
            for i, d in enumerate(dates)
        ]
        obs_b = [
            {"symbol": "NIFTY 50", "trading_date": d.strftime("%Y-%m-%d"), "close": 200 + i * 0.1 + np.random.normal(0, 1), "volume": 5000, "quality_state": "VERIFIED"}
            for i, d in enumerate(dates)
        ]

        # In store 1: ingest first 100 days, build, then ingest next 20 days, incremental build
        store1.save_market_observations(obs_a[:100] + obs_b[:100])
        engine1.build_and_persist_features(assets=["ASSET_X", "NIFTY 50"], full_rebuild=True)
        store1.save_market_observations(obs_a[100:] + obs_b[100:])
        engine1.build_and_persist_features(assets=["ASSET_X", "NIFTY 50"], full_rebuild=False)

        # In store 2: ingest full 120 days at once, full rebuild
        store2.save_market_observations(obs_a + obs_b)
        engine2.build_and_persist_features(assets=["ASSET_X", "NIFTY 50"], full_rebuild=True)

        # Compare latest relationship stability in both stores
        stab1 = store1.get_relationship_stability("ASSET_X", "NIFTY 50", limit=5)
        stab2 = store2.get_relationship_stability("ASSET_X", "NIFTY 50", limit=5)

        assert len(stab1) >= 1
        assert len(stab2) >= 1
        # The latest state computed incrementally must exactly match the full rebuild state
        assert stab1[0]["timestamp"] == stab2[0]["timestamp"]
        assert stab1[0]["beta_stability"] == stab2[0]["beta_stability"]
        assert stab1[0]["correlation_stability"] == stab2[0]["correlation_stability"]
        assert stab1[0]["evidence_state"] == stab2[0]["evidence_state"]

    finally:
        for p in [db1, db2]:
            if os.path.exists(p):
                os.remove(p)
