import React, { useState, useEffect } from "react";
import Layout from "../components/layout/Layout";
import { Link } from "react-router-dom";
import { fetchApi } from "../services/api";

const EVIDENCE_VAULT = [
  { id: "EV-101", title: "AIS Chokepoint Telemetry · Strait of Hormuz", category: "MARITIME", adm: "A1", source: "Kpler / MarineTraffic Satellite Feed", date: "2026-10-05 21:40 UTC", verified: "VERIFIED", tone: "green", cases: "CASE-2026-0881", summary: "VLCC tanker transit speeds decreased by 4.2 knots in the eastbound shipping lane; 3 vessels turned back into Gulf of Oman." },
  { id: "EV-102", title: "Singapore & Arab Gulf Crack Spread Settles -$1.80/bbl", category: "PRICING", adm: "A2", source: "S&P Global Platts Benchmark", date: "2026-10-05 20:15 UTC", verified: "VERIFIED", tone: "green", cases: "CASE-2026-0881", summary: "Complex refining margins dropped from $6.40/bbl to $4.60/bbl following sudden sweet crude escalation." },
  { id: "EV-103", title: "NSE Clearing Corporation Bulk Deal Clearing Log", category: "EXCHANGE", adm: "A1", source: "National Stock Exchange of India", date: "2026-10-05 15:32 IST", verified: "VERIFIED", tone: "green", cases: "CASE-2026-0881, CASE-2026-0879", summary: "Three foreign institutional sub-accounts executed coordinated market orders across HDFCBANK and ICICIBANK totaling ₹1,840 Cr." },
  { id: "EV-104", title: "RBI Weekly Statistical Supplement · FX Reserves & LAF", category: "REGULATORY", adm: "A1", source: "Reserve Bank of India (rbi.org.in)", date: "2026-10-04 17:00 IST", verified: "VERIFIED", tone: "green", cases: "CASE-2026-0880", summary: "Total foreign exchange reserves recorded at $674.2 Bn; net forward book shows $14.2 Bn outstanding dollar delivery commitment." },
  { id: "EV-105", title: "Red Sea Bab-el-Mandeb Incident Telemetry Report", category: "GEOPOLITICAL", adm: "B2", source: "UK Maritime Trade Operations (UKMTO)", date: "2026-10-05 18:22 UTC", verified: "CORROBORATED", tone: "green", cases: "CASE-2026-0881", summary: "Commercial bulk carrier reported drone detonation 45 nautical miles south-west of Aden; no crew casualties." },
  { id: "EV-106", title: "SEBI Form D Substantial Shareholding Notification", category: "REGULATORY", adm: "A1", source: "Securities and Exchange Board of India", date: "2026-10-03 18:45 IST", verified: "VERIFIED", tone: "green", cases: "CASE-2026-0879", summary: "Mauritius-based investment fund reduced pledge on 1.4% equity stake in flagship port infrastructure holding." },
  { id: "EV-107", title: "Ministry of Petroleum Petroleum Planning & Analysis Cell (PPAC)", category: "GOVERNMENT", adm: "A2", source: "PPAC Monthly Report", date: "2026-10-01 12:00 IST", verified: "VERIFIED", tone: "green", cases: "CASE-2026-0881", summary: "India crude import basket average settled at $83.62/bbl for prior month with 87.4% import dependency." },
];

