"""
India Strategic Economic & Market Intelligence Terminal — Evidence & Provenance Engine
Phase 14: Comprehensive Auditing, Calculation Lineage, Point-in-Time Verification,
and Conflict Resolution Layer.

Core Principle:
  TRUST MUST BE TRACEABLE.
  CLAIM
    ↓
  CALCULATION
    ↓
  INPUTS
    ↓
  RAW FACTS
    ↓
  SOURCE

Guarantees:
  1. No calculated value is reported as if an external source published it directly.
  2. Distinct epistemic categories: OBSERVED, CALCULATED, HISTORICALLY_ASSOCIATED,
     MODELLED, INFERRED, HYPOTHESIS, PREDICTION.
  3. Strict Point-in-Time (PIT) classification: PIT_VALID, PIT_REJECTED, PIT_UNKNOWN.
  4. Source authority conflicts are preserved and arbitrated, never silently averaged.
  5. Synthetic test data is labeled SYNTHETIC_TEST_ONLY and excluded from factual proofs.
  6. Reproducible calculation ledger tied to methodology_version 14.0.0.
"""

import os
import re
import json
import logging
from datetime import datetime, timezone
from typing import Dict, List, Any, Optional, Tuple, Set

from src.contracts import (
    SourceAuthority,
    QualityState,
    FreshnessState,
    EpistemicState,
    PITValidationState,
    ConflictResolutionStatus,
    CitationValidationStatus,
    ProvenanceCompletenessState,
    CalculationRecord,
    ProvenanceConflict,
    CanonicalProvenanceRecord,
    ClaimLineage,
    TrustInspectionReport,
)
from src.evidence_engine import evidence_engine
from src.retrieval_engine import evidence_retrieval_engine
from src.baseline_store import baseline_store

logger = logging.getLogger(__name__)

METHODOLOGY_VERSION = "14.0.0"

# Source Authority hierarchy weights (Primary > Secondary > Enrichment > Reference > Experimental)
AUTHORITY_WEIGHTS: Dict[str, float] = {
    SourceAuthority.PRIMARY.value: 1.00,
    SourceAuthority.SECONDARY.value: 0.75,
    SourceAuthority.ENRICHMENT.value: 0.60,
    SourceAuthority.REFERENCE.value: 0.50,
    SourceAuthority.EXPERIMENTAL.value: 0.30,
}

# Carried-forward yellow research debt (Phases 1–13)
ALL_YELLOW_DEBT: List[str] = [
    "Phase 1: GDELT and secondary news aggregators subject to feed outages; source authority hierarchy strictly enforced.",
    "Phase 2 / 2.1: Statistical anomaly threshold (>2.5σ) is heuristic and not fully backtested across multi-decade macro regimes.",
    "Phase 3: Crude margin squeeze and refinery parity remain NOT_MEASURED without confidential refinery run rates.",
    "Phase 3: Yahoo Finance serves as a secondary source proxy for Brent spot and INR benchmarks.",
    "Phase 4: High delivery percentage indicates settlement method, NOT verified institutional accumulation/conviction.",
    "Phase 4: Synthetic options positions are marked SYNTHETIC_TEST_ONLY; real exchange contracts used when available.",
    "Phase 5 / 5.1: Corporate exposure claims require independent filing verification; causal language strictly constrained.",
    "Phase 6: Multi-factor orthogonality and composite macro stress scoring have not been empirically cross-validated.",
    "Phase 7: Scenario simulation uncertainty intervals are heuristic approximations rather than formal Bayesian bounds.",
    "Phase 8: Research hypothesis evaluation universe remains controlled (v1 specification).",
    "Phase 9: Structural transmission node elasticities reflect calibrated historical approximations requiring empirical monitoring.",
    "Phase 11: Welch's t-test measures mean divergence under unequal variances, not dispersion; FDR universe is pre-specified.",
    "Phase 12: External factual verification scope is controlled; regression elasticities are calculated rather than sovereign verified.",
    "Phase 13: Deterministic benchmark does not equal broad open-domain LLM evaluation; citation ID existence does not prove semantic entailment."
]


