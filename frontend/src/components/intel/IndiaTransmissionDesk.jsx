import React, { useState, useEffect } from "react";
import { fetchApi } from "../../services/api";

const EVENT_PRESETS = [
  { id: "EVT_MIDEAST_ESC", name: "Middle East Escalation / Hormuz Strait Threat", category: "GEOPOLITICAL_ENERGY", severity: "CRITICAL" },
  { id: "EVT_FED_TIGHTENING", name: "US Federal Reserve Hawkish Stance / Rate Hike", category: "MONETARY_POLICY", severity: "ELEVATED" },
  { id: "EVT_RED_SEA_CRISIS", name: "Red Sea / Bab-el-Mandeb Maritime Transit Stress", category: "SHIPPING_TRADE", severity: "ELEVATED" },
  { id: "EVT_CHINA_STIMULUS", name: "China Property & Heavy Industry Stimulus", category: "COMMODITY_DEMAND", severity: "MODERATE" },
];

const EVIDENCE_COLORS = {
  PRIMARY_DISCLOSURE: { bg: "var(--badge-green-bg)", text: "var(--accent-green)", border: "rgba(21, 128, 61, 0.25)" },
  OFFICIAL_MACRO_DATA: { bg: "var(--bg-inset)", text: "var(--accent-teal)", border: "var(--border-subtle)" },
  HISTORICAL_STATISTICAL_EVIDENCE: { bg: "var(--bg-inset)", text: "var(--accent-purple)", border: "var(--border-subtle)" },
  COMPANY_DISCLOSURE: { bg: "var(--bg-inset)", text: "var(--accent-teal)", border: "var(--border-subtle)" },
  CALCULATED: { bg: "var(--bg-inset)", text: "var(--accent-purple)", border: "var(--border-subtle)" },
  MODELLED: { bg: "var(--badge-amber-bg)", text: "var(--accent-amber)", border: "rgba(180, 83, 9, 0.25)" },
  STRUCTURAL_HYPOTHESIS: { bg: "var(--badge-amber-bg)", text: "var(--accent-amber)", border: "rgba(180, 83, 9, 0.25)" },
  NOT_MEASURED: { bg: "var(--badge-red-bg)", text: "var(--accent-red)", border: "rgba(185, 28, 28, 0.25)" },
  BROKEN: { bg: "var(--badge-red-bg)", text: "var(--accent-red)", border: "rgba(185, 28, 28, 0.25)" },
  OBSERVED: { bg: "var(--badge-green-bg)", text: "var(--accent-green)", border: "rgba(21, 128, 61, 0.25)" },
};

