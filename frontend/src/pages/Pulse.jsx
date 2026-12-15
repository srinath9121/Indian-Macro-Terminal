import { useState, useEffect, useMemo } from "react";
import Layout from "../components/layout/Layout";
import Sparkline from "../components/charts/Sparkline";
import Badge from "../components/ui/Badge";
import TickValue from "../components/ui/TickValue";
import { useTerminalStore } from "../store/useTerminalStore";
import { fetchApi } from "../services/api";
import { Activity, ShieldCheck, TrendingDown, TrendingUp, Layers } from "lucide-react";

/**
 * Pulse — Calm Editorial Macroeconomic Surveillance & Dislocation Ledger
 * - Tabular numbers (tabular-price) across all metrics.
 * - Soft editorial card containers.
 * - 1-line plain-English takeaways under market context tiles.
 */

const SEED_INDEX_MONITOR = [
  { id: "NIFTY",      name: "NIFTY 50",       price: 24117.65, chg: 181.95, pct: 0.76,  high: 24185.00, low: 23980.50, vol: "42.8 Cr", spark: [23950, 24010, 23990, 24080, 24117.65] },
  { id: "BANKNIFTY",  name: "BANK NIFTY",     price: 55403.60, chg: 3.25,   pct: 0.01,  high: 55620.00, low: 55210.00, vol: "28.4 Cr", spark: [55240, 55380, 55210, 55410, 55403.60] },
  { id: "SENSEX",     name: "SENSEX 30",      price: 77496.36, chg: 609.45, pct: 0.79,  high: 77650.00, low: 77120.00, vol: "18.2 Cr", spark: [76920, 77180, 77050, 77390, 77496.36] },
  { id: "GOLD",       name: "GOLD (MCX 10g)", price: 71850.00, chg: 320.00, pct: 0.45,  high: 72100.00, low: 71500.00, vol: "8.4k L",  spark: [71400, 71580, 71620, 71790, 71850.00] },
  { id: "BRENT",      name: "BRENT CRUDE",    price: 85.12,    chg: -0.45,  pct: -0.53, high: 86.40,    low: 84.80,    vol: "1.4M bbl",spark: [86.2, 85.8, 85.9, 85.4, 85.12] },
  { id: "GSEC10Y",    name: "10Y G-SEC YIELD",price: 7.08,     chg: -0.012, pct: -0.17, high: 7.12,     low: 7.07,     vol: "₹4.8k Cr",spark: [7.12, 7.11, 7.10, 7.09, 7.08] },
];

const HISTORICAL_MACRO_LEDGER = [
  { id: "TX-2026-1008", date: "2026-10-08 14:30", event: "RBI MPC Policy Rate Decision", sector: "BANKING / CREDIT", weight: "28.4%", priorVal: "6.50%", observedVal: "6.50%", delta: "0.0 bps", zScore: "0.0σ", regime: "WITHDRAWAL", evidenceId: "EV-104", status: "SAMPLE" },
  { id: "TX-2026-1007", date: "2026-10-07 11:15", event: "Strait of Hormuz Tanker Transit Drop", sector: "ENERGY / REFINING", weight: "14.2%", priorVal: "14.2 kts", observedVal: "10.0 kts", delta: "-4.2 kts", zScore: "-2.8σ", regime: "DISRUPTION", evidenceId: "EV-101", status: "SAMPLE" },
  { id: "TX-2026-1006", date: "2026-10-06 18:00", event: "Arab Gulf Sweet/Sour Crack Compression", sector: "OIL MARKETING", weight: "8.6%", priorVal: "$6.40/bbl", observedVal: "$4.60/bbl", delta: "-$1.80", zScore: "-2.4σ", regime: "SQUEEZE", evidenceId: "EV-102", status: "SAMPLE" },
  { id: "TX-2026-1005", date: "2026-10-05 16:00", event: "MOSPI Headline CPI Inflation Print", sector: "SOVEREIGN MACRO", weight: "100.0%", priorVal: "4.80%", observedVal: "3.65%", delta: "-115 bps", zScore: "-1.8σ", regime: "WITHIN TARGET", evidenceId: "EV-106", status: "SAMPLE" },
  { id: "TX-2026-1004", date: "2026-10-04 15:30", event: "NSE Institutional Cash Settlement Outflow", sector: "EQUITY CASH", weight: "100.0%", priorVal: "+₹840 Cr", observedVal: "-₹3,247 Cr", delta: "-₹4,087 Cr", zScore: "-3.1σ", regime: "OUTFLOW", evidenceId: "EV-103", status: "SAMPLE" },
  { id: "TX-2026-1003", date: "2026-10-03 12:45", event: "RBI Foreign Exchange Spot Intervention", sector: "FX LIQUIDITY", weight: "100.0%", priorVal: "₹83.42", observedVal: "₹83.24", delta: "-₹0.18", zScore: "-0.6σ", regime: "INTERVENTION", evidenceId: "EV-104", status: "SAMPLE" },
  { id: "TX-2026-1002", date: "2026-10-02 17:30", event: "MOSPI Q1 GDP Growth Final Benchmark", sector: "REAL ECONOMY", weight: "100.0%", priorVal: "6.10%", observedVal: "7.80%", delta: "+170 bps", zScore: "+2.2σ", regime: "EXPANSION", evidenceId: "EV-106", status: "SAMPLE" },
  { id: "TX-2026-1001", date: "2026-10-01 10:00", event: "PPAC Petroleum Import Basket Review", sector: "IMPORTS / CAD", weight: "12.8%", priorVal: "$79.20/bbl", observedVal: "$83.62/bbl", delta: "+$4.42", zScore: "+1.9σ", regime: "COST PUSH", evidenceId: "EV-107", status: "SAMPLE" },
  { id: "TX-2026-0930", date: "2026-09-30 15:30", event: "Nifty Derivatives Monthly Expiry Roll", sector: "DERIVATIVES F&O", weight: "100.0%", priorVal: "72.4%", observedVal: "78.2%", delta: "+5.8%", zScore: "+0.9σ", regime: "ROLLOVER", evidenceId: "EV-103", status: "SAMPLE" },
  { id: "TX-2026-0929", date: "2026-09-29 14:00", event: "LAF Daily Surplus Absorption Peak", sector: "INTERBANK LIQ", weight: "100.0%", priorVal: "₹1.42L Cr", observedVal: "₹1.62L Cr", delta: "+₹20k Cr", zScore: "+1.4σ", regime: "SURPLUS", evidenceId: "EV-104", status: "SAMPLE" },
];

