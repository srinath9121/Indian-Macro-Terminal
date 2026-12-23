import Layout from "../components/layout/Layout";
import Badge from "../components/ui/Badge";
import TickValue from "../components/ui/TickValue";
import { useTerminalStore } from "../store/useTerminalStore";
import { Activity } from "lucide-react";
import { Link } from "react-router-dom";

/**
 * Pulse — Calm Editorial Macroeconomic Surveillance & Dislocation Ledger
 * - Tabular numbers (tabular-price) across all metrics.
 * - Soft editorial card containers.
 * - 1-line plain-English takeaways under market context tiles.
 */

const INDEX_MONITOR = [
  { id: "NIFTY", name: "NIFTY 50", key: "nifty" },
  { id: "BANKNIFTY", name: "BANK NIFTY", key: "bank_nifty" },
  { id: "SENSEX", name: "SENSEX 30", key: "sensex" },
  { id: "GOLD", name: "GOLD (MCX 10g)" },
  { id: "BRENT", name: "BRENT CRUDE", key: "brent_crude" },
  { id: "GSEC10Y", name: "10Y G-SEC YIELD" },
];

const validPrice = (row) => Number.isFinite(row?.price) && row.price > 0
  && !["UNAVAILABLE", "ERROR", "SYNTHETIC_TEST_ONLY"].includes(row.freshness);

function quoteDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value)) return null;
  const date = value.slice(0, 10);
  const time = Date.parse(value);
  const day = new Date(date + "T00:00:00Z");
  return Number.isFinite(time) && time <= Date.now() && Number.isFinite(day.getTime())
    && day.toISOString().slice(0, 10) === date ? date : null;
}

function datedFlow(row) {
  const date = quoteDate(row?.date);
  if (!date || row.date !== date || row.status !== "observed"
      || row.provenance !== "NSE Official Daily EOD" || !Number.isFinite(row.net_value)) return null;
  return { date, value: row.net_value };
}

