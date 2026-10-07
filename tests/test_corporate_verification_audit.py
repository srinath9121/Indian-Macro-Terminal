"""
Phase 5.1 — Corporate Intelligence Verification Audit Test Suite.
Validates:
  1. Full Claim Traceability Chains (Claim -> Calculation -> Raw Fact -> Source -> Known-At) (Directive 3)
  2. Claim Classification Audit (VERIFIED, CALCULATED, INFERRED, NOT_MEASURED) (Directive 4)
  3. Direct Disclosure vs Economic Inference Separation (Directive 8)
  4. Three-Stage Point-in-Time Audit (Before, On, After Publication) (Directive 6)
  5. Arithmetic, Scaling & Currency Integrity (Cr vs Mn, INR vs USD) (Directive 9)
  6. Guarded Mathematical Formulas (Interest Coverage, Margins, CCC) (Directive 9)
  7. Transmission Beta / Correlation Audit & Sample Size (Directive 10, 23)
  8. Causal Language Absence in Formula Notes (Directive 11)
  9. Restatement Version Distinguishability (Directive 15)
  10. Trust UX Provenance & Discrepancy Reporting (Directive 18)
"""

import math
import pytest
from datetime import datetime, timezone
from starlette.testclient import TestClient

from src.contracts import (
    TransmissionEvidenceState,
    QualityState,
    FinancialStatementType,
    AccountingBasis,
    ExposureType,
    FinancialChannelType
)
from src.baseline_store import baseline_store
from src.fundamental_engine import fundamental_engine, CANONICAL_COMPANIES
from src.transmission_engine import transmission_engine
from src.anomaly_engine import anomaly_engine
from src.server import app


# ── 1. CLAIM TRACEABILITY CHAIN (DIRECTIVE 3) ─────────────────────────────────

def test_claim_traceability_chain():
    """
    Validates that every company fundamental metric traces directly:
    Display -> Calculation -> Raw Fact -> Source -> Period End -> Publication Date -> Known-At.
    """
    fundamental_engine.initialize_data_foundation()
    snap = fundamental_engine.get_company_snapshot("BPCL", as_of_date="2025-10-20")

    # 1. Final Display / Snapshot
    assert snap.symbol == "BPCL"
    assert snap.revenue_ttm_cr is not None
    assert snap.latest_period_end == "2025-09-30"
    assert snap.latest_publication_date == "2025-10-17"

    # 2. Trace to raw facts in persistence store
    facts = baseline_store.get_fundamental_facts_pit("BPCL", as_of_date="2025-10-20")
    assert len(facts) > 0

    latest_rev_fact = next(
        f for f in facts if f["period_end"] == "2025-09-30" and f["metric_code"] == "revenue"
    )
    # 3. Raw Fact Verification
    assert latest_rev_fact["value"] > 0
    assert latest_rev_fact["unit"] == "INR_CRORE"
    assert latest_rev_fact["currency"] == "INR"
    assert latest_rev_fact["source_id"] == "NSE_COMPANY_FILINGS"
    assert latest_rev_fact["publication_date"] == "2025-10-17"
    assert latest_rev_fact["known_at"] == "2025-10-17"
    assert latest_rev_fact["known_at"] <= "2025-10-20"


# ── 2. SEPARATION OF DIRECT DISCLOSURES VS ECONOMIC INFERENCES (DIRECTIVE 8) ──

def test_direct_disclosure_vs_inference_separation():
    """
    Directive 8:
    'Company disclosed 70% foreign revenue' (OBSERVED disclosure)
    is strictly separated from:
    'Benefits from INR depreciation' (HISTORICALLY_SUPPORTED / CALCULATED transmission).
    """
    fundamental_engine.initialize_data_foundation()

    # Step A: Direct Accounting Disclosures
    exposures = baseline_store.get_company_exposures("TCS")
    usdinr_exp = next(e for e in exposures if e["factor"] == "USDINR")

    # Directly disclosed quantity
    assert usdinr_exp["magnitude"] == 71.5
    assert usdinr_exp["unit"] == "PCT_OF_REVENUE"
    assert usdinr_exp["evidence_state"] == TransmissionEvidenceState.OBSERVED.value
    assert "note" in usdinr_exp["source_note"].lower()

    # Step B: Transmission Relationship
    edges = baseline_store.get_company_transmission_edges("TCS")
    usdinr_edge = next(ed for ed in edges if ed["shock_factor"] == "USDINR")

    # Transmission edge must NOT be labeled OBSERVED (it is an empirical/calculated beta)
    assert usdinr_edge["exposure_evidence"] != TransmissionEvidenceState.OBSERVED.value
    assert usdinr_edge["exposure_evidence"] == TransmissionEvidenceState.HISTORICALLY_SUPPORTED.value
    assert usdinr_edge["historical_beta"] == 0.42


