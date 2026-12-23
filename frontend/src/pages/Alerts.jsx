import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/layout/Layout";
import Card from "../components/ui/Card";
import Section from "../components/ui/Section";
import Badge from "../components/ui/Badge";
import { useTerminalStore } from "../store/useTerminalStore";
import { formatAlertTimestamp, readAlertSnapshot } from "../research/alertSnapshot.mjs";
import { isSession } from "../research/savedMarket.mjs";

const PRIORITY_META = {
  High:   { color: "red",    dot: "#ef4444", label: "HIGH" },
  Medium: { color: "yellow", dot: "#f59e0b", label: "MED"  },
  Low:    { color: "green",  dot: "#22c55e", label: "LOW"  },
  Unknown: { color: "grey", dot: "var(--text-muted)", label: "UNKNOWN" },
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
  const descStr = typeof a.description === "string" ? a.description : "";
  
  let ticker = "SYSTEM";
  let pctStr = "";
  let isDown = true;
  let numericPct = null;
  
  const tickerMatch = titleStr.match(/^([A-Z0-9.]+)/i);
  if (tickerMatch) {
    ticker = tickerMatch[1];
  }
  
  const pctMatch = (descStr + " " + titleStr).match(/(?:Fell|Rose|Surged|Price fluctuation)\s+([+-]?\d+\.?\d*)\s*%/i);
  if (pctMatch) {
    numericPct = Math.abs(parseFloat(pctMatch[1]));
    pctStr = pctMatch[1] + "%";
    isDown = parseFloat(pctMatch[1]) < 0;
  }
  
  const companyName = COMPANY_NAMES[ticker] || titleStr || ticker;
  const triangle = pctStr ? (isDown ? "▼" : "▲") : "";
  const pctColor = pctStr ? (isDown ? "var(--accent-red)" : "var(--accent-teal)") : "var(--text-primary)";
  
  const priorityBadge = `[${(PRIORITY_META[a.priority] || PRIORITY_META.Unknown).label}]`;
  const line2 = descStr || titleStr || "Details unavailable";
  const category = (typeof a.category === "string" ? a.category : "Unknown").toUpperCase();
  const recorded = formatAlertTimestamp(a.timestamp);
  const timeStr = recorded ? `Recorded ${recorded}` : "Recorded time unavailable";
  const observation = isSession(a.observed_on)
    ? `Observation: ${a.observed_on}` : "Observation date unavailable";
  
  return {
    companyName,
    triangle,
    pctStr,
    pctColor,
    numericPct,
    priorityBadge,
    line2,
    category,
    timeStr,
    observation
  };
};

