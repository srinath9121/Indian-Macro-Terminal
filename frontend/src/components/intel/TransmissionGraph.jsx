import React, { useMemo, useState } from "react";

/**
 * TransmissionGraph
 * Layered, directed dependency map: Event → Commodity → Currency → Macro →
 * Sector → Company → Asset → Market Reaction.
 *
 * Edge semantics:
 *   β    = standardized elasticity of target to a 1σ move in source (signed)
 *   lag  = median transmission lag
 *   conf = historical fit of the relationship
 *
 * Pure SVG — no graph library. Layout is deterministic (layer columns),
 * which reads like an analyst's dependency chart rather than a force cloud.
 */

const LAYERS = ["EVENT", "COMMODITY", "CURRENCY", "MACRO", "SECTOR", "COMPANY", "ASSET", "REACTION"];

const TONE = {
  green: "var(--accent-green)",
  red: "var(--accent-red)",
  amber: "var(--accent-amber)",
  neutral: "var(--text-muted)",
};

const EDGE = {
  pos: "var(--accent-teal)",
  neg: "#6e4550",
  posActive: "var(--accent-teal)",
  negActive: "#d48a96",
};

// ── Scenario library ──────────────────────────────────────────────────────────
const SCENARIOS = {
  hormuz: {
    name: "Strait of Hormuz Disruption",
    code: "GEO-HRMZ",
    asOf: "05 OCT 2026 · 16:45 IST",
    nodes: [
      { id: "ev",    layer: 0, label: "Hormuz Transit Stress", value: "GTI 7.8",      delta: "+2.1",     tone: "red" },
      { id: "brent", layer: 1, label: "Brent Crude",           value: "$85.12",       delta: "+6.4%",    tone: "red" },
      { id: "lng",   layer: 1, label: "LNG (JKM)",             value: "$13.8/MMBtu",  delta: "+9.1%",    tone: "red" },
      { id: "inr",   layer: 2, label: "USD / INR",             value: "83.24",        delta: "+0.42%",   tone: "amber" },
      { id: "cad",   layer: 3, label: "Current Account Def.",  value: "-1.6% GDP",    delta: "-35 bps",  tone: "red" },
      { id: "cpi",   layer: 3, label: "CPI Headline",          value: "5.10%",        delta: "+18 bps",  tone: "amber" },
      { id: "gsec",  layer: 3, label: "10Y G-Sec Yield",       value: "7.04%",        delta: "+9 bps",   tone: "amber" },
      { id: "omc",   layer: 4, label: "Oil Marketing (OMC)",   value: "EBITDA",       delta: "-3.2%",    tone: "red" },
      { id: "avn",   layer: 4, label: "Aviation",              value: "Margin",       delta: "-4.8%",    tone: "red" },
      { id: "ep",    layer: 4, label: "Upstream E&P",          value: "Realization",  delta: "+5.1%",    tone: "green" },
      { id: "bank",  layer: 4, label: "Banks / NBFC",          value: "NIM",          delta: "-6 bps",   tone: "amber" },
      { id: "bpcl",  layer: 5, label: "BPCL",                  value: "₹612.30",      delta: "-2.4%",    tone: "red" },
      { id: "indigo",layer: 5, label: "INDIGO",                value: "₹4,186",       delta: "-3.1%",    tone: "red" },
      { id: "ongc",  layer: 5, label: "ONGC",                  value: "₹268.45",      delta: "+2.2%",    tone: "green" },
      { id: "hdfc",  layer: 5, label: "HDFCBANK",              value: "₹1,640",       delta: "-0.6%",    tone: "amber" },
      { id: "nen",   layer: 6, label: "NIFTY ENERGY",          value: "38,412",       delta: "-1.05%",   tone: "red" },
      { id: "n50",   layer: 6, label: "NIFTY 50",              value: "24,016",       delta: "-0.42%",   tone: "red" },
      { id: "vix",   layer: 6, label: "INDIA VIX",             value: "15.90",        delta: "+12.0%",   tone: "red" },
      { id: "fii",   layer: 7, label: "FII Net Flow",          value: "-₹3,247 Cr",   delta: "SELL",     tone: "red" },
      { id: "bias",  layer: 7, label: "Market Bias",           value: "DEFENSIVE",    delta: "74%",      tone: "amber" },
    ],
    edges: [
      { from: "ev",    to: "brent",  beta:  0.82, lag: "0d",  conf: 92, channel: "Supply risk premium" },
      { from: "ev",    to: "lng",    beta:  0.64, lag: "1d",  conf: 81, channel: "Qatar LNG routing" },
      { from: "ev",    to: "vix",    beta:  0.38, lag: "0d",  conf: 79, channel: "Risk-off hedging" },
      { from: "brent", to: "inr",    beta:  0.31, lag: "1d",  conf: 78, channel: "Oil import USD demand" },
      { from: "brent", to: "cad",    beta: -0.42, lag: "1Q",  conf: 70, channel: "Import bill" },
      { from: "brent", to: "cpi",    beta:  0.18, lag: "30d", conf: 74, channel: "Fuel & transport pass-through" },
      { from: "lng",   to: "cpi",    beta:  0.07, lag: "30d", conf: 61, channel: "Fertilizer / power cost" },
      { from: "brent", to: "omc",    beta: -0.56, lag: "1d",  conf: 84, channel: "Under-recovery" },
      { from: "brent", to: "avn",    beta: -0.61, lag: "1d",  conf: 86, channel: "ATF cost (~40% opex)" },
      { from: "brent", to: "ep",     beta:  0.48, lag: "1d",  conf: 80, channel: "Crude realization" },
      { from: "inr",   to: "cpi",    beta:  0.12, lag: "30d", conf: 66, channel: "Imported inflation" },
      { from: "inr",   to: "gsec",   beta:  0.22, lag: "5d",  conf: 71, channel: "RBI FX defence / liquidity" },
      { from: "cpi",   to: "gsec",   beta:  0.28, lag: "10d", conf: 69, channel: "Policy rate expectations" },
      { from: "cad",   to: "gsec",   beta: -0.15, lag: "1Q",  conf: 58, channel: "External funding need" },
      { from: "gsec",  to: "bank",   beta: -0.34, lag: "5d",  conf: 72, channel: "AFS bond MTM" },
      { from: "omc",   to: "bpcl",   beta:  0.88, lag: "0d",  conf: 90, channel: "Sector beta" },
      { from: "avn",   to: "indigo", beta:  0.91, lag: "0d",  conf: 91, channel: "Sector beta" },
      { from: "ep",    to: "ongc",   beta:  0.79, lag: "0d",  conf: 88, channel: "Sector beta" },
      { from: "bank",  to: "hdfc",   beta:  0.63, lag: "0d",  conf: 82, channel: "Sector beta" },
      { from: "bpcl",  to: "nen",    beta:  0.21, lag: "0d",  conf: 85, channel: "Index weight 9.8%" },
      { from: "ongc",  to: "nen",    beta:  0.34, lag: "0d",  conf: 87, channel: "Index weight 14.2%" },
      { from: "hdfc",  to: "n50",    beta:  0.13, lag: "0d",  conf: 89, channel: "Index weight 11.6%" },
      { from: "nen",   to: "n50",    beta:  0.12, lag: "0d",  conf: 83, channel: "Sector weight" },
      { from: "inr",   to: "fii",    beta: -0.47, lag: "2d",  conf: 76, channel: "USD-adjusted returns" },
      { from: "n50",   to: "fii",    beta:  0.29, lag: "1d",  conf: 68, channel: "Momentum allocation" },
      { from: "n50",   to: "bias",   beta:  0.44, lag: "0d",  conf: 72, channel: "Breadth regime" },
      { from: "vix",   to: "bias",   beta: -0.52, lag: "0d",  conf: 77, channel: "Volatility regime" },
    ],
  },

  fed: {
    name: "US Fed +50 bp Hawkish Surprise",
    code: "MON-FOMC",
    asOf: "05 OCT 2026 · 23:30 IST",
    nodes: [
      { id: "ev",    layer: 0, label: "FOMC +50 bp Surprise", value: "FFR 5.75%",     delta: "+50 bp",   tone: "red" },
      { id: "dxy",   layer: 1, label: "DXY Index",            value: "106.20",        delta: "+1.1%",    tone: "amber" },
      { id: "brent", layer: 1, label: "Brent Crude",          value: "$83.40",        delta: "-2.0%",    tone: "green" },
      { id: "inr",   layer: 2, label: "USD / INR",            value: "83.71",         delta: "+0.56%",   tone: "red" },
      { id: "spr",   layer: 3, label: "US–IN Yield Spread",   value: "+221 bps",      delta: "-45 bps",  tone: "red" },
      { id: "rbi",   layer: 3, label: "RBI Policy Bias",      value: "HAWKISH",       delta: "Δ HOLD",   tone: "amber" },
      { id: "gsec",  layer: 3, label: "10Y G-Sec Yield",      value: "7.18%",         delta: "+14 bps",  tone: "red" },
      { id: "it",    layer: 4, label: "IT Services",          value: "USD Rev",       delta: "+2.1%",    tone: "green" },
      { id: "bank",  layer: 4, label: "Banks / NBFC",         value: "NIM",           delta: "-8 bps",   tone: "red" },
      { id: "re",    layer: 4, label: "Real Estate",          value: "Demand",        delta: "-3.4%",    tone: "red" },
      { id: "infy",  layer: 5, label: "INFY",                 value: "₹1,571",        delta: "+1.9%",    tone: "green" },
      { id: "tcs",   layer: 5, label: "TCS",                  value: "₹3,896",        delta: "+1.4%",    tone: "green" },
      { id: "sbin",  layer: 5, label: "SBIN",                 value: "₹798.60",       delta: "-1.7%",    tone: "red" },
      { id: "dlf",   layer: 5, label: "DLF",                  value: "₹812.40",       delta: "-4.2%",    tone: "red" },
      { id: "nit",   layer: 6, label: "NIFTY IT",             value: "41,288",        delta: "+1.6%",    tone: "green" },
      { id: "nbk",   layer: 6, label: "NIFTY BANK",           value: "54,627",        delta: "-1.4%",    tone: "red" },
      { id: "n50",   layer: 6, label: "NIFTY 50",             value: "23,900",        delta: "-0.9%",    tone: "red" },
      { id: "fii",   layer: 7, label: "FII Net Flow",         value: "-₹6,120 Cr",    delta: "SELL",     tone: "red" },
      { id: "bias",  layer: 7, label: "Market Bias",          value: "RISK-OFF",      delta: "81%",      tone: "red" },
    ],
    edges: [
      { from: "ev",    to: "dxy",  beta:  0.74, lag: "0d",  conf: 90, channel: "Rate differential" },
      { from: "ev",    to: "brent",beta: -0.22, lag: "1d",  conf: 60, channel: "Demand destruction" },
      { from: "ev",    to: "spr",  beta: -0.90, lag: "0d",  conf: 95, channel: "Carry compression" },
      { from: "dxy",   to: "inr",  beta:  0.52, lag: "0d",  conf: 85, channel: "EM FX beta" },
      { from: "brent", to: "inr",  beta:  0.18, lag: "1d",  conf: 58, channel: "Oil import USD demand" },
      { from: "inr",   to: "rbi",  beta:  0.36, lag: "15d", conf: 68, channel: "FX stability mandate" },
      { from: "spr",   to: "rbi",  beta: -0.44, lag: "15d", conf: 70, channel: "Spread defence" },
      { from: "spr",   to: "gsec", beta: -0.31, lag: "2d",  conf: 72, channel: "FPI debt outflow" },
      { from: "rbi",   to: "gsec", beta:  0.58, lag: "5d",  conf: 76, channel: "Policy path repricing" },
      { from: "inr",   to: "it",   beta:  0.62, lag: "0d",  conf: 83, channel: "USD revenue translation" },
      { from: "gsec",  to: "bank", beta: -0.41, lag: "5d",  conf: 73, channel: "Funding cost / MTM" },
      { from: "gsec",  to: "re",   beta: -0.55, lag: "10d", conf: 71, channel: "Mortgage affordability" },
      { from: "it",    to: "infy", beta:  0.84, lag: "0d",  conf: 89, channel: "Sector beta" },
      { from: "it",    to: "tcs",  beta:  0.80, lag: "0d",  conf: 88, channel: "Sector beta" },
      { from: "bank",  to: "sbin", beta:  0.77, lag: "0d",  conf: 84, channel: "Sector beta" },
      { from: "re",    to: "dlf",  beta:  0.86, lag: "0d",  conf: 86, channel: "Sector beta" },
      { from: "infy",  to: "nit",  beta:  0.48, lag: "0d",  conf: 90, channel: "Index weight 27%" },
      { from: "tcs",   to: "nit",  beta:  0.39, lag: "0d",  conf: 90, channel: "Index weight 22%" },
      { from: "sbin",  to: "nbk",  beta:  0.36, lag: "0d",  conf: 88, channel: "Index weight 10%" },
      { from: "nit",   to: "n50",  beta:  0.14, lag: "0d",  conf: 85, channel: "Sector weight" },
      { from: "nbk",   to: "n50",  beta:  0.35, lag: "0d",  conf: 87, channel: "Sector weight" },
      { from: "dlf",   to: "n50",  beta:  0.03, lag: "0d",  conf: 70, channel: "Index weight" },
      { from: "spr",   to: "fii",  beta: -0.66, lag: "2d",  conf: 81, channel: "Carry unwind" },
      { from: "n50",   to: "fii",  beta:  0.29, lag: "1d",  conf: 68, channel: "Momentum allocation" },
      { from: "n50",   to: "bias", beta:  0.61, lag: "0d",  conf: 74, channel: "Breadth regime" },
    ],
  },
};

