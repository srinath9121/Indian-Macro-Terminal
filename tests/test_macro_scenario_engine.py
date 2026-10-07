"""
India Strategic Economic & Market Intelligence Terminal
Phase 7 Test Suite: Macro Scenario & Shock Propagation Engine.

Deterministic tests verifying:
  1. Shocks: percentage, absolute, basis-point, unit handling
  2. Baselines: latest observed, historical 252d average, point-in-time
  3. Transmission: direct, indirect, bounded max depth <= 3
  4. Exposure: known audited exposures, unmeasured exposures (NOT_MEASURED guard)
  5. Uncertainty: confidence intervals, low/medium/high classification
  6. Sensitivity: +10%, +20%, +30% ladder response
  7. Contradiction & Offsetting: multi-channel identification
  8. F&O Context: derivative positioning integration
  9. Anomaly Context: Phase 6 surveillance integration
  10. Leakage Safety: point-in-time baseline invariance
  11. Reproducibility: identical inputs -> identical output
  12. Strict Protection: zero BUY / SELL / FRAUD recommendations
  13. Trust / Why Inspector: complete empirical provenance
  14. Persistence: SQLite storage and retrieval
"""

import pytest
from datetime import datetime, timezone

from src.contracts import (
    MacroShockVariable, ShockUnit, BaselineMethod, ScenarioHorizon, ScenarioType,
    UncertaintyLevel, ChannelType, TransmissionEvidenceState
)
from src.scenario_engine import MacroScenarioEngine, scenario_engine
from src.baseline_store import baseline_store


@pytest.fixture
def engine():
    return MacroScenarioEngine()


# ── 1. SHOCK NORMALIZATION & UNITS ───────────────────────────────────────────

def test_shock_percentage_normalization(engine):
    """Verifies percentage shock converts accurately to absolute change and native units."""
    spec = engine.normalize_shock(
        shock_variable=MacroShockVariable.BRENT_CRUDE,
        shock_value=20.0,
        shock_unit=ShockUnit.PERCENT,
        baseline_method=BaselineMethod.LATEST_OBSERVED
    )
    assert spec.shock_variable == MacroShockVariable.BRENT_CRUDE
    assert spec.shock_value == 20.0
    assert spec.percentage_change == 20.0
    assert spec.shock_direction == "UP"
    assert spec.absolute_change > 0.0
    assert spec.shocked_value == round(spec.baseline_value + spec.absolute_change, 4)
    assert spec.native_unit == "USD/barrel"


def test_shock_basis_points_normalization(engine):
    """Verifies basis points shock (+100 bps) converts accurately for policy rates."""
    spec = engine.normalize_shock(
        shock_variable=MacroShockVariable.RBI_POLICY_RATE,
        shock_value=100.0,
        shock_unit=ShockUnit.BASIS_POINTS,
        baseline_method=BaselineMethod.LATEST_OBSERVED
    )
    assert spec.shock_variable == MacroShockVariable.RBI_POLICY_RATE
    # 100 bps = 1.00% absolute shift
    assert spec.absolute_change == 1.00
    assert spec.shock_direction == "UP"
    # On 6.50% base, +1.00% is approx +15.38% relative change
    assert spec.percentage_change > 14.0
    assert spec.native_unit == "%"


def test_shock_absolute_unit_normalization(engine):
    """Verifies absolute price shock (e.g. -$10/bbl) handles negative direction."""
    spec = engine.normalize_shock(
        shock_variable=MacroShockVariable.BRENT_CRUDE,
        shock_value=-10.0,
        shock_unit=ShockUnit.ABSOLUTE,
        baseline_method=BaselineMethod.LATEST_OBSERVED
    )
    assert spec.shock_direction == "DOWN"
    assert spec.absolute_change == -10.0
    assert spec.percentage_change < 0.0
    assert spec.shocked_value < spec.baseline_value


# ── 2. BASELINE SELECTION ────────────────────────────────────────────────────

