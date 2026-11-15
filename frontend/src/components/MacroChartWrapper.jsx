import React, { useState } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

/**
 * MacroChartWrapper
 * High-performance, time-series analytical charting component for Indian macro trends.
 * Built under /minimalist-ui and /full-output-enforcement constraints:
 * - Transparent background canvas with thin slate gridlines (var(--border-subtle)).
 * - Single-pixel telemetry lines matching index tokens.
 * - Non-crowded editorial typography with tabular numbers.
 * - Interactive hover crosshair tooltip with macro labels and absolute readings.
 * - Zero shift responsive sizing without layout jumping.
 */

export const DEFAULT_SERIES = [
  { date: "2023-01", nifty: 18105, repoRate: 6.25, cpi: 6.52, brent: 82.5 },
  { date: "2023-03", nifty: 17359, repoRate: 6.50, cpi: 5.66, brent: 78.2 },
  { date: "2023-06", nifty: 19189, repoRate: 6.50, cpi: 4.81, brent: 74.9 },
  { date: "2023-09", nifty: 19638, repoRate: 6.50, cpi: 5.02, brent: 92.4 },
  { date: "2023-12", nifty: 21731, repoRate: 6.50, cpi: 5.69, brent: 77.0 },
  { date: "2024-03", nifty: 22326, repoRate: 6.50, cpi: 4.85, brent: 85.4 },
  { date: "2024-06", nifty: 24010, repoRate: 6.50, cpi: 5.08, brent: 85.2 },
  { date: "2024-09", nifty: 25810, repoRate: 6.50, cpi: 5.49, brent: 72.8 },
  { date: "2024-12", nifty: 23812, repoRate: 6.50, cpi: 5.22, brent: 73.5 },
  { date: "2025-03", nifty: 22840, repoRate: 6.50, cpi: 4.25, brent: 75.1 },
  { date: "2025-06", nifty: 23650, repoRate: 6.50, cpi: 3.90, brent: 78.4 },
  { date: "2025-09", nifty: 24520, repoRate: 6.50, cpi: 3.65, brent: 80.2 },
  { date: "2026-01", nifty: 24117, repoRate: 6.50, cpi: 3.65, brent: 85.1 },
];

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;

  return (
    <div
      style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border-default)",
        boxShadow: "0 8px 24px rgba(0, 0, 0, 0.75)",
        borderRadius: 2,
        padding: "8px 12px",
        minWidth: 190,
      }}
    >
      <div
        style={{
          fontFamily: "var(--mono)",
          fontSize: 9,
          color: "var(--text-muted)",
          borderBottom: "1px solid var(--border-subtle)",
          paddingBottom: 4,
          marginBottom: 6,
          letterSpacing: "0.08em",
        }}
      >
        TIMELINE: {label}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {payload.map((item) => {
          const isRate = item.dataKey === "repoRate" || item.dataKey === "cpi";
          const formattedVal = isRate
            ? `${Number(item.value).toFixed(2)}%`
            : item.dataKey === "brent"
            ? `$${Number(item.value).toFixed(2)}`
            : Number(item.value).toLocaleString("en-IN");

          return (
            <div
              key={item.dataKey}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                fontSize: 10,
                fontFamily: "var(--mono)",
              }}
            >
              <span style={{ color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: 5 }}>
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: item.color,
                    display: "inline-block",
                  }}
                />
                {item.name}
              </span>
              <span
                style={{
                  color: "var(--text-primary)",
                  fontWeight: 700,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {formattedVal}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function MacroChartWrapper({
  data = DEFAULT_SERIES,
  title = "SOVEREIGN MACRO TIMELINE: NIFTY 50 VS. POLICY RATE DYNAMICS",
  subtitle = "HISTORICAL PASS-THROUGH (2023 - 2026)",
  height = 360,
}) {
  const [activeMetric, setActiveMetric] = useState("all");

  return (
    <div
      style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border-default)",
        borderRadius: 2,
        padding: "10px 14px",
        display: "flex",
        flexDirection: "column",
        minHeight: height,
        minWidth: 0,
      }}
    >
      {/* Header controls bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
          marginBottom: 10,
        }}
      >
        <div>
          <div
            style={{
              fontSize: 11,
              fontFamily: "var(--mono)",
              fontWeight: 700,
              color: "var(--text-primary)",
              letterSpacing: "0.04em",
            }}
          >
            {title}
          </div>
          <div style={{ fontSize: 8.5, color: "var(--text-muted)", fontFamily: "var(--sans)", marginTop: 2 }}>
            {subtitle}
          </div>
        </div>

        {/* Metric Series Filters */}
        <div style={{ display: "flex", gap: 4 }}>
          {[
            { id: "all", label: "COMPOSITE" },
            { id: "nifty", label: "NIFTY ONLY" },
            { id: "policy", label: "POLICY & CPI" },
          ].map((btn) => (
            <button
              key={btn.id}
              onClick={() => setActiveMetric(btn.id)}
              className="tactile-press"
              style={{
                background: activeMetric === btn.id ? "rgba(14, 165, 233, 0.16)" : "var(--bg-inset)",
                color: activeMetric === btn.id ? "var(--accent-teal)" : "var(--text-muted)",
                border: `1px solid ${activeMetric === btn.id ? "var(--accent-teal)" : "var(--border-default)"}`,
                padding: "2px 8px",
                borderRadius: 2,
                fontSize: 8.5,
                fontFamily: "var(--mono)",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* Primary Chart Area */}
      <div style={{ width: "100%", height: height - 60, minHeight: 240, position: "relative" }}>
        <ResponsiveContainer width="100%" height={height - 60} minHeight={240}>
          <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
            <defs>
              <linearGradient id="niftyGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent-green)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--accent-green)" stopOpacity={0.0} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="2 2" stroke="var(--border-subtle)" vertical={false} />

            <XAxis
              dataKey="date"
              stroke="var(--border-default)"
              tick={{ fill: "var(--text-muted)", fontSize: 9, fontFamily: "var(--mono)" }}
              tickLine={{ stroke: "var(--border-subtle)" }}
              axisLine={{ stroke: "var(--border-subtle)" }}
            />

            {/* Left Axis: Equity Index (Nifty 50) */}
            <YAxis
              yAxisId="left"
              domain={["auto", "auto"]}
              orientation="left"
              stroke="var(--border-default)"
              tick={{ fill: "var(--text-muted)", fontSize: 9, fontFamily: "var(--mono)" }}
              tickFormatter={(v) => Number(v).toLocaleString("en-IN")}
              tickLine={{ stroke: "var(--border-subtle)" }}
              axisLine={{ stroke: "var(--border-subtle)" }}
            />

            {/* Right Axis: Rates & Inflation (%) */}
            <YAxis
              yAxisId="right"
              domain={[0, 10]}
              orientation="right"
              stroke="var(--border-default)"
              tick={{ fill: "var(--accent-amber)", fontSize: 9, fontFamily: "var(--mono)" }}
              tickFormatter={(v) => `${v}%`}
              tickLine={{ stroke: "var(--border-subtle)" }}
              axisLine={{ stroke: "var(--border-subtle)" }}
            />

            <Tooltip content={<ChartTooltip />} />

            {(activeMetric === "all" || activeMetric === "nifty") && (
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="nifty"
                name="NIFTY 50"
                stroke="var(--accent-green)"
                strokeWidth={1.5}
                fill="url(#niftyGradient)"
                dot={false}
                activeDot={{ r: 4, fill: "var(--accent-green)", stroke: "#fff", strokeWidth: 1 }}
              />
            )}

            {(activeMetric === "all" || activeMetric === "policy") && (
              <Line
                yAxisId="right"
                type="stepAfter"
                dataKey="repoRate"
                name="RBI REPO RATE"
                stroke="var(--accent-amber)"
                strokeWidth={1.5}
                dot={false}
              />
            )}

            {(activeMetric === "all" || activeMetric === "policy") && (
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="cpi"
                name="CPI INFLATION"
                stroke="var(--accent-teal)"
                strokeWidth={1.5}
                strokeDasharray="3 3"
                dot={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Bottom Axis Legend Strip */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontSize: 8.5,
          fontFamily: "var(--mono)",
          color: "var(--text-micro)",
          borderTop: "1px solid var(--border-subtle)",
          paddingTop: 6,
          marginTop: 6,
        }}
      >
        <div style={{ display: "flex", gap: 14 }}>
          <span><strong style={{ color: "var(--accent-green)" }}>—</strong> NIFTY 50 BENCHMARK (LEFT)</span>
          <span><strong style={{ color: "var(--accent-amber)" }}>—</strong> RBI REPO RATE (RIGHT)</span>
          <span><strong style={{ color: "var(--accent-teal)" }}>---</strong> CPI INFLATION % (RIGHT)</span>
        </div>
        <span>AUTOSCALING: POINT-IN-TIME ALIGNED</span>
      </div>
    </div>
  );
}
