import useSavedDataset from "../hooks/useSavedDataset";
import ResearchState from "./ui/ResearchState";
import "./layout/research-page.css";
import { isSession, points, readBenchmarks, sessionDate, signed } from "../research/savedMarket.mjs";

const benchmarks = [
  ["^NSEI", "Nifty 50"], ["^BSESN", "Sensex"],
  ["^NSEBANK", "Bank Nifty"], ["^INDIAVIX", "India VIX"],
];

function readCloseHealth(payload) {
  return payload?.pages?.home?.nifty_close ?? null;
}

export default function MarketBenchmarks() {
  const snapshot = useSavedDataset("/data/indices.json", readBenchmarks);
  return <SavedMarketBenchmarks snapshot={snapshot} />;
}

export function SavedMarketBenchmarks({ snapshot }) {
  const { status, data, retry } = snapshot;
  const health = useSavedDataset("/api/health/pages", readCloseHealth).data;
  const rows = benchmarks.flatMap(([symbol, name]) => {
    const matches = data?.filter(item => item.symbol === symbol) ?? [];
    return matches.length === 1 ? [{ ...matches[0], name }] : [];
  });
  const sharedDate = rows.length && rows.every(row => row.session === rows[0].session) ? rows[0].session : null;

  const stale = health?.status === "stale" && isSession(health.expected_on)
    && rows.some(row => row.symbol === "^NSEI" && row.session === health.observed_on)
    && health.observed_on < health.expected_on;

  return (
    <section id="market-context" aria-labelledby="benchmarks-title" className="research-section">
      <div className="research-section-heading">
        <h2 id="benchmarks-title">Benchmark closes</h2>
        {sharedDate && <time dateTime={sharedDate}>{sessionDate(sharedDate)}</time>}
      </div>
      {rows.length ? <>
        {stale && <p className="research-source" role="status">
          The official close for {sessionDate(health.expected_on)} hasn’t been published here yet. Showing the last saved close.
        </p>}
        <dl className="benchmark-strip">
          {rows.map(row => <div key={row.symbol} className="benchmark-reading">
            <dt>{row.name}</dt>
            <dd>
              <strong>{points(row.value)}</strong>
              <span data-direction={Math.sign(row.pChange)}>{signed(row.pChange)}</span>
            </dd>
            {!sharedDate && <dd><time dateTime={row.session}>{sessionDate(row.session)}</time></dd>}
          </div>)}
        </dl>
        <p className="research-source"><a href="/data/indices.json">Saved daily closes</a> from <a href={rows[0].source}>NSE’s official closing report</a>.</p>
      </> : <ResearchState status={status} dataset="benchmark closes" emptyMessage="Verified benchmark closes are unavailable." onRetry={retry} />}
    </section>
  );
}