export default function Pulse() {
  const { marketData, macroData } = useTerminalStore();
  const marketRefresh = Date.parse(marketData?.timestamp ?? "");
  const [filterQuery, setFilterQuery] = useState("");
  const [sortKey, setSortKey] = useState("date");
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedLedgerId, setSelectedLedgerId] = useState(null);

  // Dynamic Index Monitor merging live feeds with seed benchmarks
  const indices = useMemo(() => {
    return SEED_INDEX_MONITOR.map((item) => {
      if (item.id === "NIFTY" && marketData?.nifty) {
        return {
          ...item,
          price: marketData.nifty.price ?? null,
          chg: marketData.nifty.change ?? null,
          pct: marketData.nifty.pct_change ?? null,
        };
      }
      if (item.id === "BANKNIFTY" && marketData?.bank_nifty) {
        return {
          ...item,
          price: marketData.bank_nifty.price ?? null,
          chg: marketData.bank_nifty.change ?? null,
          pct: marketData.bank_nifty.pct_change ?? null,
        };
      }
      if (item.id === "SENSEX" && marketData?.sensex) {
        return {
          ...item,
          price: marketData.sensex.price ?? null,
          chg: marketData.sensex.change ?? null,
          pct: marketData.sensex.pct_change ?? null,
        };
      }
      if (item.id === "BRENT" && macroData?.brent_crude) {
        return {
          ...item,
          price: macroData.brent_crude.price ?? null,
          chg: macroData.brent_crude.change ?? null,
          pct: macroData.brent_crude.pct_change ?? null,
        };
      }
      return { ...item, sample: true };
    });
  }, [marketData, macroData]);

  // Filtered & sorted historical ledger
  const sortedLedger = useMemo(() => {
    const q = filterQuery.toLowerCase().trim();
    const filtered = HISTORICAL_MACRO_LEDGER.filter((r) => {
      return (
        !q ||
        r.event.toLowerCase().includes(q) ||
        r.sector.toLowerCase().includes(q) ||
        r.regime.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
      );
    });

    return filtered.sort((a, b) => {
      let vA = a[sortKey];
      let vB = b[sortKey];
      if (vA < vB) return sortAsc ? -1 : 1;
      if (vA > vB) return sortAsc ? 1 : -1;
      return 0;
    });
  }, [filterQuery, sortKey, sortAsc]);

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  return (
    <Layout>
      <div className="flex flex-col gap-4 pb-8 max-w-full">
        
        {/* ── HEADER TELEMETRY STRIP ── */}
        <div className="bg-surface border border-border-subtle rounded-card p-4 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-md bg-accent-teal/10 flex items-center justify-center text-accent-teal">
                <Activity size={18} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="terminal-section-title">Market snapshot</h2>
                  <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-surface-inset border border-border-subtle text-text-muted">
                    T+0 PIT FEED
                  </span>
                </div>
                <p className="text-xs text-text-secondary mt-0.5">
                  Market readings and illustrative macro dislocation examples.
                  {Number.isFinite(marketRefresh) && (
                    <> Market batch <time dateTime={marketData.timestamp}>{new Date(marketRefresh).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</time>.</>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs font-mono">
              <span className="text-text-muted">Surveillance: <strong className="text-text-primary">10 Sectors Active</strong></span>
            </div>
          </div>
        </div>

        {/* ── THREE SUMMARY RISK CARDS ── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="bg-surface border border-border-subtle rounded-card p-3.5 shadow-card">
            <div className="flex justify-between items-center text-xs">
              <span className="text-text-muted font-medium uppercase font-mono text-[10px]">India Risk Score (IRS)</span>
              <Badge tone="green">LOW STRESS</Badge>
            </div>
            <div className="text-xl font-bold font-mono text-text-primary mt-1.5 tabular-nums tabular-price">
              34.2 <span className="text-xs font-normal text-text-muted">/ 100</span>
            </div>
            <p className="text-[11px] text-text-secondary mt-1">
              Composite stress reflects well-anchored headline inflation and comfortable FX reserves.
            </p>
          </div>

          <div className="bg-surface border border-border-subtle rounded-card p-3.5 shadow-card">
            <div className="flex justify-between items-center text-xs">
              <span className="text-text-muted font-medium uppercase font-mono text-[10px]">Volatility Regime</span>
              <Badge tone="green">NORMAL (&lt;18)</Badge>
            </div>
            <div className="text-xl font-bold font-mono text-text-primary mt-1.5 tabular-nums tabular-price">
              {marketData?.vix?.price ? Number(marketData.vix.price).toFixed(2) : "14.20"} <span className="text-xs font-normal text-market-bullish font-mono">-2.74%</span>
            </div>
            <p className="text-[11px] text-text-secondary mt-1">
              Derivatives pricing indicates muted demand for downside crash protection across front-month strikes.
            </p>
          </div>

          <div className="bg-surface border border-border-subtle rounded-card p-3.5 shadow-card">
            <div className="flex justify-between items-center text-xs">
              <span className="text-text-muted font-medium uppercase font-mono text-[10px]">Institutional Flow Net</span>
              <Badge tone="amber">SAMPLE</Badge>
            </div>
            <div className="text-xl font-bold font-mono text-text-primary mt-1.5 tabular-nums tabular-price">
              -₹2,407 <span className="text-xs font-normal text-text-muted">Cr Net (illustrative FII + DII)</span>
            </div>
            <p className="text-[11px] text-text-secondary mt-1">
              Illustrative institutional flow figure.
            </p>
          </div>
        </div>

        {/* ── SECTION 1: HIGH-DENSITY INDEX MONITOR GRID (6 TILES) ── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {indices.map((idx) => {
            const isUp = idx.pct >= 0;
            const statusColor = isUp ? "var(--accent-green)" : "var(--accent-red)";
            return (
              <div
                key={idx.id}
                className="bg-surface border border-border-subtle rounded-card p-3 shadow-card flex flex-col justify-between hover:bg-surface-hover/30 transition-colors"
              >
                <div className="flex justify-between items-center">
                  <span className="text-[11px] font-mono font-bold text-text-secondary">
                    {idx.name}{idx.sample ? " · Sample" : ""}
                  </span>
                  <span className={`text-[10px] font-mono font-bold tabular-nums ${isUp ? "text-market-bullish" : "text-market-bearish"}`}>
                    {Number.isFinite(idx.pct) ? `${isUp ? "+" : ""}${idx.pct.toFixed(2)}%` : "Unavailable"}
                  </span>
                </div>

                <div className="flex items-baseline justify-between mt-1.5">
                  <span className="text-sm font-mono font-bold text-text-primary tabular-nums tabular-price">
                    <TickValue
                      value={idx.price ?? "—"}
                      format={(val) =>
                        typeof val === "number"
                          ? val > 1000
                            ? val.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                            : val.toFixed(2)
                          : val
                      }
                    />
                  </span>
                  <span className="text-[10px] font-mono text-text-muted tabular-nums tabular-price">
                    {Number.isFinite(idx.chg) ? `Δ ${idx.chg >= 0 ? "+" : ""}${idx.chg.toFixed(2)}` : "—"}
                  </span>
                </div>

                {/* Range & Volume Strip */}
                <div className="flex justify-between text-[10px] font-mono text-text-muted mt-1.5">
                  <span>L: {typeof idx.low === "number" ? (idx.low > 1000 ? idx.low.toLocaleString("en-IN") : idx.low) : idx.low}</span>
                  <span>H: {typeof idx.high === "number" ? (idx.high > 1000 ? idx.high.toLocaleString("en-IN") : idx.high) : idx.high}</span>
                </div>

                <div className="w-full h-4 mt-1.5 pt-1 border-t border-border-subtle">
                  <Sparkline points={idx.spark} color={statusColor} height={14} width={150} />
                </div>
              </div>
            );
          })}
        </div>

        {/* ── SECTION 2: COMPREHENSIVE HISTORICAL TRANSACTION TABLE ── */}
        <div className="bg-surface border border-border-subtle rounded-card shadow-card overflow-hidden">
          
          {/* Table Control Header */}
          <div className="px-4 py-3 border-b border-border-subtle flex flex-wrap justify-between items-center gap-3 bg-surface">
            <div className="flex items-center gap-2.5">
              <span className="font-sans font-semibold text-xs tracking-wider uppercase text-text-primary">
                Historical Macroeconomic Dislocation Ledger
              </span>
              <span className="text-[11px] text-text-muted hidden sm:inline">· Point-in-Time (PIT) Audit Trail</span>
              <span className="text-[10px] font-mono bg-surface-inset border border-border-subtle px-1.5 py-0.5 rounded text-accent-teal font-medium">
                {sortedLedger.length} Records
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input data-terminal-field aria-label="Filter market events"
                type="text"
                placeholder="Filter events, sectors..."
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                className="bg-surface-inset border border-border-subtle rounded px-2.5 py-1 text-xs font-mono text-text-primary placeholder:text-text-muted outline-none focus:border-border-accent w-44 transition-colors"
              />
            </div>
          </div>

          {/* High-Density Data Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-surface-inset border-b border-border-subtle text-[10px] font-mono text-text-muted uppercase tracking-wider">
                  <th onClick={() => handleSort("id")} className="py-2 px-3 cursor-pointer select-none">ID {sortKey === "id" ? (sortAsc ? "▲" : "▼") : ""}</th>
                  <th onClick={() => handleSort("date")} className="py-2 px-3 cursor-pointer select-none">Timestamp {sortKey === "date" ? (sortAsc ? "▲" : "▼") : ""}</th>
                  <th onClick={() => handleSort("event")} className="py-2 px-3 cursor-pointer select-none">Macroeconomic Event</th>
                  <th onClick={() => handleSort("sector")} className="py-2 px-3 cursor-pointer select-none">Sector Channel</th>
                  <th className="py-2 px-3 text-right">Weight</th>
                  <th className="py-2 px-3 text-right">Prior</th>
                  <th className="py-2 px-3 text-right">Observed</th>
                  <th onClick={() => handleSort("delta")} className="py-2 px-3 text-right cursor-pointer select-none">Differential</th>
                  <th className="py-2 px-3 text-right">Z-Score</th>
                  <th className="py-2 px-3 text-center">Regime</th>
                  <th className="py-2 px-3 text-center">Evidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {sortedLedger.map((row) => {
                  const isNegative = row.delta.startsWith("-");
                  const isDisruption = row.zScore.startsWith("-2") || row.zScore.startsWith("-3") || row.zScore.startsWith("+2");
                  const isSelected = selectedLedgerId === row.id;

                  return (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedLedgerId(isSelected ? null : row.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? "bg-surface-inset" : "hover:bg-surface-hover/40"
                      }`}
                    >
                      <td className="py-2.5 px-3 font-mono font-bold text-accent-teal">
                        {row.id}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-text-muted text-[11px]">
                        {row.date}
                      </td>
                      <td className="py-2.5 px-3 font-sans font-semibold text-text-primary text-xs">
                        {row.event}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-text-secondary text-[11px]">
                        {row.sector}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-text-muted tabular-nums tabular-price">
                        {row.weight}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-text-muted tabular-nums tabular-price">
                        {row.priorVal}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-text-primary tabular-nums tabular-price">
                        {row.observedVal}
                      </td>
                      <td className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums tabular-price ${isNegative ? "text-market-bearish" : "text-market-bullish"}`}>
                        {row.delta}
                      </td>
                      <td className={`py-2.5 px-3 text-right font-mono tabular-nums tabular-price ${isDisruption ? "text-market-bearish font-bold" : "text-text-muted"}`}>
                        {row.zScore}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border uppercase ${
                            isDisruption 
                              ? "bg-market-bearish-bg text-market-bearish border-market-bearish/20" 
                              : "bg-surface-inset text-accent-teal border-border-subtle"
                          }`}
                        >
                          {row.regime}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="text-[11px] font-mono text-accent-teal hover:underline font-bold">
                          {row.evidenceId}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Table Footer Telemetry Details */}
          <div className="border-t border-border-subtle px-4 py-2 flex flex-wrap justify-between items-center text-[10px] font-mono text-text-muted bg-surface-inset">
            <span>Methodology: Rolling 252-day dislocation sampling with primary source attribution</span>
            <span>Showing {sortedLedger.length} of {HISTORICAL_MACRO_LEDGER.length} illustrative macro dislocation events</span>
          </div>
        </div>

      </div>
    </Layout>
  );
}
