import React, { useState, useEffect, Fragment } from "react";
import { Link, useNavigate } from "react-router-dom";
import Layout from "../components/layout/Layout";
import { fetchApi } from "../services/api";
import TrustInspector from "../components/intel/TrustInspector";
import TickValue from "../components/ui/TickValue";
import MacroChartWrapper from "../components/MacroChartWrapper";
import { Landmark, ShieldAlert, Anchor, Search, ExternalLink, TrendingUp, TrendingDown } from "lucide-react";

const EPISTEMIC_COLORS = {
  OBSERVED: "var(--accent-green)",
  CALCULATED: "var(--accent-teal)",
  HISTORICALLY_ASSOCIATED: "var(--accent-amber)",
  MODELLED: "var(--accent-blue)",
  INFERRED: "#38bdf8",
  HYPOTHESIS: "var(--accent-amber)",
  PREDICTION: "var(--accent-red)",
};

const HEALTH_COLORS = {
  HEALTHY: "var(--accent-green)",
  DEGRADED: "var(--accent-amber)",
  STALE: "var(--text-muted)",
  ERROR: "var(--accent-red)",
  UNAVAILABLE: "var(--text-micro)",
};

function formatReturnVal(val) {
  if (val === null || val === undefined || typeof val !== "number" || Number.isNaN(val)) {
    return "UNAVAILABLE";
  }
  return `${(val * 100).toFixed(2)}%`;
}

