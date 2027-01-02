import useSavedDataset from "../hooks/useSavedDataset";
import { isSession, points, sessionDate, signed } from "../research/savedMarket.mjs";
import ResearchState from "./ui/ResearchState";

const names = { "^NSEI": "Nifty 50", "^NSEBANK": "Bank Nifty", "^INDIAVIX": "India VIX" };

function readQuotes(payload) {
  if (!Array.isArray(payload?.quotes)) throw new Error("Quote data unavailable");
  const quotes = payload.quotes.filter(row => Object.hasOwn(names, row?.symbol)
    && Number.isFinite(row.price) && row.price > 0
    && (row.kind === "daily_bar" && row.source === "Yahoo Finance"
      || row.kind === "provider_snapshot" && row.source === "NSE"));
  return { ...payload, quotes };
}

export default function LatestQuotes({ benchmarks, benchmarkStatus }) {
  const { status, data, retry } = useSavedDataset("/api/market/latest-quotes", readQuotes);
  // Keep newer provider readings separate from the canonical saved close.
  // Wait for the saved dataset so old readings never flash as the primary value.
  if (benchmarkStatus === "loading") return null;
  const rows = (data?.quotes ?? []).filter(row => {
    const saved = (benchmarks ?? []).filter(item => item.symbol === row.symbol);
    return saved.length !== 1 || !isSession(row.observed_on) || row.observed_on > saved[0].session;
  });
  if (status === "ready" && !rows.length && (benchmarks ?? []).length) return null;
  if (status === "error" && (benchmarks ?? []).length) return null;

  return <section className="research-section" aria-labelledby="market-latest-title">
    <header className="research-section-heading">
      <h2 id="market-latest-title">Latest available quotes</h2>
    </header>
    {rows.length ? <>
      <p className="research-source">Separate provider readings, not a real-time feed or verified closing prices. Never substituted for the saved benchmarks above.</p>
      <dl className="benchmark-strip">
        {rows.map(row => <div key={row.symbol} className="benchmark-reading">
          <dt>{names[row.symbol]}</dt>
          <dd><strong>{points(row.price)}</strong>{Number.isFinite(row.pct_change)
            && <span data-direction={Math.sign(row.pct_change)}>{signed(row.pct_change)}</span>}</dd>
          <dd className="research-source">
            {row.source} · {row.kind === "daily_bar" ? "Daily bar" : "Provider snapshot"}
            {isSession(row.observed_on) ? <> · <time dateTime={row.observed_on}>{sessionDate(row.observed_on)}</time></> : <> · Quote date unavailable</>}
          </dd>
        </div>)}
      </dl>
    </> : <ResearchState status={status} dataset="latest quotes" emptyMessage="No sourced quotes are available." onRetry={retry} />}
  </section>;
}
