import React, { useState, useEffect } from "react";
import { fetchApi } from "../../services/api";

// Older stored snapshots must not turn missing samples into a positive result.
function safeEvaluation(record) {
  if (record.research_verdict === "INSUFFICIENT_DATA" || record.research_verdict === "NOT_MEASURED"
    || record.sample_size_in_sample === 0 || record.sample_size_out_of_sample === 0) {
    return { ...record, robustness_result: "INSUFFICIENT_DATA", factual_verification_status: "NOT_MEASURED",
      factual_verification_details: {}, measured_empirical_finding: null, economic_significance_assessment: null };
  }
  return record;
}

const TARGET_TABS = ["ALL", "ANOMALY_INTELLIGENCE", "TRANSMISSION_RELATIONSHIP", "PHASE10_AUDIT"];

export default function ResearchDesk() {
  const [summaryData, setSummaryData] = useState(null);
  const [evaluations, setEvaluations] = useState([]);
  const [auditData, setAuditData] = useState(null);
  const [diagnostics, setDiagnostics] = useState(null);
  const [selectedEval, setSelectedEval] = useState(null);
  const [activeTab, setActiveTab] = useState("ALL");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadResearchData() {
      try {
        setLoading(true);
        const [sumRes, evalRes, auditRes, diagRes] = await Promise.all([
          fetchApi("/research/summary"),
          fetchApi("/research/evaluations"),
          fetchApi("/research/audit/phase10"),
          fetchApi("/research/diagnostics"),
        ]);

        if (sumRes) setSummaryData(sumRes);
        if (evalRes?.evaluations) {
          const safe = evalRes.evaluations.map(safeEvaluation);
          setEvaluations(safe);
          setSelectedEval(safe[0] ?? null);
        }
        if (auditRes) setAuditData(auditRes);
        if (diagRes) setDiagnostics(diagRes);
      } catch (err) {
        console.error("Failed to load research evaluation desk data:", err);
      } finally {
        setLoading(false);
      }
    }
    loadResearchData();
  }, []);

  const filteredEvals = evaluations.filter((e) => {
    if (activeTab === "ALL") return true;
    if (activeTab === "PHASE10_AUDIT") return false;
    return e.target_type === activeTab;
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {/* 1. TOP TELEMETRY & STATUS BAR */}
      <div
        style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border-default)",
          borderRadius: 2,
          padding: "12px 14px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <div>
          <div style={{ fontSize: 16, fontFamily: "var(--sans)", fontWeight: 650, color: "var(--text-primary)", letterSpacing: "0.04em" }}>
            Research evaluation
          </div>
          <div style={{ fontSize: 13, color: "var(--text-secondary)", fontFamily: "var(--sans)", marginTop: 2 }}>
            Historical tests, statistical evidence and limitations.
          </div>
        </div>

        {diagnostics && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", fontFamily: "var(--sans)", fontSize: 12, color: "var(--text-secondary)" }}>
            <span>METHODOLOGY: <strong style={{ color: "var(--accent-teal)" }}>v{diagnostics.methodology_version}</strong></span>
            <span>CHRONO CUTOFF: <strong style={{ color: "var(--text-primary)" }}>{diagnostics.default_chronological_cutoff}</strong></span>
            <span>Split: chronological</span>
            <span>Correction: FDR</span>
          </div>
        )}
      </div>

      {/* 2. SYNTHESIS KPI METRIC TILES */}
      {summaryData && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 8,
          }}
        >
          {/* TOTAL HYPOTHESES */}
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "12px 14px" }}>
            <div style={{ fontSize: 12, fontFamily: "var(--sans)", color: "var(--text-muted)", textTransform: "uppercase" }}>
              Research targets
            </div>
            <div style={{ fontSize: 18, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", marginTop: 2 }}>
              {summaryData.total_evaluations} TARGETS
            </div>
            <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
              {summaryData.hypotheses_tested_count ?? 0} statistically tested
            </div>
          </div>

          {/* VERDICT BREAKDOWN */}
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "12px 14px" }}>
            <div style={{ fontSize: 12, fontFamily: "var(--sans)", color: "var(--text-muted)", textTransform: "uppercase" }}>
              Supported vs Fragile
            </div>
            <div style={{ fontSize: 18, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)", marginTop: 2 }}>
              {summaryData.verdict_breakdown?.SUPPORTED || 0} SUPPORTED · {summaryData.verdict_breakdown?.FRAGILE || 0} FRAGILE
            </div>
            <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
              {summaryData.verdict_breakdown?.REGIME_DEPENDENT || 0} Regime-Dependent
            </div>
          </div>

          {/* STATISTICAL SIGNIFICANCE (NOMINAL VS FDR) */}
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "12px 14px" }}>
            <div style={{ fontSize: 12, fontFamily: "var(--sans)", color: "var(--text-muted)", textTransform: "uppercase" }}>
              Significance (Nominal / FDR)
            </div>
            <div style={{ fontSize: 18, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-amber)", marginTop: 2 }}>
              {summaryData.nominally_significant_count} NOMINAL · {summaryData.fdr_adjusted_significant_count} FDR-ADJ
            </div>
            <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
              Benjamini-Hochberg FDR q=0.05
            </div>
          </div>

          {/* ROBUSTNESS SCORE */}
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "12px 14px" }}>
            <div style={{ fontSize: 12, fontFamily: "var(--sans)", color: "var(--text-muted)", textTransform: "uppercase" }}>
              Robustness Status
            </div>
            <div style={{ fontSize: 18, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-green)", marginTop: 2 }}>
              {evaluations.length ? evaluations.filter(e => e.robustness_result === "ROBUST").length : "—"} robust · {evaluations.length ? evaluations.filter(e => e.robustness_result === "INSUFFICIENT_DATA").length : "—"} insufficient
            </div>
            <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
              Only measured results count as robust
            </div>
          </div>
        </div>
      )}

      {/* 3. EPISTEMIC DISCIPLINE BANNER */}
      <div
        style={{
          background: "var(--bg-inset)",
          border: "1px solid #30363d",
          borderRadius: 2,
          padding: "8px 12px",
          display: "flex",
          flexDirection: "column",
          gap: 4,
        }}
      >
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-amber)" }}>
            🔬 RESEARCH DISCIPLINE:
          </span>
          <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-primary)" }}>
            <strong>RESEARCH EVALUATION ≠ TRADING STRATEGY</strong> (Zero buy/sell execution or trade signal conversion)
          </span>
          <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-primary)" }}>
            <strong>STATISTICAL SIGNIFICANCE ≠ ECONOMIC MAGNITUDE</strong> (Tiny effects can be significant but practically irrelevant)
          </span>
        </div>
        <div style={{ fontSize: 8.5, color: "var(--text-muted)", fontFamily: "var(--mono)" }}>
          • Chronological partitioning strictly quarantines out-of-sample data (post 2025-09-30) from calibration parameters.
        </div>
      </div>

      {/* 4. TABS NAVIGATION */}
      <div style={{ display: "flex", gap: 6, borderBottom: "1px solid var(--border-default)", paddingBottom: 6 }}>
        {[
          { id: "ALL", label: "ALL EVALUATIONS" },
          { id: "ANOMALY_INTELLIGENCE", label: "ANOMALY SURVEILLANCE" },
          { id: "TRANSMISSION_RELATIONSHIP", label: "TRANSMISSION ELASTICITIES" },
          { id: "PHASE10_AUDIT", label: "PHASE 10 METHODOLOGICAL AUDIT" },
        ].map((tab) => (
          <button data-terminal-control="tab" type="button" aria-pressed={activeTab === tab.id}
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 5. EVALUATION TABLE VIEW */}
      {activeTab !== "PHASE10_AUDIT" && (
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
          <div className="panel-header" style={{ display: "flex", justifyContent: "space-between" }}>
            <span>EMPIRICAL RESEARCH EVALUATIONS</span>
            <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
              OUT-OF-SAMPLE BENCHMARK AUDIT
            </span>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table className="terminal-table" style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th>Target / Relationship</th>
                  <th>Subsystem</th>
                  <th style={{ textAlign: "right" }}>In-Sample (N)</th>
                  <th style={{ textAlign: "right" }}>Out-of-Sample (N)</th>
                  <th style={{ textAlign: "right" }}>Effect Size</th>
                  <th style={{ textAlign: "right" }}>Raw p-val</th>
                  <th style={{ textAlign: "right" }}>FDR Adj p-val</th>
                  <th>Robustness</th>
                  <th>Research Verdict</th>
                  <th style={{ textAlign: "center" }}>Inspect</th>
                </tr>
              </thead>
              <tbody>
                {filteredEvals.map((ev, idx) => {
                  const isSelected = selectedEval?.evaluation_id === ev.evaluation_id;
                  return (
                    <tr
                      key={idx}
                      onClick={() => setSelectedEval(ev)}
                      style={{
                        background: isSelected ? "rgba(56, 189, 248, 0.08)" : "transparent",
                        cursor: "pointer",
                      }}
                    >
                      <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>{ev.target_name}</td>
                      <td style={{ fontFamily: "var(--mono)", color: "var(--text-secondary)", fontSize: 8.5 }}>
                        {ev.target_type}
                      </td>
                      <td style={{ textAlign: "right", fontFamily: "var(--mono)" }}>{ev.sample_size_in_sample}</td>
                      <td style={{ textAlign: "right", fontFamily: "var(--mono)" }}>{ev.sample_size_out_of_sample}</td>
                      <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                        {ev.effect_size !== null ? ev.effect_size : "—"}
                      </td>
                      <td style={{ textAlign: "right", fontFamily: "var(--mono)" }}>
                        {ev.p_value !== null ? ev.p_value.toFixed(4) : "—"}
                      </td>
                      <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 700, color: ev.p_value_adjusted !== null && ev.p_value_adjusted < 0.05 ? "var(--accent-green)" : "var(--text-muted)" }}>
                        {ev.p_value_adjusted !== null ? ev.p_value_adjusted.toFixed(4) : "—"}
                      </td>
                      <td>
                        <span
                          style={{
                            fontSize: 8.5,
                            fontFamily: "var(--mono)",
                            fontWeight: 700,
                            padding: "2px 6px",
                            borderRadius: 2,
                            background:
                              ev.robustness_result === "ROBUST"
                                ? "rgba(16, 185, 129, 0.15)"
                                : ev.robustness_result === "FRAGILE"
                                ? "rgba(244, 63, 94, 0.15)"
                                : "rgba(245, 158, 11, 0.15)",
                            color:
                              ev.robustness_result === "ROBUST"
                                ? "var(--accent-green)"
                                : ev.robustness_result === "FRAGILE"
                                ? "var(--accent-red)"
                                : "var(--accent-amber)",
                          }}
                        >
                          {ev.robustness_result}
                        </span>
                      </td>
                      <td>
                        <span
                          style={{
                            fontSize: 8.5,
                            fontFamily: "var(--mono)",
                            fontWeight: 700,
                            color:
                              ev.research_verdict === "SUPPORTED"
                                ? "var(--accent-green)"
                                : ev.research_verdict === "FRAGILE" || ev.research_verdict === "CONTRADICTED"
                                ? "var(--accent-red)"
                                : "var(--accent-amber)",
                          }}
                        >
                          {ev.research_verdict}
                        </span>
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <button data-terminal-control="icon" type="button" aria-label="Inspect evaluation evidence"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedEval(ev);
                          }}
                        >
                          🔍
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. "WHY?" / INSPECTOR DRAWER FOR SELECTED EVALUATION */}
      {selectedEval && activeTab !== "PHASE10_AUDIT" && (
        <div
          style={{
            background: "var(--bg-inset)",
            border: "1px solid var(--border-default)",
            borderRadius: 2,
            padding: "10px 14px",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 11, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
              RESEARCH INSPECTOR: {selectedEval.target_name} ({selectedEval.research_verdict})
            </span>
            <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
              EVIDENCE: {selectedEval.evidence_state} · TEST: {selectedEval.statistical_test}
            </span>
          </div>

          <div style={{ fontSize: 9.5, color: "var(--text-secondary)" }}>
            <strong>Hypothesis:</strong> {selectedEval.hypothesis}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10, fontSize: 9.5 }}>
            {/* IN-SAMPLE VS OUT-OF-SAMPLE */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", padding: 6, borderRadius: 2 }}>
              <div style={{ color: "var(--text-muted)", fontFamily: "var(--mono)", fontWeight: 700 }}>
                1. Sample Separation
              </div>
              <div style={{ marginTop: 2, color: "var(--text-primary)" }}>
                In-Sample (to {selectedEval.train_period?.end}): <strong>{selectedEval.sample_size_in_sample} sessions</strong>
              </div>
              <div style={{ color: "var(--text-primary)" }}>
                Out-of-Sample (from {selectedEval.test_period?.start}): <strong>{selectedEval.sample_size_out_of_sample} sessions</strong>
              </div>
              <div style={{ color: "var(--accent-teal)", fontSize: 8.5, marginTop: 2 }}>
                OOS Beta/Hit: {selectedEval.out_of_sample_metrics?.beta_coefficient || selectedEval.out_of_sample_metrics?.hit_rate_pct || "N/A"}
              </div>
            </div>

            {/* RISK & DOWNSIDE PROFILE */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", padding: 6, borderRadius: 2 }}>
              <div style={{ color: "var(--text-muted)", fontFamily: "var(--mono)", fontWeight: 700 }}>
                2. Risk & Failure Profile
              </div>
              <div style={{ marginTop: 2, color: "var(--text-primary)" }}>
                Realized Vol: <strong>{selectedEval.risk_results?.realized_volatility_pct || "—"}%</strong> · Downside Dev: <strong>{selectedEval.risk_results?.downside_deviation_pct || "—"}%</strong>
              </div>
              <div style={{ color: "var(--accent-red)" }}>
                Max Drawdown: <strong>{selectedEval.risk_results?.maximum_drawdown_pct || "—"}%</strong> · Worst Loss: <strong>{selectedEval.risk_results?.worst_tail_loss_pct || "—"}%</strong>
              </div>
            </div>

            {/* REGIME ROBUSTNESS */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", padding: 6, borderRadius: 2 }}>
              <div style={{ color: "var(--text-muted)", fontFamily: "var(--mono)", fontWeight: 700 }}>
                3. Volatility Regimes
              </div>
              <div style={{ marginTop: 2, color: "var(--text-secondary)" }}>
                {selectedEval.regime_results?.low_vol_regime || `Low Vol Beta: ${selectedEval.regime_results?.beta_low_volatility || "N/A"}`}
              </div>
              <div style={{ color: "var(--text-secondary)", marginTop: 2 }}>
                {selectedEval.regime_results?.high_vol_regime || `High Vol Beta: ${selectedEval.regime_results?.beta_high_volatility || "N/A"}`}
              </div>
            </div>
          </div>

          {/* METHODOLOGICAL SEPARATION: MEASURED FINDING VS HYPOTHESIZED MECHANISM */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 4 }}>
            <div style={{ background: "var(--bg-card)", border: "1px solid rgba(14, 165, 233, 0.3)", padding: "8px 10px", borderRadius: 2 }}>
              <div style={{ fontSize: 9, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)", marginBottom: 3 }}>
                Empirical observation
              </div>
              <div style={{ fontSize: 9, color: "var(--text-primary)", lineHeight: 1.4 }}>
                {selectedEval.measured_empirical_finding || "No empirical finding measured."}
              </div>
            </div>
            <div style={{ background: "var(--bg-card)", border: "1px solid rgba(245, 158, 11, 0.3)", padding: "8px 10px", borderRadius: 2 }}>
              <div style={{ fontSize: 9, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-amber)", marginBottom: 3 }}>
                [HYPOTHESIZED] ECONOMIC MECHANISM:
              </div>
              <div style={{ fontSize: 9, color: "var(--text-secondary)", lineHeight: 1.4 }}>
                {selectedEval.hypothesized_economic_mechanism || "No mechanism assessed."}
              </div>
            </div>
          </div>

          {/* ECONOMIC SIGNIFICANCE & STATISTICAL ASSUMPTIONS */}
          {selectedEval.economic_significance_assessment && (
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", padding: "6px 10px", borderRadius: 2 }}>
              <div style={{ fontSize: 9, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-green)", marginBottom: 2 }}>
                ECONOMIC SIGNIFICANCE VS STATISTICAL SIGNIFICANCE:
              </div>
              <div style={{ fontSize: 8.5, color: "var(--text-secondary)" }}>
                {selectedEval.economic_significance_assessment}
              </div>
            </div>
          )}

          {/* EXTERNAL FACTUAL VERIFICATION DRAWER */}
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", padding: "6px 10px", borderRadius: 2, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700 }}>
                EXTERNAL FACTUAL VERIFICATION:
              </span>
              <span style={{
                fontSize: 8.5,
                fontFamily: "var(--mono)",
                fontWeight: 700,
                padding: "2px 6px",
                borderRadius: 2,
                background: selectedEval.factual_verification_status === "VERIFIED" ? "rgba(16, 185, 129, 0.15)" : "rgba(245, 158, 11, 0.15)",
                color: selectedEval.factual_verification_status === "VERIFIED" ? "var(--accent-green)" : "var(--accent-amber)",
                border: selectedEval.factual_verification_status === "VERIFIED" ? "1px solid var(--accent-green)" : "1px solid var(--accent-amber)"
              }}>
                {selectedEval.factual_verification_status || "NOT_MEASURED"}
              </span>
            </div>
            <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
              {selectedEval.factual_verification_details?.verification_tier || "Not assessed"}
            </div>
          </div>

          {/* LIMITATIONS */}
          <div style={{ borderTop: "1px solid var(--border-default)", paddingTop: 4 }}>
            <div style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-amber)", fontWeight: 700 }}>
              RESEARCH LIMITATIONS & CAVEATS:
            </div>
            {selectedEval.limitations?.map((lim, lIdx) => (
              <div key={lIdx} style={{ fontSize: 8.5, color: "var(--text-muted)", fontFamily: "var(--mono)", marginTop: 2 }}>
                • {lim}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. PHASE 10 METHODOLOGICAL DEBT AUDIT VIEW */}
      {activeTab === "PHASE10_AUDIT" && auditData && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 2,
              padding: "10px 14px",
            }}
          >
            <div style={{ fontSize: 12, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)", marginBottom: 4 }}>
              PHASE 10 METHODOLOGICAL AUDIT: VERIFIED RESOLUTIONS
            </div>
            <div style={{ fontSize: 9.5, color: "var(--text-secondary)" }}>
              Rigorous evaluation of the four methodological carry-forward items from Phase 10 event studies.
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 10 }}>
            {/* ITEM 1 */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "10px 12px" }}>
              <div style={{ fontSize: 10, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                ITEM 1 — Expected Return Model Specification
              </div>
              <div style={{ fontSize: 9, color: "var(--text-secondary)", marginTop: 4 }}>
                Zero-alpha Market Model vs Constant Mean Baseline:
              </div>
              <div style={{ background: "var(--bg-inset)", padding: 6, borderRadius: 2, fontFamily: "var(--mono)", fontSize: 9, marginTop: 4 }}>
                <div>Zero-Alpha E[R]: {auditData.item1_expected_return_model?.specification_comparison?.zero_alpha_market_model_ER}%</div>
                <div>Full OLS with Alpha E[R]: {auditData.item1_expected_return_model?.specification_comparison?.full_ols_market_model_with_alpha_ER}%</div>
                <div>Constant Mean E[R]: {auditData.item1_expected_return_model?.specification_comparison?.constant_mean_baseline_ER}%</div>
              </div>
              <div style={{ fontSize: 8.5, color: "var(--accent-green)", fontFamily: "var(--mono)", marginTop: 6 }}>
                ✓ {auditData.item1_expected_return_model?.methodological_verdict}
              </div>
            </div>

            {/* ITEM 2 */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "10px 12px" }}>
              <div style={{ fontSize: 10, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                ITEM 2 — CAR vs Window Abnormal Return
              </div>
              <div style={{ fontSize: 9, color: "var(--text-secondary)", marginTop: 4 }}>
                Compounding Curvature Drift Audit:
              </div>
              <div style={{ background: "var(--bg-inset)", padding: 6, borderRadius: 2, fontFamily: "var(--mono)", fontSize: 9, marginTop: 4 }}>
                <div>Window AR (3D): {auditData.item2_car_vs_window_ar?.window_abnormal_return}%</div>
                <div>True Summed CAR: {auditData.item2_car_vs_window_ar?.true_summed_car}%</div>
                <div>Drift Discrepancy: {auditData.item2_car_vs_window_ar?.compounding_drift_delta} pp</div>
              </div>
              <div style={{ fontSize: 8.5, color: "var(--accent-green)", fontFamily: "var(--mono)", marginTop: 6 }}>
                ✓ {auditData.item2_car_vs_window_ar?.methodological_verdict}
              </div>
            </div>

            {/* ITEM 3 */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "10px 12px" }}>
              <div style={{ fontSize: 10, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-amber)" }}>
                ITEM 3 — Horizon-Matched Empirical Distributions
              </div>
              <div style={{ fontSize: 9, color: "var(--text-secondary)", marginTop: 4 }}>
                Percentile Distortion Safeguard (1D vs 3D):
              </div>
              <div style={{ background: "var(--bg-inset)", padding: 6, borderRadius: 2, fontFamily: "var(--mono)", fontSize: 9, marginTop: 4 }}>
                <div>Tested Reaction: {auditData.item3_horizon_matched_distributions?.tested_reaction_magnitude}%</div>
                <div>Rank on 1D Distribution: {auditData.item3_horizon_matched_distributions?.percentile_against_1d_distribution}th pctl</div>
                <div>Rank on Matched 3D Distribution: {auditData.item3_horizon_matched_distributions?.percentile_against_horizon_matched_3d_distribution}th pctl</div>
              </div>
              <div style={{ fontSize: 8.5, color: "var(--accent-amber)", fontFamily: "var(--mono)", marginTop: 6 }}>
                [METHODOLOGY CAVEAT] {auditData.item3_horizon_matched_distributions?.methodological_verdict}
              </div>
            </div>

            {/* ITEM 4 */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "10px 12px" }}>
              <div style={{ fontSize: 10, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                ITEM 4 — Z-Score Operational Bands vs Fat Tails
              </div>
              <div style={{ fontSize: 9, color: "var(--text-secondary)", marginTop: 4 }}>
                Excess Kurtosis Tail Coverage Audit:
              </div>
              <div style={{ background: "var(--bg-inset)", padding: 6, borderRadius: 2, fontFamily: "var(--mono)", fontSize: 9, marginTop: 4 }}>
                <div>Excess Kurtosis: {auditData.item4_z_score_threshold_realism?.excess_kurtosis}</div>
                <div>Gaussian 2σ: 95.4% → Empirical Actual: {auditData.item4_z_score_threshold_realism?.empirical_actual_coverage?.["2_sigma"]}</div>
                <div>Gaussian 3σ: 99.7% → Empirical Actual: {auditData.item4_z_score_threshold_realism?.empirical_actual_coverage?.["3_sigma"]}</div>
              </div>
              <div style={{ fontSize: 8.5, color: "var(--accent-green)", fontFamily: "var(--mono)", marginTop: 6 }}>
                ✓ {auditData.item4_z_score_threshold_realism?.methodological_verdict}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