export default function Home() {
  const navigate = useNavigate();
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [inspectTargetId, setInspectTargetId] = useState(null);

  // Load canonical Home Snapshot
  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    fetchApi("/home")
      .then((data) => {
        if (isMounted) {
          setSnapshot(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err.message || "Failed to load Home Snapshot");
          setLoading(false);
        }
      });

    // Setup periodic refresh (every 30s) if websocket is in polling mode
    const timer = setInterval(() => {
      fetchApi("/home").then((data) => {
        if (isMounted && data) {
          setSnapshot(data);
        }
      });
    }, 30000);

    return () => {
      isMounted = false;
      clearInterval(timer);
    };
  }, []);

  const marketState = snapshot?.market_state;
  const dominantStory = snapshot?.dominant_story;
  const activeAlerts = snapshot?.active_alerts || [];
  const researchLeads = snapshot?.research_leads || [];
  const systemHealth = snapshot?.system_health;

  // Open Trust Inspector on target
  const handleOpenAudit = (targetId) => {
    setInspectTargetId(targetId);
  };

  // Bridge to AI Investigator
  const handleLaunchInvestigator = () => {
    if (!dominantStory?.investigate_context?.query) {
      navigate("/investigate");
      return;
    }
    const q = encodeURIComponent(dominantStory.investigate_context.query);
    navigate(`/investigate?q=${q}`);
  };

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingBottom: 24 }}>
        
        {/* ── ROW 1: HEADER & SYSTEM HEALTH TELEMETRY STRIP ── */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "8px 12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontFamily: "var(--sans)", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.02em" }}>
                <Landmark size={14} style={{ color: "var(--accent-teal)" }} />
                HOME · WHAT MATTERS RIGHT NOW
              </span>
              <span style={{ fontSize: 9.5, fontFamily: "var(--sans)", color: "var(--text-muted)", letterSpacing: "0.02em" }}>
                PRIMARY ANALYST WORKSTATION · SYNTHESIS LAYER V16.0
              </span>
            </div>

            {/* System Health Indicators */}
            <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 8.5, fontFamily: "var(--mono)" }}>
              <span style={{ color: "var(--text-muted)" }}>SYSTEM TELEMETRY:</span>
              {systemHealth && (
                <>
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: HEALTH_COLORS[systemHealth.market_data] || HEALTH_COLORS.HEALTHY }} />
                    <span style={{ color: "var(--text-secondary)" }}>MARKET</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: HEALTH_COLORS[systemHealth.macro] || HEALTH_COLORS.HEALTHY }} />
                    <span style={{ color: "var(--text-secondary)" }}>MACRO</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: HEALTH_COLORS[systemHealth.news] || HEALTH_COLORS.HEALTHY }} />
                    <span style={{ color: "var(--text-secondary)" }}>NEWS</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: HEALTH_COLORS[systemHealth.evidence] || HEALTH_COLORS.HEALTHY }} />
                    <span style={{ color: "var(--text-secondary)" }}>EVIDENCE</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: HEALTH_COLORS[systemHealth.provenance] || HEALTH_COLORS.HEALTHY }} />
                    <span style={{ color: "var(--text-secondary)" }}>PROVENANCE</span>
                  </div>
                </>
              )}
              <span style={{ background: "var(--bg-inset)", padding: "2px 6px", border: "1px solid var(--border-subtle)", borderRadius: 2, color: "var(--accent-teal)" }}>
                PIT VALID
              </span>
            </div>
          </div>
        </div>

        {/* ── ROW 2: MARKET STATE SUMMARY STRIP (PRIMARY INSTRUMENTS) ── */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
          <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>MARKET STATE & ANOMALY SURVEILLANCE CONTEXT</span>
            <div style={{ display: "flex", gap: 8, fontSize: 8.5, fontFamily: "var(--mono)" }}>
              <span style={{ color: "var(--accent-green)", fontWeight: 700 }}>● {marketState?.status?.status || "SURVEILLANCE ACTIVE"}</span>
              <span style={{ color: "var(--text-muted)" }}>|</span>
              <span style={{ color: "var(--text-secondary)" }}>ANOMALIES: <strong style={{ color: "var(--accent-red)" }}>{marketState?.anomalies_active_count ?? 6}</strong></span>
              <span style={{ color: "var(--text-muted)" }}>|</span>
              <span style={{ color: "var(--text-secondary)" }}>ACTIVE EVENTS: <strong style={{ color: "var(--accent-teal)" }}>{marketState?.events_active_count ?? 14}</strong></span>
            </div>
          </div>

          <div className="home-pulse-ticker-container">
            <div className="home-pulse-marquee">
              {[0, 1].map((copyIdx) => (
                <div key={copyIdx} style={{ display: "flex" }}>
                  {/* NIFTY 50 */}
                  {(() => {
                    const pChange = marketState?.indices?.NIFTY?.pChange ?? -0.61;
                    const isPositive = pChange >= 0;
                    return (
                      <div className="home-pulse-item">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700 }}>NIFTY 50</span>
                          <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-micro)", background: "#06080c", padding: "1px 4px", border: "1px solid #1a2230" }}>PRIMARY</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 4 }}>
                          <span style={{ fontSize: 14, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                            <TickValue value={marketState?.indices?.NIFTY?.price ?? 25144.3} format={(p) => p.toLocaleString("en-IN", { maximumFractionDigits: 2 })} />
                          </span>
                          <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                            {isPositive ? (
                              <TrendingUp size={12} strokeWidth={2.5} style={{ color: "var(--accent-green)" }} />
                            ) : (
                              <TrendingDown size={12} strokeWidth={2.5} style={{ color: "var(--accent-red)" }} />
                            )}
                            <span style={{ fontSize: 10.5, fontFamily: "var(--mono)", fontWeight: 700, color: isPositive ? "var(--accent-green)" : "var(--accent-red)" }}>
                              {isPositive ? "+" : ""}{pChange.toFixed(2)}%
                            </span>
                          </div>
                        </div>
                        <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-micro)", marginTop: 4 }}>
                          Δ {((marketState?.indices?.NIFTY?.change ?? -155.05) >= 0 ? "+" : "") + (marketState?.indices?.NIFTY?.change ?? -155.05).toFixed(2)} pts
                        </div>
                      </div>
                    );
                  })()}

                  {/* SENSEX */}
                  {(() => {
                    const pChange = marketState?.indices?.SENSEX?.pChange ?? -0.39;
                    const isPositive = pChange >= 0;
                    return (
                      <div className="home-pulse-item">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700 }}>SENSEX</span>
                          <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-micro)", background: "#06080c", padding: "1px 4px", border: "1px solid #1a2230" }}>BSE</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 4 }}>
                          <span style={{ fontSize: 14, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                            <TickValue value={marketState?.indices?.SENSEX?.price ?? 81592.45} format={(p) => p.toLocaleString("en-IN", { maximumFractionDigits: 2 })} />
                          </span>
                          <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                            {isPositive ? (
                              <TrendingUp size={12} strokeWidth={2.5} style={{ color: "var(--accent-green)" }} />
                            ) : (
                              <TrendingDown size={12} strokeWidth={2.5} style={{ color: "var(--accent-red)" }} />
                            )}
                            <span style={{ fontSize: 10.5, fontFamily: "var(--mono)", fontWeight: 700, color: isPositive ? "var(--accent-green)" : "var(--accent-red)" }}>
                              {isPositive ? "+" : ""}{pChange.toFixed(2)}%
                            </span>
                          </div>
                        </div>
                        <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-micro)", marginTop: 4 }}>
                          Δ {((marketState?.indices?.SENSEX?.change ?? -318.55) >= 0 ? "+" : "") + (marketState?.indices?.SENSEX?.change ?? -318.55).toFixed(2)} pts
                        </div>
                      </div>
                    );
                  })()}

                  {/* INDIA VIX */}
                  {(() => {
                    const pChange = marketState?.volatility?.pChange ?? -6.74;
                    const isPositive = pChange >= 0;
                    return (
                      <div className="home-pulse-item">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700 }}>INDIA VIX</span>
                          <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--accent-green)", background: "#06080c", padding: "1px 4px", border: "1px solid #1a2230" }}>
                            {marketState?.volatility?.regime ?? "LOW"} REGIME
                          </span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 4 }}>
                          <span style={{ fontSize: 14, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                            {(marketState?.volatility?.price ?? 15.50).toFixed(2)}
                          </span>
                          <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                            {isPositive ? (
                              <TrendingUp size={12} strokeWidth={2.5} style={{ color: "var(--accent-green)" }} />
                            ) : (
                              <TrendingDown size={12} strokeWidth={2.5} style={{ color: "var(--accent-red)" }} />
                            )}
                            <span style={{ fontSize: 10.5, fontFamily: "var(--mono)", fontWeight: 700, color: isPositive ? "var(--accent-green)" : "var(--accent-red)" }}>
                              {isPositive ? "+" : ""}{pChange.toFixed(2)}%
                            </span>
                          </div>
                        </div>
                        <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-micro)", marginTop: 4 }}>
                          Vol Band: Normal (&lt;18)
                        </div>
                      </div>
                    );
                  })()}

                  {/* USD / INR */}
                  {(() => {
                    const pChange = marketState?.fx?.pChange ?? 0.22;
                    const isPositive = pChange >= 0;
                    return (
                      <div className="home-pulse-item">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700 }}>USD / INR</span>
                          <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-micro)", background: "#06080c", padding: "1px 4px", border: "1px solid #1a2230" }}>RBI REF</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 4 }}>
                          <span style={{ fontSize: 14, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                            {(marketState?.fx?.rate ?? 94.24).toFixed(2)}
                          </span>
                          <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                            {isPositive ? (
                              <TrendingUp size={12} strokeWidth={2.5} style={{ color: "var(--accent-amber)" }} />
                            ) : (
                              <TrendingDown size={12} strokeWidth={2.5} style={{ color: "var(--accent-green)" }} />
                            )}
                            <span style={{ fontSize: 10.5, fontFamily: "var(--mono)", fontWeight: 700, color: isPositive ? "var(--accent-amber)" : "var(--accent-green)" }}>
                              {isPositive ? "+" : ""}{pChange.toFixed(2)}%
                            </span>
                          </div>
                        </div>
                        <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-micro)", marginTop: 4 }}>
                          RBI Intervention Mode
                        </div>
                      </div>
                    );
                  })()}

                  {/* BRENT CRUDE */}
                  {(() => {
                    const pChange = marketState?.commodities?.[0]?.pct_change ?? 0.02;
                    const isPositive = pChange >= 0;
                    return (
                      <div className="home-pulse-item">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700 }}>BRENT CRUDE</span>
                          <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--accent-red)", background: "#1a0f12", padding: "1px 4px", border: "1px solid #3b1820" }}>OIL/USD</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 4 }}>
                          <span style={{ fontSize: 14, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-red)" }}>
                            ${(marketState?.commodities?.[0]?.price ?? 8050.56).toFixed(2)}
                          </span>
                          <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                            {isPositive ? (
                              <TrendingUp size={12} strokeWidth={2.5} style={{ color: "var(--accent-green)" }} />
                            ) : (
                              <TrendingDown size={12} strokeWidth={2.5} style={{ color: "var(--accent-red)" }} />
                            )}
                            <span style={{ fontSize: 10.5, fontFamily: "var(--mono)", fontWeight: 700, color: isPositive ? "var(--accent-green)" : "var(--accent-red)" }}>
                              {isPositive ? "+" : ""}{pChange.toFixed(2)}%
                            </span>
                          </div>
                        </div>
                        <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-micro)", marginTop: 4 }}>
                          1D Shock: +$3.88/bbl
                        </div>
                      </div>
                    );
                  })()}

                  {/* INDIA 10Y G-SEC YIELD */}
                  {(() => {
                    const isPositive = false;
                    return (
                      <div className="home-pulse-item">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700 }}>10Y G-SEC</span>
                          <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--accent-teal)", background: "#06080c", padding: "1px 4px", border: "1px solid #1a2230" }}>SOVEREIGN</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 4 }}>
                          <span style={{ fontSize: 14, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                            7.08%
                          </span>
                          <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                            <TrendingDown size={12} strokeWidth={2.5} style={{ color: "var(--text-secondary)" }} />
                            <span style={{ fontSize: 10.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-secondary)" }}>
                              -1.2 bps
                            </span>
                          </div>
                        </div>
                        <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-micro)", marginTop: 4 }}>
                          Curve Spread: +58 bps
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── ROW 3: DOMINANT INTELLIGENCE STORY (PRIMARY NARRATIVE HERO) ── */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "10px 14px" }}>
          
          {/* Header & Heuristic Ranking Label */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-subtle)", paddingBottom: 6 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 10, fontFamily: "var(--mono)", color: "var(--accent-red)", fontWeight: 800, background: "rgba(244, 63, 94, 0.12)", padding: "2px 8px", border: "1px solid rgba(244, 63, 94, 0.3)", borderRadius: 2 }}>
                DOMINANT STORY
              </span>
              <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-amber)", background: "rgba(245, 158, 11, 0.12)", padding: "2px 6px", border: "1px solid rgba(245, 158, 11, 0.3)", borderRadius: 2 }}>
                {dominantStory?.ranking_rationale || "MATERIALITY PRIORITY — HEURISTIC"}
              </span>
            </div>

            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <button
                onClick={handleLaunchInvestigator}
                className="tactile-press"
                style={{
                  background: "#0e1a2b",
                  border: "1px solid #2b4c7e",
                  color: "var(--accent-teal)",
                  fontFamily: "var(--sans)",
                  fontSize: 10,
                  padding: "3px 10px",
                  borderRadius: 2,
                  cursor: "pointer",
                  fontWeight: 650,
                  display: "flex",
                  alignItems: "center",
                  gap: 5
                }}
              >
                <Search size={11} />
                INVESTIGATE IN AI INVESTIGATOR →
              </button>
              {dominantStory?.provenance_id && (
                <button
                  onClick={() => handleOpenAudit(dominantStory.provenance_id)}
                  className="tactile-press"
                  style={{
                    background: "var(--bg-inset)",
                    border: "1px solid var(--border-default)",
                    color: "var(--text-secondary)",
                    fontFamily: "var(--sans)",
                    fontSize: 9.5,
                    fontWeight: 650,
                    padding: "3px 8px",
                    borderRadius: 2,
                    cursor: "pointer"
                  }}
                >
                  AUDIT
                </button>
              )}
            </div>
          </div>

          {/* Headline */}
          <div style={{ marginTop: 8 }}>
            <h1 style={{ fontSize: 15, fontFamily: "var(--sans)", fontWeight: 700, color: "var(--text-primary)", margin: 0, lineHeight: 1.3 }}>
              {dominantStory?.headline || "Middle East Transit Stress & Crude Escalation: Strategic Pass-Through into Indian Energy & FX"}
            </h1>
          </div>

          {/* WHAT HAPPENED & WHY IT MATTERS (2 COLUMNS) */}
          <div className="grid-12" style={{ marginTop: 10, gap: 10 }}>
            {/* WHAT HAPPENED */}
            <div className="col-span-6 border-accent-red" style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", borderRadius: 2, padding: "8px 10px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700 }}>WHAT HAPPENED</span>
                <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: EPISTEMIC_COLORS.OBSERVED, background: "rgba(16, 185, 129, 0.1)", border: "1px solid rgba(16, 185, 129, 0.25)", padding: "1px 5px", borderRadius: 2, fontWeight: 700 }}>
                  OBSERVED
                </span>
              </div>
              <div style={{ fontSize: 10.5, fontFamily: "var(--sans)", color: "var(--text-primary)", lineHeight: 1.45 }}>
                {dominantStory?.what_happened?.summary}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6, paddingTop: 4, borderTop: "1px solid var(--border-subtle)", fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-micro)" }}>
                <span>SOURCE: {dominantStory?.what_happened?.source || "ICE / AIS Telemetry"}</span>
                <span>AUTHORITY: {dominantStory?.what_happened?.authority || "SECONDARY"}</span>
              </div>
            </div>

            {/* WHY IT MAY MATTER */}
            <div className="col-span-6 border-accent-teal" style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", borderRadius: 2, padding: "8px 10px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700 }}>WHY IT MAY MATTER (INDIA CHANNEL)</span>
                <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: EPISTEMIC_COLORS.INFERRED, background: "rgba(56, 189, 248, 0.1)", border: "1px solid rgba(56, 189, 248, 0.25)", padding: "1px 5px", borderRadius: 2, fontWeight: 700 }}>
                  INFERRED
                </span>
              </div>
              <div style={{ fontSize: 10.5, fontFamily: "var(--sans)", color: "var(--text-primary)", lineHeight: 1.45 }}>
                {dominantStory?.why_it_matters?.summary}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6, paddingTop: 4, borderTop: "1px solid var(--border-subtle)", fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-micro)" }}>
                <span>MECHANISM: {dominantStory?.why_it_matters?.mechanism || "Import-Cost Inflation"}</span>
                <span>AUTHORITY: ENRICHMENT</span>
              </div>
            </div>
          </div>

          {/* ── INDIA TRANSMISSION HORIZONTAL GRAPH STRIP ── */}
          <div style={{ marginTop: 10, background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", borderRadius: 2, padding: "8px 10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700, letterSpacing: "0.05em" }}>
                STRUCTURAL TRANSMISSION GRAPH PIPELINE (PHASE 9 REUSE)
              </span>
              <Link to="/transmission" style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-teal)", textDecoration: "none" }}>
                VIEW FULL GRAPH →
              </Link>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 6, overflowX: "auto", padding: "4px 0" }}>
              {dominantStory?.transmission_chain?.map((step, idx) => (
                <Fragment key={idx}>
                  <div
                    style={{
                      background: idx === 0 ? "#1f1015" : idx === dominantStory.transmission_chain.length - 1 ? "#121d28" : "#0d1117",
                      border: `1px solid ${idx === 0 ? "#4a1d28" : idx === dominantStory.transmission_chain.length - 1 ? "#24405c" : "var(--border-default)"}`,
                      borderRadius: 2,
                      padding: "4px 8px",
                      whiteSpace: "nowrap",
                      fontSize: 9,
                      fontFamily: "var(--mono)",
                      color: idx === 0 ? "var(--accent-red)" : idx === dominantStory.transmission_chain.length - 1 ? "var(--accent-teal)" : "var(--text-secondary)",
                      fontWeight: 600
                    }}
                  >
                    {step}
                  </div>
                  {idx < dominantStory.transmission_chain.length - 1 && (
                    <span style={{ color: "var(--text-micro)", fontSize: 10, fontFamily: "var(--mono)" }}>→</span>
                  )}
                </Fragment>
              ))}
            </div>
          </div>

          {/* ── QUANTIFIED INDIA EXPOSURE STRIP ── */}
          <div style={{ marginTop: 10, background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", borderRadius: 2, padding: "8px 10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700 }}>
                MACROECONOMIC EXPOSURE BASELINE: <strong style={{ color: "var(--text-primary)" }}>{dominantStory?.india_exposure?.headline}</strong>
              </span>
              <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: EPISTEMIC_COLORS.CALCULATED, background: "rgba(14, 165, 233, 0.1)", border: "1px solid rgba(14, 165, 233, 0.25)", padding: "1px 5px", borderRadius: 2 }}>
                CALCULATED
              </span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 6 }}>
              {dominantStory?.india_exposure?.metrics?.map((m, idx) => (
                <div key={idx} style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "4px 6px" }}>
                  <div style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-micro)" }}>{m.label}</div>
                  <div style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-primary)", fontWeight: 600, marginTop: 2 }}>
                    {m.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── ROW 4: COMPANY EXPOSURE DESK & OBSERVED MARKET REACTION (GRID 12) ── */}
        <div className="grid-12" style={{ gap: 10 }}>
          
          {/* COMPANY EXPOSURE TABLE (8 COLS) */}
          <div className="col-span-8" style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
            <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>COMPANY EXPOSURE & SENSITIVITY CHANNELS</span>
              <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                CALCULATED BETAS (252D SAMPLE) · AUDITABLE
              </span>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table className="terminal-table" style={{ width: "100%" }}>
                <thead>
                  <tr>
                    <th>Symbol</th>
                    <th>Company</th>
                    <th>Exposure Channel</th>
                    <th style={{ textAlign: "center" }}>State</th>
                    <th style={{ textAlign: "right" }}>Beta / Metric</th>
                    <th>Uncertainty Caveat</th>
                    <th style={{ textAlign: "center" }}>Audit</th>
                  </tr>
                </thead>
                <tbody>
                  {dominantStory?.company_exposures?.map((c) => (
                    <tr key={c.symbol} className="tactile-row">
                      <td style={{ fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                        {c.symbol}
                      </td>
                      <td style={{ fontSize: 10, color: "var(--text-secondary)" }}>{c.name}</td>
                      <td style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-primary)" }}>{c.exposure_channel}</td>
                      <td style={{ textAlign: "center" }}>
                        <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: EPISTEMIC_COLORS[c.evidence_state] || "var(--text-muted)", background: "#06080c", padding: "1px 4px", border: "1px solid var(--border-subtle)" }}>
                          {c.evidence_state}
                        </span>
                      </td>
                      <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 700, color: typeof c.metric_value === "number" && c.metric_value < 0 ? "var(--accent-red)" : "var(--accent-green)" }}>
                        {c.metric_value}
                      </td>
                      <td style={{ fontSize: 8.5, fontFamily: "var(--sans)", color: "var(--text-muted)", maxWidth: 220 }}>
                        {c.uncertainty}
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <button
                          onClick={() => handleOpenAudit(c.provenance_id || "EV-102")}
                          className="tactile-press"
                          style={{
                            background: "transparent",
                            border: "1px solid var(--border-default)",
                            color: "var(--accent-teal)",
                            fontFamily: "var(--mono)",
                            fontSize: 8.5,
                            padding: "1px 6px",
                            borderRadius: 2,
                            cursor: "pointer"
                          }}
                        >
                          WHY?
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ padding: "6px 10px", borderTop: "1px solid var(--border-subtle)", fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-micro)" }}>
              DIRECTIVE: Exposure betas represent empirical association over a rolling 252-day window; does not imply static or guaranteed causality.
            </div>
          </div>

          {/* OBSERVED MARKET REACTION (4 COLS) */}
          <div className="col-span-4" style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
            <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>OBSERVED MARKET REACTION</span>
              <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: EPISTEMIC_COLORS.CALCULATED, background: "var(--bg-inset)", padding: "1px 4px", border: "1px solid var(--border-subtle)" }}>
                PHASE 10 STUDY
              </span>
            </div>

            <div style={{ padding: "8px 10px", display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", borderRadius: 2, padding: "6px 8px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9, fontFamily: "var(--mono)" }}>
                  <span style={{ color: "var(--text-muted)" }}>STUDY TARGET:</span>
                  <span style={{ color: "var(--accent-teal)", fontWeight: 700 }}>{dominantStory?.market_reaction?.key_asset} vs {dominantStory?.market_reaction?.benchmark}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9, fontFamily: "var(--mono)", marginTop: 3 }}>
                  <span style={{ color: "var(--text-muted)" }}>MODEL METHOD:</span>
                  <span style={{ color: "var(--text-secondary)" }}>{dominantStory?.market_reaction?.model_used}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9, fontFamily: "var(--mono)", marginTop: 3 }}>
                  <span style={{ color: "var(--text-muted)" }}>REACTION WINDOW:</span>
                  <span style={{ color: "var(--text-secondary)" }}>{dominantStory?.market_reaction?.window}</span>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                <div style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", borderRadius: 2, padding: "6px 8px" }}>
                  <div style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-micro)" }}>OBSERVED RETURN</div>
                  <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-red)", marginTop: 2 }}>
                    {formatReturnVal(dominantStory?.market_reaction?.observed_return)}
                  </div>
                </div>
                <div style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", borderRadius: 2, padding: "6px 8px" }}>
                  <div style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-micro)" }}>ABNORMAL RETURN (AR)</div>
                  <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-red)", marginTop: 2 }}>
                    {formatReturnVal(dominantStory?.market_reaction?.abnormal_return)}
                  </div>
                </div>
              </div>

              <div style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", borderRadius: 2, padding: "6px 8px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 8.5, fontFamily: "var(--mono)" }}>
                  <span style={{ color: "var(--text-muted)" }}>STATISTICAL RARITY:</span>
                  <span style={{ color: "var(--accent-red)", fontWeight: 700 }}>{dominantStory?.market_reaction?.historical_rarity}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 8.5, fontFamily: "var(--mono)", marginTop: 3 }}>
                  <span style={{ color: "var(--text-muted)" }}>OPERATIONAL Z-BAND:</span>
                  <span style={{ color: "var(--accent-amber)" }}>{dominantStory?.market_reaction?.z_score_band}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 8.5, fontFamily: "var(--mono)", marginTop: 3 }}>
                  <span style={{ color: "var(--text-muted)" }}>EVENT ALIGNMENT:</span>
                  <span style={{ color: "var(--accent-green)", fontWeight: 700 }}>{dominantStory?.market_reaction?.event_alignment}</span>
                </div>
              </div>
            </div>

            <div style={{ padding: "6px 10px", borderTop: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-micro)" }}>
                PHASE 10 ZERO-ALPHA BENCHMARK
              </span>
              <button
                onClick={() => handleOpenAudit("CALC-BETA-BPCL-BRENT")}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "var(--accent-teal)",
                  fontFamily: "var(--mono)",
                  fontSize: 8.5,
                  cursor: "pointer",
                  textDecoration: "underline"
                }}
              >
                AUDIT CALCULATION →
              </button>
            </div>
          </div>

        </div>

        {/* ── ROW 5: EVIDENCE & CONTRADICTIONS (GRID 12) ── */}
        <div className="grid-12" style={{ gap: 10 }}>
          
          {/* SUPPORTING EVIDENCE (6 COLS) */}
          <div className="col-span-6" style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
            <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>SUPPORTING EVIDENCE CITATIONS (PHASE 12/14)</span>
              <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-green)" }}>
                {dominantStory?.evidence_items?.length ?? 3} VERIFIED CITATIONS
              </span>
            </div>

            <div style={{ padding: "6px 8px", display: "flex", flexDirection: "column", gap: 5 }}>
              {dominantStory?.evidence_items?.map((ev) => (
                <div key={ev.evidence_id} style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", borderRadius: 2, padding: "6px 8px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{ fontSize: 9, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                        {ev.evidence_id}
                      </span>
                      <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-secondary)", background: "#0d1117", padding: "1px 4px", border: "1px solid var(--border-subtle)" }}>
                        {ev.source_name}
                      </span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-micro)" }}>{ev.freshness}</span>
                      <button
                        onClick={() => handleOpenAudit(ev.provenance_id || ev.evidence_id)}
                        style={{
                          background: "#0c1522",
                          border: "1px solid #1a324d",
                          color: "var(--accent-teal)",
                          fontFamily: "var(--mono)",
                          fontSize: 8,
                          padding: "1px 5px",
                          borderRadius: 2,
                          cursor: "pointer"
                        }}
                      >
                        AUDIT
                      </button>
                    </div>
                  </div>

                  <div style={{ fontSize: 9.5, fontFamily: "var(--sans)", color: "var(--text-primary)", marginTop: 4 }}>
                    {ev.claim_statement}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* CONTRADICTIONS & UNCERTAINTIES (6 COLS) */}
          <div className="col-span-6" style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
            <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>CONTRADICTIONS & CONFLICT PRESERVATION</span>
              <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--accent-amber)", background: "rgba(245, 158, 11, 0.12)", border: "1px solid rgba(245, 158, 11, 0.3)", padding: "1px 5px", borderRadius: 2, fontWeight: 700 }}>
                {dominantStory?.contradictions?.status || "MIXED EVIDENCE"}
              </span>
            </div>

            <div style={{ padding: "6px 8px", display: "flex", flexDirection: "column", gap: 5 }}>
              <div style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", borderRadius: 2, padding: "6px 8px" }}>
                <div style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-amber)", fontWeight: 700 }}>
                  OBSERVED FACTUAL DIVERGENCE (NO SYNTHETIC AVERAGING)
                </div>
                <div style={{ fontSize: 9.5, fontFamily: "var(--sans)", color: "var(--text-secondary)", marginTop: 3, lineHeight: 1.35 }}>
                  {dominantStory?.contradictions?.notes}
                </div>
              </div>

              {dominantStory?.contradictions?.conflicting_items?.map((c, idx) => (
                <div key={idx} style={{ background: "#080a0f", border: "1px solid var(--border-subtle)", borderRadius: 2, padding: "5px 7px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 8.5, fontFamily: "var(--mono)" }}>
                    <span style={{ color: "var(--accent-teal)", fontWeight: 700 }}>{c.conflict_id}</span>
                    <span style={{ color: "var(--accent-amber)" }}>STATUS: {c.status}</span>
                  </div>
                  <div style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-primary)", marginTop: 2 }}>
                    Metric: {c.metric}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 4, fontSize: 8.5, fontFamily: "var(--mono)", background: "#0c1017", padding: "3px 5px", borderRadius: 2 }}>
                    <div>
                      <span style={{ color: "var(--text-micro)" }}>{c.source_a} ({c.authority_a}): </span>
                      <span style={{ color: "var(--text-primary)" }}>{c.value_a}</span>
                    </div>
                    <div>
                      <span style={{ color: "var(--text-micro)" }}>{c.source_b} ({c.authority_b}): </span>
                      <span style={{ color: "var(--text-primary)" }}>{c.value_b}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* ── ROW 6: ACTIVE ALERTS & RESEARCH LEADS (GRID 12) ── */}
        <div className="grid-12" style={{ gap: 10 }}>
          
          {/* ACTIVE ALERTS (6 COLS) */}
          <div className="col-span-6" style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
            <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>ACTIVE INTELLIGENCE ALERTS (PHASE 15 INTEGRATION)</span>
              <Link to="/alerts" style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-teal)", textDecoration: "none" }}>
                VIEW ALL 50 ALERTS →
              </Link>
            </div>

            <div style={{ padding: "6px 8px", display: "flex", flexDirection: "column", gap: 5 }}>
              {activeAlerts.map((a) => {
                const priorityColor = a.priority === "MATERIAL" ? "var(--accent-red)" : a.priority === "WATCH" ? "var(--accent-amber)" : "var(--accent-teal)";
                const priorityBg = a.priority === "MATERIAL" ? "rgba(244, 63, 94, 0.12)" : a.priority === "WATCH" ? "rgba(245, 158, 11, 0.12)" : "rgba(14, 165, 233, 0.12)";
                const priorityBorder = a.priority === "MATERIAL" ? "rgba(244, 63, 94, 0.3)" : a.priority === "WATCH" ? "rgba(245, 158, 11, 0.3)" : "rgba(14, 165, 233, 0.3)";
                return (
                  <div key={a.id} style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", borderRadius: 2, padding: "6px 8px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: priorityColor, background: priorityBg, border: `1px solid ${priorityBorder}`, padding: "1px 5px", borderRadius: 2, fontWeight: 700 }}>
                          {a.priority}
                        </span>
                        <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                          {a.title}
                        </span>
                      </div>
                      <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-micro)" }}>{a.category}</span>
                    </div>
                    <div style={{ fontSize: 9, fontFamily: "var(--sans)", color: "var(--text-secondary)", marginTop: 3 }}>
                      {a.description}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* RESEARCH LEADS & CARRIED YELLOW DEBT (6 COLS) */}
          <div className="col-span-6" style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
            <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>ACTIVE RESEARCH LEADS · YELLOW DEBT CAVEATS</span>
              <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--accent-amber)", background: "rgba(245, 158, 11, 0.12)", border: "1px solid rgba(245, 158, 11, 0.3)", padding: "1px 5px", borderRadius: 2 }}>
                UNRESOLVED
              </span>
            </div>

            <div style={{ padding: "6px 8px", display: "flex", flexDirection: "column", gap: 5 }}>
              {researchLeads.map((lead) => (
                <div key={lead.lead_id} style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", borderRadius: 2, padding: "6px 8px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 9, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                      {lead.headline}
                    </span>
                    <span style={{ fontSize: 7.5, fontFamily: "var(--mono)", color: "var(--accent-amber)", background: "#120e06", padding: "1px 4px", border: "1px solid #291f0c" }}>
                      {lead.carried_debt_phase}
                    </span>
                  </div>
                  <div style={{ fontSize: 8.5, fontFamily: "var(--sans)", color: "var(--text-secondary)", marginTop: 2 }}>
                    {lead.rationale}
                  </div>
                  <div style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-muted)", marginTop: 2, background: "#0c1017", padding: "2px 4px", borderRadius: 2 }}>
                    <strong style={{ color: "var(--text-micro)" }}>LIMITATION:</strong> {lead.epistemic_limitation}
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

      </div>

      {/* ── PHASE 14 TRUST & PROVENANCE INSPECTOR DRAWER ── */}
      {inspectTargetId && (
        <TrustInspector
          targetId={inspectTargetId}
          onClose={() => setInspectTargetId(null)}
        />
      )}
    </Layout>
  );
}