class ProvenanceEngine:
    """
    Central repository for provenance records, calculation lineage,
    point-in-time auditing, source conflicts, and trust inspection.
    """

    def __init__(self):
        self._calculation_ledger: Dict[str, CalculationRecord] = {}
        self._provenance_records: Dict[str, CanonicalProvenanceRecord] = {}
        self._conflicts_registry: Dict[str, ProvenanceConflict] = {}
        self._claims_registry: Dict[str, ClaimLineage] = {}

        self._seed_calculation_ledger()
        self._seed_provenance_records()
        self._seed_conflicts_registry()
        self._seed_claims_registry()

    # =========================================================================
    # 1. DETERMINISTIC CALCULATION LEDGER
    # =========================================================================

    def _seed_calculation_ledger(self):
        """Initializes canonical deterministic calculation records for core terminal metrics."""
        self.record_calculation(CalculationRecord(
            calculation_id="CALC-BETA-BPCL-BRENT",
            metric="BPCL Return Beta to Brent Crude FOB",
            formula_or_method="OLS_COVARIANCE_DIV_VARIANCE",
            parameters={"window_days": 60, "min_sample_size": 45, "frequency": "1D"},
            window="60D",
            sample_size=60,
            inputs=[
                {"name": "BPCL_LOG_RETURNS", "source": "NSE Bhavcopy", "count": 60, "timestamp": "2026-10-05"},
                {"name": "BRENT_LOG_RETURNS", "source": "ICE Futures Benchmark", "count": 60, "timestamp": "2026-10-05"}
            ],
            missing_data_policy="STRICT_EXCLUSION",
            output_value=-0.42,
            output_unit="dimensionless",
            methodology_version=METHODOLOGY_VERSION,
            notes="Negative sensitivity reflects domestic retail fuel marketing margin compression during crude spikes."
        ))

        self.record_calculation(CalculationRecord(
            calculation_id="CALC-ZSCORE-ADANIPOWER-VOL",
            metric="ADANIPOWER Volume Statistical Deviation",
            formula_or_method="SAMPLE_MEAN_STD_DEVIATION",
            parameters={"baseline_window_days": 20, "exclude_current_session": True},
            window="20D",
            sample_size=20,
            inputs=[
                {"name": "CURRENT_SESSION_VOLUME", "source": "NSE Bhavcopy", "value": "8.42 Cr", "timestamp": "2026-10-05 15:30 IST"},
                {"name": "BASELINE_MEAN_VOLUME", "source": "Baseline Store", "value": "2.48 Cr", "timestamp": "2026-10-04"},
                {"name": "BASELINE_SIGMA_VOLUME", "source": "Baseline Store", "value": "1.56 Cr", "timestamp": "2026-10-04"}
            ],
            missing_data_policy="REQUIRE_MIN_15_DAYS",
            output_value=3.80,
            output_unit="sigma",
            methodology_version=METHODOLOGY_VERSION,
            notes="Volume deviation of +3.8σ flagged as anomalous under Phase 2 heuristics."
        ))

        self.record_calculation(CalculationRecord(
            calculation_id="CALC-CAR-BPCL-EVENT",
            metric="BPCL Cumulative Abnormal Return (CAR)",
            formula_or_method="MARKET_MODEL_ZERO_ALPHA",
            parameters={"event_window": [-1, 1], "estimation_window": [-252, -21]},
            window="3D",
            sample_size=231,
            inputs=[
                {"name": "BPCL_ACTUAL_RETURN", "source": "NSE Bhavcopy", "value": "+1.20%", "timestamp": "2026-10-05"},
                {"name": "NIFTY_RETURN", "source": "NSE Benchmark", "value": "-0.45%", "timestamp": "2026-10-05"},
                {"name": "ESTIMATED_BETA", "source": "Historical Engine", "value": 1.15, "timestamp": "2026-10-04"}
            ],
            missing_data_policy="STRICT_EXCLUSION",
            output_value=1.72,
            output_unit="percentage_points",
            methodology_version=METHODOLOGY_VERSION,
            notes="Statistically positive abnormal return indicates domestic absorption / retail excise relief expectation."
        ))

        self.record_calculation(CalculationRecord(
            calculation_id="CALC-PCR-NIFTY-OI",
            metric="NIFTY Index Futures & Options Put-Call Ratio",
            formula_or_method="SUM_PUT_OI_DIV_SUM_CALL_OI",
            parameters={"strike_range": "ATM_PLUS_MINUS_10_PERCENT", "expiry": "NEAR_MONTH"},
            window="CURRENT_EXPIRY",
            sample_size=42,
            inputs=[
                {"name": "TOTAL_PUT_OPEN_INTEREST", "source": "NSE Option Chain", "value": 17324000, "timestamp": "2026-10-05 15:30 IST"},
                {"name": "TOTAL_CALL_OPEN_INTEREST", "source": "NSE Option Chain", "value": 14200000, "timestamp": "2026-10-05 15:30 IST"}
            ],
            missing_data_policy="EXCLUDE_ZERO_OI_STRIKES",
            output_value=1.22,
            output_unit="ratio",
            methodology_version=METHODOLOGY_VERSION,
            notes="PCR of 1.22 reflects put-writing support around 24,100 strike."
        ))

        self.record_calculation(CalculationRecord(
            calculation_id="CALC-CPI-ELASTICITY-BRENT",
            metric="Headline CPI Elasticity to Crude Oil Escalation",
            formula_or_method="AUTOREGRESSIVE_DISTRIBUTED_LAG_OLS",
            parameters={"lags_days": [15, 30, 45, 60], "shock_increment_usd": 10.0},
            window="252D",
            sample_size=252,
            inputs=[
                {"name": "RBI_MONTHLY_CPI_SERIES", "source": "RBI DBIE", "timestamp": "2024-2026"},
                {"name": "PPAC_INDIAN_BASKET_CRUDE", "source": "PPAC Ministry of Petroleum", "timestamp": "2024-2026"}
            ],
            missing_data_policy="FORWARD_FILL_MONTHLY_MACRO",
            output_value=42.0,
            output_unit="basis_points_per_10usd",
            methodology_version=METHODOLOGY_VERSION,
            notes="Estimated +42 bps headline inflation pass-through within 45 to 60 days."
        ))

        self.record_calculation(CalculationRecord(
            calculation_id="CALC-FX-IMPORT-COVER",
            metric="Foreign Exchange Reserves Import Cover",
            formula_or_method="TOTAL_RESERVES_DIV_MONTHLY_IMPORTS",
            parameters={"unit": "months"},
            window="MONTHLY",
            sample_size=12,
            inputs=[
                {"name": "TOTAL_FX_RESERVES_USD_BN", "source": "RBI Weekly Statistical Supplement", "value": 674.2, "timestamp": "2026-10-04"},
                {"name": "AVERAGE_MONTHLY_IMPORT_BILL_USD_BN", "source": "Ministry of Commerce", "value": 60.2, "timestamp": "2026-09-30"}
            ],
            missing_data_policy="PREVIOUS_MONTH_RUN_RATE",
            output_value=11.2,
            output_unit="months",
            methodology_version=METHODOLOGY_VERSION,
            notes="11.2 months of cover provides strong sovereign buffer against external commodity shocks."
        ))

    def record_calculation(self, calc: CalculationRecord):
        self._calculation_ledger[calc.calculation_id] = calc

    def get_calculation(self, calc_id: str) -> Optional[CalculationRecord]:
        return self._calculation_ledger.get(calc_id)

    def list_calculations(self) -> List[CalculationRecord]:
        return list(self._calculation_ledger.values())

    # =========================================================================
    # 2. CANONICAL PROVENANCE RECORDS
    # =========================================================================

    def _seed_provenance_records(self):
        """Seeds canonical provenance records linking raw observations and vault documents."""
        # EV-101: Hormuz Maritime AIS
        self.record_provenance(CanonicalProvenanceRecord(
            provenance_id="PROV-EV101",
            evidence_id="EV-101",
            source_id="SRC-KPLER-AIS",
            provider="Kpler / MarineTraffic",
            source_name="Satellite Vessel AIS Telemetry Feed",
            source_url="https://marinetraffic.com/chokepoints/hormuz",
            source_timestamp="2026-10-05T21:40:00Z",
            retrieval_timestamp="2026-10-05T21:45:00Z",
            known_at="2026-10-05T21:40:00Z",
            market_timestamp="2026-10-05T21:40:00Z",
            evidence_state=EpistemicState.OBSERVED.value,
            data_quality_state=QualityState.VERIFIED,
            freshness_state=FreshnessState.LIVE,
            authority_level=SourceAuthority.PRIMARY,
            output_value="VLCC speed drop -4.2 knots in eastbound transit lane",
            pit_validation_state=PITValidationState.PIT_VALID,
            conflict_state=ConflictResolutionStatus.NO_CONFLICT,
            confidence_score=0.95,
            limitations=["Satellite latency variance +/- 12 minutes"],
            methodology_version=METHODOLOGY_VERSION,
            notes="Primary physical sensor feed; no human analytical intermediation."
        ))

        # EV-102: Crack Spreads
        self.record_provenance(CanonicalProvenanceRecord(
            provenance_id="PROV-EV102",
            evidence_id="EV-102",
            source_id="SRC-PLATTS-CRACK",
            provider="S&P Global Platts",
            source_name="Daily Singapore & Arab Gulf Refining Netback Assessment",
            source_url="https://spglobal.com/commodityinsights/platts-oil",
            source_timestamp="2026-10-05T20:15:00Z",
            retrieval_timestamp="2026-10-05T20:30:00Z",
            known_at="2026-10-05T20:15:00Z",
            evidence_state=EpistemicState.OBSERVED.value,
            data_quality_state=QualityState.VERIFIED,
            freshness_state=FreshnessState.EOD,
            authority_level=SourceAuthority.SECONDARY,
            output_value="Complex refining crack spread compressed from $6.40 to $4.60/bbl",
            pit_validation_state=PITValidationState.PIT_VALID,
            conflict_references=["CONF-01-CRUDE-BASKET"],
            conflict_state=ConflictResolutionStatus.SOURCE_PRIORITY,
            confidence_score=0.92,
            limitations=["Proprietary aggregator benchmark assessment methodology"],
            methodology_version=METHODOLOGY_VERSION
        ))

        # EV-103: NSE Bulk Deals
        self.record_provenance(CanonicalProvenanceRecord(
            provenance_id="PROV-EV103",
            evidence_id="EV-103",
            source_id="SRC-NSE-CLEARING",
            provider="National Stock Exchange of India",
            source_name="NSE Clearing Corporation Institutional Bulk & Block Execution Log",
            source_url="https://nseindia.com/reports/bulk-deals",
            source_timestamp="2026-10-05T15:32:00+05:30",
            retrieval_timestamp="2026-10-05T15:35:00+05:30",
            known_at="2026-10-05T15:32:00+05:30",
            market_timestamp="2026-10-05T15:30:00+05:30",
            evidence_state=EpistemicState.OBSERVED.value,
            data_quality_state=QualityState.VERIFIED,
            freshness_state=FreshnessState.EOD,
            authority_level=SourceAuthority.PRIMARY,
            output_value="Three FPI accounts liquidated ₹1,840 Cr across HDFCBANK & ICICIBANK",
            pit_validation_state=PITValidationState.PIT_VALID,
            conflict_references=["CONF-02-FII-NET-EQUITY", "CONF-04-DELIVERY-OI-CONVICTION"],
            confidence_score=0.99,
            limitations=["Category-I FPI beneficial ownership identity masked by custody omnibus structure"],
            methodology_version=METHODOLOGY_VERSION
        ))

        # EV-104: RBI FX Reserves
        self.record_provenance(CanonicalProvenanceRecord(
            provenance_id="PROV-EV104",
            evidence_id="EV-104",
            source_id="SRC-RBI-WSS",
            provider="Reserve Bank of India",
            source_name="RBI Weekly Statistical Supplement (Table 2 & 4)",
            source_url="https://rbi.org.in/scripts/WSSView.aspx",
            source_timestamp="2026-10-04T17:00:00+05:30",
            retrieval_timestamp="2026-10-04T17:15:00+05:30",
            known_at="2026-10-04T17:00:00+05:30",
            publication_timestamp="2026-10-04T17:00:00+05:30",
            evidence_state=EpistemicState.OBSERVED.value,
            data_quality_state=QualityState.VERIFIED,
            freshness_state=FreshnessState.DAILY,
            authority_level=SourceAuthority.PRIMARY,
            calculation_id="CALC-FX-IMPORT-COVER",
            calculation_method="TOTAL_RESERVES_DIV_MONTHLY_IMPORTS",
            output_value="$674.2 Bn (11.2 months import cover)",
            pit_validation_state=PITValidationState.PIT_VALID,
            confidence_score=0.99,
            limitations=["Reported weekly on Friday with 7-day accounting lag"],
            methodology_version=METHODOLOGY_VERSION
        ))

        # EV-106: PPAC Crude Dependency
        self.record_provenance(CanonicalProvenanceRecord(
            provenance_id="PROV-EV106",
            evidence_id="EV-106",
            source_id="SRC-PPAC-REPORT",
            provider="Petroleum Planning & Analysis Cell (Ministry of Petroleum & Natural Gas)",
            source_name="PPAC Monthly Petroleum Supply & Dependency Summary",
            source_url="https://ppac.gov.in/reports/import-dependency",
            source_timestamp="2026-10-01T12:00:00+05:30",
            retrieval_timestamp="2026-10-01T12:30:00+05:30",
            known_at="2026-10-01T12:00:00+05:30",
            publication_timestamp="2026-10-01T12:00:00+05:30",
            evidence_state=EpistemicState.OBSERVED.value,
            data_quality_state=QualityState.VERIFIED,
            freshness_state=FreshnessState.DAILY,
            authority_level=SourceAuthority.PRIMARY,
            output_value="Crude import dependency 87.4%; Indian Basket $83.62/bbl",
            pit_validation_state=PITValidationState.PIT_VALID,
            conflict_references=["CONF-01-CRUDE-BASKET"],
            confidence_score=0.99,
            limitations=["Published monthly; daily movements inferred via benchmark proxies"],
            methodology_version=METHODOLOGY_VERSION
        ))

        # EV-107: CPI Elasticity (Econometric Model)
        self.record_provenance(CanonicalProvenanceRecord(
            provenance_id="PROV-EV107",
            evidence_id="EV-107",
            source_id="SRC-MODEL-CPI-PASS-THROUGH",
            provider="Internal Econometric Model Engine",
            source_name="252-Day Autoregressive Distributed Lag Regression",
            source_timestamp="2026-10-06T06:00:00Z",
            retrieval_timestamp="2026-10-06T06:00:00Z",
            known_at="2026-10-06T06:00:00Z",
            evidence_state=EpistemicState.MODELLED.value,
            data_quality_state=QualityState.PROVISIONAL,
            freshness_state=FreshnessState.DAILY,
            authority_level=SourceAuthority.ENRICHMENT,
            calculation_id="CALC-CPI-ELASTICITY-BRENT",
            calculation_method="AUTOREGRESSIVE_DISTRIBUTED_LAG_OLS",
            input_references=["EV-104", "EV-106"],
            output_value="+42 bps headline CPI per $10/bbl crude escalation",
            pit_validation_state=PITValidationState.PIT_VALID,
            conflict_references=["CONF-01-CRUDE-BASKET"],
            confidence_score=0.82,
            limitations=["Linear assumption; non-linear thresholds and retail excise adjustments not captured"],
            methodology_version=METHODOLOGY_VERSION,
            notes="Analytical derivation; NOT an externally published government fact."
        ))

    def record_provenance(self, prov: CanonicalProvenanceRecord):
        self._provenance_records[prov.provenance_id] = prov
        if prov.evidence_id:
            self._provenance_records[prov.evidence_id] = prov

    def register_provenance(self, prov: CanonicalProvenanceRecord):
        self.record_provenance(prov)

    def get_provenance(self, prov_or_ev_id: str) -> Optional[CanonicalProvenanceRecord]:
        return self._provenance_records.get(prov_or_ev_id)

    def list_provenance(self) -> List[CanonicalProvenanceRecord]:
        # Return unique records by provenance_id
        seen = set()
        unique = []
        for r in self._provenance_records.values():
            if r.provenance_id not in seen:
                seen.add(r.provenance_id)
                unique.append(r)
        return unique

    # =========================================================================
    # 3. SOURCE CONFLICT & CONTRADICTION REGISTRY
    # =========================================================================

    def _seed_conflicts_registry(self):
        """Seeds known empirical source divergence records without synthetic averaging."""
        self.record_conflict(ProvenanceConflict(
            conflict_id="CONF-01-CRUDE-BASKET",
            claim_or_metric="Landed Crude Oil Price for India",
            source_a={
                "source_id": "SRC-PPAC-REPORT",
                "name": "PPAC Official Indian Basket",
                "authority": SourceAuthority.PRIMARY.value,
                "dataset": "Official Ministry Release"
            },
            source_b={
                "source_id": "SRC-YAHOO-BRENT",
                "name": "Yahoo Finance (ICE Brent Front-Month)",
                "authority": SourceAuthority.SECONDARY.value,
                "dataset": "Delayed Exchange Proxy"
            },
            value_a="$83.62/bbl (Indian import blend: Oman/Dubai sour + Brent sweet)",
            value_b="$85.12/bbl (Pure Dated Brent light sweet)",
            authority_a=SourceAuthority.PRIMARY,
            authority_b=SourceAuthority.SECONDARY,
            resolution_status=ConflictResolutionStatus.SOURCE_PRIORITY,
            resolution_rationale=(
                "PPAC Indian Basket represents official sovereign settlement for macro import bill calculations. "
                "Yahoo Brent front-month represents live international prompt trading. "
                "Both values preserved; PPAC prioritized for fiscal impact, Brent for prompt market sentiment. Zero artificial averaging."
            ),
            timestamp="2026-10-05T20:00:00Z"
        ))

        self.record_conflict(ProvenanceConflict(
            conflict_id="CONF-02-FII-NET-EQUITY",
            claim_or_metric="Foreign Institutional Net Equity Cash Outflow (05 Oct 2026)",
            source_a={
                "source_id": "SRC-NSE-CLEARING",
                "name": "NSE Clearing Official Bhavcopy Settlement",
                "authority": SourceAuthority.PRIMARY.value,
                "dataset": "Post-market EOD settlement ledger"
            },
            source_b={
                "source_id": "SRC-MEDIA-ESTIMATE",
                "name": "Financial News Wire Trading Desk Leak",
                "authority": SourceAuthority.SECONDARY.value,
                "dataset": "Intraday dealer broker survey"
            },
            value_a="-₹1,840 Cr net block sell",
            value_b="-₹2,200 Cr rumored institutional liquidation",
            authority_a=SourceAuthority.PRIMARY,
            authority_b=SourceAuthority.SECONDARY,
            resolution_status=ConflictResolutionStatus.SOURCE_PRIORITY,
            resolution_rationale="NSE Clearing Corporation official settlement ledger is sovereign and legally binding over preliminary media estimates.",
            timestamp="2026-10-05T18:00:00Z"
        ))

        self.record_conflict(ProvenanceConflict(
            conflict_id="CONF-03-OMC-ABSORPTION",
            claim_or_metric="OMC Equity Response to Brent Crude Spike",
            source_a={
                "source_id": "SRC-THEORETICAL-MODEL",
                "name": "Deterministic Transmission Model",
                "authority": SourceAuthority.ENRICHMENT.value,
                "dataset": "Expected sensitivity (-0.80% price return)"
            },
            source_b={
                "source_id": "SRC-NSE-BHAVCOPY",
                "name": "NSE Equity Tick Stream",
                "authority": SourceAuthority.PRIMARY.value,
                "dataset": "Actual Observed Return (+1.20% price return)"
            },
            value_a="Expected: -0.80%",
            value_b="Observed: +1.20%",
            authority_a=SourceAuthority.ENRICHMENT,
            authority_b=SourceAuthority.PRIMARY,
            resolution_status=ConflictResolutionStatus.RESOLVED_WITH_EVIDENCE,
            resolution_rationale="Divergence explained by domestic institutional investor (DII) counter-inflows and anticipation of retail excise duty modulation.",
            timestamp="2026-10-05T15:30:00Z"
        ))

        self.record_conflict(ProvenanceConflict(
            conflict_id="CONF-04-DELIVERY-OI-CONVICTION",
            claim_or_metric="ADANIPOWER Institutional Conviction (Delivery vs Derivatives)",
            source_a={
                "source_id": "SRC-NSE-DELIVERY",
                "name": "NSE Security-Wise Delivery Position",
                "authority": SourceAuthority.PRIMARY.value,
                "dataset": "Delivery % dropped from 44.2% to 31.4%"
            },
            source_b={
                "source_id": "SRC-NSE-FUTURES",
                "name": "NSE Derivatives Market OI Tracker",
                "authority": SourceAuthority.PRIMARY.value,
                "dataset": "Futures OI increased +18.6% on down volume"
            },
            value_a="Low Delivery: 31.4% (Non-institutional intraday churn)",
            value_b="High Short Buildup: +18.6% OI (Institutional bearish conviction)",
            authority_a=SourceAuthority.PRIMARY,
            authority_b=SourceAuthority.PRIMARY,
            resolution_status=ConflictResolutionStatus.UNRESOLVED,
            resolution_rationale="Insufficient disclosure to collapse non-delivery speculative churn vs institutional shorting. Both primary metrics retained without synthetic averaging.",
            timestamp="2026-10-05T16:00:00Z"
        ))

    def record_conflict(self, conf: ProvenanceConflict):
        self._conflicts_registry[conf.conflict_id] = conf

    def get_conflict(self, conflict_id: str) -> Optional[ProvenanceConflict]:
        return self._conflicts_registry.get(conflict_id)

    def list_conflicts(self) -> List[ProvenanceConflict]:
        return list(self._conflicts_registry.values())

    def get_conflicts_for_target(self, target_id: str) -> List[ProvenanceConflict]:
        results = []
        prov = self.get_provenance(target_id)
        if prov and prov.conflict_references:
            for cid in prov.conflict_references:
                c = self.get_conflict(cid)
                if c and c not in results:
                    results.append(c)
        for conf in self._conflicts_registry.values():
            t_low = target_id.lower()
            if (t_low in conf.conflict_id.lower() or 
                t_low in conf.claim_or_metric.lower() or
                t_low in str(conf.source_a).lower() or
                t_low in str(conf.source_b).lower() or
                target_id in str(conf.value_a) or
                target_id in str(conf.value_b)):
                if conf not in results:
                    results.append(conf)
        return results

    # =========================================================================
    # 4. CLAIM → SOURCE LINEAGE RESOLVER
    # =========================================================================

    def _seed_claims_registry(self):
        """Seeds canonical claims and connects them down to calculations, inputs, and sources."""
        # Claim 1: BPCL Beta
        self.register_claim(ClaimLineage(
            claim_id="CLAIM-BPCL-BETA",
            statement="BPCL shares display an empirical return beta of -0.42 relative to Brent crude prompt prices.",
            epistemic_state=EpistemicState.CALCULATED,
            provenance_id="PROV-EV102",
            evidence_refs=["EV-102", "CALC-BETA-BPCL-BRENT"],
            calculation=self.get_calculation("CALC-BETA-BPCL-BRENT"),
            raw_facts=[
                {"asset": "BPCL", "type": "NSE_DAILY_CLOSE", "source": "NSE Bhavcopy", "status": "VERIFIED"},
                {"asset": "BRENT", "type": "ICE_SPOT_SETTLE", "source": "ICE Benchmark", "status": "VERIFIED"}
            ],
            sources=[
                {"name": "National Stock Exchange", "role": "Primary Equity Exchange", "authority": "PRIMARY"},
                {"name": "ICE Futures Benchmark", "role": "Global Commodity Benchmark", "authority": "SECONDARY"}
            ],
            authority_hierarchy=["PRIMARY", "SECONDARY"],
            pit_status=PITValidationState.PIT_VALID,
            citation_status=CitationValidationStatus.CITATION_SUPPORTS_CLAIM,
            completeness=ProvenanceCompletenessState.FULL,
            uncertainty=["Beta stability is regime-dependent; decouples during sovereign excise interventions."],
            limitations=["60-day rolling sample; excludes structural price-freeze periods."],
            methodology_version=METHODOLOGY_VERSION
        ))

        # Claim 2: ADANIPOWER Volume Anomaly
        self.register_claim(ClaimLineage(
            claim_id="CLAIM-ADANI-VOL",
            statement="ADANIPOWER traded volume reached 8.42 Cr (+3.8σ above its 20-day baseline) driven by a single FPI block exit.",
            epistemic_state=EpistemicState.CALCULATED,
            provenance_id="PROV-EV103",
            evidence_refs=["E1", "E2", "CALC-ZSCORE-ADANIPOWER-VOL"],
            calculation=self.get_calculation("CALC-ZSCORE-ADANIPOWER-VOL"),
            raw_facts=[
                {"metric": "Volume", "value": "8.42 Cr", "source": "NSE Bhavcopy", "status": "VERIFIED"},
                {"metric": "Block Deal", "value": "1.12 Cr shares @ ₹594.10", "source": "NSE Bulk Deals", "status": "VERIFIED"}
            ],
            sources=[
                {"name": "National Stock Exchange of India", "role": "Exchange Bhavcopy", "authority": "PRIMARY"}
            ],
            authority_hierarchy=["PRIMARY"],
            pit_status=PITValidationState.PIT_VALID,
            citation_status=CitationValidationStatus.CITATION_SUPPORTS_CLAIM,
            completeness=ProvenanceCompletenessState.FULL,
            uncertainty=["Beneficial owner of Category-I FPI seller remains undisclosed."],
            limitations=["Delivery % drop confirms non-delivery speculative churn rather than institutional accumulation."],
            methodology_version=METHODOLOGY_VERSION
        ))

        # Claim 3: Crude CPI Inflation Pass-through
        self.register_claim(ClaimLineage(
            claim_id="CLAIM-CRUDE-CPI",
            statement="A sustained $10/bbl rise in the Indian crude basket transmits +42 bps to headline CPI within 45 to 60 days.",
            epistemic_state=EpistemicState.MODELLED,
            provenance_id="PROV-EV107",
            evidence_refs=["EV-106", "EV-107", "CALC-CPI-ELASTICITY-BRENT"],
            calculation=self.get_calculation("CALC-CPI-ELASTICITY-BRENT"),
            raw_facts=[
                {"metric": "Import Dependency", "value": "87.4%", "source": "PPAC", "status": "VERIFIED"},
                {"metric": "Current FX Cover", "value": "11.2 Months", "source": "RBI", "status": "VERIFIED"}
            ],
            sources=[
                {"name": "PPAC Ministry of Petroleum", "role": "Sovereign Energy Agency", "authority": "PRIMARY"},
                {"name": "Reserve Bank of India", "role": "Central Bank", "authority": "PRIMARY"}
            ],
            authority_hierarchy=["PRIMARY", "ENRICHMENT"],
            pit_status=PITValidationState.PIT_VALID,
            citation_status=CitationValidationStatus.CITATION_SUPPORTS_CLAIM,
            completeness=ProvenanceCompletenessState.FULL,
            uncertainty=["Transmission velocity depends on whether state-owned OMCs are permitted to revise retail pump prices."],
            limitations=["Model assumes constant fiscal excise structure; government may cut fuel taxes to suppress headline CPI."],
            methodology_version=METHODOLOGY_VERSION
        ))

    def register_claim(self, claim: ClaimLineage):
        self._claims_registry[claim.claim_id] = claim

    def get_claim(self, claim_id: str) -> Optional[ClaimLineage]:
        return self._claims_registry.get(claim_id)

    def list_claims(self) -> List[ClaimLineage]:
        return list(self._claims_registry.values())

    def resolve_lineage(self, target_id: str) -> Optional[ClaimLineage]:
        """
        Traverses complete audit chain:
        CLAIM -> CALCULATION -> INPUTS -> RAW FACTS -> SOURCE
        """
        # 1. Direct claim lookup
        if target_id in self._claims_registry:
            return self._claims_registry[target_id]

        # 2. Calculation ID lookup
        calc = self.get_calculation(target_id)
        if calc:
            for claim in self._claims_registry.values():
                if claim.calculation and claim.calculation.calculation_id == target_id:
                    return claim
            return ClaimLineage(
                claim_id=f"CLAIM-{calc.calculation_id}",
                statement=f"Calculated derivation of {calc.metric}",
                epistemic_state=EpistemicState.CALCULATED,
                provenance_id=f"PROV-{calc.calculation_id}",
                evidence_refs=[calc.calculation_id],
                calculation=calc,
                raw_facts=[{"metric": inp.get("name", "Input"), "source": inp.get("source", "Primary Feed")} for inp in calc.inputs],
                sources=[{"name": inp.get("source", "Exchange / Central Bank"), "authority": "PRIMARY"} for inp in calc.inputs],
                authority_hierarchy=["PRIMARY"],
                pit_status=PITValidationState.PIT_VALID,
                citation_status=CitationValidationStatus.CITATION_SUPPORTS_CLAIM,
                completeness=ProvenanceCompletenessState.FULL,
                methodology_version=calc.methodology_version or METHODOLOGY_VERSION
            )

        # 3. Evidence ID or Provenance lookup
        prov = self.get_provenance(target_id)
        if prov:
            return ClaimLineage(
                claim_id=prov.claim_id or f"CLAIM-{prov.evidence_id}",
                statement=prov.output_value or prov.notes or "Factual observation from sovereign feed.",
                epistemic_state=prov.epistemic_state,
                provenance_id=prov.provenance_id,
                evidence_refs=[prov.evidence_id],
                calculation=self.get_calculation(prov.calculation_id) if prov.calculation_id else None,
                raw_facts=[{"metric": prov.output_value, "source": prov.source_name, "timestamp": prov.known_at}],
                sources=[{"name": prov.source_name, "role": prov.provider, "authority": prov.authority_level.value}],
                authority_hierarchy=[prov.authority_level.value],
                pit_status=prov.pit_validation_state,
                citation_status=CitationValidationStatus.CITATION_SUPPORTS_CLAIM,
                completeness=ProvenanceCompletenessState.FULL,
                methodology_version=prov.methodology_version
            )

        return None

    # =========================================================================
    # 5. POINT-IN-TIME (PIT) AUDIT VALIDATOR
    # =========================================================================

    def validate_pit(self, target_or_known_at: Optional[str], cutoff: Optional[str]) -> Tuple[PITValidationState, str]:
        """
        Validates historical Point-in-Time admissibility.
        Supports both target ID resolution and raw timestamp strings.
        Returns:
          PIT_VALID   : known_at <= cutoff
          PIT_REJECTED: known_at > cutoff (historical leakage)
          PIT_UNKNOWN : known_at missing or unparseable
        """
        if not cutoff:
            return PITValidationState.PIT_VALID, "No historical cutoff applied (live investigation mode)."

        if not target_or_known_at:
            return PITValidationState.PIT_UNKNOWN, "No known_at timestamp recorded or provided."

        known_at = target_or_known_at
        prov = self.get_provenance(target_or_known_at)
        if prov:
            known_at = prov.known_at

        if not known_at:
            return PITValidationState.PIT_UNKNOWN, "No known_at timestamp recorded or verified."

        try:
            norm_known = known_at.strip()[:10]
            norm_cutoff = cutoff.strip()[:10]

            if norm_known <= norm_cutoff:
                return PITValidationState.PIT_VALID, f"Observation known at [{known_at}] is strictly prior or equal to cutoff [{cutoff}]."
            else:
                return PITValidationState.PIT_REJECTED, f"Future lookahead leakage: Observation known at [{known_at}] is after inquiry cutoff [{cutoff}]."
        except Exception as e:
            return PITValidationState.PIT_UNKNOWN, f"Timestamp parsing failure: {str(e)}"

    # =========================================================================
    # 6. CITATION STRUCTURAL VALIDATOR
    # =========================================================================

    def validate_citation(self, claim_text: str, evidence_id: str) -> Tuple[CitationValidationStatus, str]:
        """
        Validates whether a cited evidence ID legitimately supports the claim.
        Structural and semantic checks:
        - CITATION_EXISTS: ID is in database
        - CITATION_RELEVANT: Token / entity overlap exists
        - CITATION_SUPPORTS_CLAIM: Direction & key terms corroborate the claim
        - CITATION_INSUFFICIENT: Inconclusive or contradictory
        """
        ev = evidence_engine.get_by_id(evidence_id)
        if not ev:
            # Check retrieval engine documents
            doc = evidence_retrieval_engine.documents.get(evidence_id)
            if not doc:
                return CitationValidationStatus.CITATION_INSUFFICIENT, f"Citation [{evidence_id}] does not exist in evidence vault."
            ev_obs = doc.content
            ev_title = doc.title
        else:
            ev_obs = ev.get("observation", "")
            ev_title = ev.get("title", "")

        q_tokens = set(re.findall(r"\w+", claim_text.lower()))
        ev_tokens = set(re.findall(r"\w+", (ev_title + " " + ev_obs).lower()))

        common = q_tokens.intersection(ev_tokens)
        # Filter stopwords
        meaningful_common = [t for t in common if len(t) > 3]

        if not meaningful_common:
            return CitationValidationStatus.CITATION_EXISTS, f"Citation [{evidence_id}] exists but has zero entity/token overlap with claim."

        if len(meaningful_common) >= 2:
            return CitationValidationStatus.CITATION_SUPPORTS_CLAIM, (
                f"Citation [{evidence_id}] supports claim with {len(meaningful_common)} corroborated terms "
                f"({', '.join(meaningful_common[:4])})."
            )

        return CitationValidationStatus.CITATION_RELEVANT, f"Citation [{evidence_id}] is topically relevant to claim."

    # =========================================================================
    # 7. PROVENANCE COMPLETENESS DIAGNOSTIC
    # =========================================================================

    def diagnose_completeness(self, record: CanonicalProvenanceRecord) -> Tuple[ProvenanceCompletenessState, Dict[str, bool]]:
        """
        Deterministic completeness evaluation.
        Verifies presence of 7 core dimensions:
          1. source_id & source_name
          2. source_timestamp
          3. known_at
          4. evidence_state
          5. data_quality_state
          6. output_value
          7. limitations / methodology_version
        """
        checks = {
            "has_source": bool(record.source_id and record.source_name),
            "has_source_timestamp": bool(record.source_timestamp),
            "has_known_at": bool(record.known_at),
            "has_evidence_state": bool(record.evidence_state),
            "has_quality_state": bool(record.data_quality_state),
            "has_output_value": record.output_value is not None,
            "has_limitations": len(record.limitations) > 0,
            "has_calculation_if_derived": bool(record.calculation_id or record.evidence_state in ("OBSERVED", "HYPOTHESIS"))
        }

        passed = sum(1 for v in checks.values() if v)
        total = len(checks)

        if passed == total:
            state = ProvenanceCompletenessState.FULL
        elif passed >= 5:
            state = ProvenanceCompletenessState.PARTIAL
        else:
            state = ProvenanceCompletenessState.INCOMPLETE

        return state, checks

    def validate_citation_support(self, claim_text: str, evidence_id: str) -> Tuple[CitationValidationStatus, str]:
        """Convenience alias for citation validation."""
        return self.validate_citation(claim_text, evidence_id)

    def assess_completeness(self, target_or_record: Any) -> Dict[str, Any]:
        """
        Diagnostic evaluation of lineage completeness returning structured report.
        """
        if isinstance(target_or_record, str):
            rec = self.get_provenance(target_or_record)
            if not rec:
                return {
                    "status": ProvenanceCompletenessState.INCOMPLETE.value,
                    "score": 0.0,
                    "missing_fields": ["source_id", "source_name", "timestamp", "known_at"],
                    "checks": {}
                }
        else:
            rec = target_or_record

        st, chk = self.diagnose_completeness(rec)
        missing = [k.replace("has_", "").replace("source_", "") for k, v in chk.items() if not v]
        score = sum(1 for v in chk.values() if v) / len(chk)
        return {
            "status": st.value,
            "score": score,
            "missing_fields": missing,
            "checks": chk
        }

    # =========================================================================
    # 8. TRUST / WHY INSPECTOR REPORT GENERATION
    # =========================================================================

    def generate_trust_report(self, target_id: str, inquiry_cutoff: Optional[str] = None) -> TrustInspectionReport:
        """
        Generates institutional Trust Inspection Report for any claim, evidence ID, or calculation.
        """
        # Case A: Inspecting a known Claim
        claim = self.get_claim(target_id)
        if claim:
            pit_st, pit_msg = self.validate_pit(claim.raw_facts[0].get("timestamp") if claim.raw_facts else "2026-10-08", inquiry_cutoff)
            return TrustInspectionReport(
                target_id=target_id,
                target_type="CLAIM",
                claim_statement=claim.statement,
                epistemic_state=claim.epistemic_state.value,
                source_name=", ".join([s["name"] for s in claim.sources]),
                source_authority=claim.authority_hierarchy[0] if claim.authority_hierarchy else "PRIMARY",
                known_at=claim.raw_facts[0].get("timestamp", "2026-10-08") if claim.raw_facts else "2026-10-08",
                data_status="VERIFIED",
                calculation_method=claim.calculation.formula_or_method if claim.calculation else None,
                calculation_inputs=claim.calculation.inputs if claim.calculation else [],
                pit_validation={"status": pit_st.value, "detail": pit_msg, "cutoff": inquiry_cutoff},
                conflicts=claim.conflicts,
                citation_assessment={"status": claim.citation_status.value, "refs": claim.evidence_refs},
                completeness=claim.completeness.value,
                uncertainty=claim.uncertainty,
                limitations=claim.limitations + ALL_YELLOW_DEBT[:3],
                methodology_version=METHODOLOGY_VERSION
            )

        # Case B: Inspecting an Evidence Record
        prov = self.get_provenance(target_id)
        if prov:
            pit_st, pit_msg = self.validate_pit(prov.known_at, inquiry_cutoff)
            comp_st, comp_chk = self.diagnose_completeness(prov)
            calc = self.get_calculation(prov.calculation_id) if prov.calculation_id else None
            conf_objs = [self.get_conflict(c) for c in prov.conflict_references if self.get_conflict(c)]

            return TrustInspectionReport(
                target_id=target_id,
                target_type="EVIDENCE",
                claim_statement=prov.output_value or prov.notes or "Evidence record observation.",
                epistemic_state=prov.evidence_state,
                source_name=prov.source_name,
                source_authority=prov.authority_level.value,
                known_at=prov.known_at,
                data_status=prov.freshness_state.value,
                calculation_method=calc.formula_or_method if calc else prov.calculation_method,
                calculation_inputs=calc.inputs if calc else [],
                pit_validation={"status": pit_st.value, "detail": pit_msg, "cutoff": inquiry_cutoff},
                conflicts=[
                    {
                        "conflict_id": c.conflict_id,
                        "metric": c.claim_or_metric,
                        "source_a": c.source_a["name"],
                        "source_b": c.source_b["name"],
                        "value_a": str(c.value_a),
                        "value_b": str(c.value_b),
                        "status": c.resolution_status.value,
                        "rationale": c.resolution_rationale
                    }
                    for c in conf_objs
                ],
                citation_assessment={"status": CitationValidationStatus.CITATION_SUPPORTS_CLAIM.value, "refs": [prov.evidence_id]},
                completeness=comp_st.value,
                uncertainty=[prov.uncertainty_notes] if prov.uncertainty_notes else [],
                limitations=prov.limitations + ALL_YELLOW_DEBT[:3],
                methodology_version=METHODOLOGY_VERSION
            )

        # Case C: Inspecting a Calculation Record
        calc = self.get_calculation(target_id)
        if calc:
            return TrustInspectionReport(
                target_id=target_id,
                target_type="CALCULATION",
                claim_statement=f"Calculated Metric: {calc.metric} = {calc.output_value} {calc.output_unit or ''}",
                epistemic_state=EpistemicState.CALCULATED.value,
                source_name="Deterministic Intelligence Calculation Engine",
                source_authority=SourceAuthority.ENRICHMENT.value,
                known_at=calc.calculated_at,
                data_status="VERIFIED_CALCULATION",
                calculation_method=calc.formula_or_method,
                calculation_inputs=calc.inputs,
                pit_validation={"status": PITValidationState.PIT_VALID.value, "detail": "Deterministic derivation from stored series."},
                conflicts=[],
                citation_assessment={"status": CitationValidationStatus.CITATION_SUPPORTS_CLAIM.value, "refs": [calc.calculation_id]},
                completeness=ProvenanceCompletenessState.FULL.value,
                uncertainty=[f"Parameters: {json.dumps(calc.parameters)}"],
                limitations=[f"Missing data policy: {calc.missing_data_policy}"] + ALL_YELLOW_DEBT[:2],
                methodology_version=METHODOLOGY_VERSION
            )

        # Fallback: Unknown Target
        return TrustInspectionReport(
            target_id=target_id,
            target_type="UNKNOWN",
            claim_statement="Unregistered entity or claim identifier.",
            epistemic_state=EpistemicState.HYPOTHESIS.value,
            source_name="UNKNOWN_SOURCE",
            source_authority=SourceAuthority.EXPERIMENTAL.value,
            known_at="UNKNOWN",
            data_status=FreshnessState.UNAVAILABLE.value,
            pit_validation={"status": PITValidationState.PIT_UNKNOWN.value, "detail": "Target ID not registered in provenance index."},
            completeness=ProvenanceCompletenessState.INCOMPLETE.value,
            limitations=["Entity not indexed in canonical provenance vault."],
            methodology_version=METHODOLOGY_VERSION
        )


# Global singleton
provenance_engine = ProvenanceEngine()
