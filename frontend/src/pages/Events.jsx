import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import Layout from "../components/layout/Layout";
import { Link } from "react-router-dom";
import { 
  Anchor, 
  Landmark, 
  ShieldAlert, 
  Flame, 
  Scale, 
  AlertTriangle,
  Globe
} from "lucide-react";

const EVENT_CATEGORIES = [
  "ALL",
  "COMMODITY_SUPPLY",
  "MONETARY_POLICY",
  "SHIPPING_LOGISTICS",
  "CONFLICT",
  "TRADE_POLICY",
  "SANCTIONS"
];

function getCategoryIcon(cat, size = 11) {
  switch (cat) {
    case "COMMODITY_SUPPLY":
      return <Flame size={size} style={{ color: "var(--accent-amber)" }} />;
    case "MONETARY_POLICY":
      return <Landmark size={size} style={{ color: "var(--accent-teal)" }} />;
    case "SHIPPING_LOGISTICS":
      return <Anchor size={size} style={{ color: "#38bdf8" }} />;
    case "CONFLICT":
      return <ShieldAlert size={size} style={{ color: "var(--accent-red)" }} />;
    case "TRADE_POLICY":
      return <Scale size={size} style={{ color: "var(--accent-teal)" }} />;
    case "SANCTIONS":
      return <AlertTriangle size={size} style={{ color: "var(--accent-amber)" }} />;
    default:
      return <Globe size={size} style={{ color: "var(--text-muted)" }} />;
  }
}

function reportedDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T.*(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)) return "Date unavailable";
  const time = Date.parse(value);
  const day = new Date(value.slice(0, 10) + "T00:00:00Z");
  if (!Number.isFinite(time) || time > Date.now() || !Number.isFinite(day.getTime())
      || day.toISOString().slice(0, 10) !== value.slice(0, 10)) return "Date unavailable";
  return value.length === 10 ? value : new Date(time).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

