"""
Phase 5 — Corporate Fundamentals & Balance-Sheet Transmission Test Suite.
Validates:
  1. Canonical Company Identity & Mapping (Directives 4, 30)
  2. Point-in-Time Financial Statement Facts & Leakage Safety (Directives 3, 29)
  3. Income Statement, TTM Aggregations & Margins (Directive 5)
  4. Balance Sheet, Debt vs Net Debt & Leverage (Directive 6)
  5. Cash Flow & FCF Compatibility (Directive 7)
  6. Profitability / Return Metrics (ROE, ROCE, ROA) (Directive 8)
  7. Interest Coverage Zero/Negative Denominator Guards (Directive 9)
  8. Working Capital Intelligence (DSO, DIO, DPO, CCC) (Directive 10)
  9. Disclosed FX, Commodity & Rate Exposures (Directives 11, 12, 13)
  10. Strict Evidence States (OBSERVED, CALCULATED, NOT_MEASURED) (Directive 19)
  11. Fundamental Regimes (Accelerating, Compressing, Stable) (Directive 15)
  12. Valuation Multiples & Multi-Period Context (Directive 17)
  13. Corporate Fundamental Transmission Graph (Directives 18, 20)
  14. Fundamental + Market Divergence in Anomaly Engine (Directive 22)
  15. Financial Restatements & Provenance Preservation (Directive 27)
  16. Phase 5 REST API Endpoints & Trust Metadata (Directives 24, 26)
"""

import os
import pytest
from datetime import datetime, timezone
from starlette.testclient import TestClient

from src.contracts import (
    FinancialStatementType,
    AccountingBasis,
    AuditStatus,
    ExposureType,
    FinancialChannelType,
    TransmissionEvidenceState,
    QualityState,
    CompanyProfileRecord,
    CompanyExposureRecord,
    CompanyTransmissionEdgeRecord,
    CompanyFundamentalSnapshot
)
from src.baseline_store import baseline_store
from src.fundamental_engine import (
    fundamental_engine, CANONICAL_COMPANIES, COMPANY_SEED_PROFILES, SEED_PERIODS
)
from src.anomaly_engine import anomaly_engine
from src.transmission_engine import transmission_engine
from src.server import app


# ── 1. CANONICAL COMPANY IDENTITY & MAPPING ───────────────────────────────────

def test_canonical_company_identity():
    """
    Validates that monitored companies use canonical exchange identifiers (ISIN/NSE),
    sectors, currencies, and distinguish financial vs non-financial institutions.
    """
    fundamental_engine.initialize_data_foundation()
    core_symbols = ["RELIANCE", "BPCL", "TATAMOTORS", "HDFCBANK", "TCS", "INFY", "JSWSTEEL", "ADANIPORTS"]
    for sym in core_symbols:
        assert sym in CANONICAL_COMPANIES
        meta = CANONICAL_COMPANIES[sym]
        assert meta["company_id"].startswith("INE")
        assert meta["currency"] == "INR"
        assert meta["exchange"] == "NSE"
        assert meta["sector"]
        assert meta["industry"]
        assert isinstance(meta["is_financial"], bool)

    # Banking institution flagged correctly
    assert CANONICAL_COMPANIES["HDFCBANK"]["is_financial"] is True
    assert CANONICAL_COMPANIES["RELIANCE"]["is_financial"] is False


# ── 2. POINT-IN-TIME LEAKAGE SAFETY TEST (MANDATORY DIRECTIVE 29) ─────────────