export default function Evidence() {
  const [evidenceList, setEvidenceList] = useState(EVIDENCE_VAULT);
  const [selectedEv, setSelectedEv] = useState(EVIDENCE_VAULT[0]);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    async function loadLiveEvidence() {
      try {
        const res = await fetchApi("/evidence/all");
        if (res?.evidence?.length > 0) {
          const mapped = res.evidence.map((e) => ({
            id: e.id,
            title: e.title,
            category: e.category,
            adm: e.admissibility || "A1",
            source: e.source,
            date: e.timestamp,
            verified: e.verified ? "VERIFIED" : "UNCONFIRMED",
            tone: e.verified ? "green" : "amber",
            cases: e.case_tags?.join(", ") || "GENERAL",
            summary: e.observation,
            provenance_type: e.provenance_type || "OBSERVED"
          }));
          setEvidenceList(mapped);
          setSelectedEv(mapped[0]);
        }
      } catch (err) {
        console.error("Evidence load error:", err);
      }
    }
    loadLiveEvidence();
  }, []);

  const filtered = evidenceList.filter((e) =>
    e.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
    e.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    e.source.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        
        {/* HEADER */}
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
              INTELLIGENCE EVIDENCE REPOSITORY
            </div>
            <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontFamily: "var(--sans)", marginTop: 2 }}>
              Cryptographically verified primary sources, maritime AIS telemetry, exchange filings, and regulatory data cited in active case files.
            </div>
          </div>

          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input
              type="text"
              placeholder="Search Evidence ID or Source..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                background: "#080a0f",
                border: "1px solid var(--border-default)",
                borderRadius: 2,
                color: "var(--text-primary)",
                fontFamily: "var(--mono)",
                fontSize: 10,
                padding: "4px 8px",
                width: 220,
              }}
            />
            <Link
              to="/investigate"
              style={{
                background: "#0e1824",
                border: "1px solid var(--accent-teal)",
                color: "var(--accent-teal)",
                fontFamily: "var(--mono)",
                fontSize: 9.5,
                fontWeight: 700,
                padding: "4px 10px",
                borderRadius: 2,
                textDecoration: "none",
              }}
            >
              OPEN INVESTIGATION DESK →
            </Link>
          </div>
        </div>

        {/* SPLIT VIEW: EVIDENCE LIST & EVIDENCE INSPECTOR */}
        <div className="grid-12">
          
          {/* EVIDENCE TABLE (7 COLS) */}
          <div className="col-span-7" style={{ background: "#0d1117", border: "1px solid var(--border-default)", borderRadius: 2 }}>
            <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>Verified Evidence Items</span>
              <span style={{ fontSize: 8.5, color: "var(--accent-teal)" }}>{filtered.length} RECORDS</span>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table className="terminal-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Category</th>
                    <th>Evidence Title</th>
                    <th style={{ textAlign: "center" }}>Admiralty</th>
                    <th style={{ textAlign: "right" }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((e) => {
                    const isSelected = selectedEv?.id === e.id;
                    return (
                      <tr
                        key={e.id}
                        onClick={() => setSelectedEv(e)}
                        style={{
                          cursor: "pointer",
                          background: isSelected ? "#121a28" : undefined,
                        }}
                      >
                        <td style={{ fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                          {e.id}
                        </td>
                        <td style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                          {e.category}
                        </td>
                        <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                          {e.title}
                        </td>
                        <td style={{ textAlign: "center", fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-green)" }}>
                          {e.adm}
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-green)" }}>
                            {e.verified}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* EVIDENCE INSPECTOR TRAY (5 COLS) */}
          <div className="col-span-5" style={{ background: "#0d1117", border: "1px solid var(--border-default)", borderRadius: 2, display: "flex", flexDirection: "column" }}>
            <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>Evidence Detail Dossier</span>
              <span style={{ fontFamily: "var(--mono)", color: "var(--accent-teal)", fontWeight: 700 }}>
                {selectedEv?.id}
              </span>
            </div>

            {selectedEv ? (
              <div style={{ padding: "10px 12px", display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
                <div>
                  <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>TITLE & SOURCE</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)", marginTop: 2 }}>
                    {selectedEv.title}
                  </div>
                  <div style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--accent-teal)", marginTop: 2 }}>
                    Origin: {selectedEv.source}
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, background: "#080a0f", padding: "6px 8px", border: "1px solid var(--border-subtle)", borderRadius: 2 }}>
                  <div>
                    <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>ADMIRALTY RATING: </span>
                    <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-green)" }}>{selectedEv.adm} (Completely Reliable)</span>
                  </div>
                  <div>
                    <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>INGESTION TIMESTAMP: </span>
                    <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>{selectedEv.date}</span>
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>EVIDENCE FINDINGS SUMMARY</div>
                  <div style={{ fontSize: 10.5, color: "var(--text-secondary)", lineHeight: 1.45, background: "#080a0f", padding: "8px 10px", border: "1px solid var(--border-subtle)", borderRadius: 2, marginTop: 4 }}>
                    {selectedEv.summary}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>LINKED INVESTIGATION CASES</div>
                  <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                    {selectedEv.cases.split(", ").map((cId) => (
                      <Link
                        key={cId}
                        to="/investigate"
                        style={{
                          background: "#0d1824",
                          border: "1px solid var(--accent-teal)",
                          color: "var(--accent-teal)",
                          padding: "3px 8px",
                          borderRadius: 2,
                          fontSize: 9.5,
                          fontFamily: "var(--mono)",
                          fontWeight: 700,
                          textDecoration: "none",
                        }}
                      >
                        {cId} →
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)" }}>
                Select an evidence record to inspect
              </div>
            )}
          </div>

        </div>

      </div>
    </Layout>
  );
}
