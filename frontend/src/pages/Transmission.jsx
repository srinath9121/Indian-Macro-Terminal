import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import Layout from "../components/layout/Layout";
import TransmissionGraph from "../components/intel/TransmissionGraph";
import ScenarioDesk from "../components/intel/ScenarioDesk";
import IndiaTransmissionDesk from "../components/intel/IndiaTransmissionDesk";
import MarketReactionDesk from "../components/intel/MarketReactionDesk";
import { fetchApi } from "../services/api";

const EXPOSURE_VULNERABILITY = [
  { commodity: "Crude Oil (Brent / Urals)", sensitivity: "Higher import costs may pressure margins and inflation.", sectors: "OMCs, Aviation, Paints, Chemicals" },
  { commodity: "Coking Coal", sensitivity: "Higher input costs may compress steel margins.", sectors: "Primary Steel (TATASTEEL, JSWSTEEL)" },
  { commodity: "Liquefied Natural Gas (LNG)", sensitivity: "Higher imported gas costs may affect fuel and fertilizer prices.", sectors: "City Gas Distribution, Fertilizers" },
  { commodity: "Edible Oils (Palm & Soy)", sensitivity: "Import prices may contribute to food inflation.", sectors: "FMCG, Edible Oil Refiners" },
  { commodity: "Active Pharma Ingredients (API)", sensitivity: "Supply disruption may pressure formulation margins.", sectors: "Pharma Formulations" },
  { commodity: "Gold & Bullion", sensitivity: "Import cost changes may affect merchandise trade.", sectors: "Jewellery Retail" },
];

const SECTOR_SENSITIVITY_MATRIX = [
  { sector: "Oil Marketing (OMCs)", diagnostic: "Potential feedstock and marketing margin exposure." },
  { sector: "Aviation & Airlines", diagnostic: "Potential fuel and foreign currency lease exposure." },
  { sector: "Paints & Adhesives", diagnostic: "Potential crude-derived feedstock exposure." },
  { sector: "Primary Metals & Steel", diagnostic: "Potential export revenue and imported coal exposure." },
  { sector: "IT Services", diagnostic: "Potential foreign currency revenue exposure, subject to hedging." },
  { sector: "Pharmaceuticals", diagnostic: "Potential export revenue and imported API exposure." },
];

