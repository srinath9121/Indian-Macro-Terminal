import useSavedDataset from "../hooks/useSavedDataset";
import ResearchState from "./ui/ResearchState";
import { points, readBenchmarks, sessionDate, signed } from "../research/savedMarket.mjs";

const benchmarks = [
  ["^NSEI", "Nifty 50"], ["^BSESN", "Sensex"],
  ["^NSEBANK", "Bank Nifty"], ["^INDIAVIX", "India VIX"],
];

export default function MarketBenchmarks() {
  const { status, data, retry } = useSavedDataset("/data/indices.json", readBenchmarks);
  const rows = benchmarks.flatMap(([symbol, name]) => {
    const row = data?.find(item => item.symbol === symbol);
    return row ? [{ ...row, name }] : [];
  });
  const sharedDate = rows.length && rows.every(row => row.session === rows[0].session) ? rows[0].session : null;

  return (
    <section id="market-context" aria-labelledby="benchmarks-title" className="research-section">
      <div className="research-section-heading">
        <h2 id="benchmarks-title">Benchmark closes</h2>
        {sharedDate && <time dateTime={sharedDate}>{sessionDate(sharedDate)}</time>}
      </div>
      {rows.length ? <>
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
