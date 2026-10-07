"""
India Intelligence — Phase 6 Generalized Anomaly Intelligence Tests
Deterministic verification across multi-dimensional surveillance:
  1. Price anomaly (normal vs extreme)
  2. Volume anomaly (log-normal z-score)
  3. Volatility anomaly (regime-aware)
  4. Historical rarity (empirical tail percentile)
  5. Relative performance (market and sector dislocation)
  6. F&O positioning (OI change, basis dislocation, contradiction)
  7. Fundamental/market divergence (margin compression vs price rally)
  8. News/market divergence (high news / flat market, extreme move / zero news)
  9. Cross-asset dislocation (transmission decoupling)
  10. Multi-dimensional confirmation vs contradiction separation
  11. Double-counting protection (capped orthogonal contributions)
  12. Persistence / lifecycle tracking (first_detected, sessions, is_persistent)
  13. Anomaly clustering (economic transmission groupings)
  14. Alert density & multiple testing diagnostics (Bonferroni / Benjamini-Hochberg)
  15. Strict Non-Causal & Trust UX protections (NO BUY/SELL, NO FRAUD/MANIPULATION)
"""

import pytest
from datetime import datetime, timezone
from src.anomaly_engine import AnomalyEngine, anomaly_engine
from src.contracts import (
    AnomalyCategory,
    AnomalySeverity,
    DimensionSignalStatus,
    TransmissionEvidenceState
)
from src.baseline_store import baseline_store


def test_price_anomaly_normal_vs_extreme():
    """Directive 6: Price deviation evaluated against historical distribution."""
    ae = AnomalyEngine()
    
    # 1. Normal move for ADANIPORTS (sigma_price = 1.55): +0.8% is < 1.0 sigma
    res_normal = ae.evaluate_asset(
        symbol="ADANIPORTS",
        price=1400.0,
        pct_change=0.8,
        volume=1.2e7
    )
    assert res_normal["deviations"]["price_z"] < 1.0
    assert res_normal["evidence_dimensions"]["price"]["status"] == DimensionSignalStatus.NORMAL.value
    assert res_normal["severity"] in ("NORMAL", "INFO")
    assert res_normal["action"] == "MONITOR"

    # 2. Extreme move for ADANIPORTS: +4.82% is > 3.0 sigma
    res_extreme = ae.evaluate_asset(
        symbol="ADANIPORTS",
        price=1421.20,
        pct_change=4.82,
        volume=1.2e7
    )
    assert res_extreme["deviations"]["price_z"] >= 3.0
    assert res_extreme["evidence_dimensions"]["price"]["status"] == DimensionSignalStatus.TRIGGERED.value
    assert res_extreme["severity"] in ("HIGH", "CRITICAL")
    assert res_extreme["action"] == "INVESTIGATE"
    assert "PRICE" in res_extreme["confirming_signals"]


def test_volume_anomaly_lognormal_z_score():
    """Directive 7: Volume surge distinguished from base volume using log-normal distribution."""
    ae = AnomalyEngine()

    # Normal volume: 1.2e7 for ADANIPORTS (base_vol = 1.2e7)
    res_normal_vol = ae.evaluate_asset("ADANIPORTS", price=1400.0, pct_change=0.5, volume=1.2e7)
    assert res_normal_vol["deviations"]["volume_z"] == 0.0
    assert res_normal_vol["evidence_dimensions"]["volume"]["status"] == DimensionSignalStatus.NORMAL.value

    # Volume burst: 8.4e7 for ADANIPORTS (~7x base volume)
    res_surge_vol = ae.evaluate_asset("ADANIPORTS", price=1400.0, pct_change=0.5, volume=8.4e7)
    assert res_surge_vol["deviations"]["volume_z"] >= 3.0
    assert res_surge_vol["evidence_dimensions"]["volume"]["status"] == DimensionSignalStatus.TRIGGERED.value
    assert "VOLUME" in res_surge_vol["confirming_signals"]


def test_volatility_regime_aware_anomaly():
    """Directive 8 & 21: Volatility anomaly is regime-aware (sigma_20 vs sigma_252)."""
    ae = AnomalyEngine()

    # Context with elevated volatility regime
    elevated_snap = {
        "sigma_20": 0.028,
        "sigma_252": 0.015,
        "volatility_regime": "ELEVATED",
        "tail_state": "NORMAL",
        "return_percentile": 50.0
    }
    res = ae.evaluate_asset("BPCL", price=610.0, pct_change=1.2, volume=2.4e7, historical_snapshot=elevated_snap)
    assert res["evidence_dimensions"]["volatility"]["status"] == DimensionSignalStatus.TRIGGERED.value
    assert "VOLATILITY_REGIME" in res["confirming_signals"]