export default function Transmission() {
  const [activeTab, setActiveTab] = useState("india_desk");
  const [reactionReports, setReactionReports] = useState(null);
  const [riskAssessment, setRiskAssessment] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchTransmissionData() {
      try {
        const [reactionsData, chainsData] = await Promise.all([
          fetchApi("/reactions/live"),
          fetchApi("/transmission/live")
        ]);
        if (Array.isArray(reactionsData?.reports)) setReactionReports(reactionsData.reports);
        if (chainsData) setRiskAssessment(chainsData);
      } catch (err) {
        console.error("Transmission data fetch error:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchTransmissionData();
  }, []);

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        
        {/* TOP STATUS BAR */}
        <div className="terminal-toolbar">
          <div>
            <div style={{ fontSize: 13, fontFamily: "var(--sans)", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.02em" }}>
              Transmission model
            </div>
            <div style={{ fontSize: 10, color: "var(--text-muted)", fontFamily: "var(--sans)", marginTop: 2, lineHeight: 1.4 }}>
              Multi-channel propagation model: Global Event → Commodity/Logistics Chokepoint → Sovereign Exposure → Sector Beta → Market Divergence.
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span role="status" style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-amber)", background: "var(--bg-inset)", border: "1px solid var(--border-default)", padding: "3px 8px", borderRadius: 2 }}>
              {loading ? "ESTIMATED RISK: LOADING" :
                riskAssessment?.assessment_type === "HEURISTIC" && Number.isFinite(riskAssessment.overall_transmission_risk)
                  ? `ESTIMATED RISK: ${riskAssessment.overall_transmission_risk}/100 (${riskAssessment.coverage === "PARTIAL" ? "PARTIAL INPUTS; " : ""}${riskAssessment.status})`
                  : "ESTIMATED RISK: UNAVAILABLE"}
            </span>
            <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)", background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", padding: "3px 8px", borderRadius: 2 }}>
              NET ANNUAL BILL: UNAVAILABLE
            </span>
          </div>
        </div>

        {/* WORKSPACE NAVIGATION TABS */}
        <div style={{ display: "flex", gap: 6, borderBottom: "1px solid var(--border-default)", paddingBottom: 6, overflowX: "auto" }}>
          {[
            { id: "india_desk", label: "INDIA TRANSMISSION DESK", code: "ITX-09", badge: "CANONICAL ENGINE" },
            { id: "scenario", label: "MACRO SCENARIO & SHOCK PROPAGATION DESK", code: "SCN-04", badge: "SIMULATOR" },
            { id: "graph", label: "TRANSMISSION DEPENDENCY GRAPH", code: "TRX-01" },
            { id: "exposure", label: "SOVEREIGN & SECTOR EXPOSURE MATRIX", code: "EXP-02" },
            { id: "reactions", label: "EVENT → MARKET REACTION DIVERGENCE", code: "DIV-03", badge: reactionReports?.length > 0 ? "REPORTS" : null },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button data-terminal-control="tab" type="button" aria-pressed={isActive}
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className="tactile-press"
                style={{ position: "relative", display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}
              >
                {/* Fluid sliding spring pill (§4, §7) */}
                {isActive && (
                  <motion.div
                    layoutId="activeTransmissionTabPill"
                    transition={{ type: "spring", damping: 26, stiffness: 320 }}
                    style={{
                      position: "absolute",
                      inset: 0,
                      background: "rgba(14, 165, 233, 0.16)",
                      border: "1px solid var(--accent-teal)",
                      borderRadius: 2,
                      zIndex: 0,
                    }}
                  />
                )}
                <span style={{ position: "relative", zIndex: 1 }}>{tab.label}</span>
                {tab.badge && (
                  <span
                    style={{
                      position: "relative",
                      zIndex: 1,
                      background: isActive ? "rgba(14, 165, 233, 0.25)" : "var(--accent-red)",
                      color: isActive ? "var(--accent-teal)" : "#fff",
                      fontSize: 8.5,
                      fontFamily: "var(--sans)",
                      padding: "1px 5px",
                      borderRadius: 2,
                      fontWeight: 700,
                    }}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 0: CANONICAL INDIA TRANSMISSION DESK (Phase 9) */}
        {activeTab === "india_desk" && (
          <IndiaTransmissionDesk />
        )}

        {/* TAB 1: SCENARIO PROPAGATION DESK (Phase 7) */}
        {activeTab === "scenario" && (
          <ScenarioDesk />
        )}

        {/* TAB 2: GRAPH VIEW */}
        {activeTab === "graph" && (
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
            <TransmissionGraph />
          </div>
        )}

        {/* TAB 2: EXPOSURE & BETA TABLES */}
        {activeTab === "exposure" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {/* COMMODITY TABLE */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
              <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>India Commodity Import Vulnerability & Sovereign Shock Thresholds</span>
                <span style={{ fontSize: 8.5, color: "var(--accent-teal)" }}>QUALITATIVE CHANNELS • NO DATED SOURCE</span>
              </div>
              <div style={{ overflowX: "auto" }}>
                <table className="terminal-table">
                  <thead>
                    <tr>
                      <th style={{ fontFamily: "var(--sans)" }}>Commodity</th>
                      <th style={{ textAlign: "right" }}>Import Share</th>
                      <th style={{ textAlign: "right" }}>Annual Outflow</th>
                      <th style={{ textAlign: "right" }}>Spot Reference</th>
                      <th style={{ textAlign: "right" }}>Shock Threshold</th>
                      <th style={{ fontFamily: "var(--sans)" }}>Macro Sensitivity</th>
                      <th style={{ fontFamily: "var(--sans)" }}>Vulnerable Sectors</th>
                      <th style={{ textAlign: "right" }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {EXPOSURE_VULNERABILITY.map((c) => (
                      <tr key={c.commodity} className="tactile-row">
                        <td style={{ fontWeight: 600, color: "var(--text-primary)", fontFamily: "var(--sans)" }}>{c.commodity}</td>
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>Unavailable</td>
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>Unavailable</td>
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>Unavailable</td>
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--accent-amber)" }}>Unavailable</td>
                        <td style={{ fontSize: 10, color: "var(--text-muted)", maxWidth: 260, fontFamily: "var(--sans)", lineHeight: 1.4 }}>{c.sensitivity}</td>
                        <td style={{ fontSize: 9.5, color: "var(--text-secondary)", fontFamily: "var(--sans)" }}>{c.sectors}</td>
                        <td style={{ textAlign: "right" }}>
                          <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-muted)" }}>
                            Unavailable
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* SECTOR BETA TABLE */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
              <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>NSE Sector Elasticity Matrix (Crude Oil, FX & Yield Covariance)</span>
                <span style={{ fontSize: 8.5, color: "var(--text-muted)" }}>BETA NOT VERIFIED</span>
              </div>
              <div style={{ overflowX: "auto" }}>
                <table className="terminal-table">
                  <thead>
                    <tr>
                      <th style={{ fontFamily: "var(--sans)" }}>NSE Sector Group</th>
                      <th style={{ textAlign: "right" }}>Crude Oil Beta (β)</th>
                      <th style={{ textAlign: "right" }}>USD/INR Beta (β)</th>
                      <th style={{ textAlign: "right" }}>10Y Yield Beta (β)</th>
                      <th style={{ fontFamily: "var(--sans)" }}>Net Regime Exposure</th>
                      <th style={{ fontFamily: "var(--sans)" }}>Analytical Transmission Diagnostic</th>
                    </tr>
                  </thead>
                  <tbody>
                    {SECTOR_SENSITIVITY_MATRIX.map((s) => (
                      <tr key={s.sector} className="tactile-row">
                        <td style={{ fontWeight: 600, color: "var(--text-primary)", fontFamily: "var(--sans)" }}>{s.sector}</td>
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 600, color: "var(--text-muted)" }}>
                          Unavailable
                        </td>
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 600, color: "var(--text-muted)" }}>
                          Unavailable
                        </td>
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 600, color: "var(--text-muted)" }}>
                          Unavailable
                        </td>
                        <td style={{ fontFamily: "var(--mono)", fontSize: 9, fontWeight: 700, color: "var(--text-muted)" }}>
                          Not measured
                        </td>
                        <td style={{ fontSize: 10, color: "var(--text-muted)", fontFamily: "var(--sans)", lineHeight: 1.4 }}>{s.diagnostic}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: EVENT -> MARKET REACTION DIVERGENCE DESK (PHASE 10) */}
        {activeTab === "reactions" && (
          <MarketReactionDesk />
        )}

      </div>
    </Layout>
  );
}
