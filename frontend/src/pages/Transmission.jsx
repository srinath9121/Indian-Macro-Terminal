import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import Layout from "../components/layout/Layout";
import TransmissionGraph from "../components/intel/TransmissionGraph";
import ScenarioDesk from "../components/intel/ScenarioDesk";
import IndiaTransmissionDesk from "../components/intel/IndiaTransmissionDesk";
import MarketReactionDesk from "../components/intel/MarketReactionDesk";
import { fetchApi } from "../services/api";

const EXPOSURE_VULNERABILITY = [
  { commodity: "Crude Oil (Brent / Urals)", importShare: "87.4%", annualBill: "$138.2 Bn", priceSpot: "$85.12/bbl", shockThreshold: ">$90/bbl", sensitivity: "+$10/bbl adds 45 bps to CPI & 0.4% to CAD", status: "HIGH VULNERABILITY", tone: "red", sectors: "OMCs, Aviation, Paints, Chemicals" },
  { commodity: "Coking Coal (Aus / Russian)", importShare: "82.1%", annualBill: "$19.4 Bn", priceSpot: "$264/t", shockThreshold: ">$300/t", sensitivity: "+$50/t compresses domestic primary steel EBITDA margin by 180 bps", status: "ELEVATED", tone: "amber", sectors: "Primary Steel (TATASTEEL, JSWSTEEL)" },
  { commodity: "Liquefied Natural Gas (LNG)", importShare: "48.2%", annualBill: "$14.8 Bn", priceSpot: "$13.40/MMBtu", shockThreshold: ">$16/MMBtu", sensitivity: "APM gas allocation deficit forces open market spot LNG blending at +60% tariff", status: "ELEVATED", tone: "amber", sectors: "City Gas Distribution (ATGL, IGL, MGL), Fertilizers" },
  { commodity: "Edible Oils (Palm & Soy)", importShare: "58.0%", annualBill: "$16.2 Bn", priceSpot: "$980/t", shockThreshold: ">$1,100/t", sensitivity: "Direct food basket CPI transmission within 30-45 day lag", status: "MODERATE", tone: "green", sectors: "FMCG, Edible Oil Refiners (AWL, PATANJALI)" },
  { commodity: "Active Pharma Ingredients (API)", importShare: "68.5%", annualBill: "$4.8 Bn", priceSpot: "Index 108.4", shockThreshold: ">120.0", sensitivity: "China port chokepoints impact generic formulation margins", status: "MODERATE", tone: "green", sectors: "Pharma Formulations (SUNPHARMA, DRREDDY)" },
  { commodity: "Gold & Bullion", importShare: "92.0%", annualBill: "$45.6 Bn", priceSpot: "₹76,240/10g", shockThreshold: ">₹80,000/10g", sensitivity: "Sovereign trade deficit widening offset by customs duty revisions", status: "WATCH", tone: "amber", sectors: "Jewellery Retail (TITAN, KALYAN)" },
];

const SECTOR_SENSITIVITY_MATRIX = [
  { sector: "Oil Marketing (OMCs)", oilBeta: -0.84, fxBeta: -0.62, rateBeta: -0.15, netExposure: "CRITICAL NEGATIVE", diagnostic: "Retail price freeze leaves refining crack spread compression as direct earnings drag." },
  { sector: "Aviation & Airlines", oilBeta: -0.78, fxBeta: -0.71, rateBeta: -0.42, netExposure: "HIGH NEGATIVE", diagnostic: "ATF constitutes 38-42% of total operational cost; USD dollar leases compound FX depreciation." },
  { sector: "Paints & Adhesives", oilBeta: -0.65, fxBeta: -0.40, rateBeta: -0.20, netExposure: "HIGH NEGATIVE", diagnostic: "Monomer and solvent feedstock derived directly from crude distillation fractions." },
  { sector: "Primary Metals & Steel", oilBeta: +0.22, fxBeta: +0.35, rateBeta: -0.55, netExposure: "MODERATE POSITIVE", diagnostic: "Export realization gains from weak INR partially offset imported coking coal costs." },
  { sector: "IT Services", oilBeta: -0.05, fxBeta: +0.72, rateBeta: -0.48, netExposure: "NET BENEFICIARY", diagnostic: "100 bps USD/INR depreciation expands EBIT margin by 25-32 bps post-hedging." },
  { sector: "Pharmaceuticals", oilBeta: -0.12, fxBeta: +0.55, rateBeta: -0.10, netExposure: "NET BENEFICIARY", diagnostic: "US generic sales realization expands in rupee terms; offsets imported API cost surges." },
];