export default function Pulse() {
  const { marketData, macroData } = useTerminalStore();
  const marketRefresh = Date.parse(marketData?.timestamp ?? "");
  const vix = validPrice(marketData?.vix) ? marketData.vix : null;
  const flows = [
    ["FII", datedFlow(marketData?.fii_flows)],
    ["DII", datedFlow(marketData?.dii_flows)],
  ];
  const indices = INDEX_MONITOR.map(item => {
    const brent = item.id === "BRENT";
    const row = brent ? macroData?.brent_crude : marketData?.[item.key];
    if (!validPrice(row)) return item;
    // Macro's Brent payload has no per-quote timestamp or reliable change provenance.
    return { ...item, price: row.price, chg: brent ? null : row.change,
      pct: brent ? null : row.pct_change, date: quoteDate(row.observed_on) ?? quoteDate(row.observation_at),
      stale: row.freshness === "STALE" };
  });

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
                    PROVIDER SNAPSHOT
                  </span>
                </div>
                <p className="text-xs text-text-secondary mt-0.5">
                  Provider observations, not live exchange quotes.
                  {Number.isFinite(marketRefresh) && (
                    <> Batch received <time dateTime={marketData.timestamp}>{new Date(marketRefresh).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</time>.</>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs font-mono">
              <span className="text-text-muted">{indices.filter(item => item.price != null).length} of {indices.length} quotes available</span>
            </div>
          </div>
        </div>

        {/* ── THREE SUMMARY RISK CARDS ── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="bg-surface border border-border-subtle rounded-card p-3.5 shadow-card">
            <div className="flex justify-between items-center text-xs">
              <span className="text-text-muted font-medium uppercase font-mono text-[10px]">India Risk Score (IRS)</span>
              <Badge tone="amber">UNAVAILABLE</Badge>
            </div>
            <div className="text-xl font-bold font-mono text-text-primary mt-1.5 tabular-nums tabular-price">
              Unavailable
            </div>
            <p className="text-[11px] text-text-secondary mt-1">
              A verified composite stress score is not available.
            </p>
          </div>

          <div className="bg-surface border border-border-subtle rounded-card p-3.5 shadow-card">
            <div className="flex justify-between items-center text-xs">
              <span className="text-text-muted font-medium uppercase font-mono text-[10px]">India VIX</span>
              <Badge tone={vix && vix.freshness !== "STALE" ? "teal" : "amber"}>{vix ? (vix.freshness === "STALE" ? "STALE" : "SNAPSHOT") : "UNAVAILABLE"}</Badge>
            </div>
            <div className="text-xl font-bold font-mono text-text-primary mt-1.5 tabular-nums tabular-price">
              {vix ? vix.price.toFixed(2) : "Unavailable"}
            </div>
            <p className="text-[11px] text-text-secondary mt-1">
              {vix ? (quoteDate(vix.observed_on) ?? quoteDate(vix.observation_at) ?? "Quote time unavailable") : "No verified observation available."}
            </p>
          </div>

          <div className="bg-surface border border-border-subtle rounded-card p-3.5 shadow-card">
            <div className="flex justify-between items-center text-xs">
              <span className="text-text-muted font-medium uppercase font-mono text-[10px]">Institutional flows</span>
              <Badge tone={flows.some(([, row]) => row) ? "teal" : "amber"}>{flows.some(([, row]) => row) ? "DATED EOD" : "UNAVAILABLE"}</Badge>
            </div>
            {flows.map(([name, row]) => (
              <div key={name} className="text-xs font-mono text-text-primary mt-1.5 tabular-nums">
                <strong>{name}: {row ? `${row.value.toLocaleString("en-IN", { maximumFractionDigits: 2 })} Cr` : "Unavailable"}</strong>
                {row && <span className="text-text-muted"> · {row.date}</span>}
              </div>
            ))}
            <p className="text-[11px] text-text-secondary mt-1">
              NSE official daily activity. No combined total for differently dated or missing flows.
            </p>
          </div>
        </div>

        {/* ── SECTION 1: HIGH-DENSITY INDEX MONITOR GRID (6 TILES) ── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {indices.map((idx) => {
            const isUp = idx.pct >= 0;

            return (
              <div
                key={idx.id}
                className="bg-surface border border-border-subtle rounded-card p-3 shadow-card flex flex-col justify-between hover:bg-surface-hover/30 transition-colors"
              >
                <div className="flex justify-between items-center">
                  <span className="text-[11px] font-mono font-bold text-text-secondary">
                    {idx.name}
                  </span>
                  <span className={`text-[10px] font-mono font-bold tabular-nums ${Number.isFinite(idx.pct) ? (isUp ? "text-market-bullish" : "text-market-bearish") : "text-text-muted"}`}>
                    {Number.isFinite(idx.pct) ? `${isUp ? "+" : ""}${idx.pct.toFixed(2)}%` : "Unavailable"}
                  </span>
                </div>

                <div className="flex items-baseline justify-between mt-1.5">
                  <span className="text-sm font-mono font-bold text-text-primary tabular-nums tabular-price">
                    <TickValue
                      value={idx.price ?? "Unavailable"}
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

                <div className="text-[10px] font-mono text-text-muted mt-1.5">
                  {idx.price != null ? `${idx.stale ? "Stale · " : ""}${idx.date ?? "Quote time unavailable"}` : "No quote available"}
                </div>
              </div>
            );
          })}
        </div>

        <div className="bg-surface border border-border-subtle rounded-card shadow-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border-subtle">
            <h2 className="terminal-section-title">Historical macroeconomic dislocation ledger</h2>
          </div>
          <div className="px-4 py-3 text-xs text-text-secondary" role="status">
            No verified historical ledger records available. Unverified illustrative records are excluded.
            {" "}<Link className="text-accent-teal" to="/macro#policy-replay">View the dated RBI historical replay.</Link>
          </div>
        </div>

      </div>
    </Layout>
  );
}
