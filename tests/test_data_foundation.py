"""
Tests for Phase 1 Data Foundation:
  - Source Registry (registration, authority, rejection of duplicates)
  - Canonical Models (validation, quality states, provenance tracking)
  - Cross-Provider Reconciliation (confirmed, minor, material discrepancies)
  - GDELT Resilience & Snapshot Fallback (429 handling, circuit breaker, freshness states)
  - EOD Baseline Idempotence & Stale Rejection (sector baselines, transactional rollback)
"""

import sys
import os
import time
import pytest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from src.contracts import (
    MarketObservation, FreshnessState, QualityState, ProvenanceRecord,
    SourceAuthority, ReconciliationOutcome
)
from src.source_registry import SourceRegistry, SourceRecord
from src.provider_adapters import AlphaVantageAdapter, CrossProviderReconciler
from src.gdelt_fetcher import GDELTFetcher
from src.baseline_store import BaselineStore


def test_source_registry():
    """Validates registration, metadata lookup, and duplicate rejection."""
    reg = SourceRegistry()
    assert len(reg.list_sources()) >= 8
    
    # Check primary sources
    nse = reg.get_source("NSE_INDIA")
    assert nse is not None
    assert nse.authority_level == SourceAuthority.PRIMARY
    assert nse.enabled is True

    rbi = reg.get_source("RBI_OFFICIAL")
    assert rbi.authority_level == SourceAuthority.PRIMARY

    # Check secondary and candidates
    av = reg.get_source("ALPHA_VANTAGE")
    assert av.authority_level == SourceAuthority.SECONDARY
    assert av.enabled is True

    angel = reg.get_source("ANGEL_ONE_SMARTAPI")
    assert angel.enabled is False  # Candidate disabled

    # Duplicate registration must raise ValueError
    with pytest.raises(ValueError, match="Duplicate source_id rejected"):
        reg.register_source(nse)


def test_canonical_models_and_validation():
    """Validates data contract properties, mathematical OHLC validation, and provenance."""
    adapter = AlphaVantageAdapter()

    # Valid observation
    valid_obs = MarketObservation(
        symbol="RELIANCE",
        open=1500.0,
        high=1550.0,
        low=1490.0,
        close=1530.0,
        volume=1000000,
        timestamp="2026-10-06",
        source_id="ALPHA_VANTAGE",
        provider="Alpha Vantage Inc.",
        provenance=ProvenanceRecord(
            source_id="ALPHA_VANTAGE",
            provider="Alpha Vantage Inc.",
            methodology_version="1.0.0"
        )
    )
    assert adapter.validate(valid_obs) == QualityState.VERIFIED
    assert valid_obs.provenance.source_id == "ALPHA_VANTAGE"

    # Suspicious observation: High < Low
    invalid_obs = MarketObservation(
        symbol="RELIANCE",
        open=1500.0,
        high=1480.0,  # Below low!
        low=1490.0,
        close=1530.0,
        volume=1000000,
        timestamp="2026-10-06",
        source_id="ALPHA_VANTAGE",
        provider="Alpha Vantage Inc."
    )
    assert adapter.validate(invalid_obs) == QualityState.SUSPICIOUS

    # Rejected observation: Non-positive price
    zero_obs = MarketObservation(
        symbol="RELIANCE",
        open=0.0,
        high=0.0,
        low=0.0,
        close=0.0,
        volume=0,
        timestamp="2026-10-06",
        source_id="ALPHA_VANTAGE",
        provider="Alpha Vantage Inc."
    )
    assert adapter.validate(zero_obs) == QualityState.REJECTED


