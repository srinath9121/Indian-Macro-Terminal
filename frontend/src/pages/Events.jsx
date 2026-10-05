import React, { useState } from "react";
import Layout from "../components/layout/Layout";
import { Link } from "react-router-dom";

const EVENT_CATEGORIES = ["ALL", "GEOPOLITICAL", "MONETARY & RBI", "COMMODITIES", "INSTITUTIONAL FLOWS"];

const MASTER_EVENTS = [
  { id: "e1", time: "23:02:14 IST", category: "COMMODITIES", event: "Brent Crude Spikes +4.8% on Hormuz Chokepoint Advisory", severity: "CRITICAL", tone: "red", goldstein: -7.5, impact: "Direct compression on Indian OMC refining spreads (-$1.8/bbl); USD/INR spot up +12p to 83.24.", link: "/transmission" },
  { id: "e2", time: "22:57:30 IST", category: "INSTITUTIONAL FLOWS", event: "FII Cash Equity Outflow Accelerates (-₹3,247 Cr Net)", severity: "HIGH", tone: "red", goldstein: -3.2, impact: "DII absorption at +₹4,102 Cr preventing benchmark collapse. Banking weight bearing 64% of foreign net selling.", link: "/markets" },
  { id: "e3", time: "22:44:18 IST", category: "GEOPOLITICAL", event: "Maritime Coalition Intercepts Attack Drones in Red Sea Corridor", severity: "HIGH", tone: "red", goldstein: -8.2, impact: "Cape of Good Hope rerouting adds 12-14 sailing days for Indian engineering exports to Europe.", link: "/geo-map" },
  { id: "e4", time: "22:15:00 IST", category: "MONETARY & RBI", event: "RBI Absorbs ₹1.62 Lakh Crore Under Standing Deposit Facility", severity: "NORMAL", tone: "green", goldstein: 2.1, impact: "Interbank weighted average call rate (WACR) settles at 6.48%, anchored within operating band.", link: "/macro" },
  { id: "e5", time: "21:30:45 IST", category: "MONETARY & RBI", event: "US 10-Year Treasury Yield Crosses 4.42% Following ISM Data", severity: "ELEVATED", tone: "amber", goldstein: -2.0, impact: "Spread vs Indian 10Y sovereign (7.042%) narrows to 262 bps, dampening foreign debt inflows.", link: "/exposure" },
  { id: "e6", time: "20:45:10 IST", category: "COMMODITIES", event: "Indonesia Imposes Palm Oil Domestic Market Obligation (DMO) Revision", severity: "ELEVATED", tone: "amber", goldstein: -1.5, impact: "Crude palm oil landed cost in Mumbai increases +2.1%; passes through into food inflation index.", link: "/exposure" },
  { id: "e7", time: "19:12:00 IST", category: "INSTITUTIONAL FLOWS", event: "SEBI FPI Disclosure Mandate Deadline Passes with 94% Compliance", severity: "NORMAL", tone: "green", goldstein: 3.5, impact: "Reduces systemic offshore opacity risk across high-risk corporate groups.", link: "/anomalies" },
  { id: "e8", time: "18:00:22 IST", category: "GEOPOLITICAL", event: "India-GCC Strategic Trade & Investment Dialogue Concludes in Riyadh", severity: "NORMAL", tone: "green", goldstein: 5.8, impact: "Long-term bilateral energy swap and non-dollar rupee trade settlement framework reinforced.", link: "/transmission" },
];

export default function Events() {
  const [filter, setFilter] = useState("ALL");

  const filtered = filter === "ALL"
    ? MASTER_EVENTS
    : MASTER_EVENTS.filter((e) => e.category === filter);

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        
        {/* HEADER & FILTERS */}
        <div
          style={{
            background: "#0d1117",
            border: "1px solid var(--border-default)",
            borderRadius: 2,
            padding: "8px 12px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.04em" }}>
              CATALYST & GEOPOLITICAL EVENT LOG
            </div>
            <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontFamily: "var(--sans)", marginTop: 2 }}>
              Real-time ingestion of GDELT conflict telemetry, macro announcements, and institutional flow shifts.
            </div>
          </div>

          <div style={{ display: "flex", gap: 4 }}>
            {EVENT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setFilter(cat)}
                style={{
                  background: filter === cat ? "#131b28" : "#080a0f",
                  border: filter === cat ? "1px solid var(--accent-teal)" : "1px solid var(--border-default)",
                  color: filter === cat ? "var(--text-primary)" : "var(--text-muted)",
                  padding: "4px 8px",
                  borderRadius: 2,
                  fontSize: 9.5,
                  fontFamily: "var(--mono)",
                  fontWeight: filter === cat ? 700 : 500,
                  cursor: "pointer",
                }}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* EVENT LOG TABLE */}
        <div style={{ background: "#0d1117", border: "1px solid var(--border-default)", borderRadius: 2 }}>
          <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>Event Chronology & Shock Ingestion</span>
            <span style={{ fontSize: 8.5, color: "var(--accent-green)" }}>● LIVE TELEMETRY</span>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table className="terminal-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Category</th>
                  <th>Catalyst Event Description</th>
                  <th style={{ textAlign: "center" }}>Goldstein</th>
                  <th style={{ textAlign: "center" }}>Severity</th>
                  <th>Transmission & Asset Impact</th>
                  <th style={{ textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((e, idx) => (
                  <tr key={e.id} className={idx === 0 ? "row-arrive" : undefined}>
                    <td style={{ fontFamily: "var(--mono)", color: "var(--text-muted)", fontSize: 10, whiteSpace: "nowrap" }}>
                      {e.time}
                    </td>
                    <td style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-teal)", fontWeight: 600 }}>
                      {e.category}
                    </td>
                    <td style={{ fontWeight: 600, color: "var(--text-primary)", fontSize: 11 }}>
                      {e.event}
                    </td>
                    <td style={{ textAlign: "center", fontFamily: "var(--mono)", fontWeight: 700, color: e.goldstein < 0 ? "var(--accent-red)" : "var(--accent-green)" }}>
                      {e.goldstein > 0 ? "+" : ""}{e.goldstein}
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", fontWeight: 700, color: e.tone === "red" ? "var(--accent-red)" : e.tone === "amber" ? "var(--accent-amber)" : "var(--accent-green)" }}>
                        {e.severity}
                      </span>
                    </td>
                    <td style={{ fontSize: 9.5, color: "var(--text-secondary)", maxWidth: 380 }}>
                      {e.impact}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <Link to={e.link} style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-teal)", textDecoration: "none", fontWeight: 700 }}>
                        TRACE →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </Layout>
  );
}