def test_historical_rarity_empirical_tail():
    """Directive 6: Empirical tail percentile integrates research-grade rarity."""
    ae = AnomalyEngine()
    snap = {
        "return_percentile": 99.4,
        "tail_percentile": 99.4,
        "tail_state": "RARE",
        "volatility_regime": "NORMAL",
        "beta_stability": "STABLE"
    }
    res = ae.evaluate_asset("TCS", price=3840.0, pct_change=2.8, volume=4.2e6, historical_snapshot=snap)
    assert res["evidence_dimensions"]["historical_rarity"]["status"] == DimensionSignalStatus.TRIGGERED.value
    assert "HISTORICAL_TAIL" in res["confirming_signals"]


def test_relative_performance_alpha_dislocation():
    """Directive 9: Market and sector-relative dislocations are measured without causal claims."""
    ae = AnomalyEngine()
    # Market return is flat (0.0%), sector return is +0.2%, but stock jumps +4.5%
    res = ae.evaluate_asset(
        symbol="TATAMOTORS",
        price=990.0,
        pct_change=4.5,
        volume=1.8e7,
        market_return=0.0,
        sector_return=0.2
    )
    assert res["deviations"]["market_relative_z"] >= 2.5
    assert res["deviations"]["sector_relative_z"] >= 2.5
    assert res["evidence_dimensions"]["relative_performance"]["status"] == DimensionSignalStatus.TRIGGERED.value
    assert "RELATIVE_PERFORMANCE" in res["confirming_signals"]


def test_fo_positioning_anomaly_and_contradiction():
    """Directive 10 & 16: Extreme F&O OI change and basis contradiction produce explicit states."""
    ae = AnomalyEngine()
    
    # 1. Extreme positioning buildup
    res_buildup = ae.evaluate_asset(
        symbol="BANKNIFTY-FUT",
        price=55420.0,
        pct_change=0.05,
        volume=4.5e5,
        fo_positioning_context={
            "oi_change_pct": 24.5,
            "basis": -8.5,
            "positioning_state": "SHORT_BUILDUP",
            "is_contradicted": False
        }
    )
    assert res_buildup["evidence_dimensions"]["fo_positioning"]["status"] == DimensionSignalStatus.TRIGGERED.value
    assert "FNO_POSITIONING" in res_buildup["confirming_signals"]

    # 2. Positioning contradiction (price falls, but futures trade at abnormal premium)
    res_contra = ae.evaluate_asset(
        symbol="NIFTY-FUT",
        price=24100.0,
        pct_change=-1.8,
        volume=8.2e5,
        fo_positioning_context={
            "oi_change_pct": 14.2,
            "basis": 25.0,
            "positioning_state": "SHORT_BUILDUP",
            "is_contradicted": True,
            "evidence_rationale": "Futures trade at abnormal 25pt premium during market decline"
        }
    )
    assert res_contra["evidence_dimensions"]["fo_positioning"]["status"] == DimensionSignalStatus.CONTRADICTING.value
    assert "FNO_BASIS_CONTRADICTION" in res_contra["contradicting_signals"]


def test_fundamental_market_divergence():
    """Directive 11: Margin compression or revenue deceleration while stock rallies triggers divergence lead."""
    ae = AnomalyEngine()
    
    # Stock surges +3.5% while official filings show compressing margins
    res = ae.evaluate_asset(
        symbol="BPCL",
        price=620.0,
        pct_change=3.5,
        volume=2.4e7,
        fundamental_context={
            "operating_margin_regime": "COMPRESSING",
            "revenue_growth_regime": "DECELERATING",
            "debt_to_equity": 0.95,
            "interest_coverage": 4.2,
            "latest_period_end": "2024-03-31"
        }
    )
    assert res["evidence_dimensions"]["fundamentals"]["status"] == DimensionSignalStatus.CONTRADICTING.value
    assert "FUNDAMENTALS" in res["contradicting_signals"]
    assert any("FUNDAMENTAL + MARKET DIVERGENCE" in t for t in res["triggers"])


def test_news_market_divergence():
    """Directive 12: News intensity spike without market response, or price surge without news."""
    ae = AnomalyEngine()

    # Divergence 1: News intensity surge (+3.3σ) but price is completely flat (+0.1%)
    res_news_flat = ae.evaluate_asset(
        symbol="HDFCBANK",
        price=1004.0,
        pct_change=0.1,
        volume=2.8e7,
        news_count=7
    )
    assert res_news_flat["evidence_dimensions"]["news_intensity"]["status"] == DimensionSignalStatus.CONTRADICTING.value
    assert "NEWS_MARKET_DIVERGENCE" in res_news_flat["contradicting_signals"]

    # Divergence 2: Substantial move (+3.8%) with zero news coverage
    res_move_no_news = ae.evaluate_asset(
        symbol="JSWSTEEL",
        price=870.0,
        pct_change=3.8,
        volume=9.2e6,
        news_count=0
    )
    assert res_move_no_news["evidence_dimensions"]["news_intensity"]["status"] == DimensionSignalStatus.TRIGGERED.value
    assert "NEWS_INTENSITY" in res_move_no_news["confirming_signals"]