export default function IndiaTransmissionDesk() {
  const [selectedEventId, setSelectedEventId] = useState("EVT_MIDEAST_ESC");
  const [chainData, setChainData] = useState(null);
  const [leadsData, setLeadsData] = useState([]);
  const [diagnostics, setDiagnostics] = useState(null);
  const [selectedShockVar, setSelectedShockVar] = useState("MACRO_USDINR");
  const [offsettingData, setOffsettingData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedEdgeId, setSelectedEdgeId] = useState(null);
  const [inspectorData, setInspectorData] = useState(null);
  const [inspectorLoading, setInspectorLoading] = useState(false);

  useEffect(() => {
    loadTransmissionData(selectedEventId);
    loadLeadsAndDiagnostics();
  }, [selectedEventId]);

  useEffect(() => {
    loadOffsettingChannels(selectedShockVar);
  }, [selectedShockVar]);

  async function loadTransmissionData(eventId) {
    setLoading(true);
    try {
      const res = await fetchApi(`/transmission/chain/${eventId}?max_depth=4`);
      if (res) setChainData(res);
    } catch (err) {
      console.error("Failed to load transmission chain:", err);
    } finally {
      setLoading(false);
    }
  }

  async function loadLeadsAndDiagnostics() {
    try {
      const [leadsRes, diagRes] = await Promise.all([
        fetchApi("/transmission/leads"),
        fetchApi("/transmission/diagnostics")
      ]);
      if (leadsRes && leadsRes.leads) setLeadsData(leadsRes.leads);
      if (diagRes) setDiagnostics(diagRes);
    } catch (err) {
      console.error("Failed to load leads/diagnostics:", err);
    }
  }

  async function loadOffsettingChannels(shockVar) {
    try {
      const res = await fetchApi(`/transmission/offsetting/${shockVar}`);
      if (res && res.offsetting_channels) setOffsettingData(res.offsetting_channels[0]);
    } catch (err) {
      console.error("Failed to load offsetting channels:", err);
    }
  }

  async function handleInspectEdge(edgeId) {
    setSelectedEdgeId(edgeId);
    setInspectorLoading(true);
    try {
      const res = await fetchApi(`/transmission/inspector/${edgeId}`);
      if (res) setInspectorData(res);
    } catch (err) {
      console.error("Failed to inspect edge:", err);
    } finally {
      setInspectorLoading(false);
    }
  }

  // Group nodes by stage
  const nodesByStage = {
    EVENT: chainData?.nodes?.filter(n => n.node_type === "EVENT") || [],
    CHANNEL: chainData?.nodes?.filter(n => n.node_type === "CHANNEL") || [],
    RESOURCE: chainData?.nodes?.filter(n => n.node_type === "RESOURCE" || n.node_type === "MACRO_VARIABLE") || [],
    INDIA_EXPOSURE: chainData?.nodes?.filter(n => n.node_type === "INDIA_EXPOSURE") || [],
    SECTOR: chainData?.nodes?.filter(n => n.node_type === "SECTOR") || [],
    COMPANY: chainData?.nodes?.filter(n => n.node_type === "COMPANY") || [],
    FINANCIAL_VARIABLE: chainData?.nodes?.filter(n => n.node_type === "FINANCIAL_VARIABLE") || [],
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* ── TOP INFORMATION BAR & EVENT SELECTOR ── */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", padding: "10px 14px", borderRadius: 2 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontFamily: "var(--sans)", fontSize: 10, color: "var(--text-muted)", letterSpacing: "0.05em", fontWeight: 700 }}>
              GLOBAL SHOCK EVENT:
            </span>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {EVENT_PRESETS.map((evt) => (
                <button
                  key={evt.id}
                  onClick={() => setSelectedEventId(evt.id)}
                  style={{
                    background: selectedEventId === evt.id ? "var(--accent-teal)" : "var(--bg-elevated)",
                    color: selectedEventId === evt.id ? "#04070c" : "var(--text-primary)",
                    border: `1px solid ${selectedEventId === evt.id ? "var(--accent-teal)" : "var(--border-subtle)"}`,
                    padding: "4px 9px",
                    fontFamily: "var(--sans)",
                    fontSize: 10,
                    fontWeight: 650,
                    letterSpacing: "0.01em",
                    borderRadius: 2,
                    cursor: "pointer"
                  }}
                >
                  {evt.name.split("/")[0].trim()}
                </button>
              ))}
            </div>
          </div>

          {chainData && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontFamily: "var(--mono)", fontSize: 10 }}>
              <span style={{ color: "var(--text-muted)" }}>CHAIN STATUS:</span>
              <span style={{
                background: chainData.status === "COMPLETE" ? "var(--badge-green-bg)" : chainData.status === "BROKEN" ? "var(--badge-red-bg)" : "var(--badge-amber-bg)",
                color: chainData.status === "COMPLETE" ? "var(--accent-green)" : chainData.status === "BROKEN" ? "var(--accent-red)" : "var(--accent-amber)",
                border: `1px solid ${chainData.status === "COMPLETE" ? "rgba(21, 128, 61, 0.25)" : chainData.status === "BROKEN" ? "rgba(185, 28, 28, 0.25)" : "rgba(180, 83, 9, 0.25)"}`,
                padding: "2px 8px",
                borderRadius: 2,
                fontWeight: 800
              }}>
                {chainData.status}
              </span>
              <span style={{ color: "var(--text-micro)" }}>|</span>
              <span style={{ color: "var(--text-muted)" }}>NODES:</span>
              <span style={{ color: "var(--text-primary)", fontWeight: 700 }}>{chainData.node_count}</span>
              <span style={{ color: "var(--text-micro)" }}>|</span>
              <span style={{ color: "var(--text-muted)" }}>EDGES:</span>
              <span style={{ color: "var(--text-primary)", fontWeight: 700 }}>{chainData.edge_count}</span>
            </div>
          )}
        </div>

        {/* BROKEN CHAIN ALERT IF ACTIVE */}
        {chainData?.status === "BROKEN" && (
          <div style={{
            marginTop: 10,
            background: "var(--badge-red-bg)",
            border: "1px solid rgba(185, 28, 28, 0.25)",
            color: "#fecdd3",
            padding: "8px 12px",
            fontSize: 11,
            fontFamily: "var(--mono)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between"
          }}>
            <span style={{ fontWeight: 700 }}>
              [TRANSMISSION PATH BROKEN]: {chainData.broken_link_reason}
            </span>
            <span style={{ fontSize: 9.5, color: "#fda4af" }}>
              FAILURE STATE: {chainData.failure_state} · NO UNVERIFIED CAUSAL ESTIMATES GENERATED
            </span>
          </div>
        )}
      </div>

      {/* ── 7-STAGE TRANSMISSION PIPELINE ── */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "12px 14px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, borderBottom: "1px solid var(--border-subtle)", paddingBottom: 6 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontFamily: "var(--sans)", fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>
              HOW DOES THIS REACH INDIA?
            </span>
            <span style={{ fontFamily: "var(--mono)", fontSize: 10, color: "var(--text-muted)" }}>
              Deterministic 7-Stage Economic Transmission Topology
            </span>
          </div>
          <span style={{ fontFamily: "var(--mono)", fontSize: 9.5, color: "var(--text-muted)" }}>
            CLICK ANY EDGE TO OPEN 'WHY? INSPECTOR' AUDIT TRAIL
          </span>
        </div>

        {/* HORIZONTAL STAGES GRID (SCROLLABLE ON NARROW VIEWPORTS) */}
        <div style={{ overflowX: "auto", width: "100%", maxWidth: "100%", paddingBottom: 6 }}>
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(7, minmax(140px, 1fr))",
            gap: 8,
            minWidth: 1020
          }}>
          {[
            { key: "EVENT", title: "1. GLOBAL EVENT", color: "#60a5fa" },
            { key: "CHANNEL", title: "2. MECHANISM", color: "var(--accent-purple)" },
            { key: "RESOURCE", title: "3. RESOURCE / FX", color: "var(--accent-teal)" },
            { key: "INDIA_EXPOSURE", title: "4. INDIA EXPOSURE", color: "var(--accent-amber)" },
            { key: "SECTOR", title: "5. SECTOR", color: "#a3e635" },
            { key: "COMPANY", title: "6. COMPANY", color: "var(--accent-teal)" },
            { key: "FINANCIAL_VARIABLE", title: "7. FINANCIAL VAR", color: "var(--accent-red)" }
          ].map((col) => (
            <div key={col.key} style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", borderRadius: 2, padding: "8px 6px" }}>
              <div style={{
                fontFamily: "var(--mono)",
                fontSize: 9.5,
                fontWeight: 700,
                color: col.color,
                borderBottom: "1px solid var(--border-subtle)",
                paddingBottom: 4,
                marginBottom: 6,
                letterSpacing: "0.05em"
              }}>
                {col.title}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {(nodesByStage[col.key] || []).length === 0 ? (
                  <div style={{ fontFamily: "var(--mono)", fontSize: 9, color: "var(--text-micro)", padding: 6, textAlign: "center" }}>
                    — None Traversed —
                  </div>
                ) : (
                  (nodesByStage[col.key] || []).map((node) => {
                    const evStyle = EVIDENCE_COLORS[node.evidence_state] || EVIDENCE_COLORS.OBSERVED;
                    return (
                      <div
                        key={node.node_id}
                        style={{
                          background: "var(--bg-card)",
                          border: `1px solid ${node.evidence_state === "NOT_MEASURED" ? "rgba(185, 28, 28, 0.25)" : "var(--border-subtle)"}`,
                          padding: "6px 8px",
                          borderRadius: 2
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 3 }}>
                          <span style={{
                            fontFamily: "var(--mono)",
                            fontSize: 9.5,
                            fontWeight: 700,
                            color: node.evidence_state === "NOT_MEASURED" ? "var(--accent-red)" : "var(--text-primary)"
                          }}>
                            {node.node_id.replace("EVT_", "").replace("RES_", "").replace("MACRO_", "").replace("EXP_", "").replace("SEC_", "")}
                          </span>
                          {node.current_value !== null && node.current_value !== undefined && (
                            <span style={{ fontFamily: "var(--mono)", fontSize: 9.5, color: "var(--accent-teal)", fontWeight: 700 }}>
                              {node.current_value} {node.unit?.includes("PCT") ? "%" : ""}
                            </span>
                          )}
                        </div>

                        <div style={{
                          fontSize: 9,
                          color: "var(--text-muted)",
                          lineHeight: 1.3,
                          marginBottom: 4,
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden"
                        }}>
                          {node.name}
                        </div>

                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{
                            fontFamily: "var(--mono)",
                            fontSize: 8,
                            padding: "1px 4px",
                            borderRadius: 1,
                            background: evStyle.bg,
                            color: evStyle.text,
                            border: `1px solid ${evStyle.border}`,
                            fontWeight: 700
                          }}>
                            {node.evidence_state}
                          </span>
                          {node.exposure_level && node.exposure_level !== "UNKNOWN" && (
                            <span style={{ fontFamily: "var(--mono)", fontSize: 8, color: "var(--text-micro)" }}>
                              EXP: {node.exposure_level}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ))}
          </div>
        </div>

        {/* TRANSMISSION EDGES TABLE */}
        <div style={{ marginTop: 14 }}>
          <div style={{ fontFamily: "var(--mono)", fontSize: 10, fontWeight: 700, color: "var(--text-muted)", marginBottom: 6 }}>
            TRAVERSED TRANSMISSION EDGES ({chainData?.edges?.length || 0})
          </div>
          <table className="terminal-table" style={{ width: "100%", fontSize: 10 }}>
            <thead>
              <tr>
                <th style={{ width: 140 }}>SOURCE</th>
                <th style={{ width: 140 }}>TARGET</th>
                <th style={{ width: 110 }}>CHANNEL</th>
                <th>MECHANISM & SENSITIVITY</th>
                <th style={{ width: 60, textAlign: "right" }}>COEF (β)</th>
                <th style={{ width: 60, textAlign: "right" }}>SAMPLE (N)</th>
                <th style={{ width: 120 }}>EVIDENCE HIERARCHY</th>
                <th style={{ width: 70, textAlign: "center" }}>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {(chainData?.edges || []).map((edge) => {
                const evStyle = EVIDENCE_COLORS[edge.evidence_state] || EVIDENCE_COLORS.HISTORICAL_STATISTICAL_EVIDENCE;
                const isSelected = selectedEdgeId === edge.edge_id;
                return (
                  <tr
                    key={edge.edge_id}
                    style={{ background: isSelected ? "var(--bg-panel-alt)" : undefined, cursor: "pointer" }}
                    onClick={() => handleInspectEdge(edge.edge_id)}
                  >
                    <td style={{ fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>{edge.source_node}</td>
                    <td style={{ fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>{edge.target_node}</td>
                    <td style={{ fontFamily: "var(--mono)", color: "var(--text-muted)" }}>{edge.channel_type}</td>
                    <td style={{ color: "var(--text-secondary)", fontSize: 9.5 }}>{edge.mechanism}</td>
                    <td style={{
                      textAlign: "right",
                      fontFamily: "var(--mono)",
                      fontWeight: 700,
                      color: edge.coefficient > 0 ? "var(--accent-teal)" : edge.coefficient < 0 ? "var(--accent-red)" : "var(--text-muted)"
                    }}>
                      {edge.coefficient !== null && edge.coefficient !== undefined ? edge.coefficient.toFixed(2) : "—"}
                    </td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                      {edge.sample_size || "—"}
                    </td>
                    <td>
                      <span style={{
                        fontFamily: "var(--mono)",
                        fontSize: 8.5,
                        padding: "1px 5px",
                        borderRadius: 1,
                        background: evStyle.bg,
                        color: evStyle.text,
                        border: `1px solid ${evStyle.border}`,
                        fontWeight: 700
                      }}>
                        {edge.evidence_state}
                      </span>
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <button
                        onClick={(e) => { e.stopPropagation(); handleInspectEdge(edge.edge_id); }}
                        style={{
                          background: "var(--bg-inset)",
                          border: "1px solid var(--border-subtle)",
                          color: "var(--accent-teal)",
                          fontFamily: "var(--mono)",
                          fontSize: 9,
                          padding: "2px 6px",
                          borderRadius: 2,
                          cursor: "pointer"
                        }}
                      >
                        WHY?
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── TWO-COLUMN SECTION: WHY? INSPECTOR & OFFSETTING CHANNELS ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1.1fr 0.9fr", gap: 12 }}>
        {/* WHY? INSPECTOR DRAWER */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "10px 14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-subtle)", paddingBottom: 6, marginBottom: 8 }}>
            <span style={{ fontFamily: "var(--sans)", fontSize: 11, fontWeight: 700, color: "var(--accent-teal)", letterSpacing: "0.02em" }}>
              WHY? INSPECTOR — AUDIT TRAIL & EVIDENTIARY PROVENANCE
            </span>
            <span style={{ fontFamily: "var(--mono)", fontSize: 9, color: "var(--text-muted)" }}>
              {inspectorData ? inspectorData.edge_id : "SELECT ANY EDGE"}
            </span>
          </div>

          {inspectorLoading ? (
            <div style={{ padding: 20, textAlign: "center", fontFamily: "var(--sans)", fontSize: 10.5, color: "var(--text-muted)" }}>
              Loading evidentiary audit trail...
            </div>
          ) : inspectorData ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", background: "var(--bg-inset)", padding: "6px 8px", border: "1px solid var(--border-subtle)", fontFamily: "var(--sans)" }}>
                <div>
                  <span style={{ color: "var(--text-muted)" }}>EDGE: </span>
                  <span style={{ color: "var(--text-primary)", fontWeight: 700 }}>{inspectorData.source_node.name}</span>
                  <span style={{ color: "var(--text-micro)" }}> → </span>
                  <span style={{ color: "var(--accent-teal)", fontWeight: 700 }}>{inspectorData.target_node.name}</span>
                </div>
                <span style={{ color: "var(--text-muted)", fontSize: 9.5 }}>CHANNEL: {inspectorData.channel_type}</span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, fontFamily: "var(--mono)" }}>
                <div style={{ background: "var(--bg-inset)", padding: 6, border: "1px solid var(--border-subtle)" }}>
                  <div style={{ color: "var(--text-muted)", fontSize: 8.5, fontFamily: "var(--sans)" }}>COEFFICIENT / β</div>
                  <div style={{ color: "var(--text-primary)", fontSize: 12, fontWeight: 700, marginTop: 2 }}>
                    {inspectorData.coefficient !== null ? inspectorData.coefficient.toFixed(2) : "UNMEASURED"}
                  </div>
                  <div style={{ color: "var(--text-micro)", fontSize: 8 }}>{inspectorData.coefficient_type}</div>
                </div>

                <div style={{ background: "var(--bg-inset)", padding: 6, border: "1px solid var(--border-subtle)" }}>
                  <div style={{ color: "var(--text-muted)", fontSize: 8.5, fontFamily: "var(--sans)" }}>95% CONFIDENCE INTERVAL</div>
                  <div style={{ color: "var(--accent-teal)", fontSize: 11, fontWeight: 700, marginTop: 2 }}>
                    {inspectorData.confidence_interval
                      ? `[${inspectorData.confidence_interval.lower_95}, ${inspectorData.confidence_interval.upper_95}]`
                      : "—"}
                  </div>
                  <div style={{ color: "var(--text-micro)", fontSize: 8 }}>SE ≈ 12% β</div>
                </div>

                <div style={{ background: "var(--bg-inset)", padding: 6, border: "1px solid var(--border-subtle)" }}>
                  <div style={{ color: "var(--text-muted)", fontSize: 8.5, fontFamily: "var(--sans)" }}>SAMPLE / WINDOW</div>
                  <div style={{ color: "var(--text-primary)", fontSize: 11, fontWeight: 700, marginTop: 2 }}>
                    N = {inspectorData.sample_size || "N/A"}
                  </div>
                  <div style={{ color: "var(--text-micro)", fontSize: 8 }}>{inspectorData.historical_window}</div>
                </div>
              </div>

              <div>
                <span style={{ color: "var(--text-muted)", fontSize: 8.5, fontFamily: "var(--sans)", fontWeight: 650 }}>CALCULATION FORMULA:</span>
                <div style={{ background: "var(--bg-inset)", padding: "5px 8px", color: "var(--text-primary)", border: "1px solid var(--border-subtle)", marginTop: 2, fontFamily: "var(--mono)", fontSize: 9.5 }}>
                  {inspectorData.calculation}
                </div>
              </div>

              <div>
                <span style={{ color: "var(--text-muted)", fontSize: 8.5, fontFamily: "var(--sans)", fontWeight: 650 }}>PRIMARY EVIDENTIARY CITATION:</span>
                <div style={{ background: "var(--bg-inset)", padding: "5px 8px", color: "var(--accent-teal)", border: "1px solid var(--border-subtle)", marginTop: 2, fontFamily: "var(--sans)", fontSize: 10 }}>
                  {inspectorData.source}
                </div>
              </div>

              <div>
                <span style={{ color: "var(--text-muted)", fontSize: 8.5, fontFamily: "var(--sans)", fontWeight: 650 }}>METHODOLOGY CAVEATS & BOUNDS:</span>
                <ul style={{ margin: "4px 0 0 16px", padding: 0, color: "var(--text-secondary)", fontSize: 10, lineHeight: 1.45, fontFamily: "var(--sans)" }}>
                  {(inspectorData.caveats || []).map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div style={{ padding: 24, textAlign: "center", color: "var(--text-muted)", fontFamily: "var(--sans)", fontSize: 10.5, lineHeight: 1.45 }}>
              Click 'WHY?' on any transmission edge above to inspect its statistical sample size, regression window, statutory disclosures, and caveats.
            </div>
          )}
        </div>

        {/* OFFSETTING CHANNELS PANEL */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "10px 14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-subtle)", paddingBottom: 6, marginBottom: 8 }}>
            <span style={{ fontFamily: "var(--sans)", fontSize: 11, fontWeight: 700, color: "var(--accent-amber)", letterSpacing: "0.02em" }}>
              COUNTERVAILING & OFFSETTING CHANNELS (MANDATORY)
            </span>
            <div style={{ display: "flex", gap: 4 }}>
              {["MACRO_USDINR", "RES_BRENT", "MACRO_REPO_RATE"].map((shk) => (
                <button
                  key={shk}
                  onClick={() => setSelectedShockVar(shk)}
                  style={{
                    background: selectedShockVar === shk ? "var(--accent-amber)" : "var(--bg-inset)",
                    color: selectedShockVar === shk ? "#04070c" : "var(--text-muted)",
                    border: `1px solid ${selectedShockVar === shk ? "var(--accent-amber)" : "var(--border-subtle)"}`,
                    padding: "2px 6px",
                    fontFamily: "var(--sans)",
                    fontSize: 9,
                    fontWeight: 650,
                    borderRadius: 2,
                    cursor: "pointer"
                  }}
                >
                  {shk.replace("MACRO_", "").replace("RES_", "")}
                </button>
              ))}
            </div>
          </div>

          {offsettingData ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 10 }}>
              <div style={{ color: "var(--text-secondary)", fontSize: 10, lineHeight: 1.45, background: "var(--bg-inset)", padding: "6px 8px", border: "1px solid var(--border-subtle)", fontFamily: "var(--sans)" }}>
                {offsettingData.analytical_interpretation}
              </div>

              {/* POSITIVE BENEFICIARY CHANNELS */}
              <div>
                <div style={{ color: "var(--accent-teal)", fontWeight: 700, fontSize: 9.5, marginBottom: 4, fontFamily: "var(--sans)" }}>
                  (+) EXPANSION / BENEFICIARY CHANNELS ({offsettingData.positive_channel_count})
                </div>
                {offsettingData.positive_channels.map((ch, i) => (
                  <div key={i} style={{ background: "var(--bg-inset)", borderLeft: "2px solid var(--accent-teal)", padding: "4px 8px", marginBottom: 4 }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ fontWeight: 650, color: "var(--text-primary)", fontFamily: "var(--sans)" }}>{ch.target}</span>
                      <span style={{ color: "var(--accent-teal)", fontFamily: "var(--mono)" }}>β = +{ch.beta?.toFixed(2)}</span>
                    </div>
                    <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontFamily: "var(--sans)", lineHeight: 1.35 }}>{ch.mechanism}</div>
                  </div>
                ))}
              </div>

              {/* NEGATIVE COST DRAG CHANNELS */}
              <div>
                <div style={{ color: "var(--accent-red)", fontWeight: 700, fontSize: 9.5, marginBottom: 4, fontFamily: "var(--sans)" }}>
                  (-) INFLATION / COST DRAG CHANNELS ({offsettingData.negative_channel_count})
                </div>
                {offsettingData.negative_channels.map((ch, i) => (
                  <div key={i} style={{ background: "var(--bg-inset)", borderLeft: "2px solid var(--accent-red)", padding: "4px 8px", marginBottom: 4 }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ fontWeight: 650, color: "var(--text-primary)", fontFamily: "var(--sans)" }}>{ch.target}</span>
                      <span style={{ color: "var(--accent-red)", fontFamily: "var(--mono)" }}>β = {ch.beta?.toFixed(2)}</span>
                    </div>
                    <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontFamily: "var(--sans)", lineHeight: 1.35 }}>{ch.mechanism}</div>
                  </div>
                ))}
              </div>

              {/* MIXED / CONTRADICTION CHANNELS */}
              {offsettingData.mixed_channels.length > 0 && (
                <div>
                  <div style={{ color: "var(--accent-amber)", fontWeight: 700, fontSize: 9.5, marginBottom: 4, fontFamily: "var(--sans)" }}>
                    (~) MIXED & CONFLICTING HEDGE CHANNELS ({offsettingData.mixed_channel_count})
                  </div>
                  {offsettingData.mixed_channels.map((ch, i) => (
                    <div key={i} style={{ background: "var(--bg-inset)", borderLeft: "2px solid var(--accent-amber)", padding: "4px 8px", marginBottom: 4 }}>
                      <div style={{ fontWeight: 650, color: "var(--text-primary)", fontFamily: "var(--sans)" }}>{ch.target}</div>
                      <div style={{ fontSize: 9.5, color: "var(--accent-amber)", fontFamily: "var(--sans)", lineHeight: 1.35 }}>{ch.offsetting_notes}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontFamily: "var(--sans)", fontSize: 10.5 }}>
              Loading offsetting channels...
            </div>
          )}
        </div>
      </div>

      {/* ── RESEARCH LEADS DESK (STRICT NON-SIGNAL DISCLOSURE) ── */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "10px 14px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-subtle)", paddingBottom: 6, marginBottom: 8 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontFamily: "var(--sans)", fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>
              INSTITUTIONAL TRANSMISSION RESEARCH LEADS
            </span>
            <span style={{
              background: "var(--bg-elevated)",
              border: "1px solid var(--border-subtle)",
              color: "var(--accent-teal)",
              padding: "1px 6px",
              fontFamily: "var(--sans)",
              fontSize: 8.5,
              fontWeight: 700,
              borderRadius: 2
            }}>
              RESEARCH LEAD · NOT A TRADE SIGNAL
            </span>
          </div>
          <span style={{ fontFamily: "var(--mono)", fontSize: 9, color: "var(--text-muted)" }}>
            ANOMALY Z-SCORE + CORPORATE DISCLOSURE SYNTHESIS
          </span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
          {leadsData.map((lead) => (
            <div
              key={lead.lead_id}
              style={{
                background: "var(--bg-inset)",
                border: "1px solid var(--border-subtle)",
                borderRadius: 2,
                padding: "8px 10px",
                display: "flex",
                flexDirection: "column",
                gap: 4
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span style={{ fontFamily: "var(--sans)", fontSize: 11.5, fontWeight: 650, color: "var(--text-primary)" }}>
                  {lead.target_entity}
                </span>
                <span style={{
                  fontFamily: "var(--mono)",
                  fontSize: 9,
                  fontWeight: 700,
                  color: lead.direction === "POSITIVE" ? "var(--accent-teal)" : "var(--accent-red)"
                }}>
                  {lead.direction === "POSITIVE" ? "▲ BENEFICIARY" : "▼ MARGIN COMPRESSION"}
                </span>
              </div>

              <div style={{ fontFamily: "var(--mono)", fontSize: 9.5, color: "var(--accent-amber)" }}>
                SHOCK: {lead.shock_variable}
              </div>

              <div style={{ fontSize: 10, color: "var(--text-secondary)", lineHeight: 1.4, fontFamily: "var(--sans)" }}>
                {lead.exposure_summary}
              </div>

              <div style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderTop: "1px solid var(--border-subtle)",
                marginTop: 4,
                paddingTop: 4,
                fontFamily: "var(--mono)",
                fontSize: 8.5,
                color: "var(--text-muted)"
              }}>
                <span>STATUS: {lead.lead_status}</span>
                <span>HISTORICAL β: {lead.historical_sensitivity?.toFixed(2)}</span>
                <span>SRC: {lead.evidence_state}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
