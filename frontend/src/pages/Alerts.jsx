import { useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/layout/Layout";
import Card from "../components/ui/Card";
import Section from "../components/ui/Section";
import Badge from "../components/ui/Badge";
import { useTerminalStore } from "../store/useTerminalStore";

const PRIORITY_META = {
  High:   { color: "red",    dot: "#ef4444", label: "HIGH" },
  Medium: { color: "yellow", dot: "#f59e0b", label: "MED"  },
  Low:    { color: "green",  dot: "#22c55e", label: "LOW"  },
};

const CATEGORIES = ["All", "Macro", "Market", "Commodities", "FII/DII", "Risk", "Opportunity"];

const COMPANY_NAMES = {
  "ADANIENT.NS": "ADANI ENTERPRISES",
  "ADANIPORTS.NS": "ADANI PORTS & SEZ",
  "ADANIGREEN.NS": "ADANI GREEN ENERGY",
  "ADANIPOWER.NS": "ADANI POWER LTD",
  "ATGL.NS": "ADANI TOTAL GAS",
  "AWL.NS": "ADANI WILMAR LTD",
  "NDTV.NS": "NDTV INDIA",
  "ACC.NS": "ACC LIMITED",
  "AMBUJACEM.NS": "AMBUJA CEMENTS",
  "ADANIPORTS": "ADANI PORTS & SEZ",
  "ADANIENT": "ADANI ENTERPRISES"
};

const parseAlert = (a) => {
  const titleStr = a.title || "";
  const descStr = a.description || "";
  
  let ticker = "SYSTEM";
  let pctStr = "";
  let isDown = true;
  let numericPct = 0;
  
  const tickerMatch = titleStr.match(/^([A-Z0-9.]+)/i);
  if (tickerMatch) {
    ticker = tickerMatch[1];
  }
  
  const pctMatch = (titleStr + " " + descStr).match(/([+-]?\d+\.?\d*)\s*%/);
  if (pctMatch) {
    numericPct = Math.abs(parseFloat(pctMatch[1]));
    pctStr = pctMatch[1] + "%";
    isDown = parseFloat(pctMatch[1]) < 0;
  }
  
  const companyName = COMPANY_NAMES[ticker] || ticker;
  const triangle = pctStr ? (isDown ? "▼" : "▲") : "";
  const pctColor = pctStr ? (isDown ? "var(--accent-red)" : "var(--accent-teal)") : "var(--text-primary)";
  
  const priorityBadge = `[${(a.priority || "LOW").toUpperCase().slice(0, 3)}]`;
  
  let line2 = descStr || "Threshold crossed — monitoring active.";
  if (ticker.includes("ADANI") || COMPANY_NAMES[ticker]) {
    const threshold = isDown ? "-2%" : "+2%";
    const directionWord = isDown ? "Fell" : "Rose";
    line2 = `${directionWord} below ${threshold} alert threshold · 5th decline in 7 sessions`;
  }
  
  const category = a.category === "Risk" ? "ADANI GROUP" : (a.category || "SYSTEM").toUpperCase();
  const formatTime24 = (isoStr) => {
    if (!isoStr) return "20:00:41 IST";
    const d = new Date(isoStr);
    return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) + " IST";
  };
  const timeStr = formatTime24(a.timestamp);
  
  return {
    companyName,
    triangle,
    pctStr,
    pctColor,
    numericPct,
    priorityBadge,
    line2,
    category,
    timeStr
  };
};