def test_cross_asset_dislocation():
    """Directive 13: Macro transmission shock without expected sector response produces cross-asset divergence."""
    ae = AnomalyEngine()
    
    # Brent crude surges +4.5%, but OMC (BPCL) rallies +2.2% (decoupling from historical negative beta)
    res = ae.evaluate_asset(
        symbol="BPCL",
        price=625.0,
        pct_change=2.2,
        volume=2.4e7,
        cross_asset_context={
            "driver": "BRENT_CRUDE",
            "driver_move_pct": 4.5,
            "expected_direction": "NEGATIVE",
            "details": "OMC rallied despite crude cost surge"
        }
    )
    assert res["evidence_dimensions"]["cross_asset"]["status"] == DimensionSignalStatus.CONTRADICTING.value
    assert "CROSS_ASSET_DIVERGENCE" in res["contradicting_signals"]


def test_multi_dimensional_anomaly_confirming_contradicting_separation():
    """Directive 14, 15, 16: Multi-dimensional anomaly explicitly separates confirming, contradicting, and unavailable signals."""
    ae = AnomalyEngine()
    
    # Asset with Price (+3.5%), Volume surge, F&O buildup, but compressing fundamentals and no news
    res = ae.evaluate_asset(
        symbol="TATAMOTORS",
        price=1010.0,
        pct_change=3.5,
        volume=6.0e7,  # high volume (>= 2.0 sigma)
        fo_positioning_context={
            "oi_change_pct": 18.0,
            "positioning_state": "LONG_BUILDUP",
            "basis": 4.5,
            "is_contradicted": False
        },
        fundamental_context={
            "operating_margin_regime": "COMPRESSING",
            "revenue_growth_regime": "DECELERATING",
            "debt_to_equity": 0.82,
            "interest_coverage": 3.8
        },
        news_count=2
    )

    assert res["anomaly_category"] == AnomalyCategory.MULTI_DIMENSIONAL_ANOMALY.value
    assert "PRICE" in res["confirming_signals"]
    assert "VOLUME" in res["confirming_signals"]
    assert "FNO_POSITIONING" in res["confirming_signals"]
    assert "FUNDAMENTALS" in res["contradicting_signals"]
    assert "CROSS_ASSET" in res["unavailable_signals"]
    assert "Confirmed by" in res["diagnostic_summary"]
    assert "Contradicted by" in res["diagnostic_summary"]


def test_double_counting_protection_capped_contributions():
    """Directive 4: Correlated price features (raw move, z-score, empirical tail) do NOT multiply confidence."""
    ae = AnomalyEngine()

    # Pass an extreme tail snapshot with large price return
    snap = {
        "return_percentile": 99.8,
        "tail_percentile": 99.8,
        "tail_state": "EXTREME",
        "volatility_regime": "NORMAL",
        "beta_stability": "STABLE"
    }
    res = ae.evaluate_asset(
        symbol="ADANIPORTS",
        price=1450.0,
        pct_change=5.2,
        volume=1.2e7,
        historical_snapshot=snap
    )

    orth = res["orthogonal_contributions"]
    assert "price_and_return" in orth
    # Price and return group contribution is strictly capped at max weight (0.25 * 3.5 = 0.875)
    assert orth["price_and_return"] <= 0.875
    # Volume is within baseline, so volume contribution is 0.0
    assert orth["volume_liquidity"] == 0.0


def test_anomaly_lifecycle_and_persistence():
    """Directive 19: Distinguishes episodic anomaly from persistent anomaly across scans."""
    now_ts = datetime.now(timezone.utc).isoformat()
    import time
    sym = f"TEST_ASSET_LC_{int(time.time() * 1000)}"

    # Scan 1: First appearance
    lc1 = baseline_store.update_anomaly_lifecycle(
        symbol=sym,
        is_anomalous=True,
        severity="HIGH",
        category="PRICE_ANOMALY",
        timestamp=now_ts
    )
    assert lc1["duration_sessions"] == 1
    assert lc1["occurrence_count"] == 1
    assert lc1["is_persistent"] is False

    # Scan 2: Second consecutive session
    lc2 = baseline_store.update_anomaly_lifecycle(
        symbol=sym,
        is_anomalous=True,
        severity="HIGH",
        category="PRICE_ANOMALY",
        timestamp=now_ts
    )
    assert lc2["duration_sessions"] == 2
    assert lc2["occurrence_count"] == 2
    assert lc2["is_persistent"] is True  # Persistent!

    # Verify query
    queried = baseline_store.get_anomaly_lifecycle(sym)
    assert queried is not None
    assert queried["is_persistent"] is True


