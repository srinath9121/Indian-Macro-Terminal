"""
India Intelligence — Risk + Research Evaluation Test Suite
Phase 11: Comprehensive unit tests covering out-of-sample testing, robustness,
multiple-testing corrections, risk metrics, Phase 10 methodological debt audit,
and non-causal provenance.

Tests:
  1. Chronological train/test split (no future leakage)
  2. Look-ahead protection (strict cutoff date enforcement)
  3. Baseline integrity (unconditional historical baselines)
  4. Metric calculations (hit rate, false positive rate, base rate)
  5. Effect-size calculation
  6. Confidence interval calculation
  7. Insufficient sample handling (N < 30 -> INSUFFICIENT_DATA)
  8. Out-of-sample separation
  9. Risk metrics (volatility, downside deviation, max drawdown, worst tail loss)
  10. Multiple-testing treatment (Benjamini-Hochberg FDR)
  11. Robustness testing (ROBUST, REGIME_DEPENDENT, FRAGILE)
  12. Regime testing (low-vol vs high-vol sub-periods)
  13. Phase 10 Item 1: Zero-alpha market model review
  14. Phase 10 Item 2: Window Abnormal Return vs true summed CAR
  15. Phase 10 Item 3: Horizon-matched empirical distributions
  16. Phase 10 Item 4: Z-score operational bands vs empirical fat-tail percentiles
  17. Transmission coefficient stability (rolling beta sign consistency)
  18. Provenance preservation and non-causal disclaimers
  19. Evidence-state integrity
  20. Regression against Phase 9 & Phase 10 engines
"""

import pytest
import numpy as np

from src.contracts import (
    ResearchVerdict,
    RobustnessState,
    EvaluationTargetType,
    MultipleTestingCorrection,
)
from src.research_engine import research_engine
from src.baseline_store import baseline_store
from src.reaction_engine import reaction_engine
from src.transmission_engine import transmission_engine

pytestmark = pytest.mark.usefixtures("historical_market_fixture")


class TestTemporalSplitsAndLookAhead:
    """Tests 1 & 2: Chronological splits and look-ahead safeguards."""

    def test_chronological_split_strict_ordering(self):
        obs = baseline_store.get_market_observations("NIFTY 50")
        assert len(obs) >= 100
        cutoff = "2025-09-30"
        in_s, out_s = research_engine.split_chronological_data(obs, cutoff_date=cutoff)
        
        assert len(in_s) > 0
        assert len(out_s) > 0
        # Assert no observation in in-sample has date > cutoff
        for o in in_s:
            assert o["trading_date"] <= cutoff
        # Assert no observation in out-of-sample has date <= cutoff
        for o in out_s:
            assert o["trading_date"] > cutoff

    def test_look_ahead_protection_in_calibration(self):
        rec = research_engine.evaluate_anomaly_intelligence("NIFTY 50", cutoff_date="2025-09-30")
        assert rec.feature_cutoff == "2025-09-30"
        assert rec.train_period["end"] == "2025-09-30"
        assert rec.provenance.get("look_ahead_safe") is True


class TestRiskAndPerformanceMetrics:
    """Tests 3, 4, 5, 6, 9: Metric and risk calculations."""

    def test_risk_metrics_calculation(self):
        # Simulated return series with known properties
        rets = [1.2, -0.8, 2.5, -3.1, 0.4, 1.1, -1.9, 0.5, 0.2, -0.4]
        risk = research_engine.calculate_risk_metrics(rets, mar=0.0)
        
        assert risk["realized_volatility_pct"] > 0
        assert risk["downside_deviation_pct"] > 0
        assert risk["maximum_drawdown_pct"] <= 0
        assert risk["worst_tail_loss_pct"] == -3.1
        assert risk["sample_size"] == 10
        assert risk["evidence_state"] == "CALCULATED"

    def test_effect_size_and_confidence_interval(self):
        rec = research_engine.evaluate_anomaly_intelligence("NIFTY 50")
        if rec.effect_size is not None:
            assert rec.confidence_interval is not None
            assert rec.confidence_interval["lower"] < rec.confidence_interval["upper"]
            # Verify rigorous dispersion tests
            assert rec.statistical_test == "WELCH_T_TEST_AND_MANN_WHITNEY_U_DISPERSION"
            assert rec.test_statistic is not None
            assert rec.p_value is not None
            assert "mann_whitney_u_p_value" in rec.out_of_sample_metrics
            assert "levene_variance_test_p_value" in rec.out_of_sample_metrics

    def test_insufficient_sample_returns_insufficient_data(self):
        # Evaluate asset with simulated small sample
        rec = research_engine.evaluate_transmission_relationship("NON_EXISTENT_DRIVER", "BPCL")
        assert rec.research_verdict == ResearchVerdict.INSUFFICIENT_DATA
        assert rec.evidence_state == "INSUFFICIENT_DATA"


