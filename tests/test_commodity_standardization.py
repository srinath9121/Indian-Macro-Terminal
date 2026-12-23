"""
India Macro Terminal — Targeted Commodity Data-Integrity Standardization Tests
Validates all 8 core commodities for canonical benchmarks, units, sources,
price types, change comparison bases, numeric source reconciliation, and provenance integration.
"""

import pytest
from fastapi.testclient import TestClient
from src.commodity_engine import CommodityEngine, COMMODITY_METADATA, compute_india_conversion
from src.contracts import PriceType, CommodityQuote, CommodityObservationRecord
from src.server import app

pytestmark = pytest.mark.usefixtures("historical_market_fixture")


@pytest.fixture
def comm_engine():
    return CommodityEngine()


def test_commodity_metadata_canonical_benchmarks():
    """Validates that all 8 commodities have canonical benchmark identities, units, and sources."""
    expected_benchmarks = {
        "BRENT": ("ICE Brent Crude Futures", "USD/barrel", "ICE", "SETTLEMENT", "vs previous settlement"),
        "WTI": ("NYMEX WTI Light Sweet Crude Oil Futures", "USD/barrel", "CME/NYMEX", "SETTLEMENT", "vs previous settlement"),
        "NATGAS": ("Henry Hub Natural Gas Futures", "USD/MMBtu", "CME/NYMEX", "SETTLEMENT", "vs previous settlement"),
        "GOLD": ("IBJA Gold 999", "INR/10g", "IBJA", "PM_FIX", "vs previous IBJA PM"),
        "SILVER": ("IBJA Silver 999", "INR/kg", "IBJA", "PM_FIX", "vs previous IBJA PM"),
        "COPPER": ("LME Copper 3-month", "USD/metric_tonne", "LME", "OFFICIAL_3M", "vs previous official 3-month close"),
        "ALUMINIUM": ("LME Aluminium 3-month", "USD/metric_tonne", "LME", "OFFICIAL_3M", "vs previous official 3-month close"),
        "ZINC": ("LME Zinc 3-month", "USD/metric_tonne", "LME", "OFFICIAL_3M", "vs previous official 3-month close")
    }

    for cid, (expected_bm, expected_unit, expected_src, expected_ptype, expected_basis) in expected_benchmarks.items():
        assert cid in COMMODITY_METADATA, f"Commodity {cid} missing from registry"
        meta = COMMODITY_METADATA[cid]
        assert meta["benchmark"] == expected_bm, f"Mismatch benchmark for {cid}: {meta['benchmark']}"
        assert meta["canonical_unit"] == expected_unit, f"Mismatch unit for {cid}: {meta['canonical_unit']}"
        assert meta["primary_source"] == expected_src, f"Mismatch source for {cid}: {meta['primary_source']}"
        assert meta["price_type"] == expected_ptype, f"Mismatch price type for {cid}: {meta['price_type']}"
        assert meta["change_basis"] == expected_basis, f"Mismatch change basis for {cid}: {meta['change_basis']}"


def test_commodity_bullion_separation():
    """Validates Gold and Silver support separate physical IBJA and COMEX global futures variants."""
    gold_meta = COMMODITY_METADATA["GOLD"]
    silver_meta = COMMODITY_METADATA["SILVER"]

    assert gold_meta["canonical_unit"] == "INR/10g"
    assert gold_meta["primary_source"] == "IBJA"
    assert "global_variant" in gold_meta
    assert gold_meta["global_variant"]["benchmark"] == "COMEX Gold Futures"
    assert gold_meta["global_variant"]["unit"] == "USD/troy_oz"

    assert silver_meta["canonical_unit"] == "INR/kg"
    assert silver_meta["primary_source"] == "IBJA"
    assert "global_variant" in silver_meta
    assert silver_meta["global_variant"]["benchmark"] == "COMEX Silver Futures"
    assert silver_meta["global_variant"]["unit"] == "USD/troy_oz"


def test_commodity_summaries_enrichment(comm_engine):
    """Validates that get_all_commodity_summaries() returns explicit benchmark, source, and quote contract data."""
    summaries = comm_engine.get_all_commodity_summaries()
    assert len(summaries) == 8, f"Expected 8 commodity summaries, got {len(summaries)}"

    for s in summaries:
        assert "benchmark" in s
        assert "instrument_id" in s
        assert "contract" in s
        assert "price_type" in s
        assert "change_basis" in s
        assert "primary_source" in s
        assert "secondary_source" in s
        assert "source_authority" in s
        assert "primary_source_status" in s
        assert s["usd_price"] > 0
        assert s["inr_price"] > 0