def test_anomaly_clustering_macro_transmission():
    """Directive 20: Detects candidate transmission clusters without asserting causality."""
    ae = AnomalyEngine()
    
    mock_results = [
        {"symbol": "BRENT", "severity": "CRITICAL"},
        {"symbol": "BPCL", "severity": "HIGH"},
        {"symbol": "USDINR-FUT", "severity": "HIGH"},
        {"symbol": "TCS", "severity": "HIGH"},
        {"symbol": "ADANIPORTS", "severity": "HIGH"},
        {"symbol": "ADANIENT", "severity": "HIGH"},
    ]

    clusters = ae.detect_anomaly_clusters(mock_results)
    cluster_ids = [c["cluster_id"] for c in clusters]

    assert "COMMODITY_ENERGY_CLUSTER" in cluster_ids
    assert "FX_EXPORT_CLUSTER" in cluster_ids
    assert "CONGLOMERATE_ADANI_CLUSTER" in cluster_ids

    # Rationale must remain non-causal
    energy_cl = next(c for c in clusters if c["cluster_id"] == "COMMODITY_ENERGY_CLUSTER")
    assert "co-occurring" in energy_cl["cluster_rationale"].lower()
    assert energy_cl["evidence_state"] == "HISTORICALLY_SUPPORTED"


def test_alert_density_and_multiple_testing_diagnostics():
    """Directive 22 & 23: Calculates base rate and Bonferroni significance threshold."""
    ae = AnomalyEngine()
    
    mock_universe = [
        {"symbol": "A1", "severity": "CRITICAL"},
        {"symbol": "A2", "severity": "NORMAL"},
        {"symbol": "A3", "severity": "NORMAL"},
        {"symbol": "A4", "severity": "NORMAL"},
        {"symbol": "A5", "severity": "WATCH"},
        {"symbol": "A6", "severity": "NORMAL"},
        {"symbol": "A7", "severity": "NORMAL"},
        {"symbol": "A8", "severity": "NORMAL"},
        {"symbol": "A9", "severity": "NORMAL"},
        {"symbol": "A10", "severity": "NORMAL"},
    ]

    diag = ae.get_alert_density_diagnostics(mock_universe)
    assert diag["assets_scanned"] == 10
    assert diag["anomalies_detected"] == 2  # A1 (CRITICAL), A5 (WATCH)
    assert diag["base_rate_pct"] == 20.0
    assert diag["alert_density_status"] == "HEALTHY"
    # Bonferroni alpha = 0.05 / 10 = 0.005
    assert diag["effective_alpha"] == 0.005


def test_strict_protection_no_buy_sell_or_fraud_labels():
    """Directives 29, 34 & Global Rules: Never emit BUY, SELL, FRAUD, or MANIPULATION."""
    ae = AnomalyEngine()

    res = ae.evaluate_asset(
        symbol="BPCL",
        price=580.0,
        pct_change=-4.2,
        volume=3.5e7,
        fo_positioning_context={
            "oi_change_pct": 22.0,
            "positioning_state": "SHORT_BUILDUP",
            "basis": -4.2
        },
        fundamental_context={
            "operating_margin_regime": "COMPRESSING",
            "revenue_growth_regime": "DECELERATING",
            "debt_to_equity": 1.5,
            "interest_coverage": 1.8
        }
    )

    # Action must strictly be INVESTIGATE, WATCH, or MONITOR
    assert res["action"] in ("INVESTIGATE", "WATCH", "MONITOR")
    assert res["action"] not in ("BUY", "SELL", "SHORT", "STRONG_BUY")
    assert res["anomaly_category"] not in ("FRAUD", "MANIPULATION")
    assert "disclaimer" in res["non_causal_disclaimer"].lower() or "surveillance" in res["non_causal_disclaimer"].lower()


def test_trust_why_inspector():
    """Directive 30: Inspector provides complete breakdown of raw data, baseline, and evidence states."""
    ae = AnomalyEngine()
    insp = ae.get_anomaly_inspector("ADANIPORTS")

    assert insp["symbol"] == "ADANIPORTS"
    assert "raw_observations" in insp
    assert "historical_baselines" in insp
    assert "calculations" in insp
    assert "evidence_dimensions" in insp
    assert "diagnostic_summary" in insp
    assert "non_causal_disclaimer" in insp
    # Check dimensions
    dims = insp["evidence_dimensions"]
    assert "price" in dims
    assert "volume" in dims
    assert "volatility" in dims
    assert "relative_performance" in dims
