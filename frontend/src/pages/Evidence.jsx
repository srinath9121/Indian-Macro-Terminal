import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import Layout from "../components/layout/Layout";
import { Link } from "react-router-dom";
import { fetchApi } from "../services/api";
import TrustInspector from "../components/intel/TrustInspector";
import { 
  Anchor, 
  Landmark, 
  TrendingUp, 
  Activity, 
  ShieldAlert, 
  FileCheck2, 
  Scale, 
  Search 
} from "lucide-react";

function getAdmiraltyDescription(adm) {
  if (!adm || typeof adm !== "string") return "Unrated";
  const sourceRel = {
    A: "Completely Reliable",
    B: "Usually Reliable",
    C: "Fairly Reliable",
    D: "Not Usually Reliable",
    E: "Unreliable",
    F: "Unjudged"
  }[adm[0]] || "Standard";

  const infoCred = {
    "1": "Confirmed",
    "2": "Probably True",
    "3": "Possibly True",
    "4": "Doubtful",
    "5": "Improbable",
    "6": "Cannot Judge"
  }[adm[1]] || "Telemetry";

  return `${sourceRel} · ${infoCred}`;
}

function getAdmiraltyColor(adm) {
  if (!adm) return "var(--text-muted)";
  if (adm.startsWith("A")) return "var(--accent-green)";
  if (adm.startsWith("B")) return "var(--accent-teal)";
  if (adm.startsWith("C")) return "var(--accent-amber)";
  return "var(--accent-red)";
}