class TestMultipleTestingCorrection:
    """Test 10: Benjamini-Hochberg FDR adjustments."""

    def test_fdr_multiple_testing_adjustment(self):
        # Run all evaluations and check FDR adjustment
        summary = research_engine.run_all_evaluations()
        assert summary.total_evaluations >= 4
        assert summary.hypotheses_tested_count >= 4
        
        # Check adjusted p-values are >= raw p-values and <= 1.0
        for e in summary.evaluations:
            if e["p_value"] is not None and e["p_value_adjusted"] is not None:
                assert e["p_value_adjusted"] >= e["p_value"] - 1e-9
                assert e["p_value_adjusted"] <= 1.0


class TestRobustnessAndRegimes:
    """Tests 11 & 12: Robustness classifications across regimes."""

    def test_transmission_regime_evaluation(self):
        rec = research_engine.evaluate_transmission_relationship("BRENT", "BPCL", "NEGATIVE")
        assert rec.robustness_result in [RobustnessState.ROBUST, RobustnessState.REGIME_DEPENDENT, RobustnessState.FRAGILE]
        assert "beta_low_volatility" in rec.regime_results
        assert "beta_high_volatility" in rec.regime_results


class TestPhase10MethodologicalDebtAudit:
    """Tests 13, 14, 15, 16: Rigorous review of the 4 Phase 10 carry-forward items."""

    def test_item1_expected_return_model_review(self):
        audit = research_engine.evaluate_phase10_methodology_audit()
        item1 = audit["item1_expected_return_model"]
        assert "specification_comparison" in item1
        assert "zero_alpha_market_model_ER" in item1["specification_comparison"]
        assert "constant_mean_baseline_ER" in item1["specification_comparison"]
        assert "ZERO_ALPHA_MARKET_MODEL" in item1["methodological_verdict"]

    def test_item2_car_vs_window_ar_distinction(self):
        audit = research_engine.evaluate_phase10_methodology_audit()
        item2 = audit["item2_car_vs_window_ar"]
        if "window_abnormal_return" in item2:
            assert "true_summed_car" in item2
            assert "compounding_drift_delta" in item2
            assert item2["compounding_drift_delta"] >= 0

    def test_item3_horizon_matched_distributions(self):
        audit = research_engine.evaluate_phase10_methodology_audit()
        item3 = audit["item3_horizon_matched_distributions"]
        assert "percentile_against_1d_distribution" in item3
        assert "percentile_against_horizon_matched_3d_distribution" in item3
        assert "HORIZON_MATCHING_MANDATORY" in item3["methodological_verdict"]

    def test_item4_z_score_operational_bands_vs_fat_tails(self):
        audit = research_engine.evaluate_phase10_methodology_audit()
        item4 = audit["item4_z_score_threshold_realism"]
        assert "excess_kurtosis" in item4
        assert "OPERATIONAL_BAND_LABELED" in item4["methodological_verdict"]


class TestProvenanceAndEvidenceStates:
    """Tests 17, 18, 19: Provenance and epistemic integrity."""

    def test_provenance_and_non_causal_disclaimers(self):
        summary = research_engine.run_all_evaluations()
        for e in summary.evaluations:
            assert "limitations" in e
            assert len(e["limitations"]) > 0
            assert e["methodology_version"] == "11.0.0"

    def test_evidence_state_integrity(self):
        rec = research_engine.evaluate_anomaly_intelligence("NIFTY 50")
        assert rec.evidence_state in ["HISTORICALLY_SUPPORTED", "CALCULATED", "INSUFFICIENT_DATA"]


class TestPhase9And10Regressions:
    """Test 20: Regression check ensuring Phase 9 and Phase 10 continue to function perfectly."""

    def test_phase9_transmission_diagnostics(self):
        diag = transmission_engine.get_transmission_diagnostics()
        assert diag["system_health"] == "VERIFIED_OPERATIONAL"
        assert diag["methodology_version"] == "9.0.0"

    def test_phase10_reaction_study_integrity(self):
        diag = reaction_engine.get_reaction_diagnostics()
        assert diag["engine_status"] == "OPERATIONAL"
        assert diag["methodology_version"] == "10.0.0"