// ── Layout constants (SVG user units) ─────────────────────────────────────────
const VW = 1400;
const VH = 470;
const PAD_X = 12;
const TOP = 40;
const BOTTOM = 10;
const NW = 128;
const NH = 40;
const STEP = (VW - PAD_X * 2 - NW) / (LAYERS.length - 1);

function fmtBeta(b) {
  return `${b >= 0 ? "+" : "−"}${Math.abs(b).toFixed(2)}`;
}

export default function TransmissionGraph() {
  const [scenarioKey, setScenarioKey] = useState("hormuz");
  const [hoverId, setHoverId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);

  const scenario = SCENARIOS[scenarioKey];
  const { nodes, edges } = scenario;
  const activeId = hoverId ?? selectedId;

  // Node positions
  const pos = useMemo(() => {
    const byLayer = {};
    nodes.forEach((n) => (byLayer[n.layer] = byLayer[n.layer] || []).push(n));
    const out = {};
    Object.entries(byLayer).forEach(([layer, list]) => {
      const slot = (VH - TOP - BOTTOM) / list.length;
      list.forEach((n, i) => {
        out[n.id] = { x: PAD_X + Number(layer) * STEP, y: TOP + slot * (i + 0.5) - NH / 2 };
      });
    });
    return out;
  }, [nodes]);

  const nodeById = useMemo(() => Object.fromEntries(nodes.map((n) => [n.id, n])), [nodes]);

  // Upstream + downstream closure of the active node
  const connected = useMemo(() => {
    if (!activeId) return null;
    const set = new Set([activeId]);
    const walk = (start, dir) => {
      const stack = [start];
      while (stack.length) {
        const cur = stack.pop();
        edges.forEach((e) => {
          const [a, b] = dir === "down" ? [e.from, e.to] : [e.to, e.from];
          if (a === cur && !set.has(b)) {
            set.add(b);
            stack.push(b);
          }
        });
      }
    };
    walk(activeId, "down");
    walk(activeId, "up");
    return set;
  }, [activeId, edges]);

  const edgeActive = (e) => connected && connected.has(e.from) && connected.has(e.to);

  // Strongest propagated β from the event to every node (DAG max-|product| path)
  const propagation = useMemo(() => {
    const best = {};
    nodes.filter((n) => n.layer === 0).forEach((n) => (best[n.id] = { v: 1, path: [n.id] }));
    [...edges]
      .sort((a, b) => nodeById[a.from].layer - nodeById[b.from].layer)
      .forEach((e) => {
        const b = best[e.from];
        if (!b) return;
        const v = b.v * e.beta;
        const cur = best[e.to];
        if (!cur || Math.abs(v) > Math.abs(cur.v)) best[e.to] = { v, path: [...b.path, e.to] };
      });
    return best;
  }, [nodes, edges, nodeById]);

  // Ledger rows: active subgraph, or strongest links overall
  const ledger = useMemo(() => {
    const list = connected ? edges.filter(edgeActive) : edges;
    return [...list]
      .sort((a, b) => Math.abs(b.beta) * b.conf - Math.abs(a.beta) * a.conf)
      .slice(0, connected ? 14 : 10);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, edges]);

  const activeNode = activeId ? nodeById[activeId] : null;
  const activeProp = activeId ? propagation[activeId] : null;

  const switchScenario = (k) => {
    setScenarioKey(k);
    setHoverId(null);
    setSelectedId(null);
  };

  return (
    <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
      {/* ── Header ── */}
      <div className="panel-header">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span>Global → India Transmission Map</span>
          <span style={{ color: "var(--text-micro)", fontWeight: 500 }}>
            {scenario.code} · <span style={{ color: "var(--accent-amber)", fontWeight: 700 }}>ILLUSTRATIVE MODEL PRESET • NOT VERIFIED DATA</span>
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Legend />
          <div style={{ display: "flex", gap: 2, border: "1px solid var(--border-default)", borderRadius: 2, padding: 1 }}>
            {Object.entries(SCENARIOS).map(([k, s]) => (
              <button data-terminal-control="data" type="button"
                key={k}
                id={`trx-scenario-${k}`}
                onClick={() => switchScenario(k)}
                style={{
                  border: "none",
                  background: scenarioKey === k ? "var(--bg-elevated)" : "transparent",
                  color: scenarioKey === k ? "var(--text-primary)" : "var(--text-muted)",
                  fontSize: 9,
                  fontFamily: "var(--sans)",
                  fontWeight: 650,
                  padding: "2px 6px",
                  borderRadius: 1,
                  cursor: "pointer",
                  letterSpacing: "0.03em",
                }}
              >
                {s.name.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Graph ── */}
      <div style={{ padding: "4px 6px 0 6px", background: "var(--bg-inset)" }}>
        <svg
          viewBox={`0 0 ${VW} ${VH}`}
          width="100%"
          style={{ display: "block" }}
          onClick={(e) => e.target.tagName === "svg" && setSelectedId(null)}
        >
          <defs>
            {Object.entries(EDGE).map(([k, c]) => (
              <marker key={k} id={`trx-arrow-${k}`} viewBox="0 0 6 6" refX="6" refY="3" markerWidth="5" markerHeight="5" orient="auto">
                <path d="M0,0 L6,3 L0,6 z" fill={c} />
              </marker>
            ))}
          </defs>

          {/* Column headers */}
          {LAYERS.map((l, i) => {
            const x = PAD_X + i * STEP;
            return (
              <g key={l}>
                <text x={x} y={16} fontSize={8.5} fill="var(--text-muted)" style={{ fontFamily: "var(--mono)", letterSpacing: "0.08em" }}>
                  <tspan fill="#3b4656">{String(i + 1).padStart(2, "0")}</tspan>
                  {"  "}
                  {l}
                </text>
                <line x1={x} x2={x + NW} y1={24} y2={24} stroke="#1b222f" strokeWidth={1} />
              </g>
            );
          })}

          {/* Edges */}
          {edges.map((e, i) => {
            const a = pos[e.from];
            const b = pos[e.to];
            if (!a || !b) return null;
            const x1 = a.x + NW;
            const y1 = a.y + NH / 2;
            const x2 = b.x - 1;
            const y2 = b.y + NH / 2;
            const c = (x2 - x1) * 0.45;
            const isActive = edgeActive(e);
            const dim = connected && !isActive;
            const neg = e.beta < 0;
            const key = neg ? (isActive ? "negActive" : "neg") : isActive ? "posActive" : "pos";
            const width = 0.6 + Math.abs(e.beta) * 1.6;
            return (
              <path
                key={i}
                d={`M${x1},${y1} C${x1 + c},${y1} ${x2 - c},${y2} ${x2},${y2}`}
                fill="none"
                stroke={EDGE[key]}
                strokeWidth={width}
                strokeDasharray={e.conf < 65 ? "3 2" : undefined}
                opacity={dim ? 0.08 : 1}
                markerEnd={`url(#trx-arrow-${key})`}
              />
            );
          })}

          {/* Edge labels (strong links by default, all links on the active path) */}
          {edges.map((e, i) => {
            const isActive = edgeActive(e);
            const show = connected ? isActive : Math.abs(e.beta) >= 0.5;
            if (!show) return null;
            const a = pos[e.from];
            const b = pos[e.to];
            const mx = (a.x + NW + b.x) / 2;
            const my = (a.y + b.y) / 2 + NH / 2;
            const text = fmtBeta(e.beta);
            const w = text.length * 5.4 + 6;
            return (
              <g key={`l${i}`} transform={`translate(${mx - w / 2},${my - 6})`} pointerEvents="none">
                <rect width={w} height={12} fill="#0a0d13" stroke="#1b222f" strokeWidth={0.75} rx={1} />
                <text
                  x={w / 2}
                  y={8.6}
                  textAnchor="middle"
                  fontSize={8.5}
                  fill={e.beta < 0 ? "#d48a96" : "var(--accent-teal)"}
                  style={{ fontFamily: "var(--mono)", fontVariantNumeric: "tabular-nums" }}
                >
                  {text}
                </text>
              </g>
            );
          })}

          {/* Nodes */}
          {nodes.map((n) => {
            const p = pos[n.id];
            const isActive = n.id === activeId;
            const dim = connected && !connected.has(n.id);
            return (
              <g
                key={n.id}
                id={`trx-node-${n.id}`}
                transform={`translate(${p.x},${p.y})`}
                opacity={dim ? 0.22 : 1}
                style={{ cursor: "pointer" }}
                onMouseEnter={() => setHoverId(n.id)}
                onMouseLeave={() => setHoverId(null)}
                onClick={(ev) => {
                  ev.stopPropagation();
                  setSelectedId((cur) => (cur === n.id ? null : n.id));
                }}
              >
                <rect
                  width={NW}
                  height={NH}
                  fill={isActive ? "#121a27" : "#0c1018"}
                  stroke={isActive ? "var(--border-default)" : n.id === selectedId ? "var(--accent-teal)" : "#222c3b"}
                  strokeWidth={1}
                  rx={1}
                />
                <rect width={2} height={NH} fill={TONE[n.tone] || TONE.neutral} />
                <text x={8} y={14} fontSize={9.5} fill="#aab6c6" style={{ fontFamily: "var(--sans)" }}>
                  {n.label}
                </text>
                <text
                  x={8}
                  y={31}
                  fontSize={10.5}
                  fontWeight={600}
                  fill="#e6edf5"
                  style={{ fontFamily: "var(--mono)", fontVariantNumeric: "tabular-nums" }}
                >
                  {n.value}
                </text>
                <text
                  x={NW - 6}
                  y={31}
                  textAnchor="end"
                  fontSize={9}
                  fill={TONE[n.tone] || TONE.neutral}
                  style={{ fontFamily: "var(--mono)", fontVariantNumeric: "tabular-nums" }}
                >
                  {n.delta}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* ── Ledger + Inspector ── */}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 8fr) minmax(0, 4fr)", borderTop: "1px solid var(--border-default)" }}>
        <div style={{ borderRight: "1px solid var(--border-default)", overflowX: "auto" }}>
          <table className="terminal-table">
            <thead>
              <tr>
                <th>Link</th>
                <th>Channel</th>
                <th style={{ textAlign: "right", textTransform: "none" }}>β</th>
                <th style={{ textAlign: "right" }}>Lag</th>
                <th style={{ textAlign: "right" }}>Conf</th>
              </tr>
            </thead>
            <tbody>
              {ledger.map((e, i) => (
                <tr key={i}>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <span style={{ color: "var(--text-primary)" }}>{nodeById[e.from].label}</span>
                    <span style={{ color: "var(--text-micro)", margin: "0 6px" }}>→</span>
                    <span style={{ color: "var(--text-secondary)" }}>{nodeById[e.to].label}</span>
                  </td>
                  <td style={{ color: "var(--text-muted)", fontFamily: "var(--sans)", fontSize: 10.5 }}>{e.channel}</td>
                  <td style={{ textAlign: "right", color: e.beta < 0 ? "#d48a96" : "var(--accent-teal)", fontWeight: 600 }}>{fmtBeta(e.beta)}</td>
                  <td style={{ textAlign: "right", color: "var(--text-secondary)" }}>{e.lag}</td>
                  <td style={{ textAlign: "right", color: e.conf < 65 ? "var(--accent-amber)" : "var(--text-secondary)" }}>{e.conf}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ padding: "8px 10px", fontFamily: "var(--mono)", fontSize: 10 }}>
          {activeNode ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-muted)", fontSize: 8.5, letterSpacing: "0.06em" }}>
                <span>NODE · {LAYERS[activeNode.layer]}</span>
                <span>{selectedId ? "PINNED" : "HOVER"}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 4 }}>
                <span style={{ fontFamily: "var(--sans)", fontSize: 12, color: "var(--text-primary)", fontWeight: 600 }}>{activeNode.label}</span>
                <span style={{ color: TONE[activeNode.tone] }}>{activeNode.delta}</span>
              </div>
              <div style={{ fontSize: 14, color: "var(--text-primary)", fontWeight: 600, marginTop: 2 }}>{activeNode.value}</div>

              <div style={{ borderTop: "1px solid var(--border-subtle)", marginTop: 8, paddingTop: 6 }}>
                <Row k="Propagated β from event" v={activeProp ? fmtBeta(activeProp.v) : "—"} />
                <Row k="Inbound links" v={edges.filter((e) => e.to === activeId).length} />
                <Row k="Outbound links" v={edges.filter((e) => e.from === activeId).length} />
              </div>

              {activeProp && activeProp.path.length > 1 && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ color: "var(--text-muted)", fontSize: 8.5, letterSpacing: "0.06em", marginBottom: 3 }}>DOMINANT PATH</div>
                  <div style={{ color: "var(--text-secondary)", lineHeight: 1.55, fontSize: 9.5 }}>
                    {activeProp.path.map((id, i) => (
                      <span key={id}>
                        {i > 0 && <span style={{ color: "var(--text-micro)" }}> → </span>}
                        <span style={{ color: id === activeId ? "var(--text-primary)" : undefined }}>{nodeById[id].label}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div style={{ color: "var(--text-muted)", fontSize: 8.5, letterSpacing: "0.06em" }}>SCENARIO</div>
              <div style={{ fontFamily: "var(--sans)", fontSize: 12, color: "var(--text-primary)", fontWeight: 600, marginTop: 3 }}>{scenario.name}</div>
              <div style={{ borderTop: "1px solid var(--border-subtle)", marginTop: 8, paddingTop: 6 }}>
                <Row k="Nodes" v={nodes.length} />
                <Row k="Transmission links" v={edges.length} />
                <Row k="Low-confidence links (<65%)" v={edges.filter((e) => e.conf < 65).length} />
                <Row k="Event → NIFTY 50 (β)" v={propagation.n50 ? fmtBeta(propagation.n50.v) : "—"} />
                <Row k="Event → FII flow (β)" v={propagation.fii ? fmtBeta(propagation.fii.v) : "—"} />
              </div>
              <div style={{ color: "var(--text-micro)", fontSize: 8.5, marginTop: 8, lineHeight: 1.5 }}>
                Hover a node to trace upstream causes and downstream exposure. Click to pin.
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Provenance footer ── */}
      <div
        style={{
          borderTop: "1px solid var(--border-default)",
          padding: "4px 10px",
          fontFamily: "var(--mono)",
          fontSize: 8.5,
          color: "var(--text-micro)",
          display: "flex",
          justifyContent: "space-between",
          background: "var(--bg-inset)",
        }}
      >
        <span>β = standardized elasticity of target to 1σ source shock · Lag = median transmission lag · Conf = illustrative confidence assumption (not verified statistical fit)</span>
        <span>SRC: NSE · RBI DBIE · FRED · EIA · GDELT 2.0</span>
      </div>
    </div>
  );
}

function Row({ k, v }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "2px 0" }}>
      <span style={{ color: "var(--text-muted)" }}>{k}</span>
      <span style={{ color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>{v}</span>
    </div>
  );
}

function Legend() {
  const item = (color, label, dashed) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
      <svg width="16" height="6">
        <line x1="0" y1="3" x2="16" y2="3" stroke={color} strokeWidth="1.4" strokeDasharray={dashed ? "3 2" : undefined} />
      </svg>
      <span>{label}</span>
    </span>
  );
  return (
    <span style={{ display: "inline-flex", gap: 10, color: "var(--text-muted)", fontWeight: 500, fontSize: 8.5, textTransform: "none" }}>
      {item(EDGE.posActive, "β > 0")}
      {item(EDGE.negActive, "β < 0")}
      {item("var(--text-muted)", "conf < 65%", true)}
    </span>
  );
}