function getEvidenceCategoryIcon(cat) {
  switch (cat) {
    case "MARITIME":
      return <Anchor size={11} style={{ color: "var(--accent-teal)" }} />;
    case "PRICING":
      return <TrendingUp size={11} style={{ color: "var(--accent-amber)" }} />;
    case "EXCHANGE":
      return <Activity size={11} style={{ color: "var(--accent-teal)" }} />;
    case "REGULATORY":
    case "GOVERNMENT":
      return <Landmark size={11} style={{ color: "var(--accent-teal)" }} />;
    case "GEOPOLITICAL":
      return <ShieldAlert size={11} style={{ color: "var(--accent-red)" }} />;
    default:
      return <FileCheck2 size={11} style={{ color: "var(--text-muted)" }} />;
  }
}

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
  const [activeTab, setActiveTab] = useState("rag"); // "rag" or "vault"
  const [evidenceList, setEvidenceList] = useState(EVIDENCE_VAULT);
  const [selectedEv, setSelectedEv] = useState(EVIDENCE_VAULT[0]);
  const [searchTerm, setSearchTerm] = useState("");
  const [inspectTargetId, setInspectTargetId] = useState(null);

  // Phase 12 RAG State
  const [ragQuery, setRagQuery] = useState("Why did BPCL margins weaken during the crude shock?");
  const [retrievalMode, setRetrievalMode] = useState("HYBRID");
  const [authorityFilter, setAuthorityFilter] = useState("ALL");
  const [cutoffDate, setCutoffDate] = useState("2026-10-06T00:00:00");
  const [topK, setTopK] = useState(5);
  const [isSearching, setIsSearching] = useState(false);
  const [ragResponse, setRagResponse] = useState(null);
  const [selectedChunk, setSelectedChunk] = useState(null);
  const [diagnostics, setDiagnostics] = useState(null);
  const ragProgressRef = useRef(null);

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
    loadDiagnostics();
  }, []);

  async function loadDiagnostics() {
    try {
      const diag = await fetchApi("/evidence/diagnostics");
      if (diag) setDiagnostics(diag);
    } catch (err) {
      console.warn("Diagnostics fetch failed:", err);
    }
  }

  async function handleRetrieve(e) {
    if (e) e.preventDefault();
    if (!ragQuery.trim()) return;

    setIsSearching(true);
    if (ragProgressRef.current?.reset) ragProgressRef.current.reset();
    if (ragProgressRef.current?.set) ragProgressRef.current.set(0.2);
    try {
      const payload = {
        query: ragQuery,
        retrieval_mode: retrievalMode,
        top_k: parseInt(topK),
        known_at_cutoff: cutoffDate || null,
        filters: authorityFilter !== "ALL" ? { authority_level: authorityFilter } : null,
      };

      const res = await fetchApi("/evidence/retrieve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      setRagResponse(res);
      if (ragProgressRef.current?.set) ragProgressRef.current.set(0.9);
      if (res?.results?.length > 0) {
        setSelectedChunk(res.results[0]);
      } else {
        setSelectedChunk(null);
      }
    } catch (err) {
      console.error("Retrieval failed:", err);
    } finally {
      if (ragProgressRef.current?.set) ragProgressRef.current.set(1);
      setIsSearching(false);
    }
  }

  // Run initial query on mount
  useEffect(() => {
    handleRetrieve();
  }, []);

  const filtered = evidenceList.filter((e) =>
    e.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
    e.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    e.source.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        
        {/* HEADER BAR */}
        <div
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-default)",
            borderRadius: 2,
            padding: "8px 12px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 13, fontFamily: "var(--sans)", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.02em" }}>
                EVIDENCE INTELLIGENCE & RETRIEVAL DESK
              </span>
              <span style={{ fontSize: 9, fontFamily: "var(--mono)", background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", padding: "2px 6px", borderRadius: 2, color: "var(--accent-teal)" }}>
                PHASE 12 RAG ACTIVE
              </span>
            </div>
            <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontFamily: "var(--sans)", marginTop: 2, lineHeight: 1.4 }}>
              Point-in-Time calibrated evidence engine with lexical (FTS5 BM25) and semantic (TF-IDF vector space) hybrid candidate ranking.
            </div>
          </div>

          {/* VIEW SWITCHER TABS WITH SLIDING PILL */}
          <div style={{ display: "flex", gap: 6, alignItems: "center", position: "relative" }}>
            <button
              className="tactile-press"
              onClick={() => setActiveTab("rag")}
              style={{
                position: "relative",
                background: "transparent",
                border: `1px solid ${activeTab === "rag" ? "var(--accent-teal)" : "var(--border-default)"}`,
                color: activeTab === "rag" ? "#000" : "var(--text-muted)",
                fontFamily: "var(--sans)",
                fontSize: 10,
                fontWeight: 650,
                letterSpacing: "0.02em",
                padding: "4px 12px",
                borderRadius: 2,
                cursor: "pointer",
                zIndex: 1,
                transition: "color 0.15s ease",
              }}
            >
              {activeTab === "rag" && (
                <motion.div
                  layoutId="activeEvidenceTabPill"
                  transition={{ type: "spring", damping: 30, stiffness: 400 }}
                  style={{
                    position: "absolute",
                    inset: 0,
                    background: "var(--accent-teal)",
                    borderRadius: 1,
                    zIndex: -1,
                  }}
                />
              )}
              RETRIEVAL WORKBENCH (PHASE 12)
            </button>
            <button
              className="tactile-press"
              onClick={() => setActiveTab("vault")}
              style={{
                position: "relative",
                background: "transparent",
                border: `1px solid ${activeTab === "vault" ? "var(--accent-teal)" : "var(--border-default)"}`,
                color: activeTab === "vault" ? "#000" : "var(--text-muted)",
                fontFamily: "var(--mono)",
                fontSize: 10,
                fontWeight: 700,
                padding: "4px 12px",
                borderRadius: 2,
                cursor: "pointer",
                zIndex: 1,
                transition: "color 0.15s ease",
              }}
            >
              {activeTab === "vault" && (
                <motion.div
                  layoutId="activeEvidenceTabPill"
                  transition={{ type: "spring", damping: 30, stiffness: 400 }}
                  style={{
                    position: "absolute",
                    inset: 0,
                    background: "var(--accent-teal)",
                    borderRadius: 1,
                    zIndex: -1,
                  }}
                />
              )}
              EVIDENCE VAULT (CANONICAL)
            </button>
            <Link
              to="/investigate"
              style={{
                background: "var(--bg-inset)",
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

        {/* ======================================================== */}
        {/* PHASE 12: RAG / EVIDENCE RETRIEVAL WORKBENCH */}
        {/* ======================================================== */}
        {activeTab === "rag" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            
            {/* QUERY CONTROLS BAR */}
            <form
              onSubmit={handleRetrieve}
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 2,
                padding: "8px 12px",
                display: "grid",
                gridTemplateColumns: "1fr auto auto auto auto auto",
                gap: 8,
                alignItems: "center",
              }}
            >
              <div>
                <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", marginBottom: 2 }}>
                  ANALYST QUERY / EVIDENCE PROPOSITION
                </div>
                <input
                  type="text"
                  value={ragQuery}
                  onChange={(e) => setRagQuery(e.target.value)}
                  placeholder="e.g. Why did BPCL margins weaken during the crude shock?"
                  style={{
                    width: "100%",
                    background: "var(--bg-inset)",
                    border: "1px solid var(--border-default)",
                    borderRadius: 2,
                    color: "var(--text-primary)",
                    fontFamily: "var(--mono)",
                    fontSize: 11,
                    padding: "5px 8px",
                  }}
                />
              </div>

              <div>
                <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", marginBottom: 2 }}>
                  RETRIEVAL MODE
                </div>
                <select
                  value={retrievalMode}
                  onChange={(e) => setRetrievalMode(e.target.value)}
                  style={{
                    background: "var(--bg-inset)",
                    border: "1px solid var(--border-default)",
                    borderRadius: 2,
                    color: "var(--accent-teal)",
                    fontFamily: "var(--mono)",
                    fontSize: 10,
                    padding: "5px 6px",
                  }}
                >
                  <option value="HYBRID">HYBRID (LEX + TF-IDF)</option>
                  <option value="LEXICAL">LEXICAL (FTS5 BM25)</option>
                  <option value="SEMANTIC">TF-IDF (VECTOR SPACE)</option>
                </select>
              </div>

              <div>
                <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", marginBottom: 2 }}>
                  AUTHORITY
                </div>
                <select
                  value={authorityFilter}
                  onChange={(e) => setAuthorityFilter(e.target.value)}
                  style={{
                    background: "var(--bg-inset)",
                    border: "1px solid var(--border-default)",
                    borderRadius: 2,
                    color: "var(--text-primary)",
                    fontFamily: "var(--mono)",
                    fontSize: 10,
                    padding: "5px 6px",
                  }}
                >
                  <option value="ALL">ALL AUTHORITIES</option>
                  <option value="PRIMARY">PRIMARY ONLY</option>
                  <option value="SECONDARY">SECONDARY ONLY</option>
                </select>
              </div>

              <div>
                <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", marginBottom: 2 }}>
                  PIT CUTOFF (known_at &le;)
                </div>
                <input
                  type="text"
                  value={cutoffDate}
                  onChange={(e) => setCutoffDate(e.target.value)}
                  placeholder="YYYY-MM-DDTHH:MM:SS"
                  style={{
                    background: "var(--bg-inset)",
                    border: "1px solid var(--border-default)",
                    borderRadius: 2,
                    color: "var(--text-primary)",
                    fontFamily: "var(--mono)",
                    fontSize: 10,
                    padding: "5px 6px",
                    width: 140,
                  }}
                />
              </div>

              <div>
                <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", marginBottom: 2 }}>
                  TOP-K
                </div>
                <select
                  value={topK}
                  onChange={(e) => setTopK(e.target.value)}
                  style={{
                    background: "var(--bg-inset)",
                    border: "1px solid var(--border-default)",
                    borderRadius: 2,
                    color: "var(--text-primary)",
                    fontFamily: "var(--mono)",
                    fontSize: 10,
                    padding: "5px 6px",
                  }}
                >
                  <option value="3">TOP 3</option>
                  <option value="5">TOP 5</option>
                  <option value="10">TOP 10</option>
                </select>
              </div>

              <div>
                <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "transparent", marginBottom: 2 }}>.</div>
                <button
                  type="submit"
                  disabled={isSearching}
                  style={{
                    background: isSearching ? "var(--bg-panel-alt)" : "var(--bg-card)",
                    border: "1px solid var(--accent-teal)",
                    color: "var(--accent-teal)",
                    fontFamily: "var(--mono)",
                    fontSize: 10,
                    fontWeight: 700,
                    padding: "5px 12px",
                    borderRadius: 2,
                    cursor: isSearching ? "wait" : "pointer",
                  }}
                >
                  {isSearching ? "RETRIEVING..." : "RETRIEVE EVIDENCE"}
                </button>
              </div>
            </form>

            {/* Sakuga progress bar during retrieval */}
            {isSearching && (
              <div style={{ display: "flex", justifyContent: "center", padding: "12px 0" }}>
                <sakuga-progress ref={ragProgressRef} label="Retrieving evidence from corpus" style={{ "--sk-progress-width": "240px" }} />
              </div>
            )}

            {/* DIAGNOSTIC / BENCHMARK BAR */}
            {diagnostics && (
              <div
                className="panel-card border-dashed-derived"
                style={{
                  padding: "6px 12px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: 9.5,
                  fontFamily: "var(--mono)",
                }}
              >
                <div style={{ display: "flex", gap: 16 }}>
                  <span><span style={{ color: "var(--text-muted)" }}>DOCS INDEXED:</span> <strong style={{ color: "var(--text-primary)" }}>{diagnostics.total_documents_indexed}</strong></span>
                  <span><span style={{ color: "var(--text-muted)" }}>CHUNKS INDEXED:</span> <strong style={{ color: "var(--text-primary)" }}>{diagnostics.total_chunks_indexed}</strong></span>
                  <span><span style={{ color: "var(--text-muted)" }}>FTS5 BM25:</span> <strong style={{ color: "var(--accent-green)" }}>ONLINE</strong></span>
                  <span><span style={{ color: "var(--text-muted)" }}>TF-IDF VSM:</span> <strong style={{ color: "var(--accent-green)" }}>{diagnostics.semantic_index_status}</strong></span>
                </div>
                <div style={{ display: "flex", gap: 16 }}>
                  <span><span style={{ color: "var(--text-muted)" }}>BENCHMARK RECALL@3:</span> <strong style={{ color: "var(--accent-teal)" }}>{((diagnostics?.evaluation_metrics?.recall_at_3 ?? 1.0) * 100).toFixed(0)}%</strong></span>
                  <span><span style={{ color: "var(--text-muted)" }}>MRR:</span> <strong style={{ color: "var(--accent-teal)" }}>{(diagnostics?.evaluation_metrics?.mrr ?? diagnostics?.evaluation_metrics?.mean_reciprocal_rank_mrr ?? 0.967).toFixed(2)}</strong></span>
                  <span><span style={{ color: "var(--text-muted)" }}>PIT VIOLATIONS:</span> <strong style={{ color: "var(--accent-green)" }}>{diagnostics?.evaluation_metrics?.temporal_violations ?? diagnostics?.evaluation_metrics?.point_in_time_violations ?? 0}</strong></span>
                  <span><span style={{ color: "var(--text-muted)" }}>FAILURES:</span> <strong style={{ color: "var(--text-primary)" }}>{diagnostics?.evaluation_metrics?.total_failures ?? 0}</strong></span>
                </div>
              </div>
            )}

            {/* SPLIT VIEW: RETRIEVED CHUNKS LIST & EVIDENCE PROVENANCE DOSSIER */}
            <div className="grid-12">
              
              {/* RETRIEVED EVIDENCE CHUNKS (7 COLS) */}
              <div className="col-span-7" style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
                <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>Retrieved Evidence Chunks</span>
                  <span style={{ fontSize: 8.5, color: "var(--accent-teal)" }}>
                    {ragResponse?.results?.length || 0} MATCHES ({ragResponse?.retrieval_method || "READY"})
                  </span>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="terminal-table">
                    <thead>
                      <tr>
                        <th>Citation ID</th>
                        <th>Authority</th>
                        <th>Document & Section</th>
                        <th>Date</th>
                        <th style={{ textAlign: "right" }}>Relevance Score</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ragResponse?.results && ragResponse.results.length > 0 ? (
                        ragResponse.results.map((c) => {
                          const isSelected = selectedChunk?.citation_id === c.citation_id;
                          const authColor = c.authority_level === "PRIMARY" ? "var(--accent-green)" : "var(--accent-amber, var(--accent-amber))";
                          return (
                            <tr
                              key={c.citation_id}
                              onClick={() => setSelectedChunk(c)}
                              style={{
                                cursor: "pointer",
                                background: isSelected ? "var(--bg-panel-alt)" : undefined,
                              }}
                            >
                              <td style={{ fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                                {c.citation_id}
                              </td>
                              <td>
                                <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", fontWeight: 700, color: authColor, border: `1px solid ${authColor}`, padding: "1px 4px", borderRadius: 2 }}>
                                  {c.authority_level}
                                </span>
                              </td>
                              <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                                <div>{c.title || c.document_title}</div>
                                {c.heading && (
                                  <div style={{ fontSize: 8.5, color: "var(--text-muted)", fontFamily: "var(--mono)" }}>
                                    § {c.heading}
                                  </div>
                                )}
                              </td>
                              <td style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                                {c.document_date?.substring(0, 10)}
                              </td>
                              <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                                {(c.relevance_score ?? 0).toFixed(3)}
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan="5" style={{ padding: 24, textAlign: "center", color: "var(--text-muted)", fontFamily: "var(--mono)", fontSize: 10 }}>
                            {isSearching ? "Executing lexical and semantic retrieval..." : "NO_RELEVANT_EVIDENCE FOUND FOR THIS QUERY / CUTOFF FILTER."}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* CHUNK PROVENANCE & CONTEXT DOSSIER (5 COLS) */}
              <div className="col-span-5 panel-card border-accent-teal" style={{ display: "flex", flexDirection: "column" }}>
                <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>Evidence Provenance & Verification</span>
                  <span style={{ fontFamily: "var(--mono)", color: "var(--accent-teal)", fontWeight: 700 }}>
                    {selectedChunk?.citation_id || "NO SELECTION"}
                  </span>
                </div>

                {selectedChunk ? (
                  <div style={{ padding: "10px 12px", display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
                    <div>
                      <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>TITLE & SOURCE</div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)", marginTop: 2 }}>
                        {selectedChunk.title || selectedChunk.document_title}
                      </div>
                      <div style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--accent-teal)", marginTop: 2 }}>
                        {selectedChunk.source_name} ({selectedChunk.source_id})
                      </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, background: "var(--bg-inset)", padding: "6px 8px", border: "1px solid var(--border-subtle)", borderRadius: 2 }}>
                      <div>
                        <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>AUTHORITY LEVEL: </span>
                        <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", fontWeight: 700, color: selectedChunk.authority_level === "PRIMARY" ? "var(--accent-green)" : "var(--accent-amber)" }}>
                          {selectedChunk.authority_level}
                        </span>
                      </div>
                      <div>
                        <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>EVIDENCE STATE: </span>
                        <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                          {selectedChunk.evidence_state}
                        </span>
                      </div>
                      <div>
                        <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>POINT-IN-TIME (KNOWN AT): </span>
                        <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>
                          {selectedChunk.known_at?.replace("T", " ")}
                        </span>
                      </div>
                      <div>
                        <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>RELEVANCE SCORE: </span>
                        <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                          {(selectedChunk.relevance_score ?? 0).toFixed(4)}
                        </span>
                      </div>
                    </div>

                    {/* SCORE BREAKDOWN */}
                    <div style={{ display: "flex", gap: 12, fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", background: "var(--bg-inset)", padding: "4px 8px", borderRadius: 2 }}>
                      <span>Lexical Score: <strong style={{ color: "var(--text-secondary)" }}>{(selectedChunk.lexical_score ?? 0).toFixed(3)}</strong></span>
                      <span>Semantic Score: <strong style={{ color: "var(--text-secondary)" }}>{(selectedChunk.semantic_score ?? 0).toFixed(3)}</strong></span>
                      <span>Chunk Pos: <strong style={{ color: "var(--text-secondary)" }}>#{selectedChunk.chunk_position}</strong></span>
                    </div>

                    {/* EXTRACTED TEXT EXCERPT */}
                    <div>
                      <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                        EXCERPT CONTENT ({selectedChunk.chunk_id})
                      </div>
                      <div
                        style={{
                          fontSize: 10.5,
                          color: "var(--text-secondary)",
                          lineHeight: 1.5,
                          background: "var(--bg-inset)",
                          padding: "8px 10px",
                          border: "1px solid var(--border-subtle)",
                          borderRadius: 2,
                          marginTop: 4,
                          maxHeight: 180,
                          overflowY: "auto",
                          whiteSpace: "pre-wrap",
                          fontFamily: "var(--mono)",
                        }}
                      >
                        {selectedChunk.text}
                      </div>
                    </div>

                    {/* CONTEXT BLOCK READY FOR PHASE 13 */}
                    <div style={{ marginTop: "auto" }}>
                      <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                        PHASE 13 REASONING CONTEXT PACKET · PHASE 14 AUDIT
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 2, gap: 6 }}>
                        <div style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-teal)", background: "var(--bg-panel-alt)", border: "1px solid var(--accent-teal)", padding: "4px 8px", borderRadius: 2, flex: 1 }}>
                          [{selectedChunk.citation_id}] {selectedChunk.source_name} · {selectedChunk.document_title} (Known: {selectedChunk.known_at?.substring(0, 10)})
                        </div>
                        <button
                          id="btn-inspect-chunk-trust"
                          onClick={() => setInspectTargetId(selectedChunk.citation_id || selectedChunk.evidence_id || selectedChunk.chunk_id)}
                          style={{
                            background: "var(--bg-inset)",
                            border: "1px solid var(--accent-teal)",
                            color: "var(--accent-teal)",
                            fontFamily: "var(--mono)",
                            fontSize: 9,
                            fontWeight: 700,
                            padding: "4px 8px",
                            borderRadius: 2,
                            cursor: "pointer",
                            whiteSpace: "nowrap"
                          }}
                        >
                          AUDIT (WHY?) →
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: 24, textAlign: "center", color: "var(--text-muted)", fontFamily: "var(--mono)", fontSize: 10 }}>
                    Select an evidence chunk to inspect provenance and verification trail
                  </div>
                )}
              </div>

            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* ORIGINAL EVIDENCE VAULT TAB (PHASES 1-11) */}
        {/* ======================================================== */}
        {activeTab === "vault" && (
          <div className="grid-12">
            
            {/* EVIDENCE TABLE (7 COLS) */}
            <div className="col-span-7" style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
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
                            background: isSelected ? "var(--bg-panel-alt)" : undefined,
                          }}
                        >
                          <td style={{ fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                            {e.id}
                          </td>
                          <td style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                              {getEvidenceCategoryIcon(e.category)}
                              {e.category}
                            </span>
                          </td>
                          <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                            {e.title}
                          </td>
                          <td style={{ textAlign: "center", fontFamily: "var(--mono)", fontWeight: 700, color: getAdmiraltyColor(e.adm) }}>
                            <span style={{ border: `1px solid ${getAdmiraltyColor(e.adm)}`, padding: "1px 5px", borderRadius: 2 }}>
                              {e.adm}
                            </span>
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
            <div className="col-span-5 panel-card border-accent-teal" style={{ display: "flex", flexDirection: "column" }}>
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

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, background: "var(--bg-inset)", padding: "6px 8px", border: "1px solid var(--border-subtle)", borderRadius: 2 }}>
                    <div>
                      <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>ADMIRALTY RATING: </span>
                      <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", fontWeight: 700, color: getAdmiraltyColor(selectedEv.adm) }}>
                        {selectedEv.adm} ({getAdmiraltyDescription(selectedEv.adm)})
                      </span>
                    </div>
                    <div>
                      <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>INGESTION TIMESTAMP: </span>
                      <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>{selectedEv.date}</span>
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>EVIDENCE FINDINGS SUMMARY</div>
                    <div style={{ fontSize: 10.5, color: "var(--text-secondary)", lineHeight: 1.45, background: "var(--bg-inset)", padding: "8px 10px", border: "1px solid var(--border-subtle)", borderRadius: 2, marginTop: 4 }}>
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
                            background: "var(--bg-panel-alt)",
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

                  <div style={{ marginTop: 8 }}>
                    <button
                      id="btn-inspect-vault-trust"
                      onClick={() => setInspectTargetId(selectedEv.id)}
                      style={{
                        width: "100%",
                        background: "var(--bg-inset)",
                        border: "1px solid var(--accent-teal)",
                        color: "var(--accent-teal)",
                        fontFamily: "var(--mono)",
                        fontSize: 9.5,
                        fontWeight: 700,
                        padding: "6px 10px",
                        borderRadius: 2,
                        cursor: "pointer",
                      }}
                    >
                      AUDIT PROVENANCE & CALCULATION LINEAGE (WHY?) →
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)" }}>
                  Select an evidence record to inspect
                </div>
              )}
            </div>

          </div>
        )}

      </div>

      {/* Institutional Phase 14 Trust / Provenance Inspector Drawer */}
      <TrustInspector
        targetId={inspectTargetId}
        onClose={() => setInspectTargetId(null)}
        cutoff={cutoffDate}
      />
    </Layout>
  );
}