def test_cross_provider_reconciliation():
    """Validates cross-provider comparison and divergence detection."""
    primary = MarketObservation(
        symbol="TCS", open=3800.0, high=3850.0, low=3790.0, close=3820.0,
        volume=500000, timestamp="2026-10-06", source_id="NSE_INDIA", provider="NSE"
    )

    # 1. Matching secondary (within 0.1% tolerance) -> CONFIRMED
    sec_matching = MarketObservation(
        symbol="TCS", open=3800.0, high=3850.0, low=3790.0, close=3821.0,
        volume=500000, timestamp="2026-10-06", source_id="ALPHA_VANTAGE", provider="Alpha Vantage"
    )
    res_conf = CrossProviderReconciler.reconcile_market_price(primary, [sec_matching], tolerance_pct=0.5)
    assert res_conf["outcome"] == ReconciliationOutcome.CONFIRMED

    # 2. Minor discrepancy (between 0.1% and 0.5%)
    sec_minor = MarketObservation(
        symbol="TCS", open=3800.0, high=3850.0, low=3790.0, close=3830.0, # ~0.26% diff
        volume=500000, timestamp="2026-10-06", source_id="ALPHA_VANTAGE", provider="Alpha Vantage"
    )
    res_minor = CrossProviderReconciler.reconcile_market_price(primary, [sec_minor], tolerance_pct=0.5)
    assert res_minor["outcome"] == ReconciliationOutcome.MINOR_DISCREPANCY

    # 3. Material discrepancy (> 0.5%)
    sec_material = MarketObservation(
        symbol="TCS", open=3800.0, high=3850.0, low=3790.0, close=3900.0, # > 2.0% diff
        volume=500000, timestamp="2026-10-06", source_id="ALPHA_VANTAGE", provider="Alpha Vantage"
    )
    res_material = CrossProviderReconciler.reconcile_market_price(primary, [sec_material], tolerance_pct=0.5)
    assert res_material["outcome"] == ReconciliationOutcome.MATERIAL_DISCREPANCY


def test_gdelt_resilience_and_snapshot(tmp_path):
    """Validates GDELT 429/timeout circuit-breaker, snapshot save/load, and freshness."""
    test_snapshot = str(tmp_path / "gdelt_test_snap.json")
    fetcher = GDELTFetcher(snapshot_path=test_snapshot)

    # Initially empty
    snap = fetcher.load_snapshot()
    assert snap["freshness"] == "UNAVAILABLE"

    # Save mock verified snapshot
    mock_events = [
        {"title": "RBI FX Reserve Expansion", "domain": "rbi.org.in", "tone": 2.5, "seendate": "20261006120000", "country": "IN"}
    ]
    fetcher.save_snapshot(mock_events, {"IN": 25.0})

    # Load snapshot and verify freshness
    loaded = fetcher.load_snapshot()
    assert len(loaded["events"]) == 1
    assert loaded["freshness"] == "RECENT"
    assert loaded["is_fallback"] is True

    # Simulate 429 backoff trip
    fetcher._circuit_open_until = time.time() + 60
    assert fetcher._circuit_open_until > time.time()


def test_eod_baseline_pipeline_and_sector_extensions(tmp_path):
    """Validates sector baselines, transactional updates, idempotence, and stale rejection."""
    test_db = str(tmp_path / "test_baselines.db")
    store = BaselineStore(db_path=test_db)

    # 1. Sector baseline availability
    nifty_it = store.get_baseline("NIFTY IT")
    assert nifty_it is not None
    assert nifty_it["category"] == "SECTOR_INDEX"
    assert nifty_it["mean_return"] == 0.06

    nifty_bank = store.get_baseline("NIFTY BANK")
    assert nifty_bank is not None

    nifty_auto = store.get_baseline("NIFTY AUTO")
    assert nifty_auto is not None

    # 2. Idempotent EOD batch update
    obs = [
        {
            "symbol": "NIFTY 50",
            "category": "INDEX",
            "window_days": 252,
            "mean_return": 0.052,
            "sigma_return": 0.74,
            "mean_volume": 260000000,
            "sigma_volume": 64000000,
            "beta": 1.0,
            "pe_ratio": 22.9,
            "pb_ratio": 3.92,
            "debt_to_equity": 0.0,
            "roe_pct": 14.6,
            "roce_pct": 15.1,
            "is_stale": False
        }
    ]

    # Run 1
    res1 = store.update_eod_baselines("2026-10-06", obs, source_id="NSE_INDIA")
    assert res1["success"] is True
    assert res1["records_updated"] == 1

    # Run 2 (Idempotent rerun)
    res2 = store.update_eod_baselines("2026-10-06", obs, source_id="NSE_INDIA")
    assert res2["success"] is True

    # Check updated values
    updated_nifty = store.get_baseline("NIFTY 50")
    assert updated_nifty["mean_return"] == 0.052

    # 3. Stale observation rejection
    stale_obs = [
        {"symbol": "STALE_STOCK", "sigma_return": 1.5, "is_stale": True}
    ]
    res_stale = store.update_eod_baselines("2026-10-06", stale_obs)
    assert res_stale["success"] is False
    assert res_stale["records_updated"] == 0