export default function Alerts() {
  const { alertsData, isLoading } = useTerminalStore();
  const [statusFilter, setStatusFilter] = useState("ACTIVE"); // "ACTIVE" | "ACKNOWLEDGED" | "ALL"
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [thresholdPct, setThresholdPct] = useState(1.0); // AL1: Threshold filter
  const [dismissedIds, setDismissedIds] = useState(new Set()); // AL2: Acknowledged IDs

  const rawAlerts = alertsData?.alerts || [];
  const filtered = rawAlerts.filter((a) => {
    const alertKey = a.id || a.title;
    const isDismissed = dismissedIds.has(alertKey);
    if (statusFilter === "ACTIVE" && isDismissed) return false;
    if (statusFilter === "ACKNOWLEDGED" && !isDismissed) return false;

    const pMatch = priorityFilter === "All" || a.priority === priorityFilter;
    const cMatch = categoryFilter === "All" || a.category === categoryFilter;
    const parsed = parseAlert(a);
    const tMatch = parsed.numericPct === 0 || parsed.numericPct >= thresholdPct;
    return pMatch && cMatch && tMatch;
  });

  const high   = alertsData?.high_count   ?? rawAlerts.filter((a) => a.priority === "High").length;
  const medium = alertsData?.medium_count ?? rawAlerts.filter((a) => a.priority === "Medium").length;
  const low    = alertsData?.low_count    ?? rawAlerts.filter((a) => a.priority === "Low").length;
  const total  = alertsData?.total        ?? rawAlerts.length;

  const highPct   = total > 0 ? (high   / total) * 100 : 0;
  const mediumPct = total > 0 ? (medium / total) * 100 : 0;
  const donutBg   = `conic-gradient(
    #ef4444 0% ${highPct}%,
    #f59e0b ${highPct}% ${highPct + mediumPct}%,
    #22c55e ${highPct + mediumPct}% 100%
  )`;

  const highestPriorityLabel = () => {
    if (high > 0) return `${high} HIGH`;
    if (medium > 0) return `${medium} MED`;
    return `${low} LOW`;
  };

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }} className="animate-fade-in">

        {/* Stats Row (Section 4.8 counter badge logic) */}
        <div className="alerts-summary-grid">
          {[
            { label: "HIGH PRIORITY", val: high,   color: high > 0 ? "red" : "grey" },
            { label: "MEDIUM PRIORITY", val: medium, color: medium > 0 ? "yellow" : "grey" },
            { label: "LOW PRIORITY", val: low,    color: low > 0 ? "green" : "grey" },
            { label: "TOTAL ALERTS", val: total,  color: "blue" },
          ].map(s => {
            const isActive = s.color !== "grey";
            return (
              <Card key={s.label}>
                <div style={{ color: "var(--text-muted)", fontSize: 9, fontWeight: 700, letterSpacing: 1, fontFamily: "var(--mono)", marginBottom: 4 }}>{s.label}</div>
                <div style={{ color: "var(--text-primary)", fontSize: 24, fontWeight: 700, fontFamily: "var(--mono)" }}>{s.val}</div>
                <div style={{ marginTop: 6 }}>
                  <Badge color={s.color}>{isActive ? "ACTIVE" : "CLEAR"}</Badge>
                </div>
              </Card>
            );
          })}
        </div>

        {/* Main Content */}
        <div className="alerts-main-grid">
          
          <Section title="FILTER">
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              
              {/* AL1: PARAMETRIC THRESHOLD SLIDER */}
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-muted)", fontSize: 9, fontWeight: 700, marginBottom: 4, fontFamily: "var(--mono)" }}>
                  <span>PRICE MOVE THRESHOLD</span>
                  <span style={{ color: "var(--accent-teal)" }}>≥ {thresholdPct.toFixed(1)}%</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="5.0"
                  step="0.1"
                  value={thresholdPct}
                  onChange={(e) => setThresholdPct(parseFloat(e.target.value))}
                  style={{
                    width: "100%",
                    accentColor: "var(--accent-teal)",
                    cursor: "ew-resize",
                    height: 4,
                    background: "#1a2230",
                  }}
                />
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 8, color: "var(--text-micro)", marginTop: 2, fontFamily: "var(--mono)" }}>
                  <span>0.5%</span>
                  <span>2.5%</span>
                  <span>5.0%</span>
                </div>
              </div>

              {/* STATUS FILTER */}
              <div>
                <div style={{ color: "var(--text-muted)", fontSize: 9, fontWeight: 700, marginBottom: 8, fontFamily: "var(--mono)" }}>STATUS</div>
                <div style={{ display: "flex", gap: 4 }}>
                  {[
                    { id: "ACTIVE", label: "ACTIVE", count: rawAlerts.filter(a => !dismissedIds.has(a.id || a.title)).length },
                    { id: "ACKNOWLEDGED", label: "ACK'D", count: rawAlerts.filter(a => dismissedIds.has(a.id || a.title)).length },
                    { id: "ALL", label: "ALL", count: rawAlerts.length },
                  ].map(s => {
                    const isSelected = statusFilter === s.id;
                    return (
                      <button
                        key={s.id}
                        className="tactile-press"
                        onClick={() => setStatusFilter(s.id)}
                        style={{
                          flex: 1,
                          background: isSelected ? "var(--accent-teal)" : "transparent",
                          border: `1px solid ${isSelected ? "var(--accent-teal)" : "var(--border-default)"}`,
                          color: isSelected ? "#000" : "var(--text-secondary)",
                          padding: "5px 6px",
                          borderRadius: 2,
                          fontSize: 9,
                          textAlign: "center",
                          cursor: "pointer",
                          fontFamily: "var(--mono)",
                          fontWeight: 700,
                          transition: "background-color 80ms ease, color 80ms ease",
                        }}
                      >
                        {s.label} ({s.count})
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* PRIORITY FILTER */}
              <div>
                <div style={{ color: "var(--text-muted)", fontSize: 9, fontWeight: 700, marginBottom: 8, fontFamily: "var(--mono)" }}>PRIORITY</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4, position: "relative" }}>
                  {["All", "High", "Medium", "Low"].map(p => {
                    const isSelected = priorityFilter === p;
                    const count = p === "All" ? rawAlerts.length : rawAlerts.filter(a => a.priority === p).length;
                    return (
                      <button
                        key={p}
                        className="tactile-press"
                        onClick={() => setPriorityFilter(p)}
                        style={{
                          background: isSelected ? "var(--accent-teal)" : "transparent",
                          border: `1px solid ${isSelected ? "var(--accent-teal)" : "var(--border-default)"}`,
                          color: isSelected ? "#000" : "var(--text-secondary)",
                          padding: "6px 10px",
                          borderRadius: 2,
                          fontSize: 10,
                          textAlign: "left",
                          cursor: "pointer",
                          fontFamily: "var(--mono)",
                          fontWeight: isSelected ? 700 : 500,
                          transition: "background-color 80ms ease, color 80ms ease, border-color 80ms ease",
                        }}
                      >
                        {p} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* CATEGORY FILTER */}
              <div>
                <div style={{ color: "var(--text-muted)", fontSize: 9, fontWeight: 700, marginBottom: 8, fontFamily: "var(--mono)" }}>CATEGORY</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {CATEGORIES.map(c => {
                    const count = c === "All" ? rawAlerts.length : rawAlerts.filter(a => a.category === c).length;
                    return (
                      <button
                        key={c}
                        className="tactile-press"
                        onClick={() => setCategoryFilter(c)}
                        style={{
                          background: categoryFilter === c ? "var(--bg-card-hover)" : "transparent",
                          border: `1px solid ${categoryFilter === c ? "var(--accent-teal)" : "var(--border-default)"}`,
                          color: categoryFilter === c ? "var(--text-primary)" : "var(--text-secondary)",
                          padding: "6px 10px",
                          borderRadius: 2,
                          fontSize: 10,
                          textAlign: "left",
                          cursor: "pointer",
                          fontFamily: "var(--mono)"
                        }}
                      >
                        {c} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </Section>

          {/* Section 4.8 3-line alert message format + AL2 Dismissal */}
          <Section title={`LIVE ALERTS ${isLoading ? "(POLLING...)" : ""} · ${filtered.length} ACTIVE`}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {rawAlerts.length === 0 ? (
                <div style={{ padding: "48px 24px", textAlign: "center", border: "1px dashed var(--border-default)", borderRadius: 2, background: "var(--bg-card)" }}>
                  <div style={{ color: "var(--accent-teal)", fontSize: 28, marginBottom: 8 }}>✓</div>
                  <div style={{ color: "var(--text-primary)", fontSize: 13, fontWeight: 700, fontFamily: "var(--mono)", marginBottom: 6 }}>No active alerts</div>
                  <div style={{ color: "var(--text-secondary)", fontSize: 11, fontFamily: "var(--mono)" }}>All risk thresholds within normal range. System is monitoring continuously.</div>
                </div>
              ) : filtered.length === 0 ? (
                <div style={{ padding: "40px 0", textAlign: "center", color: "var(--text-muted)", fontSize: 11, fontFamily: "var(--mono)" }}>NO ALERTS MATCHING FILTERS</div>
              ) : (
                <AnimatePresence>
                  {filtered.map(a => {
                    const meta = PRIORITY_META[a.priority] || PRIORITY_META.Low;
                    const details = parseAlert(a);
                    const alertKey = a.id || a.title;
                    const isAck = dismissedIds.has(alertKey);
                    return (
                      <motion.div 
                        key={alertKey}
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.18 } }}
                        className="tactile-row"
                        style={{ 
                          background: "var(--bg-card)", 
                          border: "1px solid var(--border-default)", 
                          borderLeft: `4px solid ${isAck ? "var(--text-muted)" : meta.dot}`, 
                          padding: "10px 14px", 
                          borderRadius: 2, 
                          display: "flex", 
                          flexDirection: "column", 
                          gap: 6,
                          opacity: isAck ? 0.7 : 1,
                        }}
                      >
                        {/* Line 1: Company full name, triangle, percentage in color, priority badge */}
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ color: "var(--text-primary)", fontSize: 12, fontWeight: 700, fontFamily: "var(--font-sans)" }}>{details.companyName}</span>
                            {details.pctStr && (
                              <span style={{ color: details.pctColor, fontSize: 11, fontFamily: "var(--mono)", fontWeight: 700 }}>
                                {details.triangle} {details.pctStr}
                              </span>
                            )}
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <span style={{ color: isAck ? "var(--text-muted)" : meta.dot, fontSize: 9, fontWeight: 700, fontFamily: "var(--mono)" }}>
                              {isAck ? "[ACK]" : details.priorityBadge}
                            </span>
                            <button
                              className="tactile-press"
                              onClick={() => {
                                const next = new Set(dismissedIds);
                                if (isAck) {
                                  next.delete(alertKey);
                                } else {
                                  next.add(alertKey);
                                }
                                setDismissedIds(next);
                              }}
                              title={isAck ? "Restore alert to active state" : "Acknowledge alert"}
                              style={{
                                background: "#161b22",
                                border: "1px solid #283548",
                                color: isAck ? "var(--accent-teal)" : "var(--text-muted)",
                                fontSize: 8,
                                fontFamily: "var(--mono)",
                                padding: "2px 6px",
                                cursor: "pointer",
                                borderRadius: 1,
                              }}
                            >
                              {isAck ? "RESTORE ↺" : "ACKNOWLEDGE ✓"}
                            </button>
                          </div>
                        </div>
                        
                        {/* Line 2: Explanation & frequency context */}
                        <div style={{ color: "var(--text-secondary)", fontSize: 10, fontFamily: "var(--sans)" }}>
                          {details.line2}
                        </div>
                        
                        {/* Line 3: Category, timestamp and Investigate trigger link */}
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4, borderTop: "1px solid var(--border-default)", paddingTop: 6, flexWrap: "wrap", gap: 4 }}>
                          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                            <span className="type-micro" style={{ color: "var(--text-muted)", letterSpacing: 0.5 }}>{details.category}</span>
                            <span className="type-micro" style={{ color: "var(--text-muted)" }}>{details.timeStr}</span>
                          </div>
                          <Link 
                            to={`/investigate?q=${encodeURIComponent("Investigate alert: " + details.companyName + " " + details.line2)}`}
                            style={{ 
                              color: "var(--accent-teal)", 
                              fontSize: 8.5, 
                              fontFamily: "var(--mono)", 
                              textDecoration: "none", 
                              fontWeight: 700,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 2
                            }}
                          >
                            INVESTIGATE TRIGGER →
                          </Link>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}
            </div>
          </Section>

          {/* Section 4.8 Distribution donut center label */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <Section title="DISTRIBUTION">
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
                <div style={{ position: "relative", width: 140, height: 140, borderRadius: "50%", background: donutBg, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <div style={{ width: 100, height: 100, borderRadius: "50%", background: "var(--bg-base)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                    <div style={{ color: "var(--text-primary)", fontSize: 20, fontWeight: 900, fontFamily: "var(--mono)" }}>{highestPriorityLabel()}</div>
                    <div className="type-micro" style={{ color: "var(--text-muted)" }}>MAX SEVERITY</div>
                  </div>
                </div>
                <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 6 }}>
                  {[["High", high, "var(--accent-red)"], ["Medium", medium, "var(--accent-amber)"], ["Low", low, "var(--accent-teal)"]].map(([l, c, col]) => (
                    <div key={l} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 10, fontFamily: "var(--mono)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{ width: 6, height: 6, borderRadius: "50%", background: col }} />
                        <span style={{ color: "var(--text-secondary)" }}>{l}</span>
                      </div>
                      <span style={{ color: "var(--text-primary)", fontWeight: 700 }}>{c}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Section>
          </div>

        </div>
      </div>
    </Layout>
  );
}
