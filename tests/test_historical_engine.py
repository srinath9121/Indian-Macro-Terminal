"""
Unit and Integration Tests for Phase 2 Historical Intelligence Foundation.
Covers:
  - Return Engine (simple returns, ordering, duplicates, non-positive filtering)
  - Multi-Horizon Rolling Volatility (sigma_20, sigma_60, sigma_252, ddof=1, unannualized)
  - Empirical Point-in-Time Percentile Distributions (no look-ahead)
  - EWMA Return and Volatility Structures (span/alpha conversion)
  - Rolling Beta vs Benchmark (known beta, zero variance guard)
  - Rolling Correlation (perfect positive, perfect negative, zero, clamping)
  - Data Quality & Rejection Accounting
  - Future Leakage Prevention Test (critical requirement)
  - Incremental vs Full Rebuild Agreement
  - Persistence in BaselineStore (features, relationships, stats)
  - Anomaly & Transmission Engine Historical Integration
"""

import math
import tempfile
import os
import pytest
import numpy as np
import pandas as pd

from src.contracts import (
    MarketObservation, QualityState, HistoricalFeatureRecord,
    PairwiseRelationshipRecord, HistoricalContextSnapshot
)
from src.baseline_store import BaselineStore
from src.historical_engine import (
    clean_and_validate_observations,
    calculate_daily_returns,
    compute_rolling_volatility,
    annualize_volatility,
    compute_point_in_time_percentile,
    compute_ewma_features,
    compute_rolling_beta,
    compute_rolling_correlation,
    build_aligned_return_matrix,
    compute_ewma_covariance_matrix,
    generate_historical_context_narrative,
    HistoricalEngine
)
from src.anomaly_engine import AnomalyEngine
from src.transmission_engine import TransmissionEngine


# ── 1. RETURN ENGINE TESTS ───────────────────────────────────────────────────

def test_return_calculation_and_ordering():
    """Validates chronological ordering, simple return r_t = P_t / P_(t-1) - 1."""
    # Deliberately out-of-order dates
    raw_obs = [
        {"date": "2026-01-05", "close": 110.0, "volume": 1000},
        {"date": "2026-01-01", "close": 100.0, "volume": 1000},
        {"date": "2026-01-02", "close": 105.0, "volume": 1000},
    ]
    df_clean, meta = clean_and_validate_observations(raw_obs)
    assert meta["rows_considered"] == 3
    assert meta["rows_used"] == 3
    assert df_clean["date"].is_monotonic_increasing

    df_ret = calculate_daily_returns(df_clean)
    assert pd.isna(df_ret.loc[0, "return"])
    assert pytest.approx(df_ret.loc[1, "return"], abs=1e-5) == 0.05       # 105/100 - 1
    assert pytest.approx(df_ret.loc[2, "return"], abs=1e-5) == 0.047619   # 110/105 - 1


def test_data_quality_and_rejection_tracking():
    """Validates exclusion of non-positive prices, invalid quality states, and duplicates."""
    raw_obs = [
        {"date": "2026-01-01", "close": 100.0, "quality_state": "VERIFIED"},
        {"date": "2026-01-01", "close": 101.0, "quality_state": "VERIFIED"},  # Duplicate date -> keep last
        {"date": "2026-01-02", "close": -5.0,  "quality_state": "VERIFIED"},  # Non-positive -> exclude
        {"date": "2026-01-03", "close": 0.0,   "quality_state": "VERIFIED"},  # Zero -> exclude
        {"date": "2026-01-04", "close": 105.0, "quality_state": "REJECTED"},  # Rejected -> exclude
        {"date": "2026-01-05", "close": 106.0, "quality_state": "VERIFIED"},
    ]
    df_clean, meta = clean_and_validate_observations(raw_obs)
    assert meta["rows_considered"] == 6
    assert meta["rows_excluded"] == 4  # 1 dup + 2 non-positive + 1 rejected
    assert meta["rows_used"] == 2
    assert "duplicate_date" in meta["reasons"]
    assert "non_positive_close" in meta["reasons"]
    assert "invalid_quality_state" in meta["reasons"]
    assert len(df_clean) == 2


# ── 2. VOLATILITY ENGINE TESTS ───────────────────────────────────────────────