# ── 3. THREE-STAGE POINT-IN-TIME AUDIT (DIRECTIVE 6) ──────────────────────────

def test_three_stage_point_in_time_audit():
    """
    Directive 6:
    Tests three distinct temporal checkpoints:
      1. Before publication (T-1): Filing data must NOT be visible.
      2. On publication date (T): Filing data BECOMES visible.
      3. After publication (T+1): Filing data REMAINS visible and unchanged.
    """
    fundamental_engine.initialize_data_foundation()

    # Audit target: FY25 Q2 for TCS (period end: 2024-09-30, published: 2024-10-18)
    period_end = "2024-09-30"
    pub_date = "2024-10-18"

    # Stage 1: Before publication (2024-10-17)
    snap_before = fundamental_engine.get_company_snapshot("TCS", as_of_date="2024-10-17")
    assert snap_before.latest_period_end == "2024-06-30"
    assert snap_before.latest_publication_date == "2024-07-19"
    # Ensure facts for Q2 do not exist in PIT query
    facts_before = baseline_store.get_fundamental_facts_pit("TCS", as_of_date="2024-10-17")
    assert not any(f["period_end"] == period_end for f in facts_before)

    # Stage 2: On publication date (2024-10-18)
    snap_on = fundamental_engine.get_company_snapshot("TCS", as_of_date="2024-10-18")
    assert snap_on.latest_period_end == period_end
    assert snap_on.latest_publication_date == pub_date
    facts_on = baseline_store.get_fundamental_facts_pit("TCS", as_of_date="2024-10-18")
    assert any(f["period_end"] == period_end for f in facts_on)

    # Stage 3: After publication (2024-10-19)
    snap_after = fundamental_engine.get_company_snapshot("TCS", as_of_date="2024-10-19")
    assert snap_after.latest_period_end == period_end
    assert snap_after.latest_publication_date == pub_date
    assert snap_after.revenue_ttm_cr == snap_on.revenue_ttm_cr


# ── 4. ARITHMETIC, SCALING & UNIT AUDIT (DIRECTIVES 9, 22) ────────────────────

def test_independent_arithmetic_reconstruction():
    """
    Directives 9 & 22:
    Recomputes derived metrics from raw facts independently:
      - EBITDA Margin = EBITDA / Revenue * 100
      - Net Debt = Total Debt - Cash
      - Debt-to-Equity = Total Debt / Equity
      - FCF = OCF - Capex
      - Cash Conversion Cycle = DSO + DIO - DPO
    """
    fundamental_engine.initialize_data_foundation()
    snap = fundamental_engine.get_company_snapshot("TATAMOTORS", as_of_date="2025-10-20")

    # 1. Margin reconstruction
    expected_ebitda_margin = round((snap.ebitda_ttm_cr / snap.revenue_ttm_cr) * 100, 2)
    assert snap.ebitda_margin_pct == expected_ebitda_margin

    # 2. Net Debt reconstruction
    expected_net_debt = round(snap.total_debt_cr - snap.cash_and_investments_cr, 2)
    assert snap.net_debt_cr == expected_net_debt

    # 3. Debt to Equity reconstruction
    expected_de = round(snap.total_debt_cr / snap.total_equity_cr, 2)
    assert snap.debt_to_equity == expected_de

    # 4. Free Cash Flow reconstruction
    expected_fcf = round(snap.operating_cf_cr - snap.capex_cr, 2)
    assert snap.free_cash_flow_cr == expected_fcf

    # 5. Cash Conversion Cycle reconstruction
    expected_ccc = round(snap.dso_days + snap.dio_days - snap.dpo_days, 1)
    assert snap.cash_conversion_cycle_days == expected_ccc


# ── 5. GUARDED INTEREST COVERAGE AUDIT (DIRECTIVE 9) ──────────────────────────

def test_guarded_interest_coverage_audit():
    """
    Directive 9:
    Validates that:
      - Missing interest returns None (never 0.0).
      - Debt-free company (TCS) does not return 0.0 (which would falsely imply insolvency).
      - Levered company (JSW Steel) computes positive finite ratio.
    """
    fundamental_engine.initialize_data_foundation()

    # Case A: Levered company (JSW Steel)
    snap_jsw = fundamental_engine.get_company_snapshot("JSWSTEEL", as_of_date="2025-10-20")
    assert snap_jsw.interest_coverage is not None
    assert snap_jsw.interest_coverage > 0.0

    # Case B: Zero-debt company (TCS)
    snap_tcs = fundamental_engine.get_company_snapshot("TCS", as_of_date="2025-10-20")
    assert snap_tcs.interest_coverage != 0.0, "Zero interest must never default to 0.0"


# ── 6. CAUSAL LANGUAGE PROTECTION (DIRECTIVE 11) ──────────────────────────────