export default function Events() {
  const [filter, setFilter] = useState("ALL");
  const [indiaFilter, setIndiaFilter] = useState("ALL");
  const [eventsList, setEventsList] = useState([]);
  const [clusters, setClusters] = useState([]);
  const [diagnostics, setDiagnostics] = useState(null);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [feedError, setFeedError] = useState(false);

  // Fetch events, clusters and diagnostics
  const loadData = (refresh = false) => {
    setLoading(true);
    setFeedError(false);
    fetch(refresh ? "/api/events?refresh=true" : "/api/events")
      .then((res) => {
        if (!res.ok) throw new Error("Events unavailable");
        return res.json();
      })
      .then((data) => {
        if (!Array.isArray(data?.events)) throw new Error("Invalid events payload");
        setEventsList(data.events);
        setSelectedEvent(data.events[0] ?? null);
      })
      .catch((err) => {
        console.error("Events fetch failed:", err);
        setEventsList([]);
        setSelectedEvent(null);
        setFeedError(true);
      })
      .finally(() => setLoading(false));

    fetch("/api/events/clusters")
      .then((res) => res.ok ? res.json() : Promise.reject(new Error("Clusters unavailable")))
      .then((data) => setClusters(Array.isArray(data?.clusters) ? data.clusters : []))
      .catch(() => setClusters([]));

    fetch("/api/events/diagnostics")
      .then((res) => res.ok ? res.json() : Promise.reject(new Error("Diagnostics unavailable")))
      .then((data) => setDiagnostics(data ?? null))
      .catch(() => setDiagnostics(null));
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = eventsList.filter((e) => {
    const matchesCat = filter === "ALL" || e.event_type === filter;
    const relLevel = e.india_relevance?.level || "UNKNOWN";
    const matchesIndia = indiaFilter === "ALL" || relLevel === indiaFilter;
    return matchesCat && matchesIndia;
  });

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingBottom: 24 }}>
        
        {/* TOP STATUS BAR & DIAGNOSTICS */}
        <div className="terminal-toolbar">
          <div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.04em" }}>
              Feed diagnostics
            </div>
            <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontFamily: "var(--sans)", marginTop: 2 }}>
              Article-to-event deduplication · Multi-factor India relevance · Point-in-time provenance · Non-causal co-movement
            </div>
          </div>

          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            {diagnostics && (
              <div style={{ display: "flex", gap: 10, fontFamily: "var(--mono)", fontSize: 9.5, color: "var(--text-secondary)" }}>
                <span>EVENTS: <strong style={{ color: "var(--text-primary)" }}>{diagnostics.total_events}</strong></span>
                <span>DUPES FILTERED: <strong style={{ color: "var(--accent-teal)" }}>{diagnostics.duplicate_articles_filtered}</strong></span>
                <span>INDIA RELEVANT: <strong style={{ color: "var(--accent-amber)" }}>{diagnostics.india_relevant_count}</strong></span>
                <span>INTENSITY: <strong style={{ color: diagnostics.intensity_status === "NORMAL" ? "var(--accent-green)" : "var(--accent-amber)" }}>{diagnostics.intensity_status}</strong></span>
              </div>
            )}
            <button data-terminal-control="secondary" type="button"
              onClick={() => loadData(true)}
              disabled={loading}
            >
              Refresh feed
            </button>
          </div>
        </div>

        {/* NON-CAUSAL DISCLAIMER BANNER */}
        <div
          style={{
            background: "var(--bg-inset)",
            border: "1px solid var(--border-subtle)",
            borderRadius: 2,
            padding: "5px 10px",
            fontSize: 9,
            fontFamily: "var(--mono)",
            color: "var(--accent-teal)",
            display: "flex",
            justifyContent: "space-between"
          }}
        >
          <span>
            [METHODOLOGY NOTE]: Events do NOT claim to have caused market moves. All displayed market observations represent contemporaneous temporal co-movement only.
          </span>
          <span>Report date is not the event occurrence time.</span>
        </div>

        {/* FILTER TOOLBAR WITH SLIDING PILLS */}
        <div
          style={{
            background: "var(--bg-inset)",
            border: "1px solid var(--border-default)",
            borderRadius: 2,
            padding: "6px 10px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8
          }}
        >
          {/* CATEGORY BUTTONS WITH SLIDING PILL */}
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}>
            <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)", marginRight: 4 }}>
              TAXONOMY:
            </span>
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap", position: "relative" }}>
              {EVENT_CATEGORIES.map((cat) => {
                const isActive = filter === cat;
                return (
                  <button data-terminal-control="tab" type="button" aria-pressed={isActive}
                    key={cat}
                    className="tactile-press"
                    onClick={() => setFilter(cat)}
                    style={{ position: "relative", zIndex: 1, display: "inline-flex", alignItems: "center", gap: 4 }}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="activeEventCatPill"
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
                    {cat !== "ALL" && getCategoryIcon(cat, 10)}
                    {cat.replace("_", " ")}
                  </button>
                );
              })}
            </div>
          </div>

          {/* INDIA RELEVANCE FILTER WITH SLIDING PILL */}
          <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
            <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
              INDIA RELEVANCE:
            </span>
            <div style={{ display: "flex", gap: 4, position: "relative" }}>
              {["ALL", "HIGH", "MEDIUM"].map((lvl) => {
                const isActive = indiaFilter === lvl;
                return (
                  <button data-terminal-control="tab" type="button" aria-pressed={isActive}
                    key={lvl}
                    className="tactile-press"
                    onClick={() => setIndiaFilter(lvl)}
                    style={{ position: "relative", zIndex: 1 }}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="activeEventIndiaPill"
                        transition={{ type: "spring", damping: 30, stiffness: 400 }}
                        style={{
                          position: "absolute",
                          inset: 0,
                          background: "var(--accent-amber)",
                          borderRadius: 1,
                          zIndex: -1,
                        }}
                      />
                    )}
                    {lvl}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* MAIN WORKSPACE GRID: 7-COL RADAR + 5-COL INSPECTOR */}
        <div className="events-workspace-grid">
          
          {/* LEFT: GLOBAL EVENT RADAR TABLE */}
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
            <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>Global Event Surveillance Radar ({filtered.length})</span>
              <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-amber)" }}>
                {loading ? "Loading reports" : feedError ? "Feed unavailable" : eventsList.length ? "Cached report snapshot" : "No reports returned"}
              </span>
            </div>

            <div style={{ overflowX: "auto", maxHeight: 680 }}>
              <table className="terminal-table">
                <thead>
                  <tr>
                    <th>Reported / seen date / ID</th>
                    <th>Canonical Event</th>
                    <th>Type / Subtype</th>
                    <th style={{ textAlign: "center" }}>India Rel.</th>
                    <th style={{ textAlign: "center" }}>Severity</th>
                    <th style={{ textAlign: "center" }}>Sources</th>
                    <th style={{ textAlign: "right" }}>Inspect</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: "center", padding: 20, color: "var(--text-muted)", fontFamily: "var(--mono)", fontSize: 10 }}>
                        {loading ? "Loading reports..." : feedError ? "Event feed unavailable." : eventsList.length ? "No events match current filter." : "No reports returned; current coverage is unknown."}
                      </td>
                    </tr>
                  ) : (
                    filtered.map((e) => {
                      const isSelected = selectedEvent?.event_id === e.event_id;
                      const rel = e.india_relevance || {};
                      const relColor = rel.level === "HIGH" ? "var(--accent-red)" : rel.level === "MEDIUM" ? "var(--accent-amber)" : "var(--text-muted)";
                      const sevColor = e.severity === "CRITICAL" ? "var(--accent-red)" : e.severity === "HIGH" ? "var(--accent-amber)" : e.severity === "WATCH" ? "var(--accent-teal)" : "var(--text-muted)";
                      
                      return (
                        <tr
                          key={e.event_id}
                          className="tactile-row"
                          onClick={() => setSelectedEvent(e)}
                          style={{
                            background: isSelected ? "var(--bg-inset)" : undefined,
                            boxShadow: isSelected ? "inset 2px 0 0 var(--accent-teal)" : undefined,
                            cursor: "pointer"
                          }}
                        >
                          <td style={{ fontFamily: "var(--mono)", fontSize: 9.5, color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                            <div>{reportedDate(e.event_timestamp)}</div>
                            <div style={{ fontSize: 8, color: "var(--text-muted)" }}>{e.event_id}</div>
                          </td>

                          <td style={{ maxWidth: 280 }}>
                            <div style={{ fontWeight: 600, color: "var(--text-primary)", fontSize: 10.5, lineHeight: 1.3 }}>
                              {e.title}
                            </div>
                            {e.market_context?.temporal_co_movement_note && (
                              <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-teal)", marginTop: 2 }}>
                                {e.market_context.temporal_co_movement_note}
                              </div>
                            )}
                          </td>

                          <td>
                            <div style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-teal)", fontWeight: 700, display: "flex", alignItems: "center", gap: 5 }}>
                              {getCategoryIcon(e.event_type, 11)}
                              {e.event_type}
                            </div>
                            <div style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                              {e.event_subtype}
                            </div>
                          </td>

                          <td style={{ textAlign: "center" }}>
                            <span style={{ fontSize: 9, fontFamily: "var(--mono)", fontWeight: 700, color: relColor }}>
                              {rel.level} ({rel.score})
                            </span>
                          </td>

                          <td style={{ textAlign: "center" }}>
                            <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", fontWeight: 700, color: sevColor }}>
                              {e.severity}
                            </span>
                          </td>

                          <td style={{ textAlign: "center", fontFamily: "var(--mono)", fontSize: 9.5 }}>
                            <span style={{ background: "var(--bg-card)", padding: "1px 4px", borderRadius: 2 }}>
                              {e.source_count} {e.source_count > 1 ? "reps" : "rep"}
                            </span>
                          </td>

                          <td style={{ textAlign: "right" }}>
                            <button data-terminal-control="quiet" type="button"
                              onClick={(evt) => {
                                evt.stopPropagation();
                                setSelectedEvent(e);
                              }}
                            >
                              Why it matters
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* RIGHT: WHY? TRUST INSPECTOR & CLUSTERS */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            
            {/* WHY? TRUST INSPECTOR PANEL */}
            {selectedEvent ? (
              <div className="panel-card border-accent-teal" style={{ padding: "10px 12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-default)", paddingBottom: 6, marginBottom: 8 }}>
                  <div style={{ fontFamily: "var(--mono)", fontSize: 11, fontWeight: 700, color: "var(--accent-teal)" }}>
                    WHY? TRUST & EVIDENCE INSPECTOR
                  </div>
                  <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", background: "var(--border-subtle)", padding: "1px 5px", borderRadius: 2 }}>
                    ID: {selectedEvent.event_id}
                  </span>
                </div>

                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-primary)", marginBottom: 8 }}>
                  {selectedEvent.title}
                </div>

                {/* EVIDENCE & CONSENSUS STATE */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 10, background: "var(--bg-inset)", padding: 6, borderRadius: 2 }}>
                  <div>
                    <div style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>CONSENSUS STATE</div>
                    <div style={{ fontSize: 9.5, fontFamily: "var(--mono)", fontWeight: 700, color: selectedEvent.consensus_state === "CONFLICTING_SOURCES" ? "var(--accent-red)" : "var(--accent-green)" }}>
                      {selectedEvent.consensus_state}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>SOURCE QUALITY</div>
                    <div style={{ fontSize: 9.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                      {selectedEvent.source_quality}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>LIFECYCLE / NOVELTY</div>
                    <div style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>
                      {selectedEvent.lifecycle_state} ({selectedEvent.novelty})
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>EVIDENCE STATE</div>
                    <div style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--accent-teal)" }}>
                      {selectedEvent.evidence_state}
                    </div>
                  </div>
                </div>

                {/* INDIA RELEVANCE DEEP-DIVE */}
                <div className="panel-card border-accent-amber" style={{ padding: 6, marginBottom: 8 }}>
                  <div style={{ fontSize: 9, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-amber)", marginBottom: 4 }}>
                    INDIA TRANSMISSION RELEVANCE ({Number.isFinite(selectedEvent.india_relevance?.score) ? `${selectedEvent.india_relevance.score}/100` : "Unavailable"})
                  </div>
                  <div style={{ fontSize: 9, color: "var(--text-secondary)", marginBottom: 6 }}>
                    {selectedEvent.india_relevance?.rationale || "No specific India channel rationale noted."}
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", fontSize: 8.5, fontFamily: "var(--mono)" }}>
                    {selectedEvent.commodities?.length > 0 && (
                      <span style={{ background: "var(--bg-inset)", padding: "1px 4px", borderRadius: 2, color: "var(--accent-amber)" }}>
                        COMMODITY: {selectedEvent.commodities.join(", ")}
                      </span>
                    )}
                    {selectedEvent.currencies?.length > 0 && (
                      <span style={{ background: "var(--bg-inset)", padding: "1px 4px", borderRadius: 2, color: "var(--accent-teal)" }}>
                        FX: {selectedEvent.currencies.join(", ")}
                      </span>
                    )}
                    {selectedEvent.sectors?.length > 0 && (
                      <span style={{ background: "var(--bg-inset)", padding: "1px 4px", borderRadius: 2, color: "var(--accent-green)" }}>
                        SECTORS: {selectedEvent.sectors.slice(0, 3).join(", ")}
                      </span>
                    )}
                  </div>
                </div>

                {/* CITATIONS & SOURCES TABLE */}
                <div style={{ marginBottom: 8 }}>
                  <div style={{ fontSize: 9, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>
                    SOURCE CITATIONS ({selectedEvent.sources?.length || 0})
                  </div>
                  <div style={{ maxHeight: 120, overflowY: "auto", border: "1px solid var(--border-default)", borderRadius: 2 }}>
                    <table className="terminal-table" style={{ fontSize: 8.5 }}>
                      <thead>
                        <tr>
                          <th>Domain</th>
                          <th>Quality</th>
                          <th>Reported Headline</th>
                          <th>Reported / seen date</th>
                          <th style={{ textAlign: "right" }}>URL</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedEvent.sources?.map((s, idx) => (
                          <tr key={idx}>
                            <td style={{ fontFamily: "var(--mono)", color: "var(--accent-teal)" }}>{s.domain || s.source_name}</td>
                            <td style={{ fontFamily: "var(--mono)", fontSize: 8 }}>{s.quality}</td>
                            <td style={{ maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.title}</td>
                            <td style={{ whiteSpace: "nowrap" }}>{reportedDate(s.published_at)}</td>
                            <td style={{ textAlign: "right" }}>
                              {s.url && s.url !== "#" ? (
                                <a href={s.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-teal)", textDecoration: "none" }}>
                                  LINK ↗
                                </a>
                              ) : (
                                <span style={{ color: "var(--text-muted)" }}>Unavailable</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* CROSS-PHASE INTEGRATION LINKS */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, fontSize: 8.5, fontFamily: "var(--mono)", marginBottom: 8 }}>
                  {selectedEvent.anomaly_context && (
                    <div style={{ border: "1px solid var(--border-default)", padding: 4, borderRadius: 2 }}>
                      <div style={{ color: "var(--accent-teal)", fontWeight: 700 }}>PHASE 6 ANOMALY</div>
                      <div style={{ color: "var(--text-secondary)", marginTop: 2 }}>
                        {selectedEvent.anomaly_context.asset}: Composite {selectedEvent.anomaly_context.composite_score} ({selectedEvent.anomaly_context.severity})
                      </div>
                    </div>
                  )}

                  {selectedEvent.scenario_relevance && (
                    <div style={{ border: "1px solid var(--border-default)", padding: 4, borderRadius: 2 }}>
                      <div style={{ color: "var(--accent-amber)", fontWeight: 700 }}>PHASE 7 SCENARIO</div>
                      <div style={{ color: "var(--text-secondary)", marginTop: 2 }}>
                        {selectedEvent.scenario_relevance.applicable_scenario_variable} ({selectedEvent.scenario_relevance.recommended_shock_direction})
                      </div>
                    </div>
                  )}
                </div>

                {/* HISTORICAL ANALOGUE */}
                {selectedEvent.historical_analogue && (
                  <div style={{ background: "var(--bg-inset)", border: "1px solid var(--border-default)", padding: 6, borderRadius: 2, marginBottom: 8, fontSize: 8.5 }}>
                    <div style={{ fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", marginBottom: 2 }}>
                      HISTORICAL ANALOGUE: {selectedEvent.historical_analogue.name}
                    </div>
                    <div style={{ color: "var(--text-secondary)" }}>
                      Shock: {selectedEvent.historical_analogue.historical_shock}
                    </div>
                    <div style={{ color: "var(--text-muted)", fontSize: 8, marginTop: 2 }}>
                      Limitation: {selectedEvent.historical_analogue.limitations}
                    </div>
                  </div>
                )}

                {/* PHASE 10 REACTION INTELLIGENCE LINK */}
                <div style={{ marginTop: 10, marginBottom: 8 }}>
                  <Link
                    to="/transmission"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      background: "rgba(56, 189, 248, 0.08)",
                      border: "1px solid rgba(56, 189, 248, 0.3)",
                      padding: "6px 10px",
                      borderRadius: 2,
                      color: "var(--accent-teal)",
                      textDecoration: "none",
                      fontSize: 9.5,
                      fontFamily: "var(--mono)",
                      fontWeight: 700
                    }}
                  >
                    <span>ANALYZE MARKET REACTION (PHASE 10 EVENT STUDY)</span>
                    <span>PROCEED →</span>
                  </Link>
                </div>

                {/* UNCERTAINTY & METHODOLOGY DISCLAIMER */}
                <div style={{ fontSize: 8, color: "var(--text-muted)", fontFamily: "var(--mono)" }}>
                  CLASSIFICATION: Heuristic NLP pattern matching. Does not assert ground-truth field audit.
                </div>

              </div>
            ) : (
              <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: 20, textAlign: "center", color: "var(--text-muted)", fontFamily: "var(--mono)", fontSize: 10 }}>
                Select an event from the radar to inspect evidence and provenance.
              </div>
            )}

            {/* EVENT CLUSTERS CARD */}
            {clusters.length > 0 && (
              <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "8px 10px" }}>
                <div style={{ fontFamily: "var(--mono)", fontSize: 10, fontWeight: 700, color: "var(--text-primary)", borderBottom: "1px solid var(--border-default)", paddingBottom: 4, marginBottom: 6 }}>
                  ACTIVE EVENT COMPLEXES ({clusters.length})
                </div>
                {clusters.map((c) => (
                  <div key={c.cluster_id} style={{ background: "var(--bg-inset)", border: "1px solid var(--border-default)", padding: 6, borderRadius: 2, marginBottom: 4 }}>
                    <div style={{ fontSize: 9.5, fontWeight: 700, color: "var(--accent-teal)" }}>
                      {c.cluster_name}
                    </div>
                    <div style={{ fontSize: 8.5, color: "var(--text-secondary)", marginTop: 2 }}>
                      {c.relation_basis}
                    </div>
                    <div style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-muted)", marginTop: 2 }}>
                      Theme: {c.primary_theme} · Linked events: {c.member_event_ids?.length || 0}
                    </div>
                  </div>
                ))}
              </div>
            )}

          </div>

        </div>

      </div>
    </Layout>
  );
}