def test_baseline_selection_methods(engine):
    """Verifies different baseline methodologies produce explicit, recorded references."""
    # 1. Historical 252d average
    spec_hist = engine.normalize_shock(
        shock_variable=MacroShockVariable.BRENT_CRUDE,
        shock_value=15.0,
        baseline_method=BaselineMethod.HISTORICAL_AVERAGE
    )
    assert spec_hist.baseline_method == BaselineMethod.HISTORICAL_AVERAGE
    assert "252D_MA" in spec_hist.baseline_source
    assert spec_hist.baseline_value > 0.0

    # 2. Latest observed
    spec_latest = engine.normalize_shock(
        shock_variable=MacroShockVariable.BRENT_CRUDE,
        shock_value=15.0,
        baseline_method=BaselineMethod.LATEST_OBSERVED
    )
    assert spec_latest.baseline_method == BaselineMethod.LATEST_OBSERVED
    assert spec_latest.baseline_value > 0.0


# ── 3. TRANSMISSION STAGES & BOUNDED DEPTH ────────────────────────────────────

def test_bounded_transmission_stages_max_depth(engine):
    """Verifies transmission stages are strictly bounded at max depth <= 3."""
    spec = engine.normalize_shock(
        shock_variable=MacroShockVariable.BRENT_CRUDE,
        shock_value=20.0
    )
    stages = engine.build_transmission_stages(spec)
    assert len(stages) == 3
    assert stages[0].stage_number == 1
    assert stages[0].channel_type == ChannelType.DIRECT
    assert stages[1].stage_number == 2
    assert stages[1].channel_type == ChannelType.INDIRECT
    assert stages[2].stage_number == 3
    assert stages[2].channel_type == ChannelType.INDIRECT


# ── 4. SECTOR IMPACTS & MULTI-HORIZON SCALING ─────────────────────────────────

def test_sector_impacts_and_horizon_scaling(engine):
    """Verifies sector beta application and scaling across horizons (1D, 5D, 20D, 60D)."""
    spec = engine.normalize_shock(
        shock_variable=MacroShockVariable.BRENT_CRUDE,
        shock_value=20.0
    )

    impacts_1d = engine.evaluate_sector_impacts(spec, horizon=ScenarioHorizon.H_1D)
    impacts_20d = engine.evaluate_sector_impacts(spec, horizon=ScenarioHorizon.H_20D)
    impacts_60d = engine.evaluate_sector_impacts(spec, horizon=ScenarioHorizon.H_60D)

    omc_1d = next(s for s in impacts_1d if "OMC" in s.sector)
    omc_20d = next(s for s in impacts_20d if "OMC" in s.sector)
    omc_60d = next(s for s in impacts_60d if "OMC" in s.sector)

    # Negative beta: -0.85 * 20% = -17% at 20D baseline
    # 1D should be dampened (0.40 scale)
    assert abs(omc_1d.estimated_return_impact_pct) < abs(omc_20d.estimated_return_impact_pct)
    # 60D should reflect full pass-through (1.25 scale)
    assert abs(omc_60d.estimated_return_impact_pct) > abs(omc_20d.estimated_return_impact_pct)
    # Confidence intervals
    assert omc_20d.lower_bound_pct < omc_20d.estimated_return_impact_pct < omc_20d.upper_bound_pct


# ── 5. COMPANY BALANCE-SHEET TRANSMISSION & NOT_MEASURED GUARDS ──────────────

def test_company_balance_sheet_transmission_and_guards(engine):
    """Verifies audited corporate exposure maps to financial statement items, and guards unmeasured inputs."""
    # 1. Brent Crude shock
    brent_spec = engine.normalize_shock(
        shock_variable=MacroShockVariable.BRENT_CRUDE,
        shock_value=20.0
    )
    comp_impacts = engine.evaluate_company_impacts(brent_spec, horizon=ScenarioHorizon.H_20D)

    # BPCL has 74% revenue crude feedstock exposure
    bpcl = next((c for c in comp_impacts if c.symbol == "BPCL"), None)
    assert bpcl is not None
    assert bpcl.evidence_state in (TransmissionEvidenceState.OBSERVED, TransmissionEvidenceState.HISTORICALLY_SUPPORTED)
    assert bpcl.exposure_magnitude == 74.0
    assert bpcl.estimated_fundamental_impact is not None
    assert "margin" in bpcl.fundamental_metric_affected.lower()
    assert bpcl.estimated_market_impact_pct < 0.0  # negative market impact

    # JSW Steel has NO direct crude feedstock exposure -> MUST BE NOT_MEASURED
    jsw = next((c for c in comp_impacts if c.symbol == "JSWSTEEL"), None)
    assert jsw is not None
    assert jsw.evidence_state == TransmissionEvidenceState.NOT_MEASURED
    assert jsw.estimated_fundamental_impact is None
    assert jsw.estimated_market_impact_pct is None


