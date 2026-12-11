import React, { useState, useEffect } from "react";
import { fetchApi } from "../../services/api";

const HORIZON_TABS = ["ALL", "T+1D", "T+3D", "T+5D"];

export default function MarketReactionDesk() {
  const [eventsList, setEventsList] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [studyData, setStudyData] = useState(null);
  const [historyData, setHistoryData] = useState(null);
  const [diagnostics, setDiagnostics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeHorizon, setActiveHorizon] = useState("ALL");
  const [inspectorRecord, setInspectorRecord] = useState(null);
  const [viewMode, setViewMode] = useState("single_study"); // 'single_study' or 'event_study_history'

  // Initial load: events list, diagnostics, history
  useEffect(() => {
    async function initDesk() {
      try {
        setLoading(true);
        const [evtsRes, diagRes, histRes] = await Promise.all([
          fetchApi("/events?limit=30"),
          fetchApi("/reaction/diagnostics"),
          fetchApi("/reaction/history"),
        ]);

        if (evtsRes?.events && evtsRes.events.length > 0) {
          setEventsList(evtsRes.events);
          setSelectedEventId(evtsRes.events[0].event_id);
        }
        if (diagRes) setDiagnostics(diagRes);
        if (histRes) setHistoryData(histRes);
      } catch (err) {
        console.error("MarketReactionDesk init error:", err);
      } finally {
        setLoading(false);
      }
    }
    initDesk();
  }, []);

  // Fetch reaction study when selectedEventId changes
  useEffect(() => {
    if (!selectedEventId) return;
    async function loadStudy() {
      try {
        setLoading(true);
        const study = await fetchApi(`/reaction/events/${selectedEventId}`);
        setStudyData(study);
        if (study?.reactions?.length > 0) {
          setInspectorRecord(study.reactions[0]);
        }
      } catch (err) {
        console.error("Failed to load event reaction study:", err);
      } finally {
        setLoading(false);
      }
    }
    loadStudy();
  }, [selectedEventId]);

  const filteredReactions = studyData?.reactions?.filter((r) => {
    if (activeHorizon === "ALL") return true;
    return r.reaction_window === activeHorizon;
  }) || [];

  const timeAlign = studyData?.time_alignment || {};
  const seq = studyData?.session_sequence || {};

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {/* 1. TOP TELEMETRY & VIEW SWITCHER BAR */}
      <div
        style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border-default)",
          borderRadius: 2,
          padding: "8px 12px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.04em" }}>
              EVENT → MARKET REACTION ENGINE (PHASE 10)
            </div>
            <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontFamily: "var(--sans)", marginTop: 2 }}>
              Point-in-time event study · Leakage-safe baselines · Non-causal abnormal returns · Confounder surveillance
            </div>
          </div>

          <div style={{ display: "flex", gap: 4, marginLeft: 16 }}>
            <button
              onClick={() => setViewMode("single_study")}
              style={{
                background: viewMode === "single_study" ? "var(--accent-teal)" : "var(--bg-panel-alt)",
                color: viewMode === "single_study" ? "var(--bg-base)" : "var(--text-secondary)",
                border: "1px solid var(--border-default)",
                borderRadius: 2,
                padding: "4px 10px",
                fontSize: 9.5,
                fontFamily: "var(--mono)",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              CANONICAL EVENT STUDY
            </button>
            <button
              onClick={() => setViewMode("event_study_history")}
              style={{
                background: viewMode === "event_study_history" ? "var(--accent-teal)" : "var(--bg-panel-alt)",
                color: viewMode === "event_study_history" ? "var(--bg-base)" : "var(--text-secondary)",
                border: "1px solid var(--border-default)",
                borderRadius: 2,
                padding: "4px 10px",
                fontSize: 9.5,
                fontFamily: "var(--mono)",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              CROSS-EVENT REPEATED ANALYSIS
            </button>
          </div>
        </div>

        {diagnostics && (
          <div style={{ display: "flex", gap: 10, fontFamily: "var(--mono)", fontSize: 9, color: "var(--text-secondary)" }}>
            <span>METHODOLOGY: <strong style={{ color: "var(--accent-teal)" }}>v{diagnostics.methodology_version}</strong></span>
            <span>UNIVERSE: <strong style={{ color: "var(--text-primary)" }}>{diagnostics.monitored_universe_size} ASSETS</strong></span>
            <span>LOOK-AHEAD: <strong style={{ color: "var(--accent-green)" }}>CUTOFF ENFORCED</strong></span>
            <span>INTRADAY: <strong style={{ color: "var(--text-muted)" }}>DAILY_EOD_TRUTHFUL</strong></span>
          </div>
        )}
      </div>

      {viewMode === "single_study" && (
        <>
          {/* 2. EVENT SELECTOR & HEADER DETAILS */}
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
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 280 }}>
                <span style={{ fontSize: 10, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700 }}>
                  CANONICAL EVENT:
                </span>
                <select
                  value={selectedEventId}
                  onChange={(e) => setSelectedEventId(e.target.value)}
                  style={{
                    background: "var(--bg-panel-alt)",
                    color: "var(--text-primary)",
                    border: "1px solid var(--border-default)",
                    borderRadius: 2,
                    padding: "4px 8px",
                    fontFamily: "var(--mono)",
                    fontSize: 10,
                    maxWidth: 480,
                    outline: "none",
                  }}
                >
                  {eventsList.map((evt) => (
                    <option key={evt.event_id} value={evt.event_id}>
                      [{evt.event_id}] {evt.title?.slice(0, 55)} ({evt.event_type})
                    </option>
                  ))}
                </select>
              </div>

              {/* Event Timing & Market State Badges */}
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <span
                  style={{
                    fontSize: 9,
                    fontFamily: "var(--mono)",
                    padding: "3px 8px",
                    borderRadius: 2,
                    fontWeight: 700,
                    background:
                      timeAlign.market_state === "OPEN"
                        ? "rgba(16, 185, 129, 0.15)"
                        : timeAlign.market_state === "AFTER_HOURS"
                        ? "rgba(245, 158, 11, 0.15)"
                        : "rgba(100, 116, 139, 0.15)",
                    color:
                      timeAlign.market_state === "OPEN"
                        ? "var(--accent-green)"
                        : timeAlign.market_state === "AFTER_HOURS"
                        ? "var(--accent-amber)"
                        : "var(--text-secondary)",
                    border: "1px solid var(--border-default)",
                  }}
                >
                  NSE STATE: {timeAlign.market_state || "UNKNOWN"}
                </span>

                <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-secondary)", background: "var(--bg-panel-alt)", padding: "3px 8px", borderRadius: 2, border: "1px solid var(--border-default)" }}>
                  CUTOFF T-1: <strong style={{ color: "var(--text-primary)" }}>{seq.point_in_time_cutoff || "N/A"}</strong>
                </span>

                <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-secondary)", background: "var(--bg-panel-alt)", padding: "3px 8px", borderRadius: 2, border: "1px solid var(--border-default)" }}>
                  REACTION T0: <strong style={{ color: "var(--accent-teal)" }}>{seq.t0_session || "N/A"}</strong>
                </span>
              </div>
            </div>

            {/* Explanation Note */}
            <div style={{ fontSize: 9.5, color: "var(--text-secondary)", fontFamily: "var(--sans)" }}>
              {timeAlign.explanation}
            </div>
          </div>

          {/* 3. SYNTHESIS KPI METRIC TILES */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: 8,
            }}
          >
            {/* OVERALL ABNORMALITY */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "8px 12px" }}>
              <div style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)", textTransform: "uppercase" }}>
                Observed Abnormality
              </div>
              <div
                style={{
                  fontSize: 15,
                  fontFamily: "var(--mono)",
                  fontWeight: 700,
                  marginTop: 2,
                  color:
                    studyData?.overall_abnormality === "EXTREME"
                      ? "var(--accent-red)"
                      : studyData?.overall_abnormality === "UNUSUAL"
                      ? "var(--accent-amber)"
                      : studyData?.overall_abnormality === "ELEVATED"
                      ? "#38bdf8"
                      : "var(--accent-green)",
                }}
              >
                {studyData?.overall_abnormality || "NORMAL"}
              </div>
              <div style={{ fontSize: 8.5, color: "var(--text-muted)", marginTop: 2 }}>
                Measured against 60-day empirical sigma
              </div>
            </div>

            {/* TRANSMISSION ALIGNMENT */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "8px 12px" }}>
              <div style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)", textTransform: "uppercase" }}>
                Transmission Consistency
              </div>
              <div
                style={{
                  fontSize: 15,
                  fontFamily: "var(--mono)",
                  fontWeight: 700,
                  marginTop: 2,
                  color:
                    studyData?.overall_alignment === "ALIGNED"
                      ? "var(--accent-green)"
                      : studyData?.overall_alignment === "DIVERGENT"
                      ? "var(--accent-red)"
                      : "var(--accent-amber)",
                }}
              >
                {studyData?.overall_alignment || "INSUFFICIENT_DATA"}
              </div>
              <div style={{ fontSize: 8.5, color: "var(--text-muted)", marginTop: 2 }}>
                Phase 9 expected vs observed direction
              </div>
            </div>

            {/* CONFOUNDERS DETECTED */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "8px 12px" }}>
              <div style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)", textTransform: "uppercase" }}>
                Concurrent Confounders
              </div>
              <div
                style={{
                  fontSize: 15,
                  fontFamily: "var(--mono)",
                  fontWeight: 700,
                  marginTop: 2,
                  color: (studyData?.confounding_event_count || 0) > 0 ? "var(--accent-amber)" : "var(--accent-teal)",
                }}
              >
                {studyData?.confounding_event_count || 0} EVENTS IN ±24H
              </div>
              <div style={{ fontSize: 8.5, color: "var(--text-muted)", marginTop: 2 }}>
                {(studyData?.confounding_event_count || 0) > 0 ? "Attribution cannot be isolated" : "No overlapping macro shocks"}
              </div>
            </div>

            {/* BROAD MARKET NIFTY 1D */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "8px 12px" }}>
              <div style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)", textTransform: "uppercase" }}>
                Nifty 50 Benchmark Reaction
              </div>
              <div
                style={{
                  fontSize: 15,
                  fontFamily: "var(--mono)",
                  fontWeight: 700,
                  marginTop: 2,
                  color:
                    (studyData?.cross_market_context?.["NIFTY 50"]?.return_1d || 0) >= 0
                      ? "var(--accent-green)"
                      : "var(--accent-red)",
                }}
              >
                {studyData?.cross_market_context?.["NIFTY 50"]?.return_1d !== undefined
                  ? `${studyData.cross_market_context["NIFTY 50"].return_1d > 0 ? "+" : ""}${studyData.cross_market_context["NIFTY 50"].return_1d.toFixed(2)}%`
                  : "N/A"}
              </div>
              <div style={{ fontSize: 8.5, color: "var(--text-muted)", marginTop: 2 }}>
                Brent: {studyData?.cross_market_context?.["BRENT"]?.return_1d !== undefined ? `${studyData.cross_market_context["BRENT"].return_1d > 0 ? "+" : ""}${studyData.cross_market_context["BRENT"].return_1d.toFixed(2)}%` : "N/A"} · USD/INR: {studyData?.cross_market_context?.["USDINR"]?.return_1d !== undefined ? `${studyData.cross_market_context["USDINR"].return_1d > 0 ? "+" : ""}${studyData.cross_market_context["USDINR"].return_1d.toFixed(2)}%` : "N/A"}
              </div>
            </div>
          </div>

          {/* 4. NON-CAUSALITY & EPISTEMIC DISCIPLINE BANNER */}
          <div
            style={{
              background: "var(--bg-panel-alt)",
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
                [EPISTEMIC PRINCIPLE]:
              </span>
              <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-primary)" }}>
                <strong>EXPECTED ≠ OBSERVED</strong> (Transmission channel does not guarantee market consensus)
              </span>
              <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-primary)" }}>
                <strong>OBSERVED ≠ CAUSALITY</strong> (Correlation around event window is not isolated proof)
              </span>
            </div>

            {studyData?.caveats?.map((c, cIdx) => (
              <div key={cIdx} style={{ fontSize: 8.5, color: "var(--text-muted)", fontFamily: "var(--mono)" }}>
                • {c}
              </div>
            ))}
          </div>

          {/* 5. MULTI-WINDOW REACTION TABLE WITH HORIZON TABS */}
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
            <div
              className="panel-header"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid var(--border-default)",
              }}
            >
              <span>MEASURED MARKET REACTION & ABNORMAL RETURNS</span>

              <div style={{ display: "flex", gap: 4 }}>
                {HORIZON_TABS.map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveHorizon(tab)}
                    style={{
                      background: activeHorizon === tab ? "var(--accent-teal)" : "var(--bg-panel-alt)",
                      color: activeHorizon === tab ? "var(--bg-base)" : "var(--text-secondary)",
                      border: "1px solid var(--border-default)",
                      borderRadius: 2,
                      padding: "2px 8px",
                      fontSize: 8.5,
                      fontFamily: "var(--mono)",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table className="terminal-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th>Asset / Benchmark</th>
                    <th>Horizon</th>
                    <th style={{ textAlign: "right" }}>Pre Price (₹)</th>
                    <th style={{ textAlign: "right" }}>Post Price (₹)</th>
                    <th style={{ textAlign: "right" }}>Observed R</th>
                    <th style={{ textAlign: "right" }}>Baseline E[R]</th>
                    <th style={{ textAlign: "right" }}>Abnormal (AR)</th>
                    <th style={{ textAlign: "right" }}>Z-Score (σ)</th>
                    <th style={{ textAlign: "right" }}>Hist Percentile</th>
                    <th>Abnormality</th>
                    <th>Alignment</th>
                    <th style={{ textAlign: "center" }}>Inspect</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReactions.map((rec, rIdx) => {
                    const isSelected = inspectorRecord?.asset_id === rec.asset_id && inspectorRecord?.reaction_window === rec.reaction_window;
                    return (
                      <tr
                        key={rIdx}
                        onClick={() => setInspectorRecord(rec)}
                        style={{
                          background: isSelected ? "rgba(56, 189, 248, 0.08)" : rec.abnormality_state === "EXTREME" ? "rgba(244, 63, 94, 0.04)" : "transparent",
                          cursor: "pointer",
                        }}
                      >
                        <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>
                          {rec.asset_id} <span style={{ fontSize: 8, color: "var(--text-muted)", fontWeight: 400 }}>({rec.asset_type})</span>
                        </td>
                        <td style={{ fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>
                          {rec.reaction_window}
                        </td>
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>
                          {rec.pre_event_price ? rec.pre_event_price.toFixed(2) : "—"}
                        </td>
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>
                          {rec.post_event_price ? rec.post_event_price.toFixed(2) : "—"}
                        </td>
                        <td
                          style={{
                            textAlign: "right",
                            fontFamily: "var(--mono)",
                            fontWeight: 700,
                            color:
                              rec.observed_return === null
                                ? "var(--text-muted)"
                                : rec.observed_return >= 0
                                ? "var(--accent-green)"
                                : "var(--accent-red)",
                          }}
                        >
                          {rec.observed_return !== null ? `${rec.observed_return > 0 ? "+" : ""}${rec.observed_return.toFixed(2)}%` : "N/A"}
                        </td>
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                          {rec.expected_return !== null ? `${rec.expected_return > 0 ? "+" : ""}${rec.expected_return.toFixed(2)}%` : "N/A"}
                        </td>
                        <td
                          style={{
                            textAlign: "right",
                            fontFamily: "var(--mono)",
                            fontWeight: 700,
                            color:
                              rec.abnormal_return === null
                                ? "var(--text-muted)"
                                : rec.abnormal_return >= 0
                                ? "var(--accent-green)"
                                : "var(--accent-red)",
                          }}
                        >
                          {rec.abnormal_return !== null ? `${rec.abnormal_return > 0 ? "+" : ""}${rec.abnormal_return.toFixed(2)}%` : "N/A"}
                        </td>
                        <td
                          style={{
                            textAlign: "right",
                            fontFamily: "var(--mono)",
                            fontWeight: 700,
                            color:
                              rec.z_score === undefined
                                ? "var(--text-muted)"
                                : Math.abs(rec.z_score) >= 2.0
                                ? "var(--accent-red)"
                                : "var(--text-primary)",
                          }}
                        >
                          {rec.z_score !== undefined ? `${rec.z_score > 0 ? "+" : ""}${rec.z_score.toFixed(1)}σ` : "—"}
                        </td>
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>
                          {rec.percentile !== null && rec.percentile !== undefined ? `${rec.percentile.toFixed(0)}th` : "—"}
                        </td>
                        <td>
                          <span
                            style={{
                              fontSize: 8,
                              fontFamily: "var(--mono)",
                              fontWeight: 700,
                              padding: "2px 5px",
                              borderRadius: 2,
                              background:
                                rec.abnormality_state === "EXTREME"
                                  ? "rgba(244, 63, 94, 0.2)"
                                  : rec.abnormality_state === "UNUSUAL"
                                  ? "rgba(245, 158, 11, 0.2)"
                                  : "transparent",
                              color:
                                rec.abnormality_state === "EXTREME"
                                  ? "var(--accent-red)"
                                  : rec.abnormality_state === "UNUSUAL"
                                  ? "var(--accent-amber)"
                                  : "var(--text-muted)",
                            }}
                          >
                            {rec.abnormality_state}
                          </span>
                        </td>
                        <td>
                          <span
                            style={{
                              fontSize: 8,
                              fontFamily: "var(--mono)",
                              fontWeight: 700,
                              color:
                                rec.alignment_state === "ALIGNED"
                                  ? "var(--accent-green)"
                                  : rec.alignment_state === "DIVERGENT"
                                  ? "var(--accent-red)"
                                  : "var(--text-muted)",
                            }}
                          >
                            {rec.alignment_state}
                          </span>
                        </td>
                        <td style={{ textAlign: "center" }}>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectorRecord(rec);
                            }}
                            style={{
                              background: "none",
                              border: "none",
                              color: "var(--accent-teal)",
                              cursor: "pointer",
                              fontSize: 10,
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

          {/* 6. "WHY?" / METHODOLOGY & PROVENANCE INSPECTOR DRAWER */}
          {inspectorRecord && (
            <div
              style={{
                background: "var(--bg-inset)",
                border: "1px solid var(--border-default)",
                borderRadius: 2,
                padding: "10px 14px",
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 11, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                  INSPECTOR: WHY DID {inspectorRecord.asset_id} RECEIVE THIS RATING? ({inspectorRecord.reaction_window})
                </span>
                <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                  EVIDENCE: {inspectorRecord.evidence_state} · DATA FREQUENCY: {inspectorRecord.data_frequency}
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10, fontSize: 9.5 }}>
                <div>
                  <div style={{ color: "var(--text-muted)", fontFamily: "var(--mono)" }}>1. Mathematical Formula</div>
                  <div style={{ color: "var(--text-primary)", fontFamily: "var(--mono)", marginTop: 2 }}>
                    AR = R_observed ({inspectorRecord.observed_return !== null ? `${inspectorRecord.observed_return}%` : "N/A"}) − E[R] ({inspectorRecord.expected_return !== null ? `${inspectorRecord.expected_return}%` : "N/A"}) = <strong>{inspectorRecord.abnormal_return !== null ? `${inspectorRecord.abnormal_return}%` : "N/A"}</strong>
                  </div>
                </div>

                <div>
                  <div style={{ color: "var(--text-muted)", fontFamily: "var(--mono)" }}>2. Baseline Construction</div>
                  <div style={{ color: "var(--text-primary)", fontFamily: "var(--mono)", marginTop: 2 }}>
                    Model: <strong>{inspectorRecord.statistical_method}</strong> · Lookback: 60 sessions prior to <strong>{seq.point_in_time_cutoff}</strong> (N={inspectorRecord.sample_size})
                  </div>
                </div>

                <div>
                  <div style={{ color: "var(--text-muted)", fontFamily: "var(--mono)" }}>3. Horizon Volatility & Z-Score</div>
                  <div style={{ color: "var(--text-primary)", fontFamily: "var(--mono)", marginTop: 2 }}>
                    Horizon σ = <strong>{inspectorRecord.volatility_context ? inspectorRecord.volatility_context.toFixed(2) : "—"}%</strong> → Distance = <strong>{inspectorRecord.z_score !== undefined ? `${inspectorRecord.z_score}σ` : "—"}</strong>
                  </div>
                </div>

                <div>
                  <div style={{ color: "var(--text-muted)", fontFamily: "var(--mono)" }}>4. Transmission Alignment Note</div>
                  <div style={{ color: "var(--text-primary)", fontFamily: "var(--sans)", marginTop: 2 }}>
                    {inspectorRecord.alignment_note || "No alignment commentary."}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* 7. CROSS-EVENT REPEATED ANALYSIS VIEW (DIRECTIVE 13) */}
      {viewMode === "event_study_history" && historyData && (
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
          <div className="panel-header" style={{ display: "flex", justifyContent: "space-between" }}>
            <span>CROSS-SECTIONAL EVENT STUDY DISTRIBUTIONS BY TAXONOMY</span>
            <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
              MINIMUM N=3 REQUIRED FOR STATISTICAL GENERALIZATION
            </span>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table className="terminal-table" style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th>Event Taxonomy</th>
                  <th style={{ textAlign: "right" }}>Sample Count (N)</th>
                  <th>Sample Status</th>
                  <th style={{ textAlign: "right" }}>Mean Nifty 1D Reaction</th>
                  <th style={{ textAlign: "right" }}>Median Reaction</th>
                  <th style={{ textAlign: "right" }}>Dispersion (σ)</th>
                  <th style={{ textAlign: "right" }}>Positive / Negative Freq</th>
                  <th>Methodological Notice</th>
                </tr>
              </thead>
              <tbody>
                {historyData.families?.map((fam, fIdx) => (
                  <tr key={fIdx}>
                    <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>{fam.event_taxonomy}</td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 700 }}>{fam.event_count}</td>
                    <td>
                      <span
                        style={{
                          fontSize: 8.5,
                          fontFamily: "var(--mono)",
                          fontWeight: 700,
                          padding: "2px 6px",
                          borderRadius: 2,
                          background: fam.sample_status === "SUFFICIENT" ? "rgba(16, 185, 129, 0.15)" : "rgba(245, 158, 11, 0.15)",
                          color: fam.sample_status === "SUFFICIENT" ? "var(--accent-green)" : "var(--accent-amber)",
                        }}
                      >
                        {fam.sample_status}
                      </span>
                    </td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 700, color: fam.mean_reaction_nifty_1d !== null ? (fam.mean_reaction_nifty_1d >= 0 ? "var(--accent-green)" : "var(--accent-red)") : "var(--text-muted)" }}>
                      {fam.mean_reaction_nifty_1d !== null ? `${fam.mean_reaction_nifty_1d > 0 ? "+" : ""}${fam.mean_reaction_nifty_1d.toFixed(2)}%` : "—"}
                    </td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>
                      {fam.median_reaction_nifty_1d !== null ? `${fam.median_reaction_nifty_1d > 0 ? "+" : ""}${fam.median_reaction_nifty_1d.toFixed(2)}%` : "—"}
                    </td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                      {fam.dispersion_sigma !== null ? `±${fam.dispersion_sigma.toFixed(2)}%` : "—"}
                    </td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>
                      {fam.positive_frequency_pct !== null ? `${fam.positive_frequency_pct}% / ${fam.negative_frequency_pct}%` : "—"}
                    </td>
                    <td style={{ fontSize: 9, color: "var(--text-muted)" }}>
                      {fam.note || "Point-in-time cross-sectional event study"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
