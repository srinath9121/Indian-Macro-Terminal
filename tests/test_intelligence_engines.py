import sys
import os
from pathlib import Path

# Add project root to sys.path
BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

import pytest
from src.transmission_engine import transmission_engine, TRANSMISSION_CHAINS
from src.reaction_engine import reaction_engine
from src.anomaly_engine import anomaly_engine
from src.evidence_engine import evidence_engine
from src.investigator_engine import investigator_engine
from src.fo_engine import fo_engine
from src.baseline_store import baseline_store


def test_transmission_engine():
    """Validates multi-chain data model and live evaluation."""
    chains = transmission_engine.get_all_chains()
    assert len(chains) >= 5, "Transmission engine must support multiple chains"
    
    # Check chain schema
    for c in chains:
        assert "id" in c
        assert "event" in c
        assert "channels" in c
        assert "india_exposure" in c
        assert "sectors" in c
        assert "expected_reaction" in c

    # Live evaluation
    mock_market = {
        "BRENT": {"price": 86.5, "pChange": 4.2},
        "USD/INR": {"price": 83.45, "pChange": 0.35},
        "INDIAVIX": {"price": 16.8, "pChange": 8.5}
    }
    result = transmission_engine.evaluate_live_transmission(mock_market, global_risk_score=72.0)
    assert result["overall_transmission_risk"] >= 50.0
    assert result["status"] in ("CRITICAL", "ELEVATED")
    assert len(result["critical_sectors"]) > 0


def test_reaction_engine():
    """Validates Event -> Reaction Divergence calculation."""
    # Test Brent move with decoupling (OMCs rising despite oil surge)
    actuals = {
        "NIFTY": -0.2,
        "USD_INR": 0.1,
        "OMC_SECTOR": +2.4,  # Divergent! Expected is negative
        "PAINT_SECTOR": -0.5
    }
    analysis = reaction_engine.analyze_event_reaction(
        event_name="Oil Escalation Test",
        driver_type="BRENT_CRUDE",
        driver_move_pct=5.0,
        actual_responses=actuals
    )
    assert analysis["reaction_divergence_flag"] is True
    assert len(analysis["divergences"]) >= 1
    omc_div = [d for d in analysis["divergences"] if d["asset"] == "OMC_SECTOR"][0]
    assert omc_div["type"] == "DECOUPLING_STRENGTH"
    assert "INVESTIGATE" in omc_div["action_required"]


def test_anomaly_engine():
    """Validates multi-dimensional statistical z-score calculations."""
    res = anomaly_engine.evaluate_asset(
        symbol="ADANIPORTS",
        price=1420.0,
        pct_change=4.82,
        volume=3.5e7,  # high volume
        market_return=0.5,
        sector_return=0.8,
        news_count=5
    )
    devs = res["deviations"]
    assert "price_z" in devs
    assert "volume_z" in devs
    assert "market_relative_z" in devs
    assert "sector_relative_z" in devs
    assert "news_intensity_z" in devs
    assert devs["price_z"] >= 2.0
    assert res["action"] in ("INVESTIGATE", "WATCH")

    # Scan universe
    scan = anomaly_engine.scan_monitored_universe({"NIFTY": {"pChange": 0.4}})
    assert len(scan) >= 5
    assert scan[0]["composite_score"] >= scan[-1]["composite_score"]


def test_evidence_engine():
    """Validates RAG Evidence Vault and provenance classification."""
    all_ev = evidence_engine.get_all_evidence()
    assert len(all_ev) >= 6
    
    # Check that provenance types are correctly specified
    for ev in all_ev:
        assert ev["provenance_type"] in ("OBSERVED", "INFERRED", "PREDICTED", "UNKNOWN")
        assert "source" in ev
        assert "timestamp" in ev
        assert "observation" in ev

    # Search functionality
    search_res = evidence_engine.search_evidence(query="Hormuz")
    assert len(search_res) >= 1
    assert search_res[0]["id"] == "EV-101"


def test_investigator_engine():
    """Validates 12-step analyst workstation structured brief generation."""
    brief = investigator_engine.investigate(
        query="Why is India risk increasing today?",
        market_state={
            "BRENT": {"price": 85.12, "pChange": 3.88},
            "USD/INR": {"price": 83.24, "pChange": 0.10},
            "NIFTY": {"price": 24117.0, "pChange": -0.45},
            "INDIAVIX": {"price": 15.2, "pChange": 5.2}
        }
    )
    # Required output structure
    assert "assessment" in brief
    assert "risk" in brief
    assert "confidence" in brief
    assert "key_drivers" in brief
    assert "transmission" in brief
    assert "exposure" in brief
    assert "evidence" in brief
    assert "contradictions" in brief
    assert "unknowns" in brief
    
    # Public investigator abstains instead of reusing unrelated seed EV records.
    assert brief["status"] == "INSUFFICIENT_EVIDENCE"
    assert brief["risk"] is None and brief["confidence"] is None
    assert all(e["id"].startswith("CIT-") and e["grade"] == "UNVERIFIED" for e in brief["evidence"])


def test_fo_engine():
    """Validates F&O positioning classification, basis, and institutional disclaimers."""
    overview = fo_engine.get_positioning_overview()
    assert "contracts" in overview
    assert "summary" in overview
    assert len(overview["contracts"]) >= 5
    
    # Check 4-quadrant buildup logic on known test case
    buildup_res = fo_engine.classify_positioning(price_change=2.5, oi_change=15.0)
    assert buildup_res["code"] == "LONG_BUILDUP"
    assert "hedging_disclaimer" in buildup_res

    short_res = fo_engine.classify_positioning(price_change=-2.0, oi_change=12.0)
    assert short_res["code"] == "SHORT_BUILDUP"

    # Spot vs Futures basis calculation via evaluate_item
    item_eval = fo_engine.evaluate_item({
        "symbol": "TEST-FUT",
        "name": "Test Futures",
        "spot": 24000.0,
        "futures_price": 24024.0,
        "price_change_pct": 1.0,
        "oi_change_pct": 5.0,
        "delivery_pct": 0.0
    })
    assert item_eval["basis"] == 24.0
    assert item_eval["basis_pct"] == 0.1
    assert item_eval["basis_status"] == "PREMIUM"


def test_baseline_store():
    """Validates local SQLite persistence of 252-day distribution baselines & fundamentals."""
    baselines = baseline_store.get_all_baselines()
    assert len(baselines) >= 10
    
    adani_base = baseline_store.get_baseline("ADANIPORTS")
    assert adani_base is not None
    assert adani_base["symbol"] == "ADANIPORTS"
    assert adani_base["window_days"] == 252
    assert "sigma_return" in adani_base
    assert "pe_ratio" in adani_base
    assert "debt_to_equity" in adani_base
    assert "roe_pct" in adani_base

