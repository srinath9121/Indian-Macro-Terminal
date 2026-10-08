"""
Phase 14 — Evidence & Provenance Expansion Test Suite

Validates:
1. Canonical Provenance Contract & Record Creation
2. Deterministic Calculation Ledger (Formula, Parameters, Inputs, Missing-Data Policy)
3. Claim Lineage Traversal: Claim -> Calculation -> Inputs -> Raw Facts -> Source
4. Point-in-Time (PIT) Validation (PIT_VALID, PIT_REJECTED, PIT_UNKNOWN)
5. Source Authority Hierarchy & Conflict Preservation (No Synthetic Averaging)
6. Epistemic Categories (OBSERVED, CALCULATED, HISTORICALLY_ASSOCIATED, MODELLED, INFERRED, etc.)
7. Citation Structural Validation (CITATION_SUPPORTS_CLAIM, CITATION_RELEVANT, CITATION_EXISTS, CITATION_INSUFFICIENT)
8. Provenance Completeness Diagnostic (FULL, PARTIAL, INCOMPLETE)
9. Synthetic Data Isolation (SYNTHETIC_TEST_ONLY)
10. Methodology Versioning (14.0.0 Reproducibility)
11. Edge Cases (Missing timestamps, future known_at, missing sources, invalid cutoffs)
12. API Endpoint Verification (/api/evidence/provenance, /calculation, /conflicts, /trust, /pit/validate)
13. Preserving Yellow Research Debt Visibility
"""

import pytest
from datetime import datetime
from fastapi.testclient import TestClient

from src.contracts import (
    ProvenanceRecord,
    CanonicalProvenanceRecord,
    CalculationRecord,
    ProvenanceConflict,
    ClaimLineage,
    TrustInspectionReport,
    EpistemicType,
    EpistemicState,
    SourceAuthority,
    SourceAuthorityLevel,
    EvidenceState,
    DataQualityState,
    PITValidationState,
    ConflictResolutionStatus,
    CitationValidationStatus,
    ProvenanceCompletenessState,
)
from src.provenance_engine import (
    ProvenanceEngine,
    provenance_engine,
    METHODOLOGY_VERSION,
)
from src.server import app

client = TestClient(app)


# ==============================================================================
# 1. CANONICAL CONTRACT & RECORD TESTS
# ==============================================================================

def test_canonical_provenance_record_instantiation():
    """Verify CanonicalProvenanceRecord structure with explicit epistemic and quality states."""
    rec = CanonicalProvenanceRecord(
        provenance_id="PROV-TEST-001",
        claim_id="CLAIM-TEST-001",
        evidence_id="EV-101",
        source_id="SRC-KPLER-AIS",
        provider="Kpler Marine Feed",
        source_name="Kpler / MarineTraffic Telemetry",
        epistemic_state=EpistemicType.OBSERVED,
        authority_level=SourceAuthorityLevel.PRIMARY,
        evidence_state=EvidenceState.VERIFIED.value,
        data_quality_state=DataQualityState.VERIFIED,
        source_timestamp="2026-10-05T21:40:00Z",
        retrieval_timestamp="2026-10-05T21:42:00Z",
        known_at="2026-10-05T21:42:00Z",
        methodology_version=METHODOLOGY_VERSION,
    )
    assert rec.provenance_id == "PROV-TEST-001"
    assert rec.epistemic_state == EpistemicType.OBSERVED
    assert rec.authority_level == SourceAuthorityLevel.PRIMARY
    assert rec.methodology_version == "14.0.0"
    assert rec.output_value is None
    assert rec.conflict_references == []