def test_point_in_time_leakage_safety():
    """
    MANDATORY DIRECTIVE 29:
    Explicit test proving a financial result published on date T
    CANNOT be observed or used by an analysis/backtest dated before T.

    Tests separately:
      - fiscal_period_end (e.g. 2024-12-31 for Q3)
      - publication_date (e.g. 2025-01-17 for Q3)
      - observation as_of_date:
          as_of 2025-01-16 (T-1) -> Q3 is NOT visible. Latest visible is Q2 (ended 2024-09-30).
          as_of 2025-01-17 (T)   -> Q3 BECOMES visible.
    """
    fundamental_engine.initialize_data_foundation()

    # Step A: Query as of 2025-01-16 (1 day BEFORE Q3 FY25 was published)
    snap_before = fundamental_engine.get_company_snapshot("BPCL", as_of_date="2025-01-16")
    assert snap_before.latest_period_end == "2024-09-30", (
        f"Leakage detected! On 2025-01-16, expected latest period 2024-09-30 (Q2), got {snap_before.latest_period_end}"
    )
    assert snap_before.latest_publication_date == "2024-10-18"

    # Verify raw facts query before publication date
    facts_before = baseline_store.get_fundamental_facts_pit("BPCL", as_of_date="2025-01-16")
    for f in facts_before:
        assert f["known_at"] <= "2025-01-16"
        assert f["period_end"] <= "2024-09-30"

    # Step B: Query as of 2025-01-18 (1 day AFTER Q3 FY25 was published on 2025-01-17)
    snap_after = fundamental_engine.get_company_snapshot("BPCL", as_of_date="2025-01-18")
    assert snap_after.latest_period_end == "2024-12-31", (
        f"Post-publication update failed. Expected 2024-12-31, got {snap_after.latest_period_end}"
    )
    assert snap_after.latest_publication_date == "2025-01-17"

    # Revenue must reflect newly released Q3 facts
    assert snap_after.revenue_ttm_cr != snap_before.revenue_ttm_cr


# ── 3. INCOME STATEMENT & MARGINS ─────────────────────────────────────────────

def test_income_statement_ttm_and_margins():
    """
    Validates TTM revenue, operating profit, EBITDA, PAT, and margin calculations.
    """
    fundamental_engine.initialize_data_foundation()
    snap = fundamental_engine.get_company_snapshot("TCS", as_of_date="2025-10-20")

    assert snap.revenue_ttm_cr is not None and snap.revenue_ttm_cr > 200000.0  # ~240k Cr
    assert snap.ebitda_ttm_cr is not None and snap.ebitda_ttm_cr > 0
    assert snap.pat_ttm_cr is not None and snap.pat_ttm_cr > 0

    # Margins
    assert snap.ebitda_margin_pct is not None
    assert 22.0 <= snap.ebitda_margin_pct <= 32.0  # TCS typical EBITDA margin
    assert snap.pat_margin_pct is not None
    assert 16.0 <= snap.pat_margin_pct <= 24.0

    # YoY Revenue growth
    assert snap.revenue_growth_yoy_pct is not None


# ── 4. BALANCE SHEET, NET DEBT & LEVERAGE ─────────────────────────────────────

def test_balance_sheet_debt_and_leverage():
    """
    Validates total debt, cash, net debt, and debt-to-equity.
    Confirms debt-free vs levered companies.
    """
    fundamental_engine.initialize_data_foundation()

    # Case 1: Levered company (JSW Steel)
    snap_jsw = fundamental_engine.get_company_snapshot("JSWSTEEL", as_of_date="2025-10-20")
    assert snap_jsw.total_debt_cr is not None and snap_jsw.total_debt_cr > 50000.0
    assert snap_jsw.cash_and_investments_cr is not None and snap_jsw.cash_and_investments_cr > 0
    assert snap_jsw.net_debt_cr == round(snap_jsw.total_debt_cr - snap_jsw.cash_and_investments_cr, 2)
    assert snap_jsw.debt_to_equity is not None and snap_jsw.debt_to_equity > 0.8

    # Case 2: Debt-free company (TCS)
    snap_tcs = fundamental_engine.get_company_snapshot("TCS", as_of_date="2025-10-20")
    assert snap_tcs.total_debt_cr == 0.0
    assert snap_tcs.net_debt_cr < 0.0  # Net cash
    assert snap_tcs.debt_to_equity == 0.0


# ── 5. CASH FLOW & FCF ────────────────────────────────────────────────────────

def test_cash_flow_and_fcf_compatibility():
    """
    Validates operating cash flow, capex, and FCF = OCF - Capex.
    """
    fundamental_engine.initialize_data_foundation()
    snap = fundamental_engine.get_company_snapshot("RELIANCE", as_of_date="2025-10-20")
    assert snap.operating_cf_cr is not None and snap.operating_cf_cr > 0
    assert snap.capex_cr is not None and snap.capex_cr > 0
    expected_fcf = round(snap.operating_cf_cr - snap.capex_cr, 2)
    assert snap.free_cash_flow_cr == expected_fcf


