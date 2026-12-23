import React, { useState, useMemo, Fragment } from "react";
import { Link } from "react-router-dom";
import { SakugaTabs, SakugaInput } from "../common/SakugaControls";

/**
 * InstitutionalTable - Calm Editorial System
 * Dense financial data table modeled after professional terminal surfaces.
 * 
 * Features:
 * - Sortable columns with directional indicators
 * - Right-aligned numerical data with strict tabular figures (tabular-price)
 * - Expandable operational rows for deep trade/delivery inspection
 * - Soft semantic severity indicators
 * - Clean editorial search & filter controls
 */

const SEVERITY_STYLES = {
  NORMAL:   { color: "var(--text-muted)", bg: "var(--bg-inset)", border: "var(--border-subtle)" },
  WATCH:    { color: "var(--accent-teal)", bg: "var(--bg-inset)", border: "var(--border-subtle)" },
  ELEVATED: { color: "var(--accent-amber)", bg: "var(--badge-amber-bg)", border: "rgba(180, 83, 9, 0.2)" },
  HIGH:     { color: "var(--accent-red)", bg: "var(--badge-red-bg)", border: "rgba(185, 28, 28, 0.2)" },
  CRITICAL: { color: "var(--accent-red)", bg: "var(--badge-red-bg)", border: "rgba(185, 28, 28, 0.3)" },
};