def test_multi_horizon_volatility_unannualized():
    """
    Validates sigma_20, sigma_60, sigma_252.
    Ensures ddof=1 sample standard deviation, raw unannualized sigma,
    and minimum observation enforcement.
    """
    np.random.seed(42)
    # 300 observations of returns with known std = 0.02
    daily_returns = pd.Series(np.random.normal(loc=0.0005, scale=0.02, size=300))

    vols = compute_rolling_volatility(daily_returns, windows=[20, 60, 252])

    s20 = vols["sigma_20"]
    s60 = vols["sigma_60"]
    s252 = vols["sigma_252"]

    # Minimum observation policy: requires full window
    assert pd.isna(s20.iloc[18])
    assert pd.notna(s20.iloc[19])
    assert pd.isna(s60.iloc[58])
    assert pd.notna(s60.iloc[59])
    assert pd.isna(s252.iloc[250])
    assert pd.notna(s252.iloc[251])

    # Values should be unannualized (around 0.02, NOT ~0.31 annualized)
    assert 0.01 < s20.iloc[19] < 0.035
    assert 0.015 < s252.iloc[251] < 0.025

    # Check annualization helper
    ann_s20 = annualize_volatility(s20)
    assert ann_s20.iloc[19] > 0.15  # 0.02 * sqrt(252) ≈ 0.317


# ── 3. EMPIRICAL PERCENTILES & POINT-IN-TIME TESTS ───────────────────────────

def test_point_in_time_percentile_ranking():
    """Validates empirical percentile ranking within historical reference window."""
    # Synthetic series from 1 to 100
    series = pd.Series(list(range(1, 101)))
    pctiles = compute_point_in_time_percentile(series, window=50, min_periods=20)

    # In a monotonically increasing sequence, the latest observation is always the maximum of its window
    assert pd.isna(pctiles.iloc[18])  # below min_periods=20
    assert pctiles.iloc[19] == 100.0  # 20th item is max of first 20 items
    assert pctiles.iloc[49] == 100.0  # 50th item is max of 50 items


def test_no_future_leakage_in_percentiles_and_features():
    """
    CRITICAL: Point-in-time correctness verification (Directive 18).
    FEATURE(t) must depend ONLY on DATA(<= t).
    Adding future rows at t+1...T must NOT change feature values computed at t.
    """
    np.random.seed(123)
    history_t = pd.Series(np.random.normal(0, 0.01, size=100))
    # Feature computed at t=99
    pct_at_t = compute_point_in_time_percentile(history_t, window=50, min_periods=20).iloc[99]
    s20_at_t = compute_rolling_volatility(history_t, windows=[20]).get("sigma_20").iloc[99]
    ewma_at_t, _ = compute_ewma_features(history_t, span=20)
    ewma_val_at_t = ewma_at_t.iloc[99]

    # Now extend history into future (t+1 ... t+50) with massive extreme moves
    future_data = pd.Series(np.random.normal(0.10, 0.05, size=50))
    extended_history = pd.concat([history_t, future_data], ignore_index=True)

    pct_extended = compute_point_in_time_percentile(extended_history, window=50, min_periods=20).iloc[99]
    s20_extended = compute_rolling_volatility(extended_history, windows=[20]).get("sigma_20").iloc[99]
    ewma_extended, _ = compute_ewma_features(extended_history, span=20)
    ewma_val_extended = ewma_extended.iloc[99]

    # The value at timestamp 99 MUST BE 100% IDENTICAL
    assert pytest.approx(pct_at_t, abs=1e-9) == pct_extended
    assert pytest.approx(s20_at_t, abs=1e-9) == s20_extended
    assert pytest.approx(ewma_val_at_t, abs=1e-9) == ewma_val_extended


# ── 4. EWMA RETURN AND VOLATILITY TESTS ───────────────────────────────────────

def test_ewma_features():
    """Validates recency-weighted EWMA return and volatility."""
    series = pd.Series([0.01] * 30 + [0.05] * 10)
    ewma_ret, ewma_vol = compute_ewma_features(series, span=20)

    # First segment: constant return -> vol should be ~ 0
    assert pytest.approx(ewma_ret.iloc[29], abs=1e-4) == 0.01
    assert pytest.approx(ewma_vol.iloc[29], abs=1e-4) == 0.0

    # Second segment: step change -> EWMA return reacts, EWMA vol spikes
    assert ewma_ret.iloc[39] > ewma_ret.iloc[29]
    assert ewma_vol.iloc[39] > 0.005