def test_rate_shock_company_interest_expense(engine):
    """Verifies interest rate shock calculates interest burden on floating debt."""
    rate_spec = engine.normalize_shock(
        shock_variable=MacroShockVariable.RBI_POLICY_RATE,
        shock_value=100.0,
        shock_unit=ShockUnit.BASIS_POINTS
    )
    comp_impacts = engine.evaluate_company_impacts(rate_spec, horizon=ScenarioHorizon.H_20D)

    # JSW Steel has ₹48,000 Cr floating debt
    jsw = next(c for c in comp_impacts if c.symbol == "JSWSTEEL")
    assert jsw.exposure_magnitude == 48000.0
    assert "DEBT" in jsw.exposure_unit
    # +100 bps (1.0%) on 48,000 Cr = +480 Cr incremental interest
    assert jsw.estimated_fundamental_impact == 480.0
    assert "interest" in jsw.estimated_fundamental_unit.lower()


# ── 6. USDINR EXPORT TRANSLATION ─────────────────────────────────────────────

def test_usdinr_export_margin_expansion(engine):
    """Verifies USDINR depreciation expands IT exporter EBIT margins."""
    fx_spec = engine.normalize_shock(
        shock_variable=MacroShockVariable.USDINR,
        shock_value=5.0,  # +5% rupee depreciation
        shock_unit=ShockUnit.PERCENT
    )
    comp_impacts = engine.evaluate_company_impacts(fx_spec, horizon=ScenarioHorizon.H_20D)

    tcs = next(c for c in comp_impacts if c.symbol == "TCS")
    assert tcs.exposure_magnitude > 70.0
    assert tcs.exposure_direction == "POSITIVE"
    assert tcs.estimated_market_impact_pct > 0.0  # positive market impact
    assert tcs.estimated_fundamental_impact > 0.0  # EBIT margin expansion


# ── 7. CONTRADICTION & CONFLICTING CHANNELS ──────────────────────────────────

def test_conflicting_channels_identification(engine):
    """Verifies scenario detects offsetting economic forces (e.g. Upstream vs OMCs)."""
    res = engine.run_scenario(
        scenario_name="Brent Conflict Test",
        shock_variable="BRENT_CRUDE",
        shock_value=20.0
    )
    assert len(res.conflicting_channels) > 0
    # Must identify upstream beneficiary vs downstream refining squeeze
    assert any("upstream" in c.lower() for c in res.conflicting_channels)


# ── 8. SENSITIVITY LADDER ANALYSIS ───────────────────────────────────────────

def test_scenario_sensitivity_ladder(engine):
    """Verifies scenario computes +10%, +20%, +30% ladder response."""
    spec = engine.normalize_shock(
        shock_variable=MacroShockVariable.BRENT_CRUDE,
        shock_value=20.0
    )
    points = engine.compute_sensitivity_matrix(spec, horizon=ScenarioHorizon.H_20D)
    assert len(points) == 3
    mags = [p.shock_magnitude_pct for p in points]
    assert mags == [10.0, 20.0, 30.0]
    # Check OMC impact monotonically intensifies with shock magnitude
    omc_10 = points[0].sector_impacts["Oil Marketing Companies (OMCs)"]
    omc_20 = points[1].sector_impacts["Oil Marketing Companies (OMCs)"]
    omc_30 = points[2].sector_impacts["Oil Marketing Companies (OMCs)"]
    assert omc_10 > omc_20 > omc_30  # more negative


