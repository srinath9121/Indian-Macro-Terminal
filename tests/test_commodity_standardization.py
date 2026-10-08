"""
India Macro Terminal — Targeted Commodity Data-Integrity Standardization Tests
Validates all 8 core commodities for canonical benchmarks, units, sources,
price types, change comparison bases, and provenance integration.
"""

import pytest
from src.commodity_engine import CommodityEngine, COMMODITY_METADATA, compute_india_conversion
from src.contracts import PriceType, CommodityQuote, CommodityObservationRecord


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
        assert meta["source_authority"] == "PRIMARY"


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
        assert s["source_authority"] == "PRIMARY"
        assert s["usd_price"] > 0
        assert s["inr_price"] > 0


def test_commodity_quote_dataclass_instantiation():
    """Validates CommodityQuote object creation and contract validation."""
    quote = CommodityQuote(
        commodity="BRENT",
        instrument_id="ICE_BRENT_FUTURES",
        benchmark="ICE Brent Crude Futures",
        contract="Front-Month / EOD",
        price=85.12,
        currency="USD",
        unit="USD/barrel",
        price_type=PriceType.SETTLEMENT,
        change_percent=3.88,
        change_basis="vs previous settlement",
        source_id="SRC-ICE",
        provider="ICE",
        source_authority="PRIMARY",
        source_timestamp="2026-10-08T00:00:00Z",
        freshness_state="EOD"
    )

    assert quote.commodity == "BRENT"
    assert quote.instrument_id == "ICE_BRENT_FUTURES"
    assert quote.benchmark == "ICE Brent Crude Futures"
    assert quote.price_type == PriceType.SETTLEMENT
    assert quote.source_authority == "PRIMARY"