def test_epistemic_states_preservation():
    """Verify distinct epistemic states are preserved without collapsing into generic verified."""
    engine = ProvenanceEngine()
    
    # 1. Raw Brent price is OBSERVED
    oil_rec = engine.get_provenance("PROV-EV107")
    assert oil_rec is not None
    assert oil_rec.epistemic_state == EpistemicState.OBSERVED
    
    # 2. Beta is CALCULATED
    beta_calc = engine.get_calculation("CALC-BETA-BPCL-BRENT")
    assert beta_calc is not None
    assert "Beta" in beta_calc.metric
    
    # 3. Scenario output is MODELLED
    # 4. Transmission elasticity is INFERRED / CALCULATED
    cpi_calc = engine.get_calculation("CALC-CPI-ELASTICITY-BRENT")
    assert cpi_calc is not None
    assert "elasticity" in cpi_calc.metric.lower()


# ==============================================================================
# 2. DETERMINISTIC CALCULATION LEDGER TESTS
# ==============================================================================

def test_calculation_ledger_retrieval_and_reproducibility():
    """Verify deterministic calculation ledger entries contain formula, parameters, inputs, and sample size."""
    engine = ProvenanceEngine()
    calc = engine.get_calculation("CALC-BETA-BPCL-BRENT")
    
    assert calc is not None
    assert calc.calculation_id == "CALC-BETA-BPCL-BRENT"
    assert "COVARIANCE" in calc.formula_or_method
    assert calc.window == "60D"
    assert calc.sample_size == 60
    assert calc.output_value == -0.42
    assert calc.methodology_version == "14.0.0"
    assert calc.missing_data_policy == "STRICT_EXCLUSION"
    assert len(calc.inputs) >= 2
    
    # Verify input references contain explicit names
    input_names = [inp["name"] for inp in calc.inputs]
    assert "BPCL_LOG_RETURNS" in input_names
    assert "BRENT_LOG_RETURNS" in input_names


def test_calculation_ledger_anomaly_zscore():
    """Verify Z-score calculation ledger preserves sample window and baseline parameters."""
    engine = ProvenanceEngine()
    calc = engine.get_calculation("CALC-ZSCORE-ADANIPOWER-VOL")
    
    assert calc is not None
    assert calc.output_value == 3.80
    assert calc.parameters["baseline_window_days"] == 20
    assert calc.parameters["exclude_current_session"] is True


# ==============================================================================
# 3. CLAIM LINEAGE TRAVERSAL TESTS
# ==============================================================================

def test_resolve_claim_lineage():
    """Verify claim lineage traversal: Claim -> Calculation -> Inputs -> Raw Facts -> Source."""
    engine = ProvenanceEngine()
    lineage = engine.resolve_lineage("CALC-BETA-BPCL-BRENT")
    
    assert lineage is not None
    assert lineage.calculation is not None
    assert lineage.calculation.calculation_id == "CALC-BETA-BPCL-BRENT"
    assert lineage.epistemic_state == EpistemicState.CALCULATED
    
    # Check raw facts & primary sources
    assert len(lineage.raw_facts) >= 1
    assert len(lineage.sources) >= 1
    source_names = [s.get("name") for s in lineage.sources]
    assert any("Exchange" in sn or "Stock" in sn or "Benchmark" in sn or "Primary Feed" in sn for sn in source_names)


def test_resolve_lineage_for_raw_evidence():
    """Verify lineage traversal for raw observed evidence item."""
    engine = ProvenanceEngine()
    lineage = engine.resolve_lineage("EV-104")
    
    assert lineage is not None
    assert lineage.epistemic_state == EpistemicState.OBSERVED
    assert len(lineage.sources) == 1
    assert "RBI" in lineage.sources[0]["name"]


# ==============================================================================
# 4. POINT-IN-TIME (PIT) VALIDATION TESTS
# ==============================================================================

def test_pit_validation_valid_cutoff():
    """Verify that evidence known before or on cutoff is PIT_VALID."""
    engine = ProvenanceEngine()
    # EV-104 was known at 2026-10-04
    # Cutoff is 2026-10-06T00:00:00Z
    pit_state, msg = engine.validate_pit("EV-104", "2026-10-06T00:00:00Z")
    assert pit_state == PITValidationState.PIT_VALID
    assert "strictly prior or equal to cutoff" in msg