# ── 6. PROFITABILITY & CAPITAL EFFICIENCY ─────────────────────────────────────

def test_profitability_roe_and_roce():
    """
    Validates ROE and ROCE with documented denominators.
    """
    fundamental_engine.initialize_data_foundation()
    snap = fundamental_engine.get_company_snapshot("TCS", as_of_date="2025-10-20")
    assert snap.roe_pct is not None and snap.roe_pct > 30.0  # TCS has high capital efficiency
    assert snap.roce_pct is not None and snap.roce_pct > 30.0


# ── 7. INTEREST COVERAGE GUARDS (MANDATORY DIRECTIVE 9) ────────────────────────

def test_interest_coverage_zero_and_missing_guards():
    """
    MANDATORY DIRECTIVE 9:
    Guard against zero interest expense, negative denominators, missing data.
    Never turn unavailable/zero interest into 0.0.
    """
    fundamental_engine.initialize_data_foundation()

    # Case A: Levered company with normal positive interest (BPCL)
    snap_bpcl = fundamental_engine.get_company_snapshot("BPCL", as_of_date="2025-10-20")
    assert snap_bpcl.interest_coverage is not None
    assert snap_bpcl.interest_coverage > 2.0

    # Case B: Debt-free company with zero debt & negligible interest (TCS)
    # Must NOT report 0.0 interest coverage (which falsely implies default)
    snap_tcs = fundamental_engine.get_company_snapshot("TCS", as_of_date="2025-10-20")
    # TCS has interest_q = 180 (lease interest) or 0; interest coverage is either very high or None
    if snap_tcs.interest_coverage is not None:
        assert snap_tcs.interest_coverage > 50.0  # Massively covered
    assert snap_tcs.interest_coverage != 0.0


# ── 8. WORKING CAPITAL INTELLIGENCE ───────────────────────────────────────────

def test_working_capital_intelligence_and_ccc():
    """
    Validates DSO, DIO, DPO, and Cash Conversion Cycle (CCC = DSO + DIO - DPO).
    Financial companies (banks) must NOT report manufacturing inventory days.
    """
    fundamental_engine.initialize_data_foundation()

    # Case A: Non-financial manufacturing / conglomerate (Tata Motors)
    snap_tm = fundamental_engine.get_company_snapshot("TATAMOTORS", as_of_date="2025-10-20")
    assert snap_tm.dso_days is not None and snap_tm.dso_days > 0
    assert snap_tm.dio_days is not None and snap_tm.dio_days > 0
    assert snap_tm.dpo_days is not None and snap_tm.dpo_days > 0
    expected_ccc = round(snap_tm.dso_days + snap_tm.dio_days - snap_tm.dpo_days, 1)
    assert snap_tm.cash_conversion_cycle_days == expected_ccc

    # Case B: Financial institution (HDFC Bank)
    snap_hdfc = fundamental_engine.get_company_snapshot("HDFCBANK", as_of_date="2025-10-20")
    assert snap_hdfc.is_financial is True
    assert snap_hdfc.dso_days is None
    assert snap_hdfc.dio_days is None
    assert snap_hdfc.cash_conversion_cycle_days is None


# ── 9. DISCLOSED EXPOSURES & STRICT EVIDENCE STATES ───────────────────────────

