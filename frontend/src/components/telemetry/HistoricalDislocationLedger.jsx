import React, { useState, useMemo } from "react";
import { useTelemetry } from "./TelemetryContext";

/**
 * HistoricalDislocationLedger
 * Full multi-column ledger tracking macro policy, yield curve adjustments,
 * and sector weight changes with strict tabular formatting and zero layout shift.
 */
export default function HistoricalDislocationLedger({ limit = null }) {
  const { telemetry, formatTabular } = useTelemetry();
  const [filterQuery, setFilterQuery] = useState("");
  const [sortKey, setSortKey] = useState("timestamp");
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  const ledger = telemetry?.historicalLedger || [];

  const sortedRows = useMemo(() => {
    const q = filterQuery.toLowerCase().trim();
    const filtered = ledger.filter((item) => {
      return (
        !q ||
        item.event.toLowerCase().includes(q) ||
        item.sector.toLowerCase().includes(q) ||
        item.regime.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });

    const sorted = [...filtered].sort((a, b) => {
      let vA = a[sortKey];
      let vB = b[sortKey];
      if (vA < vB) return sortAsc ? -1 : 1;
      if (vA > vB) return sortAsc ? 1 : -1;
      return 0;
    });

    return limit ? sorted.slice(0, limit) : sorted;
  }, [ledger, filterQuery, sortKey, sortAsc, limit]);

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  return (
    <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
      {/* Control Header */}
      <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 10px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span>HISTORICAL DISLOCATION & TELEMETRY LEDGER</span>
          <span style={{ fontSize: 8, background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", padding: "1px 5px", borderRadius: 2, color: "var(--accent-teal)" }}>
            {sortedRows.length} RECORDS
          </span>
        </div>

        <input
          type="text"
          placeholder="Filter event or sector..."
          value={filterQuery}
          onChange={(e) => setFilterQuery(e.target.value)}
          style={{
            background: "var(--bg-inset)",
            border: "1px solid var(--border-default)",
            borderRadius: 2,
            padding: "2px 8px",
            fontSize: 9,
            fontFamily: "var(--sans)",
            color: "var(--text-primary)",
            outline: "none",
            width: 170,
          }}
        />
      </div>

      {/* High-Density Data Table */}
      <div style={{ overflowX: "auto" }}>
        <table className="terminal-table" style={{ width: "100%" }}>
          <thead>
            <tr>
              <th onClick={() => handleSort("id")} style={{ cursor: "pointer", width: 100 }}>ID {sortKey === "id" ? (sortAsc ? "▲" : "▼") : ""}</th>
              <th onClick={() => handleSort("timestamp")} style={{ cursor: "pointer", width: 125 }}>TIMESTAMP {sortKey === "timestamp" ? (sortAsc ? "▲" : "▼") : ""}</th>
              <th onClick={() => handleSort("event")} style={{ cursor: "pointer" }}>MACROECONOMIC EVENT</th>
              <th onClick={() => handleSort("sector")} style={{ cursor: "pointer", width: 150 }}>SECTOR CHANNEL</th>
              <th style={{ textAlign: "right", width: 75 }}>WEIGHT</th>
              <th style={{ textAlign: "right", width: 85 }}>PRIOR</th>
              <th style={{ textAlign: "right", width: 95 }}>OBSERVED</th>
              <th onClick={() => handleSort("delta")} style={{ textAlign: "right", cursor: "pointer", width: 95 }}>DIFFERENTIAL</th>
              <th style={{ textAlign: "right", width: 70 }}>Z-SCORE</th>
              <th style={{ textAlign: "center", width: 110 }}>REGIME</th>
              <th style={{ textAlign: "center", width: 75 }}>EVIDENCE</th>
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row) => {
              const isNegative = row.delta < 0;
              const isDisruption = row.zScore <= -2.0 || row.zScore >= 2.0;
              const isSelected = selectedId === row.id;

              return (
                <tr
                  key={row.id}
                  className="tactile-row"
                  onClick={() => setSelectedId(isSelected ? null : row.id)}
                  style={{
                    background: isSelected ? "var(--bg-panel-alt)" : "transparent",
                    cursor: "pointer",
                  }}
                >
                  <td style={{ fontFamily: "var(--mono)", color: "var(--accent-teal)", fontWeight: 700 }}>
                    {row.id}
                  </td>
                  <td style={{ fontFamily: "var(--mono)", color: "var(--text-muted)", fontSize: 8.5 }}>
                    {row.timestamp.slice(0, 16).replace("T", " ")}
                  </td>
                  <td style={{ fontFamily: "var(--sans)", color: "var(--text-primary)", fontWeight: 600 }}>
                    {row.event}
                  </td>
                  <td style={{ fontFamily: "var(--mono)", color: "var(--text-secondary)", fontSize: 9 }}>
                    {row.sector}
                  </td>
                  <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                    {formatTabular.percent(row.weightPct, 1, false)}
                  </td>
                  <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                    {formatTabular.price(row.priorValue, 2)} {row.unit}
                  </td>
                  <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-primary)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                    {formatTabular.price(row.observedValue, 2)} {row.unit}
                  </td>
                  <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 700, color: isNegative ? "var(--accent-red)" : "var(--accent-green)", fontVariantNumeric: "tabular-nums" }}>
                    {row.delta > 0 ? "+" : ""}{formatTabular.price(row.delta, 2)} {row.unit}
                  </td>
                  <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: isDisruption ? "var(--accent-red)" : "var(--text-muted)", fontWeight: isDisruption ? 700 : 500, fontVariantNumeric: "tabular-nums" }}>
                    {formatTabular.zScore(row.zScore, 2)}
                  </td>
                  <td style={{ textAlign: "center" }}>
                    <span
                      style={{
                        fontSize: 8,
                        fontFamily: "var(--mono)",
                        fontWeight: 700,
                        padding: "1px 5px",
                        borderRadius: 2,
                        background: isDisruption ? "rgba(244, 63, 94, 0.12)" : "rgba(14, 165, 233, 0.12)",
                        color: isDisruption ? "var(--accent-red)" : "var(--accent-teal)",
                        border: `1px solid ${isDisruption ? "rgba(244, 63, 94, 0.3)" : "rgba(14, 165, 233, 0.3)"}`,
                      }}
                    >
                      {row.regime}
                    </span>
                  </td>
                  <td style={{ textAlign: "center" }}>
                    <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-teal)", textDecoration: "underline" }}>
                      {row.evidenceRef}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Telemetry Lineage Footer */}
      <div style={{ padding: "6px 10px", borderTop: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-micro)" }}>
        <span>FEED AUTHORITY: PRIMARY REPOSITORY EVIDENCE ARCHIVE</span>
        <span>SHOWING {sortedRows.length} DISLOCATION RECORDS</span>
      </div>
    </div>
  );
}