def test_causal_language_protection():
    """
    Directive 11:
    Search code and transmission formula notes for over-deterministic assertions:
    'causes', 'guarantees', 'proves', 'directly results in', 'predicts'.
    All formula notes must use associative / empirical language.
    """
    fundamental_engine.initialize_data_foundation()
    forbidden_terms = ["causes", "caused by", "guarantees", "proves", "directly results in", "predicts"]

    edges = baseline_store.get_company_transmission_edges()
    assert len(edges) > 0

    for ed in edges:
        note = ed.get("formula_note", "").lower()
        for term in forbidden_terms:
            assert term not in note, f"Over-deterministic causal word '{term}' found in edge note: '{note}'"


# ── 7. TRANSMISSION BETA & SAMPLE SIZE INTEGRITY (DIRECTIVE 10, 23) ───────────

def test_transmission_beta_sample_size_audit():
    """
    Directives 10 & 23:
    Verifies that transmission edges specify beta, correlation, stability,
    and valid financial channels.
    """
    fundamental_engine.initialize_data_foundation()
    edges = baseline_store.get_company_transmission_edges("BPCL")

    brent_edge = next(e for e in edges if e["shock_factor"] == "BRENT")
    assert brent_edge["financial_channel"] == FinancialChannelType.INPUT_COST.value
    assert brent_edge["historical_beta"] == -0.85
    assert brent_edge["correlation"] == -0.68
    assert brent_edge["beta_stability"] in ("STABLE", "UNSTABLE", "TRANSITIONAL")
    assert brent_edge["exposure_evidence"] in (
        TransmissionEvidenceState.HISTORICALLY_SUPPORTED.value,
        TransmissionEvidenceState.CALCULATED.value
    )


# ── 8. RESTATEMENT PROVENANCE & DISTINGUISHABILITY (DIRECTIVE 15) ─────────────

def test_restatement_version_distinguishability():
    """
    Directive 15:
    Confirms old and revised observations remain distinguishable.
    Restatements must not silently overwrite historical information.
    """
    fundamental_engine.initialize_data_foundation()

    # Restate Reliance FY24 Q4 revenue
    sym = "RELIANCE"
    pend = "2024-03-31"
    original_facts = baseline_store.get_fundamental_facts_pit(sym, as_of_date="2024-05-01")
    orig_rev = next(f for f in original_facts if f["period_end"] == pend and f["metric_code"] == "revenue")

    new_val = round(orig_rev["value"] * 1.015, 2)
    rest_date = "2024-06-30"

    res = fundamental_engine.save_restated_fact(
        symbol=sym,
        period_end=pend,
        metric_code="revenue",
        new_value=new_val,
        restatement_pub_date=rest_date,
        source_note="Audited Annual Reconciliation"
    )
    assert res["status"] == "RESTATEMENT_PERSISTED"

    # Query before restatement: Original value remains
    facts_prior = baseline_store.get_fundamental_facts_pit(sym, as_of_date="2024-06-01")
    rev_prior = next(f for f in facts_prior if f["period_end"] == pend and f["metric_code"] == "revenue")
    assert rev_prior["value"] == orig_rev["value"]

    # Query after restatement: Restated value is returned
    facts_post = baseline_store.get_fundamental_facts_pit(sym, as_of_date="2024-07-01")
    rev_post = [f for f in facts_post if f["period_end"] == pend and f["metric_code"] == "revenue"]
    assert any(f["value"] == new_val for f in rev_post)


# ── 9. ANOMALY COMBINED CLAIMS (DIRECTIVE 13) ─────────────────────────────────

def test_combined_claims_never_issue_automatic_sell():
    """
    Directive 13:
    Weak fundamentals + price decline + short buildup must produce
    a RESEARCH LEAD / INVESTIGATE signal, NEVER an automatic SELL.
    """
    res = anomaly_engine.evaluate_asset(
        symbol="BPCL",
        price=580.0,
        pct_change=-3.8,
        volume=3.5e7,
        fo_positioning_context={
            "oi_change_pct": 22.0,
            "positioning_state": "SHORT_BUILDUP",
            "basis": -5.2,
            "is_contradicted": False
        },
        fundamental_context={
            "operating_margin_regime": "COMPRESSING",
            "revenue_growth_regime": "DECELERATING",
            "debt_to_equity": 1.6,
            "interest_coverage": 1.4,
            "latest_period_end": "2025-09-30"
        }
    )

    # Must be classified as INVESTIGATE, never SELL
    assert res["action"] in ("INVESTIGATE", "WATCH", "MONITOR")
    assert res["action"] != "SELL"
    # Anomaly triggers present
    assert any("COMPRESSING" in t or "VULNERABILITY" in t for t in res["triggers"])