export default function InstitutionalTable({
  title = "Market Telemetry & Equities Matrix",
  subtitle = "Multi-asset observations",
  data = [],
  columns = [],
  defaultSortKey = "volumeZ",
  defaultSortDir = "desc",
  searchable = true,
  onRowSelect = null,
}) {
  const [sortKey, setSortKey] = useState(defaultSortKey);
  const [sortDir, setSortDir] = useState(defaultSortDir);
  const [filterText, setFilterText] = useState("");
  const [severityFilter, setSeverityFilter] = useState("ALL");
  const [expandedRowId, setExpandedRowId] = useState(null);

  // Sorting handler
  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  // Filter & sort pipeline
  const filteredData = useMemo(() => {
    return data.filter((row) => {
      const matchesSearch =
        filterText === "" ||
        row.symbol?.toLowerCase().includes(filterText.toLowerCase()) ||
        row.name?.toLowerCase().includes(filterText.toLowerCase()) ||
        row.sector?.toLowerCase().includes(filterText.toLowerCase());

      const matchesSeverity =
        severityFilter === "ALL" || row.severity === severityFilter;

      return matchesSearch && matchesSeverity;
    });
  }, [data, filterText, severityFilter]);

  const sortedData = useMemo(() => {
    return [...filteredData].sort((a, b) => {
      let aVal = a[sortKey];
      let bVal = b[sortKey];

      if (typeof aVal === "string" && !isNaN(Number(aVal))) aVal = Number(aVal);
      if (typeof bVal === "string" && !isNaN(Number(bVal))) bVal = Number(bVal);

      if (aVal < bVal) return sortDir === "asc" ? -1 : 1;
      if (aVal > bVal) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
  }, [filteredData, sortKey, sortDir]);

  const toggleRow = (id) => {
    setExpandedRowId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="bg-surface border border-border-subtle rounded-card shadow-card overflow-hidden">
      {/* ── TABLE HEADER BAR ── */}
      <div className="px-4 py-3 border-b border-border-subtle flex flex-wrap items-center justify-between gap-3 bg-surface">
        <div className="flex items-center gap-2.5">
          <span className="font-sans font-semibold text-xs tracking-wider uppercase text-text-primary">{title}</span>
          <span className="text-[11px] text-text-muted hidden sm:inline">· {subtitle}</span>
          <span className="text-[10px] font-mono bg-surface-inset border border-border-subtle px-1.5 py-0.5 rounded text-accent-teal font-medium">
            {sortedData.length} ROWS
          </span>
        </div>

        {/* Search & Filter Controls */}
        <div className="flex items-center gap-2">
          {searchable && (
            <SakugaInput
              label="Search ticker"
              placeholder="Search ticker..."
              type="search"
              value={filterText}
              onChange={(val) => setFilterText(val)}
              style={{ "--sk-input-width": "150px" }}
            />
          )}

          <SakugaTabs
            label="Anomaly Severity Filter"
            value={severityFilter}
            onChange={(val) => setSeverityFilter(val)}
            options={[
              { value: "ALL", label: "ALL" },
              { value: "CRITICAL", label: "CRITICAL" },
              { value: "HIGH", label: "HIGH" },
              { value: "ELEVATED", label: "ELEVATED" },
            ]}
          />
        </div>
      </div>

      {/* ── DENSE DATA TABLE SURFACE ── */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-surface-inset border-b border-border-subtle text-[10px] font-mono text-text-muted uppercase tracking-wider">
              <th className="w-6 text-center py-2 px-2"></th>
              {columns.map((col) => {
                const isSorted = sortKey === col.key;
                return (
                  <th
                    key={col.key}
                    onClick={() => handleSort(col.key)}
                    className={`py-2 px-3 cursor-pointer select-none whitespace-nowrap transition-colors ${
                      col.align === "right" ? "text-right" : col.align === "center" ? "text-center" : "text-left"
                    } ${isSorted ? "text-text-primary font-bold bg-surface-hover/50" : "hover:text-text-secondary"}`}
                  >
                    <span>{col.label}</span>
                    <span className="text-[9px] ml-1 opacity-70">
                      {isSorted ? (sortDir === "asc" ? "▲" : "▼") : "↕"}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-border-subtle">
            {sortedData.length === 0 && <tr><td colSpan={columns.length + 1} className="py-3 px-3 text-text-muted">No measured observations available.</td></tr>}
            {sortedData.map((row) => {
              const isExpanded = expandedRowId === row.id;
              const sev = SEVERITY_STYLES[row.severity] || SEVERITY_STYLES.NORMAL;

              return (
                <Fragment key={row.id}>
                  <tr
                    onClick={() => {
                      toggleRow(row.id);
                      if (onRowSelect) onRowSelect(row);
                    }}
                    className={`cursor-pointer transition-colors ${
                      isExpanded ? "bg-surface-inset" : "hover:bg-surface-hover/40"
                    }`}
                  >
                    {/* Expand arrow */}
                    <td className="text-center text-text-muted text-[10px] py-2 px-2 select-none">
                      {isExpanded ? "▼" : "▶"}
                    </td>

                    {columns.map((col) => {
                      const val = row[col.key];
                      if (col.type !== "ticker" && (val == null || (typeof val === "number" && !Number.isFinite(val)))) {
                        return <td key={col.key} className="py-2.5 px-3 text-right text-text-muted">Unavailable</td>;
                      }

                      // Special renderers based on column type
                      if (col.type === "ticker") {
                        return (
                          <td key={col.key} className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-mono font-bold text-accent-teal">{row.symbol}</span>
                            <span className="text-text-muted text-[11px] ml-1.5">{row.name}</span>
                          </td>
                        );
                      }

                      if (col.type === "price") {
                        return (
                          <td key={col.key} className="py-2.5 px-3 text-right font-mono font-semibold text-text-primary tabular-nums tabular-price">
                            ₹{Number(val).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                        );
                      }

                      if (col.type === "change") {
                        const num = Number(val);
                        const isUp = num >= 0;
                        return (
                          <td
                            key={col.key}
                            className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums tabular-price ${
                              isUp ? "text-market-bullish" : "text-market-bearish"
                            }`}
                          >
                            {isUp ? "+" : ""}{num.toFixed(2)}%
                          </td>
                        );
                      }

                      if (col.type === "zScore") {
                        const num = Number(val);
                        const highDev = Math.abs(num) >= 2.5;
                        return (
                          <td
                            key={col.key}
                            className={`py-2.5 px-3 text-right font-mono tabular-nums tabular-price ${
                              highDev ? "font-bold text-market-neutral" : "text-text-secondary"
                            }`}
                          >
                            {num >= 0 ? "+" : ""}{num.toFixed(1)}σ
                          </td>
                        );
                      }

                      if (col.type === "oiChange") {
                        const num = Number(val);
                        return (
                          <td
                            key={col.key}
                            className="py-2.5 px-3 text-right font-mono tabular-nums tabular-price text-text-secondary font-medium"
                          >
                            {num >= 0 ? "+" : ""}{num.toFixed(1)}%
                          </td>
                        );
                      }

                      if (col.type === "severity") {
                        return (
                          <td key={col.key} className="py-2.5 px-3 text-center">
                            <span
                              className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border uppercase"
                              style={{
                                color: sev.color,
                                background: sev.bg,
                                borderColor: sev.border,
                              }}
                            >
                              {row.severity}
                            </span>
                          </td>
                        );
                      }

                      if (col.type === "source") {
                        return (
                          <td key={col.key} className="py-2.5 px-3 text-right text-text-muted font-mono text-[10px]">
                            {val}
                          </td>
                        );
                      }

                      // Default renderer
                      return (
                        <td key={col.key} className={`py-2.5 px-3 ${col.align === "right" ? "text-right" : col.align === "center" ? "text-center" : "text-left"}`}>
                          {val}
                        </td>
                      );
                    })}
                  </tr>

                  {/* ── EXPANDABLE OPERATIONAL DETAIL TRAY ── */}
                  {isExpanded && (
                    <tr className="bg-surface-inset border-b border-border-default">
                      <td colSpan={columns.length + 1} className="p-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 text-xs">
                          
                          {/* Col 1: Delivery Intelligence */}
                          <div className="bg-surface p-2.5 border border-border-subtle rounded">
                            <div className="text-text-muted text-[10px] uppercase font-mono font-bold">Delivery Accumulation</div>
                            <div className="flex justify-between mt-1 text-xs">
                              <span className="text-text-secondary">Delivery %</span>
                              <span className={`font-bold font-mono tabular-nums ${row.deliveryPct >= 50 ? "text-market-bullish" : "text-text-primary"}`}>
                                {row.deliveryPct != null ? `${row.deliveryPct}%` : "Unavailable"}
                              </span>
                            </div>
                            <div className="flex justify-between mt-1 text-xs">
                              <span className="text-text-secondary">Traded Qty</span>
                              <span className="text-text-primary font-mono tabular-nums">{row.tradedQty ?? "Unavailable"}</span>
                            </div>
                            <div className="flex justify-between mt-1 text-xs">
                              <span className="text-text-secondary">Delivery Qty</span>
                              <span className="text-text-primary font-mono tabular-nums">{row.deliveryQty ?? "Unavailable"}</span>
                            </div>
                          </div>

                          {/* Col 2: Intraday Range & VWAP */}
                          <div className="bg-surface p-2.5 border border-border-subtle rounded">
                            <div className="text-text-muted text-[10px] uppercase font-mono font-bold">Execution & Spread</div>
                            <div className="flex justify-between mt-1 text-xs">
                              <span className="text-text-secondary">VWAP</span>
                              <span className="font-semibold text-text-primary font-mono tabular-nums">{row.vwap != null ? `₹${row.vwap}` : "Unavailable"}</span>
                            </div>
                            <div className="flex justify-between mt-1 text-xs">
                              <span className="text-text-secondary">Day Range</span>
                              <span className="text-text-primary font-mono tabular-nums text-[11px]">{row.high != null && row.low != null ? `₹${row.high} - ₹${row.low}` : "Unavailable"}</span>
                            </div>
                            <div className="flex justify-between mt-1 text-xs">
                              <span className="text-text-secondary">Spread</span>
                              <span className="text-market-bullish font-mono">Unavailable</span>
                            </div>
                          </div>

                          {/* Col 3: Derivatives & Options Skew */}
                          <div className="bg-surface p-2.5 border border-border-subtle rounded">
                            <div className="text-text-muted text-[10px] uppercase font-mono font-bold">Derivatives & OI</div>
                            <div className="flex justify-between mt-1 text-xs">
                              <span className="text-text-secondary">Total OI</span>
                              <span className="font-bold text-text-primary font-mono tabular-nums">{row.totalOi ?? "Unavailable"}</span>
                            </div>
                            <div className="flex justify-between mt-1 text-xs">
                              <span className="text-text-secondary">PCR</span>
                              <span className={`font-mono font-semibold ${row.pcr >= 1 ? "text-market-bullish" : "text-market-neutral"}`}>{row.pcr ?? "Unavailable"}</span>
                            </div>
                            <div className="flex justify-between mt-1 text-xs">
                              <span className="text-text-secondary">Buildup</span>
                              <span className="font-semibold font-mono text-[10px] text-text-muted">
                                Unavailable
                              </span>
                            </div>
                          </div>

                          {/* Col 4: Corporate Fundamentals */}
                          <div className="bg-surface p-2.5 border border-border-subtle rounded">
                            <div className="text-text-muted text-[10px] uppercase font-mono font-bold">Fundamental Baseline</div>
                            <div className="flex justify-between mt-1 text-xs">
                              <span className="text-text-secondary">P/E · P/B</span>
                              <span className="text-text-primary font-mono font-semibold tabular-nums">
                                {row.fundamentals?.pe != null && row.fundamentals?.pb != null ? `${row.fundamentals.pe}x · ${row.fundamentals.pb}x` : "Unavailable"}
                              </span>
                            </div>
                            <div className="flex justify-between mt-1 text-xs">
                              <span className="text-text-secondary">Debt/Eq</span>
                              <span className="text-text-primary font-mono tabular-nums">
                                {row.fundamentals?.debt_equity ?? "Unavailable"}
                              </span>
                            </div>
                            <div className="flex justify-between mt-1 text-xs">
                              <span className="text-text-secondary">ROE · ROCE</span>
                              <span className="text-market-bullish font-mono">
                                {row.fundamentals?.roe != null ? `${row.fundamentals.roe}%` : "Unavailable"}
                              </span>
                            </div>
                          </div>

                          {/* Col 5 & 6: Causal Anomaly Diagnostics */}
                          <div className="sm:col-span-2 bg-surface p-2.5 border border-border-subtle rounded flex flex-col justify-between">
                            <div>
                              <div className="flex justify-between items-center">
                                <span className="text-text-muted text-[10px] uppercase font-mono font-bold">Anomaly Diagnostic</span>
                                <span className="text-[10px] font-mono font-bold" style={{ color: sev.color }}>STATUS: {row.severity}</span>
                              </div>
                              <p className="text-text-secondary text-[11px] mt-1 leading-relaxed">
                                {row.diagnostic || "No measured anomaly diagnostic available."}
                              </p>
                            </div>
                            <div className="flex justify-between items-center mt-2 pt-2 border-t border-border-subtle text-[10px] font-mono text-text-muted">
                              <span>Source: {row.source || "Unavailable"} · {row.timestamp || "Date unavailable"}</span>
                              <Link
                                to={`/investigate?q=${encodeURIComponent(row.symbol || "")}`}
                                onClick={(e) => e.stopPropagation()}
                                className="text-accent-teal hover:underline font-bold font-sans"
                              >
                                Launch Investigator →
                              </Link>
                            </div>
                          </div>

                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ── TABLE FOOTER METRICS ── */}
      <div className="border-t border-border-subtle px-4 py-2 flex flex-wrap justify-between items-center font-mono text-[10px] text-text-muted bg-surface-inset">
        <span>Click any row to expand — VWAP · Delivery · OI details</span>
        <span>No live exchange feed implied</span>
      </div>
    </div>
  );
}