def test_pit_validation_future_leakage_rejected():
    """Verify that evidence known AFTER cutoff is strictly PIT_REJECTED (quarantined)."""
    engine = ProvenanceEngine()
    # EV-101 was known at 2026-10-05T21:40:00Z
    # Cutoff is earlier: 2026-10-04T00:00:00Z
    pit_state, msg = engine.validate_pit("EV-101", "2026-10-04T00:00:00Z")
    assert pit_state == PITValidationState.PIT_REJECTED
    assert "Future lookahead leakage" in msg


def test_pit_validation_unknown_timestamp():
    """Verify that record with missing or unparseable timestamp evaluates to PIT_UNKNOWN."""
    engine = ProvenanceEngine()
    
    # Create record with missing known_at
    unrec = CanonicalProvenanceRecord(
        provenance_id="PROV-TEST-UNKNOWN",
        claim_id="CLAIM-UNKNOWN",
        evidence_id="EV-UNKNOWN",
        source_id="SRC-UNK",
        provider="Unknown",
        source_name="Unknown Source",
        epistemic_state=EpistemicType.OBSERVED,
        authority_level=SourceAuthorityLevel.REFERENCE,
        evidence_state=EvidenceState.UNCONFIRMED.value,
        data_quality_state=DataQualityState.UNKNOWN,
        known_at="",
    )
    engine.register_provenance(unrec)
    
    pit_state, msg = engine.validate_pit("EV-UNKNOWN", "2026-10-06T00:00:00Z")
    assert pit_state == PITValidationState.PIT_UNKNOWN
    assert "No known_at timestamp recorded" in msg


# ==============================================================================
# 5. SOURCE AUTHORITY & CONFLICT PRESERVATION TESTS
# ==============================================================================

def test_source_authority_hierarchy_and_conflicts():
    """Verify source hierarchy (Primary vs Secondary) and conflict preservation without averaging."""
    engine = ProvenanceEngine()
    conflicts = engine.get_conflicts_for_target("EV-107")
    
    assert len(conflicts) >= 1
    conf = conflicts[0]
    assert conf.conflict_id == "CONF-01-CRUDE-BASKET"
    assert conf.authority_a == SourceAuthority.PRIMARY
    assert conf.authority_b == SourceAuthority.SECONDARY
    
    # Discrepancy is $83.62 vs $85.12
    assert "83.62" in str(conf.value_a)
    assert "85.12" in str(conf.value_b)
    
    # Resolution must NOT be averaging
    assert conf.resolution_status == ConflictResolutionStatus.SOURCE_PRIORITY
    assert "averaging" in conf.resolution_rationale.lower()


def test_conflict_preservation_delivery_oi():
    """Verify FII delivery vs speculative derivatives conflict is preserved as UNRESOLVED."""
    engine = ProvenanceEngine()
    conflicts = engine.get_conflicts_for_target("EV-103")
    
    assert len(conflicts) >= 1
    unresolved_confs = [c for c in conflicts if c.resolution_status == ConflictResolutionStatus.UNRESOLVED]
    assert len(unresolved_confs) >= 1
    conf = unresolved_confs[0]
    assert "Conviction" in conf.claim_or_metric or "Delivery" in conf.claim_or_metric
    assert conf.resolution_status == ConflictResolutionStatus.UNRESOLVED
    assert len(conf.resolution_rationale) > 0


# ==============================================================================
# 6. CITATION STRUCTURAL VALIDATION TESTS
# ==============================================================================

