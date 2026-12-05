import { useEffect, useState } from "react";
import Sparkline from "./charts/Sparkline";

const symbols = [
  ["nifty", "NIFTY 50", "^NSEI"], ["sensex", "SENSEX", "^BSESN"],
  ["bank_nifty", "BANK NIFTY", "^NSEBANK"], ["vix", "INDIA VIX", "^INDIAVIX"],
];
const format = value => Number.isFinite(value)
  ? value.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : "—";
const percent = value => Number.isFinite(value)
  ? (value > 0 ? "+" : "") + value.toFixed(2) + "%" : "—";

export default function MarketBenchmarks({ market, compact = false }) {
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/data/indices.json", { signal: controller.signal, cache: "no-cache" })
      .then(async response => {
        if (!response.ok) throw new Error("Snapshot unavailable");
        const data = await response.json();
        if (Array.isArray(data.data)) setSnapshot(data);
      })
      .catch(() => {})
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);
  const savedAt = Date.parse(snapshot?.timestamp);
  const savedDate = Number.isFinite(savedAt) ? new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric",
  }).format(savedAt) : null;
  return <section aria-label="Market benchmarks">
    {compact ? <h2 className="mb-2 text-sm font-semibold">Market snapshot</h2> :
      <h1 className="mb-2 text-lg font-semibold text-text-primary">Market benchmarks</h1>}
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {symbols.map(([key, label, symbol]) => {
        const quote = market?.[key];
        const feed = !["MOCK", "EOD_SNAPSHOT", "SYNTHETIC_TEST_ONLY"].includes(market?.data_quality)
          && Number.isFinite(quote?.price) && quote.price > 0;
        const saved = snapshot?.data.find(item => item?.symbol === symbol && Number.isFinite(item.value) && item.value > 0);
        const change = feed ? quote.pct_change : saved?.pChange;
        const points = saved?.sparkline;
        return <article key={symbol} className="min-w-0 border border-border-subtle bg-surface p-3">
          <h2 className="text-xs font-semibold text-text-secondary">{label}</h2>
          {feed || saved ? <>
            <div className="my-1 flex items-baseline justify-between gap-2 font-mono tabular-nums">
              <strong>{format(feed ? quote.price : saved.value)}</strong><span>{percent(change)}</span>
            </div>
            <p className="break-words text-xs text-text-muted">{feed
              ? "Market feed · " + (quote.timestamp || "Observation time unavailable")
              : "Saved daily quote · " + (saved.session || (compact && savedDate ? "Saved " + savedDate + " IST · session unknown" : "Session date unavailable"))}</p>
            {!compact && !feed && Array.isArray(points) && points.length > 1 && points.every(Number.isFinite) &&
              <Sparkline points={points} color="var(--text-secondary)" height={16} width={120} />}
          </> : <p className="mt-2 text-sm text-text-muted">{loading ? "Loading…" : "Quote unavailable"}</p>}
        </article>;
      })}
    </div>
  </section>;
}