export default function Transmission() {
  const [activeTab, setActiveTab] = useState("india_desk");
  const [liveReactions, setLiveReactions] = useState([]);
  const [liveChains, setLiveChains] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchTransmissionData() {
      try {
        const [reactionsData, chainsData] = await Promise.all([
          fetchApi("/reactions/live"),
          fetchApi("/transmission/live")
        ]);
        if (reactionsData?.reports) setLiveReactions(reactionsData.reports);
        if (chainsData) setLiveChains(chainsData);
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
        <div
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-default)",
            borderRadius: 2,
            padding: "8px 14px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <div style={{ fontSize: 13, fontFamily: "var(--sans)", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.02em" }}>
              INDIA TRANSMISSION & EXPOSURE DESK
            </div>
            <div style={{ fontSize: 10, color: "var(--text-muted)", fontFamily: "var(--sans)", marginTop: 2, lineHeight: 1.4 }}>
              Multi-channel propagation model: Global Event → Commodity/Logistics Chokepoint → Sovereign Exposure → Sector Beta → Market Divergence.
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {liveChains && (
              <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: liveChains.status === "CRITICAL" ? "var(--accent-red)" : "var(--accent-amber)", background: "var(--bg-inset)", border: "1px solid var(--border-default)", padding: "3px 8px", borderRadius: 2 }}>
                PROPAGATION RISK: {liveChains.overall_transmission_risk}/100 ({liveChains.status})
              </span>
            )}
            <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-teal)", background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", padding: "3px 8px", borderRadius: 2, fontWeight: 700 }}>
              NET ANNUAL BILL: $234 Bn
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
            { id: "reactions", label: "EVENT → MARKET REACTION DIVERGENCE", code: "DIV-03", badge: liveReactions.length > 0 ? "LIVE" : null },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className="tactile-press"
                style={{
                  position: "relative",
                  background: "transparent",
                  color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
                  border: "none",
                  borderRadius: 2,
                  padding: "6px 12px",
                  fontSize: 10.5,
                  fontFamily: "var(--sans)",
                  fontWeight: 650,
                  letterSpacing: "0.02em",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  whiteSpace: "nowrap",
                }}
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
                <span style={{ fontSize: 8.5, color: "var(--accent-teal)" }}>6 PRIMARY VULNERABILITIES</span>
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
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>{c.importShare}</td>
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>{c.annualBill}</td>
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>{c.priceSpot}</td>
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--accent-amber)" }}>{c.shockThreshold}</td>
                        <td style={{ fontSize: 10, color: "var(--text-muted)", maxWidth: 260, fontFamily: "var(--sans)", lineHeight: 1.4 }}>{c.sensitivity}</td>
                        <td style={{ fontSize: 9.5, color: "var(--text-secondary)", fontFamily: "var(--sans)" }}>{c.sectors}</td>
                        <td style={{ textAlign: "right" }}>
                          <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", fontWeight: 700, color: c.tone === "red" ? "var(--accent-red)" : c.tone === "amber" ? "var(--accent-amber)" : "var(--accent-green)" }}>
                            {c.status}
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
                <span style={{ fontSize: 8.5, color: "var(--text-muted)" }}>ESTIMATED 252-DAY OLS</span>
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
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 600, color: s.oilBeta < 0 ? "var(--accent-red)" : "var(--accent-green)" }}>
                          {s.oilBeta > 0 ? "+" : ""}{s.oilBeta.toFixed(2)}
                        </td>
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 600, color: s.fxBeta < 0 ? "var(--accent-red)" : "var(--accent-green)" }}>
                          {s.fxBeta > 0 ? "+" : ""}{s.fxBeta.toFixed(2)}
                        </td>
                        <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 600, color: s.rateBeta < 0 ? "var(--accent-red)" : "var(--accent-green)" }}>
                          {s.rateBeta > 0 ? "+" : ""}{s.rateBeta.toFixed(2)}
                        </td>
                        <td style={{ fontFamily: "var(--mono)", fontSize: 9, fontWeight: 700, color: s.netExposure.includes("CRITICAL") || s.netExposure.includes("HIGH") ? "var(--accent-red)" : s.netExposure.includes("BENEFICIARY") ? "var(--accent-green)" : "var(--accent-amber)" }}>
                          {s.netExposure}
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