def test_disclosed_exposures_and_evidence_states():
    """
    Validates disclosed commodity, FX, and rate exposures.
    Proves that non-disclosed factors are tagged NOT_MEASURED and never fabricated.
    """
    fundamental_engine.initialize_data_foundation()

    # BPCL: Brent crude feedstock exposure (OBSERVED)
    bpcl_exps = baseline_store.get_company_exposures("BPCL")
    brent_exp = next((e for e in bpcl_exps if e["factor"] == "BRENT"), None)
    assert brent_exp is not None
    assert brent_exp["evidence_state"] == TransmissionEvidenceState.OBSERVED.value
    assert brent_exp["direction"] == "NEGATIVE"
    assert brent_exp["magnitude"] == 74.0

    # TCS: USDINR export revenue exposure (OBSERVED)
    tcs_exps = baseline_store.get_company_exposures("TCS")
    usdinr_exp = next((e for e in tcs_exps if e["factor"] == "USDINR"), None)
    assert usdinr_exp is not None
    assert usdinr_exp["evidence_state"] == TransmissionEvidenceState.OBSERVED.value
    assert usdinr_exp["direction"] == "POSITIVE"

    # JSW Steel: Brent crude is NOT consumed directly; must be NOT_MEASURED
    jsw_exps = baseline_store.get_company_exposures("JSWSTEEL")
    jsw_brent = next((e for e in jsw_exps if e["factor"] == "BRENT"), None)
    assert jsw_brent is not None
    assert jsw_brent["evidence_state"] == TransmissionEvidenceState.NOT_MEASURED.value
    assert jsw_brent["magnitude"] is None


# ── 10. VALUATION MULTIPLES & REGIMES ─────────────────────────────────────────

def test_valuation_multiples_and_regimes():
    """
    Validates P/E, P/B, EV/EBITDA multiples and regime classifications.
    """
    fundamental_engine.initialize_data_foundation()
    snap = fundamental_engine.get_company_snapshot("RELIANCE", as_of_date="2025-10-20", market_price=2950.0)

    assert snap.pe_ratio is not None and snap.pe_ratio > 10.0
    assert snap.pb_ratio is not None and snap.pb_ratio > 1.0
    assert snap.ev_to_ebitda is not None and snap.ev_to_ebitda > 5.0

    # Regimes
    assert snap.revenue_growth_regime in ("ACCELERATING", "STABLE", "DECELERATING")
    assert snap.operating_margin_regime in ("EXPANDING", "STABLE", "COMPRESSING")
    assert snap.leverage_regime in ("CONSERVATIVE", "MODERATE", "HIGH_LEVERAGE", "UNLEVERAGED")


# ── 11. COMPANY TRANSMISSION GRAPH ────────────────────────────────────────────

def test_company_fundamental_transmission_graph():
    """
    Validates graph: Shock Factor -> Financial Channel -> Fundamental Target -> Company Equity.
    """
    fundamental_engine.initialize_data_foundation()
    graph = transmission_engine.get_company_fundamental_transmission_graph("BPCL")

    assert graph["symbol_filter"] == "BPCL"
    assert graph["node_count"] >= 3
    assert graph["edge_count"] >= 2

    # Verify edge attributes
    edge = graph["edges"][0]
    assert "source" in edge
    assert "target" in edge
    assert "channel" in edge
    assert "historical_beta" in edge
    assert "evidence_state" in edge
    assert edge["historical_beta"] < 0  # Brent -> BPCL margin is negative beta


# ── 12. FUNDAMENTAL + MARKET DIVERGENCE IN ANOMALY ENGINE ─────────────────────

def test_fundamental_anomaly_integration():
    """
    Validates that AnomalyEngine consumes fundamental context:
    detects margin compression while equity is rallying,
    and solvency/coverage stress when leveraged assets decline.
    """
    # Test divergence: BPCL rallies +3.5% despite compressing margin regime in filings
    res = anomaly_engine.evaluate_asset(
        symbol="BPCL",
        price=620.0,
        pct_change=3.5,
        volume=2.5e7,
        fundamental_context={
            "operating_margin_regime": "COMPRESSING",
            "revenue_growth_regime": "DECELERATING",
            "revenue_growth_yoy_pct": -2.5,
            "debt_to_equity": 0.8,
            "interest_coverage": 3.2,
            "latest_period_end": "2025-09-30"
        }
    )

    assert res["fundamental_context"] is not None
    # Triggers must include divergence alert
    div_trigger = any("FUNDAMENTAL + MARKET DIVERGENCE" in t for t in res["triggers"])
    assert div_trigger, f"Expected divergence trigger, got: {res['triggers']}"


# ── 13. RESTATEMENT PROVENANCE PRESERVATION ───────────────────────────────────