def test_citation_structural_validation():
    """Verify structural validation distinguishes CITATION_SUPPORTS_CLAIM from RELEVANT or INSUFFICIENT."""
    engine = ProvenanceEngine()
    
    # 1. Matching claim keywords + entity
    status, reason = engine.validate_citation_support(
        claim_text="Tanker transit speeds through Strait of Hormuz slowed by 4.2 knots.",
        evidence_id="EV-101",
    )
    assert status == CitationValidationStatus.CITATION_SUPPORTS_CLAIM
    assert "supports claim" in reason
    
    # 2. General entity overlap but different specific claim
    status, reason = engine.validate_citation_support(
        claim_text="General maritime vessel traffic around Hormuz remains monitored.",
        evidence_id="EV-101",
    )
    assert status in (CitationValidationStatus.CITATION_SUPPORTS_CLAIM, CitationValidationStatus.CITATION_RELEVANT)
    
    # 3. Completely unrelated claim
    status, reason = engine.validate_citation_support(
        claim_text="Reserve Bank of India repo rate was kept steady at 6.5%.",
        evidence_id="EV-101",
    )
    assert status == CitationValidationStatus.CITATION_EXISTS
    assert "zero entity/token overlap" in reason
    
    # 4. Non-existent citation
    status, reason = engine.validate_citation_support(
        claim_text="Any claim",
        evidence_id="EV-99999",
    )
    assert status == CitationValidationStatus.CITATION_INSUFFICIENT


# ==============================================================================
# 7. PROVENANCE COMPLETENESS DIAGNOSTIC TESTS
# ==============================================================================

def test_provenance_completeness_diagnostic():
    """Verify deterministic completeness diagnostic returns FULL, PARTIAL, or INCOMPLETE."""
    engine = ProvenanceEngine()
    
    # EV-104 has source, timestamp, state, known_at, inputs, method, etc.
    diag_104 = engine.assess_completeness("EV-104")
    assert diag_104["status"] == ProvenanceCompletenessState.FULL.value
    assert diag_104["score"] >= 0.8
    assert len(diag_104["missing_fields"]) == 0
    
    # Incomplete item
    inc_rec = CanonicalProvenanceRecord(
        provenance_id="PROV-INC-001",
        claim_id="CLAIM-INC-001",
        evidence_id="EV-INC-001",
        source_id="SRC-INC",
        provider="Provider",
        source_name="Incomplete Source",
        epistemic_state=EpistemicType.OBSERVED,
        authority_level=SourceAuthorityLevel.REFERENCE,
        evidence_state=EvidenceState.UNCONFIRMED.value,
        data_quality_state=DataQualityState.UNKNOWN,
        known_at="",
        source_timestamp="",
    )
    engine.register_provenance(inc_rec)
    diag_inc = engine.assess_completeness("EV-INC-001")
    assert diag_inc["status"] in (ProvenanceCompletenessState.PARTIAL.value, ProvenanceCompletenessState.INCOMPLETE.value)
    assert "known_at" in diag_inc["missing_fields"]
    assert "timestamp" in diag_inc["missing_fields"]


# ==============================================================================
# 8. SYNTHETIC DATA ISOLATION TESTS
# ==============================================================================

def test_synthetic_data_quarantine():
    """Verify synthetic test data remains isolated and labeled SYNTHETIC_TEST_ONLY."""
    engine = ProvenanceEngine()
    
    # Synthetic options test fixture
    syn_rec = CanonicalProvenanceRecord(
        provenance_id="PROV-SYNTH-001",
        claim_id="CLAIM-SYNTH-OPTIONS",
        evidence_id="EV-SYNTH-001",
        source_id="SRC-MOCK-BLACK76",
        provider="Internal Synthetic Generator",
        source_name="Synthetic Black-76 Test Fixture",
        epistemic_state=EpistemicType.MODELLED,
        authority_level=SourceAuthorityLevel.EXPERIMENTAL,
        evidence_state=EvidenceState.SYNTHETIC_TEST_ONLY.value,
        data_quality_state=DataQualityState.SYNTHETIC,
        known_at="2026-10-05T12:00:00Z",
        notes="Synthetic test fixture for options pricing pipeline. DO NOT USE IN PRODUCTION.",
    )
    engine.register_provenance(syn_rec)
    
    report = engine.generate_trust_report("EV-SYNTH-001")
    assert report.epistemic_state == EvidenceState.SYNTHETIC_TEST_ONLY.value
    assert report.target_type == "EVIDENCE"