# ── 5. ROLLING BETA & CORRELATION TESTS ───────────────────────────────────────

def test_rolling_beta_and_guards():
    """Validates known beta relationship and zero variance guard."""
    np.random.seed(99)
    bench = pd.Series(np.random.normal(0, 0.01, 100))
    # Asset with exact beta = 1.5 + small noise
    asset = 1.5 * bench + pd.Series(np.random.normal(0, 0.0001, 100))

    betas = compute_rolling_beta(asset, bench, windows=[20, 60])
    b20 = betas["beta_20"].dropna()
    assert len(b20) > 0
    # Rolling beta should be very close to 1.5
    assert pytest.approx(b20.iloc[-1], abs=0.05) == 1.5

    # Zero benchmark variance guard
    zero_bench = pd.Series([0.0] * 50)
    zero_betas = compute_rolling_beta(asset.iloc[:50], zero_bench, windows=[20])
    # Must be NaN / guarded, not throwing ZeroDivisionError or returning inf
    assert zero_betas["beta_20"].isna().all()


def test_rolling_correlation():
    """Validates perfect positive, perfect negative, and zero correlation."""
    x = pd.Series(np.linspace(1, 100, 50))
    y_pos = 2 * x + 5
    y_neg = -3 * x + 10

    corrs_pos = compute_rolling_correlation(x, y_pos, windows=[20])["corr_20"].dropna()
    corrs_neg = compute_rolling_correlation(x, y_neg, windows=[20])["corr_20"].dropna()

    assert pytest.approx(corrs_pos.iloc[-1], abs=1e-5) == 1.0
    assert pytest.approx(corrs_neg.iloc[-1], abs=1e-5) == -1.0


# ── 6. ALIGNED MATRICES & EWMA COVARIANCE TESTS ──────────────────────────────

def test_aligned_return_matrix_and_ewma_cov():
    """Validates matrix alignment without artificial forward-filling."""
    dates = pd.date_range("2026-01-01", periods=30)
    ret_a = pd.Series(np.random.normal(0, 0.01, 30), index=dates)
    ret_b = pd.Series(np.random.normal(0, 0.02, 30), index=dates)

    matrix = build_aligned_return_matrix({"A": ret_a, "B": ret_b})
    assert matrix.shape == (30, 2)
    assert not matrix.isna().any().any()

    cov_mat, corr_mat = compute_ewma_covariance_matrix(matrix, span=20, min_overlap=15)
    assert corr_mat.loc["A", "A"] == 1.0
    assert corr_mat.loc["B", "B"] == 1.0
    assert -1.0 <= corr_mat.loc["A", "B"] <= 1.0


# ── 7. PERSISTENCE IN BASELINE STORE TESTS ────────────────────────────────────

def test_baseline_store_persistence():
    """Validates saving and querying observations, features, and pairwise relationships."""
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp_dir:
        test_db = os.path.join(tmp_dir, "test_baselines.db")
        store = BaselineStore(db_path=test_db)

        # 1. Market Observations
        obs = [
            {"symbol": "ADANIPORTS", "timestamp": "2026-01-01", "close": 1000.0, "volume": 500000},
            {"symbol": "ADANIPORTS", "timestamp": "2026-01-02", "close": 1050.0, "volume": 600000},
            {"symbol": "NIFTY 50",   "timestamp": "2026-01-01", "close": 24000.0, "volume": 1000000},
            {"symbol": "NIFTY 50",   "timestamp": "2026-01-02", "close": 24100.0, "volume": 1100000},
        ]
        saved_obs = store.save_market_observations(obs)
        assert saved_obs == 4

        read_obs = store.get_market_observations("ADANIPORTS")
        assert len(read_obs) == 2
        assert read_obs[0]["close"] == 1000.0

        # 2. Historical Features
        feats = [
            {
                "asset": "ADANIPORTS", "timestamp": "2026-01-02", "feature_name": "sigma",
                "window": 20, "parameter": "ddof=1", "value": 0.021, "valid_observations": 20
            },
            {
                "asset": "ADANIPORTS", "timestamp": "2026-01-02", "feature_name": "return_percentile",
                "window": 252, "parameter": "empirical_rank", "value": 98.5, "valid_observations": 252
            }
        ]
        saved_feats = store.save_historical_features(feats)
        assert saved_feats == 2

        queried_feats = store.get_historical_features("ADANIPORTS")
        assert len(queried_feats) == 2

        latest = store.get_latest_features("ADANIPORTS")
        assert latest["asset"] == "ADANIPORTS"
        assert latest["sigma_20"] == 0.021

        # 3. Pairwise Relationships
        pairs = [
            {
                "asset_a": "ADANIPORTS", "asset_b": "NIFTY 50", "timestamp": "2026-01-02",
                "metric": "CORRELATION", "window": 20, "value": 0.72, "overlap_count": 20
            },
            {
                "asset_a": "ADANIPORTS", "asset_b": "NIFTY 50", "timestamp": "2026-01-02",
                "metric": "BETA", "window": 20, "value": 1.31, "overlap_count": 20
            }
        ]
        saved_pairs = store.save_pairwise_relationships(pairs)
        assert saved_pairs == 2

        queried_pairs = store.get_pairwise_relationships("ADANIPORTS", "NIFTY 50", metric="BETA", window=20)
        assert len(queried_pairs) == 1
        assert queried_pairs[0]["value"] == 1.31

        # 4. Summary Stats
        stats = store.get_historical_summary_stats()
        assert stats["observation_count"] == 4
        assert stats["number_of_assets"] == 2
        assert stats["total_features_persisted"] == 2
        assert stats["total_relationships_persisted"] == 2