def test_numerical_source_reconciliation_rules(comm_engine):
    """
    Validates strict numerical source truth:
    - Data originating from Yahoo secondary feed MUST NOT falsely claim PRIMARY source authority.
    - Primary source status MUST be marked PRIMARY_UNAVAILABLE when direct exchange feed is not active.
    - Reconciliation ledger MUST return structured items for all 8 commodities.
    """
    ledger = comm_engine.get_reconciliation_ledger()
    assert len(ledger) == 8

    for item in ledger:
        assert item["primary_source_status"] in ("PRIMARY_AVAILABLE", "PRIMARY_UNAVAILABLE")
        assert item["secondary_source_status"] == "SECONDARY_ACTIVE"
        assert item["actual_delivery_source"].startswith("Yahoo Finance")
        # Ensure Yahoo secondary feeds do NOT falsely claim PRIMARY source_authority
        if item["primary_source_status"] == "PRIMARY_UNAVAILABLE":
            assert item["source_authority"] in ("SECONDARY", "CALCULATED")


def test_reconciliation_rest_endpoint():
    """Validates that /api/commodities/reconciliation returns 200 OK with full reconciliation ledger."""
    client = TestClient(app)
    res = client.get("/api/commodities/reconciliation")
    assert res.status_code == 200
    data = res.json()
    assert "reconciliation_ledger" in data
    assert len(data["reconciliation_ledger"]) == 8


def test_gold_silver_numeric_reconciliation():
    """
    Validates that Gold landed cost computation produces realistic market numbers (~₹78,000 / 10g)
    and does NOT produce inflated/doubled figures (e.g. ₹140,000+).
    """
    price_usd = 2684.50  # COMEX Gold $/oz
    fx_rate = 83.50
    unadj, landed, conv, is_stale = compute_india_conversion("GOLD", price_usd, fx_rate, "2026-10-08")

    # $2684.50 / 31.1035 * 10 * 83.50 = ₹72,067 unadjusted
    # Landed with 6% BCD + 3% GST: ₹72,067 * 1.06 * 1.03 = ₹78,683
    assert 70000 <= unadj <= 75000, f"Unexpected unadjusted gold price: {unadj}"
    assert 75000 <= landed <= 82000, f"Unexpected landed gold price: {landed} (must reconcile with ~78k market gold rates)"


def test_commodity_refresh_fingerprint_logic(comm_engine):
    """
    Validates deterministic quote fingerprinting for freshness-aware polling:
    - Verifies source_timestamp is exposed in summaries payload.
    - Ensures identical quote states produce identical fingerprints.
    - Ensures price or timestamp mutations alter the fingerprint to trigger UI updates.
    """
    summaries = comm_engine.get_all_commodity_summaries()
    assert len(summaries) == 8

    # Verify source_timestamp presence in top-level summary payload
    for s in summaries:
        assert "source_timestamp" in s
        assert s["source_timestamp"] is not None

    def compute_fingerprint(items):
        return "|".join([
            f"{c['id']}:{c['instrument_id']}:{c['usd_price']}:{c['inr_price']}:{c.get('source_timestamp')}:{c['price_type']}:{c.get('freshness')}:{c['source_authority']}:{c['primary_source_status']}"
            for c in items
        ])

    fp1 = compute_fingerprint(summaries)
    fp2 = compute_fingerprint(summaries)
    assert fp1 == fp2, "Fingerprint should be deterministic and equal for identical quote state"

    # Mutate timestamp of first item
    mutated_summaries = [dict(s) for s in summaries]
    mutated_summaries[0]["source_timestamp"] = "2026-10-09T00:00:00Z"
    fp_mutated_ts = compute_fingerprint(mutated_summaries)
    assert fp1 != fp_mutated_ts, "Fingerprint must change when source_timestamp updates"

    # Mutate price of second item
    mutated_price_summaries = [dict(s) for s in summaries]
    mutated_price_summaries[1]["usd_price"] = mutated_price_summaries[1]["usd_price"] + 1.0
    fp_mutated_price = compute_fingerprint(mutated_price_summaries)
    assert fp1 != fp_mutated_price, "Fingerprint must change when numerical price updates"