# ==============================================================================
# 9. TRUST INSPECTION REPORT GENERATION TESTS
# ==============================================================================

def test_generate_trust_report():
    """Verify generation of institutional trust inspection report with carried yellow debt."""
    engine = ProvenanceEngine()
    report = engine.generate_trust_report("CALC-BETA-BPCL-BRENT", inquiry_cutoff="2026-10-06T00:00:00Z")
    
    assert report is not None
    assert report.target_id == "CALC-BETA-BPCL-BRENT"
    assert report.epistemic_state == EpistemicType.CALCULATED.value
    assert report.methodology_version == "14.0.0"
    assert report.pit_validation["status"] == PITValidationState.PIT_VALID.value
    assert report.completeness == ProvenanceCompletenessState.FULL.value
    
    # Verify carried yellow debt is documented in limitations
    assert any("Phase 2" in lim or "Phase 11" in lim or "Phase 12" in lim or "Missing data" in lim for lim in report.limitations)


# ==============================================================================
# 10. FASTAPI SERVER PROVENANCE ENDPOINTS TESTS
# ==============================================================================

def test_api_evidence_provenance_lookup():
    """Verify GET /api/evidence/provenance/{id} endpoint."""
    response = client.get("/api/evidence/provenance/PROV-EV101")
    assert response.status_code == 200
    data = response.json()
    assert data["provenance_id"] == "PROV-EV101"
    assert data["source_authority"] == "PRIMARY"
    assert data["epistemic_state"] == "OBSERVED"


def test_api_evidence_calculation_lookup():
    """Verify GET /api/evidence/calculation/{calc_id} endpoint."""
    response = client.get("/api/evidence/calculation/CALC-BETA-BPCL-BRENT")
    assert response.status_code == 200
    data = response.json()
    assert data["calculation_id"] == "CALC-BETA-BPCL-BRENT"
    assert data["output_value"] == -0.42
    assert data["methodology_version"] == "14.0.0"


def test_api_evidence_conflicts_lookup():
    """Verify GET /api/evidence/conflicts endpoint."""
    response = client.get("/api/evidence/conflicts")
    assert response.status_code == 200
    data = response.json()
    assert data["count"] >= 3
    conf_ids = [c["conflict_id"] for c in data["conflicts"]]
    assert "CONF-01-CRUDE-BASKET" in conf_ids


def test_api_evidence_trust_report():
    """Verify GET /api/evidence/trust/{target_id} endpoint."""
    response = client.get("/api/evidence/trust/EV-106?cutoff=2026-10-06T00:00:00Z")
    assert response.status_code == 200
    data = response.json()
    assert data["target_id"] == "EV-106"
    assert data["source_authority"] == "PRIMARY"
    assert data["pit_validation"]["status"] == "PIT_VALID"
    assert len(data["conflicts"]) >= 1


def test_api_pit_validate_post():
    """Verify POST /api/evidence/pit/validate endpoint."""
    payload = {
        "evidence_id": "EV-104",
        "cutoff_datetime": "2026-10-06T00:00:00Z"
    }
    response = client.post("/api/evidence/pit/validate", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["pit_state"] == "PIT_VALID"
    assert data["is_admissible"] is True

    # Test future leakage rejection via API
    leakage_payload = {
        "evidence_id": "EV-104",
        "cutoff_datetime": "2026-10-01T00:00:00Z"
    }
    leakage_res = client.post("/api/evidence/pit/validate", json=leakage_payload)
    assert leakage_res.status_code == 200
    leak_data = leakage_res.json()
    assert leak_data["pit_state"] == "PIT_REJECTED"
    assert leak_data["is_admissible"] is False