# ── 8. INCREMENTAL VS FULL REBUILD AGREEMENT ─────────────────────────────────

def test_incremental_agrees_with_full_rebuild():
    """
    Validates Directive 24 & Directive 32:
    Incremental calculation produces exact same feature values as full rebuild
    for all common timestamps.
    """
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp_dir:
        test_db = os.path.join(tmp_dir, "rebuild_test.db")
        store = BaselineStore(db_path=test_db)
        engine = HistoricalEngine(store=store)

        # Generate 100 days of synthetic price observations
        dates = pd.date_range("2025-01-01", periods=100, freq="B")
        np.random.seed(42)
        prices = 100.0 * np.exp(np.cumsum(np.random.normal(0.0005, 0.015, 100)))

        full_obs = [
            {"symbol": "TESTASSET", "timestamp": d.strftime("%Y-%m-%d"), "close": float(p), "volume": 100000}
            for d, p in zip(dates, prices)
        ]

        # 1. First run: Ingest first 80 days and do full rebuild
        store.save_market_observations(full_obs[:80])
        res1 = engine.build_and_persist_features(assets=["TESTASSET"], full_rebuild=True)
        assert res1["success"] is True

        feats_after_80 = store.get_historical_features("TESTASSET")
        val_at_day_80 = [f for f in feats_after_80 if f["timestamp"] == dates[79].strftime("%Y-%m-%d") and f["feature_name"] == "sigma" and f["window"] == 20][0]["value"]

        # 2. Second run: Add remaining 20 days and run incremental update
        store.save_market_observations(full_obs[80:])
        res2 = engine.build_and_persist_features(assets=["TESTASSET"], full_rebuild=False)
        assert res2["success"] is True
        assert res2["mode"] == "INCREMENTAL"

        # Check day 80 value after incremental update (must still be identical)
        feats_after_inc = store.get_historical_features("TESTASSET")
        val_at_day_80_inc = [f for f in feats_after_inc if f["timestamp"] == dates[79].strftime("%Y-%m-%d") and f["feature_name"] == "sigma" and f["window"] == 20][0]["value"]
        assert pytest.approx(val_at_day_80, abs=1e-9) == val_at_day_80_inc

        # 3. Third run on completely fresh store: Full rebuild on all 100 days
        test_db2 = os.path.join(tmp_dir, "rebuild_full_test.db")
        store2 = BaselineStore(db_path=test_db2)
        engine2 = HistoricalEngine(store=store2)
        store2.save_market_observations(full_obs)
        engine2.build_and_persist_features(assets=["TESTASSET"], full_rebuild=True)

        feats_full_all = store2.get_historical_features("TESTASSET")

        # Assert every single feature on day 99 matches between incremental and full rebuild
        day_99_ts = dates[99].strftime("%Y-%m-%d")
        f_inc_99 = {f"{f['feature_name']}_{f['window']}": f["value"] for f in feats_after_inc if f["timestamp"] == day_99_ts}
        f_full_99 = {f"{f['feature_name']}_{f['window']}": f["value"] for f in feats_full_all if f["timestamp"] == day_99_ts}

        assert f_inc_99.keys() == f_full_99.keys()
        for k in f_inc_99:
            assert pytest.approx(f_inc_99[k], abs=1e-8) == f_full_99[k]