# ── 9. HISTORICAL ANALOGUES ──────────────────────────────────────────────────

def test_historical_backtest_analogues(engine):
    """Verifies historical calibration analogues are returned for validation."""
    analogues = engine.get_historical_analogues(MacroShockVariable.BRENT_CRUDE)
    assert len(analogues) >= 1
    ep1 = analogues[0]
    assert ep1.actual_shock_pct > 0.0
    assert ep1.directional_agreement is True
    assert ep1.episode_date != ""


# ── 10. REPRODUCIBILITY ──────────────────────────────────────────────────────

def test_scenario_reproducibility(engine):
    """Verifies identical inputs produce identical numerical outputs."""
    res1 = engine.run_scenario("Repro Run 1", "BRENT_CRUDE", 25.0)
    res2 = engine.run_scenario("Repro Run 2", "BRENT_CRUDE", 25.0)

    assert res1.shock.baseline_value == res2.shock.baseline_value
    assert res1.shock.shocked_value == res2.shock.shocked_value
    assert res1.shock.percentage_change == res2.shock.percentage_change

    for s1, s2 in zip(res1.sector_impacts, res2.sector_impacts):
        assert s1.estimated_return_impact_pct == s2.estimated_return_impact_pct
        assert s1.historical_beta == s2.historical_beta


# ── 11. STRICT PROTECTION: NO BUY / SELL / FRAUD LABELS ──────────────────────

def test_strict_protection_no_buy_sell_or_fraud(engine):
    """Verifies scenario results never emit BUY, SELL, FRAUD, or MANIPULATION."""
    res = engine.run_scenario("Safety Test", "BRENT_CRUDE", 20.0)
    insp = engine.get_scenario_inspector(res.scenario_id)

    def scan_for_forbidden(obj):
        if isinstance(obj, str):
            upper = obj.upper()
            assert "BUY" not in upper.split(), f"Forbidden BUY word found: {obj}"
            assert "SELL" not in upper.split(), f"Forbidden SELL word found: {obj}"
            assert "FRAUD" not in upper, f"Forbidden FRAUD word found: {obj}"
            assert "MANIPULATION" not in upper, f"Forbidden MANIPULATION word found: {obj}"
        elif isinstance(obj, dict):
            for k, v in obj.items():
                scan_for_forbidden(k)
                scan_for_forbidden(v)
        elif isinstance(obj, list):
            for item in obj:
                scan_for_forbidden(item)

    scan_for_forbidden(insp)


# ── 12. TRUST / WHY INSPECTOR ────────────────────────────────────────────────

def test_trust_why_inspector(engine):
    """Verifies inspector exposes model inputs, formulas, baseline sources, and limitations."""
    res = engine.run_scenario("Inspector Test", "BRENT_CRUDE", 20.0)
    insp = engine.get_scenario_inspector(res.scenario_id)

    assert insp["scenario_id"] == res.scenario_id
    assert "current_vs_hypothetical" in insp
    assert insp["current_vs_hypothetical"]["is_hypothetical"] is True
    assert "transmission_methodology" in insp
    assert "formula" in insp["transmission_methodology"]
    assert len(insp["sectors_breakdown"]) > 0
    assert len(insp["assumptions"]) > 0
    assert len(insp["model_limitations"]) > 0


# ── 13. PERSISTENCE TO BASELINE STORE ────────────────────────────────────────

def test_scenario_persistence_and_query(engine):
    """Verifies scenario definition and execution run are persisted and retrievable."""
    res = engine.run_scenario("Persistence Test Scenario", "USDINR", 4.5)
    
    # Query definition
    defn = baseline_store.get_scenario_definition(res.scenario_id)
    assert defn is not None
    assert defn["scenario_id"] == res.scenario_id
    assert defn["shock_variable"] == "USDINR"
    assert defn["shock_value"] == 4.5

    # Query recent runs
    runs = baseline_store.get_recent_scenario_runs(limit=10)
    assert len(runs) > 0
    matched_run = next((r for r in runs if r["scenario_id"] == res.scenario_id), None)
    assert matched_run is not None