export default function Alerts() {
  const { alertsData, isLoading } = useTerminalStore();
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [thresholdPct, setThresholdPct] = useState(1.0); // AL1: Threshold filter
  const [dismissedIds, setDismissedIds] = useState(new Set()); // AL2: Dismissed IDs

  const snapshot = readAlertSnapshot(alertsData);
  const rawAlerts = snapshot.records;
  const filtered = rawAlerts.filter((a) => {
    if (dismissedIds.has(a.id || a.title)) return false;
    const pMatch = priorityFilter === "All" || a.priority === priorityFilter;
    const cMatch = categoryFilter === "All" || a.category === categoryFilter;
    const parsed = parseAlert(a);
    const tMatch = parsed.numericPct === null || parsed.numericPct >= thresholdPct;
    return pMatch && cMatch && tMatch;
  });

  const high   = rawAlerts.filter((a) => a.priority === "High").length;
  const medium = rawAlerts.filter((a) => a.priority === "Medium").length;
  const low    = rawAlerts.filter((a) => a.priority === "Low").length;
  const total  = rawAlerts.length;
  const unknown = total - high - medium - low;
  const countLabel = count => snapshot.hasSnapshot ? count : "—";
  const highPct = total > 0 ? (high / total) * 100 : 0;
  const mediumPct = total > 0 ? (medium / total) * 100 : 0;
  const lowPct = total > 0 ? (low / total) * 100 : 0;
  const donutBg = total === 0 ? "var(--border-default)" : `conic-gradient(
    #ef4444 0% ${highPct}%,
    #f59e0b ${highPct}% ${highPct + mediumPct}%,
    #22c55e ${highPct + mediumPct}% ${highPct + mediumPct + lowPct}%,
    var(--border-default) ${highPct + mediumPct + lowPct}% 100%
  )`;
  const highestPriorityLabel = () => {
    if (!snapshot.hasSnapshot) return "—";
    if (high > 0) return `${high} HIGH`;
    if (medium > 0) return `${medium} MED`;
    if (low > 0) return `${low} LOW`;
    return unknown > 0 ? "UNKNOWN" : "NONE";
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
            { label: "RETURNED ALERTS", val: total, color: total > 0 ? "blue" : "grey" },
          ].map(s => {
            const isActive = s.color !== "grey";
            return (
              <Card key={s.label}>
                <div style={{ color: "var(--text-muted)", fontSize: 9.5, fontWeight: 650, letterSpacing: "0.04em", fontFamily: "var(--sans)", marginBottom: 4 }}>{s.label}</div>
                <div style={{ color: "var(--text-primary)", fontSize: 24, fontWeight: 700, fontFamily: "var(--mono)" }}>{countLabel(s.val)}</div>
                <div style={{ marginTop: 6 }}>
                  <Badge color={s.color}>{!snapshot.hasSnapshot ? "UNAVAILABLE" : isActive ? "REPORTED" : "NONE REPORTED"}</Badge>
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
                    background: "var(--bg-inset)",
                  }}
                />
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 8, color: "var(--text-micro)", marginTop: 2, fontFamily: "var(--mono)" }}>
                  <span>0.5%</span>
                  <span>2.5%</span>
                  <span>5.0%</span>
                </div>
              </div>

              {/* PRIORITY FILTER WITH SLIDING PILL */}
              <div>
                <div style={{ color: "var(--text-muted)", fontSize: 9, fontWeight: 700, marginBottom: 8, fontFamily: "var(--mono)" }}>PRIORITY</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4, position: "relative" }}>
                  {["All", "High", "Medium", "Low"].map(p => {
                    const isSelected = priorityFilter === p;
                    const count = p === "All" ? rawAlerts.length : rawAlerts.filter(a => a.priority === p).length;
                    return (
                      <button data-terminal-control="tab" type="button" aria-pressed={isSelected}
                        key={p}
                        className="tactile-press"
                        onClick={() => setPriorityFilter(p)}
                        style={{ position: "relative", textAlign: "left", zIndex: 1 }}
                      >
                        {isSelected && (
                          <motion.div
                            layoutId="activeAlertPriorityPill"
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
                        {p} ({countLabel(count)})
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
                      <button data-terminal-control="tab" type="button" aria-pressed={categoryFilter === c}
                        key={c}
                        className="tactile-press"
                        onClick={() => setCategoryFilter(c)}
                        style={{ textAlign: "left" }}
                      >
                        {c} ({countLabel(count)})
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </Section>

          {/* Section 4.8 3-line alert message format + AL2 Dismissal */}
          <Section title={`ALERT RECORDS · ${snapshot.hasSnapshot ? filtered.length + " RETURNED" : "UNAVAILABLE"}`}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <p className="type-micro" style={{ color: "var(--text-muted)" }}>{snapshot.scanLabel}</p>
              {rawAlerts.length === 0 ? (
                <div style={{ padding: "48px 24px", textAlign: "center", border: "1px dashed var(--border-default)", borderRadius: 2, background: "var(--bg-card)" }}>
                  <div style={{ color: "var(--text-primary)", fontSize: 13, fontWeight: 700, fontFamily: "var(--mono)", marginBottom: 6 }}>
                    {isLoading && !snapshot.hasSnapshot ? "Checking alerts…" : snapshot.scanAvailable ? "No alerts reported in this scan" : "Alert data unavailable"}
                  </div>
                  <div style={{ color: "var(--text-secondary)", fontSize: 11, fontFamily: "var(--mono)" }}>
                    {snapshot.scanAvailable ? "Only covered inputs were evaluated. This does not establish normal risk." : "No dated scan with observed inputs is available. Risk cannot be assessed from an empty response."}
                  </div>
                </div>
              ) : filtered.length === 0 ? (
                <div style={{ padding: "40px 0", textAlign: "center", color: "var(--text-muted)", fontSize: 11, fontFamily: "var(--mono)" }}>NO ALERTS MATCHING FILTERS</div>
              ) : (
                <AnimatePresence>
                  {filtered.map(a => {
                    const meta = PRIORITY_META[a.priority] || PRIORITY_META.Unknown;
                    const details = parseAlert(a);
                    const alertKey = a.id || a.title;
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
                          borderLeft: `4px solid ${meta.dot}`,
                          padding: "10px 14px",
                          borderRadius: 2,
                          display: "flex",
                          flexDirection: "column",
                          gap: 6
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
                            <span style={{ color: meta.dot, fontSize: 9, fontWeight: 700, fontFamily: "var(--mono)" }}>{details.priorityBadge}</span>
                            <button data-terminal-control="quiet" type="button"
                              className="tactile-press"
                              onClick={() => {
                                const next = new Set(dismissedIds);
                                next.add(alertKey);
                                setDismissedIds(next);
                              }}
                              title="Acknowledge and dismiss alert"
                            >
                              DISMISS ✕
                            </button>
                          </div>
                        </div>
                        
                        {/* Line 2: Explanation & frequency context */}
                        <div style={{ color: "var(--text-secondary)", fontSize: 10, fontFamily: "var(--sans)" }}>
                          {details.line2}
                          {details.observation && <div>{details.observation}</div>}
                        </div>
                        
                        {/* Line 3: Category (uppercase) and timestamp (24-hour IST) */}
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4, borderTop: "1px solid var(--border-default)", paddingTop: 6 }}>
                          <span className="type-micro" style={{ color: "var(--text-muted)", letterSpacing: 0.5 }}>{details.category}</span>
                          <span className="type-micro" style={{ color: "var(--text-muted)" }}>{details.timeStr}</span>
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
                  {[["High", high, "var(--accent-red)"], ["Medium", medium, "var(--accent-amber)"], ["Low", low, "var(--accent-teal)"], ...(unknown > 0 ? [["Unknown", unknown, "var(--text-muted)"]] : [])].map(([l, c, col]) => (
                    <div key={l} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 10, fontFamily: "var(--mono)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{ width: 6, height: 6, borderRadius: "50%", background: col }} />
                        <span style={{ color: "var(--text-secondary)" }}>{l}</span>
                      </div>
                      <span style={{ color: "var(--text-primary)", fontWeight: 700 }}>{countLabel(c)}</span>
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
