import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import Layout from "../components/layout/Layout";
import { Link } from "react-router-dom";
import { fetchApi } from "../services/api";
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

const formatMetric = (value, digits) => Number.isFinite(value) ? value.toFixed(digits) : "Unavailable";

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

export default function Evidence() {
  const [activeTab, setActiveTab] = useState("rag"); // "rag" or "vault"
  const [evidenceList, setEvidenceList] = useState([]);
  const [selectedEv, setSelectedEv] = useState(null);
  const [vaultStatus, setVaultStatus] = useState("Loading source records...");
  const [searchTerm, setSearchTerm] = useState("");
  const [retrieveStatus, setRetrieveStatus] = useState("");
  const retrievalId = useRef(0);

  // Phase 12 RAG State
  const [ragQuery, setRagQuery] = useState("Why did BPCL margins weaken during the crude shock?");
  const [retrievalMode, setRetrievalMode] = useState("HYBRID");
  const [authorityFilter, setAuthorityFilter] = useState("ALL");
  const [cutoffDate, setCutoffDate] = useState("");
  const [topK, setTopK] = useState(5);
  const [isSearching, setIsSearching] = useState(false);
  const [ragResponse, setRagResponse] = useState(null);
  const [selectedChunk, setSelectedChunk] = useState(null);
  const [diagnostics, setDiagnostics] = useState(null);
  const ragProgressRef = useRef(null);

  useEffect(() => {
    async function loadEvidence() {
      try {
        const res = await fetchApi("/evidence/all");
        if (Array.isArray(res?.evidence)) {
          const mapped = res.evidence.filter(e => typeof e?.id === "string" && typeof e.title === "string" && typeof e.source === "string").map((e) => ({
            id: e.id,
            title: e.title,
            category: e.category,
            adm: null,
            source: e.source,
            date: e.timestamp,
            verified: "UNVERIFIED",
            tone: "amber",
            cases: e.case_tags?.join(", ") || "GENERAL",
            summary: e.observation,
            provenance_type: "UNKNOWN"
          }));
          setEvidenceList(mapped);
          setSelectedEv(mapped[0] || null);
          setVaultStatus(mapped.length ? "" : "No source records returned.");
        } else {
          setVaultStatus("Source records unavailable.");
        }
      } catch (err) {
        setVaultStatus("Source records unavailable.");
      }
    }
    loadEvidence();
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

    const id = ++retrievalId.current;
    setRagResponse(null);
    setSelectedChunk(null);
    setRetrieveStatus("");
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

      if (id !== retrievalId.current) return;
      if (!Array.isArray(res?.results)) {
        setRetrieveStatus("Retrieval unavailable. Retry when the backend responds.");
        return;
      }
      const results = res.results.filter(r => typeof r?.citation_id === "string" && typeof r?.text === "string");
      setRagResponse({ ...res, results });
      setSelectedChunk(results[0] || null);
      if (ragProgressRef.current?.set) ragProgressRef.current.set(0.9);
    } catch (err) {
      if (id === retrievalId.current) setRetrieveStatus("Retrieval unavailable. Retry when the backend responds.");
    } finally {
      if (id === retrievalId.current) {
        if (ragProgressRef.current?.set) ragProgressRef.current.set(1);
        setIsSearching(false);
      }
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
        <div className="terminal-toolbar">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 13, fontFamily: "var(--sans)", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.02em" }}>
                Search and sources
              </span>
            </div>
            <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontFamily: "var(--sans)", marginTop: 2, lineHeight: 1.4 }}>
              Search indexed historical references using FTS5 and TF-IDF. Bundled text and attributed sources are not independently verified publications or live data.
            </div>
          </div>

          {/* VIEW SWITCHER TABS WITH SLIDING PILL */}
          <div style={{ display: "flex", gap: 6, alignItems: "center", position: "relative" }}>
            <button data-terminal-control="tab" type="button" aria-pressed={activeTab === "rag"}
              className="tactile-press"
              onClick={() => setActiveTab("rag")}
              style={{ position: "relative", zIndex: 1 }}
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
              Search
            </button>
            <button data-terminal-control="tab" type="button" aria-pressed={activeTab === "vault"}
              className="tactile-press"
              onClick={() => setActiveTab("vault")}
              style={{ position: "relative", zIndex: 1 }}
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
              Browse sources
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
            <form className="terminal-evidence-form" onSubmit={handleRetrieve}
            >
              <div>
                <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", marginBottom: 2 }}>
                  ANALYST QUERY / EVIDENCE PROPOSITION
                </div>
                <input data-terminal-field aria-label="Evidence question"
                  type="text"
                  value={ragQuery}
                  onChange={(e) => setRagQuery(e.target.value)}
                  placeholder="e.g. Why did BPCL margins weaken during the crude shock?"
                  style={{ width: "100%" }}
                />
              </div>

              <div>
                <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", marginBottom: 2 }}>
                  RETRIEVAL MODE
                </div>
                <select data-terminal-field aria-label="Retrieval mode"
                  value={retrievalMode}
                  onChange={(e) => setRetrievalMode(e.target.value)}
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
                <select data-terminal-field aria-label="Source authority"
                  value={authorityFilter}
                  onChange={(e) => setAuthorityFilter(e.target.value)}
                >
                  <option value="ALL">ALL AUTHORITIES</option>
                  <option value="PRIMARY">PRIMARY ONLY</option>
                  <option value="SECONDARY">SECONDARY ONLY</option>
                </select>
              </div>

              <div>
                <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", marginBottom: 2 }}>
                  PIT CUTOFF (optional, UTC if no zone)
                </div>
                <input data-terminal-field aria-label="Known-at cutoff"
                  type="text"
                  value={cutoffDate}
                  onChange={(e) => setCutoffDate(e.target.value)}
                  placeholder="Date or ISO timestamp"
                  style={{ width: 140 }}
                />
              </div>

              <div>
                <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", marginBottom: 2 }}>
                  TOP-K
                </div>
                <select data-terminal-field aria-label="Result limit"
                  value={topK}
                  onChange={(e) => setTopK(e.target.value)}
                >
                  <option value="3">TOP 3</option>
                  <option value="5">TOP 5</option>
                  <option value="10">TOP 10</option>
                </select>
              </div>

              <div className="terminal-evidence-submit">
                <button data-terminal-control="primary"
                  type="submit"
                  disabled={isSearching}
                >
                  {isSearching ? "Searching…" : "Find evidence"}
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
                  <span><span style={{ color: "var(--text-muted)" }}>DOCS INDEXED:</span> <strong style={{ color: "var(--text-primary)" }}>{diagnostics.total_indexed_documents ?? "Unavailable"}</strong></span>
                  <span><span style={{ color: "var(--text-muted)" }}>CHUNKS INDEXED:</span> <strong style={{ color: "var(--text-primary)" }}>{diagnostics.total_indexed_chunks ?? "Unavailable"}</strong></span>
                  <span><span style={{ color: "var(--text-muted)" }}>FTS5 BM25:</span> <strong style={{ color: "var(--accent-green)" }}>{diagnostics.lexical_index_type || "Unavailable"}</strong></span>
                  <span><span style={{ color: "var(--text-muted)" }}>TF-IDF VSM:</span> <strong style={{ color: "var(--accent-green)" }}>{diagnostics.semantic_index_type || "Unavailable"}</strong></span>
                </div>
                <div style={{ display: "flex", gap: 16 }}>
                  <span><span style={{ color: "var(--text-muted)" }}>BENCHMARK RECALL@3:</span> <strong style={{ color: "var(--accent-teal)" }}>{Number.isFinite(diagnostics?.evaluation_metrics?.recall_at_3) ? ((diagnostics.evaluation_metrics.recall_at_3) * 100).toFixed(0) + "%" : "Unavailable"}</strong></span>
                  <span><span style={{ color: "var(--text-muted)" }}>MRR:</span> <strong style={{ color: "var(--accent-teal)" }}>{formatMetric(diagnostics?.evaluation_metrics?.mrr ?? diagnostics?.evaluation_metrics?.mean_reciprocal_rank_mrr, 2)}</strong></span>
                  <span><span style={{ color: "var(--text-muted)" }}>PIT VIOLATIONS:</span> <strong style={{ color: "var(--accent-green)" }}>{diagnostics?.evaluation_metrics?.temporal_violations ?? diagnostics?.evaluation_metrics?.point_in_time_violations ?? "Unavailable"}</strong></span>
                  <span><span style={{ color: "var(--text-muted)" }}>FAILURES:</span> <strong style={{ color: "var(--text-primary)" }}>{diagnostics?.evaluation_metrics?.total_failures ?? "Unavailable"}</strong></span>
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
                    {ragResponse ? ragResponse.results.length : "—"} MATCHES ({ragResponse?.ranking_method || (isSearching ? "SEARCHING" : "UNAVAILABLE")})
                  </span>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="terminal-table">
                    <thead>
                      <tr>
                        <th>Citation ID</th>
                        <th>Attributed authority</th>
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
                                {formatMetric(c.relevance_score, 3)}
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan="5" style={{ padding: 24, textAlign: "center", color: "var(--text-muted)", fontFamily: "var(--mono)", fontSize: 10 }}>
                            {isSearching ? "Executing lexical and semantic retrieval..." : retrieveStatus || "No indexed references match this query / cutoff."}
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
                  <span>Indexed Reference Details</span>
                  <span style={{ fontFamily: "var(--mono)", color: "var(--accent-teal)", fontWeight: 700 }}>
                    {selectedChunk?.citation_id || "NO SELECTION"}
                  </span>
                </div>

                {selectedChunk ? (
                  <div style={{ padding: "10px 12px", display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
                    <div>
                      <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>TITLE & ATTRIBUTED SOURCE</div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)", marginTop: 2 }}>
                        {selectedChunk.title || selectedChunk.document_title}
                      </div>
                      <div style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--accent-teal)", marginTop: 2 }}>
                        {selectedChunk.source_name || "Source not recorded"}
                        {typeof selectedChunk.source_reference === "string" && /^https?:\/\//i.test(selectedChunk.source_reference) &&
                          <a href={selectedChunk.source_reference} target="_blank" rel="noreferrer"> · Unverified source reference</a>}
                      </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, background: "var(--bg-inset)", padding: "6px 8px", border: "1px solid var(--border-subtle)", borderRadius: 2 }}>
                      <div>
                        <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>ATTRIBUTED AUTHORITY: </span>
                        <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", fontWeight: 700, color: selectedChunk.authority_level === "PRIMARY" ? "var(--accent-green)" : "var(--accent-amber)" }}>
                          {selectedChunk.authority_level}
                        </span>
                      </div>
                      <div>
                        <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>VERIFICATION STATE: </span>
                        <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                          UNVERIFIED INDEXED REFERENCE
                        </span>
                      </div>
                      <div>
                        <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>RECORDED KNOWN-AT: </span>
                        <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>
                          {selectedChunk.known_at?.replace("T", " ")}
                        </span>
                      </div>
                      <div>
                        <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>RELEVANCE SCORE: </span>
                        <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                          {formatMetric(selectedChunk.relevance_score, 4)}
                        </span>
                      </div>
                    </div>

                    {/* SCORE BREAKDOWN */}
                    <div style={{ display: "flex", gap: 12, fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", background: "var(--bg-inset)", padding: "4px 8px", borderRadius: 2 }}>
                      <span>Lexical Score: <strong style={{ color: "var(--text-secondary)" }}>{formatMetric(selectedChunk.lexical_score, 3)}</strong></span>
                      <span>Semantic Score: <strong style={{ color: "var(--text-secondary)" }}>{formatMetric(selectedChunk.semantic_score, 3)}</strong></span>
                      <span>Chunk Pos: <strong style={{ color: "var(--text-secondary)" }}>#{selectedChunk.chunk_position}</strong></span>
                    </div>

                    {/* EXTRACTED TEXT EXCERPT */}
                    <div>
                      <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                        UNVERIFIED INDEXED EXCERPT ({selectedChunk.chunk_id})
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
                        INDEXED REFERENCE (NOT VERIFIED)
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 2, gap: 6 }}>
                        <div style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-teal)", background: "var(--bg-panel-alt)", border: "1px solid var(--accent-teal)", padding: "4px 8px", borderRadius: 2, flex: 1 }}>
                          [{selectedChunk.citation_id}] {selectedChunk.source_name} · {selectedChunk.title || selectedChunk.document_title} (Known: {selectedChunk.known_at?.substring(0, 10)})
                        </div>

                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: 24, textAlign: "center", color: "var(--text-muted)", fontFamily: "var(--mono)", fontSize: 10 }}>
                    Select an indexed reference to inspect its recorded attribution.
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
                <span>Bundled Source Records (Unverified)</span>
                <span style={{ fontSize: 8.5, color: "var(--accent-teal)" }}>{vaultStatus ? "—" : filtered.length} RECORDS</span>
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
                    {vaultStatus && <tr><td colSpan="5">{vaultStatus}</td></tr>}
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
                              {e.adm || "Unrated"}
                            </span>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-amber)" }}>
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
                <span>Bundled Record Details</span>
                <span style={{ fontFamily: "var(--mono)", color: "var(--accent-teal)", fontWeight: 700 }}>
                  {selectedEv?.id}
                </span>
              </div>

              {selectedEv ? (
                <div style={{ padding: "10px 12px", display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
                  <div>
                    <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>TITLE & ATTRIBUTED SOURCE</div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)", marginTop: 2 }}>
                      {selectedEv.title}
                    </div>
                    <div style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--accent-teal)", marginTop: 2 }}>
                      Origin: {selectedEv.source}
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, background: "var(--bg-inset)", padding: "6px 8px", border: "1px solid var(--border-subtle)", borderRadius: 2 }}>
                    <div>
                      <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>VERIFICATION: </span>
                      <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", fontWeight: 700, color: getAdmiraltyColor(selectedEv.adm) }}>
                        UNVERIFIED
                      </span>
                    </div>
                    <div>
                      <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>RECORDED DATE: </span>
                      <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>{selectedEv.date}</span>
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>UNVERIFIED STORED CLAIM</div>
                    <div style={{ fontSize: 10.5, color: "var(--text-secondary)", lineHeight: 1.45, background: "var(--bg-inset)", padding: "8px 10px", border: "1px solid var(--border-subtle)", borderRadius: 2, marginTop: 4 }}>
                      {selectedEv.summary}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>RECORDED CASE TAGS</div>
                    <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                      {selectedEv.cases.split(", ").map((cId) => (
                        <span key={cId} style={{ color: "var(--text-muted)" }}>{cId}</span>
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
        )}

      </div>

    </Layout>
  );
}