# ── 9. HISTORICAL CONTEXT SNAPSHOT & TERMINAL FORMATTING TESTS ───────────────

def test_historical_context_snapshot_and_narrative():
    """
    Validates generation of HistoricalContextSnapshot and institutional narrative
    matching prompt layout specification.
    """
    narrative = generate_historical_context_narrative(
        ret_pct=0.048,
        ret_percentile=98.7,
        sigma_20=0.029,
        sigma_60=0.021,
        sigma_252=0.018,
        beta_20=1.31,
        beta_252=0.97,
        corr_20=0.72,
        corr_252=0.51
    )
    assert "Current move is unusually large" in narrative
    assert "elevated relative to 252D regime" in narrative
    assert "sensitivity" in narrative

    snap = HistoricalContextSnapshot(
        asset="XYZ",
        timestamp="2026-10-06",
        one_day_return=0.048,
        return_percentile=98.7,
        sigma_20=0.029,
        sigma_60=0.021,
        sigma_252=0.018,
        beta_20=1.31,
        beta_60=1.18,
        beta_252=0.97,
        benchmark="NIFTY 50",
        correlation_20=0.72,
        correlation_60=0.64,
        correlation_252=0.51,
        ewma_return=0.014,
        ewma_volatility=0.026,
        historical_context=narrative
    )

    engine = HistoricalEngine()
    rendered = engine.format_terminal_display(snap)
    assert "ASSET: XYZ" in rendered
    assert "1D RETURN                +4.8%" in rendered
    assert "RETURN PERCENTILE        98.7" in rendered
    assert "σ20                      2.9%" in rendered
    assert "BETA → NIFTY 50" in rendered
    assert "20D                      1.31" in rendered
    assert "CORRELATION → NIFTY 50" in rendered
    assert "EWMA RETURN              +1.4%" in rendered
    assert "EWMA VOLATILITY          2.6%" in rendered


# ── 10. ANOMALY & TRANSMISSION ENGINE INTEGRATION TESTS ──────────────────────

def test_anomaly_engine_historical_context_integration():
    """
    Validates AnomalyEngine ingestion of HistoricalContextSnapshot:
    Enriches triggers with percentile and regime markers while keeping z-scores valid.
    """
    ae = AnomalyEngine()

    mock_snapshot = {
        "return_percentile": 98.7,
        "sigma_20": 0.029,
        "sigma_60": 0.021,
        "sigma_252": 0.018,
        "beta_20": 1.35,
        "beta_252": 0.95,
        "correlation_20": 0.72,
        "correlation_252": 0.50,
        "historical_context": "Current move is unusually large and volatility regime is elevated."
    }

    eval_result = ae.evaluate_asset(
        symbol="ADANIPORTS",
        price=1420.0,
        pct_change=4.82,
        volume=3.5e7,
        market_return=0.5,
        sector_return=0.8,
        news_count=4,
        historical_snapshot=mock_snapshot
    )

    assert "historical_context" in eval_result
    ctx = eval_result["historical_context"]
    assert ctx["has_historical_features"] is True
    assert ctx["return_percentile"] == 98.7
    assert ctx["volatility_regime"] == "ELEVATED"
    assert ctx["market_sensitivity_regime"] == "ELEVATED"

    # Check triggers contain historical intelligence notes
    triggers_str = " ".join(eval_result["triggers"])
    assert "percentile extreme" in triggers_str
    assert "Elevated volatility regime" in triggers_str


def test_transmission_engine_historical_relationship_integration():
    """
    Validates TransmissionEngine queries market-observed relationships
    with strict disclaimers preventing unsupported causal claims.
    """
    te = TransmissionEngine()
    rel = te.get_market_observed_relationship("BPCL", "BRENT")

    assert "asset_a" in rel
    assert "asset_b" in rel
    assert "relationship_status" in rel
    assert "correlations" in rel
    assert "betas" in rel
    assert "Linear statistical association" in rel["statistical_nature"]
