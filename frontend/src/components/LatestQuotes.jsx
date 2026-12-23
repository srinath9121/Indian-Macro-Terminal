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

export default function LatestQuotes({ benchmarks }) {
  const { status, data, retry } = useSavedDataset("/api/market/latest-quotes", readQuotes);
  const expected = data?.expected_close_session;
  const official = data?.market_state === "closed" && isSession(expected)
    ? (benchmarks ?? []).filter(row => Object.hasOwn(names, row.symbol) && row.session === expected)
    : [];
  const showClose = official.some(row => row.symbol === "^NSEI");
  const rows = showClose ? official.map(row => ({ ...row, price: row.value, pct_change: row.pChange })) : data?.quotes ?? [];
  return <section className="research-section" aria-labelledby="market-latest-title">
    <header className="research-section-heading">
      <h2 id="market-latest-title">{showClose ? "Official close" : "Latest available quotes"}</h2>
      {showClose && <time dateTime={expected}>{sessionDate(expected)}</time>}
    </header>
    {rows.length ? <>
      <p className="research-source">{showClose
        ? <>Market closed. Showing the <a href={official[0].source}>official NSE closing report</a>.</>
        : "Provider readings, not a real-time feed or verified closing prices."}</p>
      <dl className="benchmark-strip">
        {rows.map(row => <div key={row.symbol} className="benchmark-reading">
          <dt>{names[row.symbol]}</dt>
          <dd><strong>{points(row.price)}</strong>{Number.isFinite(row.pct_change)
            && <span data-direction={Math.sign(row.pct_change)}>{signed(row.pct_change)}</span>}</dd>
          {!showClose && <dd className="research-source">
            {row.source} · {row.kind === "daily_bar" ? "Daily bar" : "Provider snapshot"}
            {isSession(row.observed_on) ? <> · <time dateTime={row.observed_on}>{sessionDate(row.observed_on)}</time></> : <> · Quote date unavailable</>}
            {" · Quote time unavailable"}
          </dd>}
        </div>)}
      </dl>
    </> : <ResearchState status={status} dataset="latest quotes" emptyMessage="No sourced quotes are available." onRetry={retry} />}
  </section>;
}