def test_financial_restatement_provenance():
    """
    MANDATORY DIRECTIVE 27:
    Where a restatement exists, preserve relevant provenance/version.
    Do not silently overwrite historical information.
    """
    fundamental_engine.initialize_data_foundation()

    # Restate BPCL FY24 Q4 revenue due to audited adjustment
    restatement_res = fundamental_engine.save_restated_fact(
        symbol="BPCL",
        period_end="2024-03-31",
        metric_code="revenue",
        new_value=131500.0,
        restatement_pub_date="2024-06-15",
        source_note="Audited Annual Adjustment"
    )
    assert restatement_res["status"] == "RESTATEMENT_PERSISTED"

    # Query before restatement date (2024-05-01): must see original value, NOT new value
    facts_before = baseline_store.get_fundamental_facts_pit("BPCL", as_of_date="2024-05-01")
    rev_before = next(f for f in facts_before if f["period_end"] == "2024-03-31" and f["metric_code"] == "revenue")
    assert rev_before["value"] != 131500.0

    # Query after restatement date (2024-07-01): restated value is visible
    facts_after = baseline_store.get_fundamental_facts_pit("BPCL", as_of_date="2024-07-01")
    rev_after = [f for f in facts_after if f["period_end"] == "2024-03-31" and f["metric_code"] == "revenue"]
    assert any(f["value"] == 131500.0 for f in rev_after)


# ── 14. REST API ENDPOINTS & TRUST METADATA ───────────────────────────────────

def test_fundamental_rest_endpoints(monkeypatch):
    """
    Validates REST API endpoints for companies, snapshots, exposures, transmission, and facts.
    """
    client = TestClient(app)

    # 1. /api/fundamentals/companies
    res_comps = client.get("/api/fundamentals/companies")
    assert res_comps.status_code == 200
    data_comps = res_comps.json()
    assert data_comps["count"] >= 8
    assert any(c["symbol"] == "RELIANCE" for c in data_comps["companies"])

    # 2. /api/fundamentals/company/RELIANCE
    res_comp = client.get("/api/fundamentals/company/RELIANCE")
    assert res_comp.status_code == 200
    assert res_comp.json()["company"]["symbol"] == "RELIANCE"

    # 3. /api/fundamentals/snapshot/BPCL
    res_snap = client.get("/api/fundamentals/snapshot/BPCL")
    assert res_snap.status_code == 200
    snap_data = res_snap.json()
    assert snap_data["symbol"] == "BPCL"
    assert "revenue_ttm_cr" in snap_data
    assert "ebitda_margin_pct" in snap_data
    assert "debt_to_equity" in snap_data
    assert "interest_coverage" in snap_data
    assert "exposures" in snap_data
    assert "transmission_edges" in snap_data
    assert "provenance" in snap_data
    assert snap_data["provenance"]["methodology"] == "TTM_CONSOLIDATED_PIT_FILTERED"

    # 4. /api/fundamentals/facts/TCS
    res_facts = client.get("/api/fundamentals/facts/TCS?statement_type=INCOME_STATEMENT")
    assert res_facts.status_code == 200
    assert res_facts.json()["count"] > 0

    # 5. /api/fundamentals/exposures/TATAMOTORS
    res_exp = client.get("/api/fundamentals/exposures/TATAMOTORS")
    assert res_exp.status_code == 200
    assert res_exp.json()["count"] >= 2

    # 6. /api/fundamentals/transmission/graph
    res_graph = client.get("/api/fundamentals/transmission/graph?symbol=BPCL")
    assert res_graph.status_code == 200
    assert "nodes" in res_graph.json()
    assert "edges" in res_graph.json()

    # 7. /api/fundamentals/restatement (administrative mutation)
    from src import security
    monkeypatch.setattr(security, "TERMINAL_ADMIN_KEY", "test-admin-key")
    res_rest = client.post("/api/fundamentals/restatement", headers={"X-Terminal-Admin-Key": "test-admin-key"}, json={
        "symbol": "TCS",
        "period_end": "2024-03-31",
        "metric_code": "revenue",
        "new_value": 62500.0,
        "source_note": "Audit Note 12 Amendment"
    })
    assert res_rest.status_code == 200
    assert res_rest.json()["status"] == "RESTATEMENT_PERSISTED"
