import ResearchState from "./ui/ResearchState";
import useSavedDataset from "../hooks/useSavedDataset";
import { latestSectorSession, sectorIsStale, readSectorRows, savedTimestamp, sessionDate, signed } from "../research/savedMarket.mjs";
import { sectorFollowup } from "../research/sectorFollowup.mjs";

const percentPoint = value => signed(value).replace("%", " pp");

function readResearchLedger(book) {
  return {
    rows: readSectorRows(book).filter(row => Number.isFinite(row.residual) && Number.isFinite(row.expected) && Number.isFinite(row.beta)),
    pairs: Array.isArray(book.comparisons) ? book.comparisons.filter(pair => pair?.leader && pair.baseline) : [],
  };
}

const readSectorHealth = payload => payload?.pages?.home?.sectors ?? null;

export default function SectorReview() {
  const { status, data, retry } = useSavedDataset("/data/sector-review.json", readResearchLedger);
  const sectorHealth = useSavedDataset("/api/health/pages", readSectorHealth).data;
  const rows = data?.rows ?? [];
  const latest = latestSectorSession(rows);
  const ranked = latest.rows.sort((a,b) => Math.abs(b.residual) - Math.abs(a.residual));
  const { settled, reversed, pending } = sectorFollowup(rows);
  const rowsByKey = new Map(rows.map(row => [row.session + ":" + row.symbol, row]));
  const pairs = data?.pairs ?? [];
  const completed = pairs.flatMap(pair => {
    const leader = rowsByKey.get(pair.session + ":" + pair.leader);
    const baseline = rowsByKey.get(pair.session + ":" + pair.baseline);
    if (!Number.isFinite(leader?.outcome?.excess) || !Number.isFinite(baseline?.outcome?.excess) ||
        leader.outcome.session !== baseline.outcome.session) return [];
    return [{ leader: -Math.sign(leader.residual) * leader.outcome.excess,
      baseline: -Math.sign(baseline.residual) * baseline.outcome.excess }];
  });
  const average = completed.length ? completed.reduce((sum, pair) => sum + pair.leader - pair.baseline, 0) / completed.length : null;

  return <section id="sector-research" className="research-section" aria-labelledby="sector-research-title">
    <header className="research-section-heading">
      <h2 id="sector-research-title">Which sectors moved unusually?</h2>
      {latest.session && <span>Close on <time dateTime={latest.session}>{sessionDate(latest.session)}</time></span>}
    </header>
    {sectorIsStale(sectorHealth, latest.session) && <p className="research-source" role="status">Sector data for {sessionDate(sectorHealth.expected_on)} is not published yet. Showing the last saved session.</p>}
    <p className="sector-research-note">The gap is the sector's return minus the return estimated from its historical relationship with Nifty 50.</p>
    {ranked.length ? <>
      <ul className="sector-research-list">
        {ranked.map(row => {
          const stamp = savedTimestamp(row.recorded_at);
          return <li key={row.symbol}><details>
            <summary><strong>{row.name}</strong><span>{percentPoint(row.residual)}</span></summary>
            <p>Observed {signed(row.observed)} · Estimated {signed(row.expected)} · Beta {row.beta.toFixed(2)}</p>
            <p>{stamp && <>Recorded <time dateTime={stamp.iso}>{stamp.display}</time>. </>}The estimate uses the previous 60 aligned daily returns.</p>
          </details></li>;
        })}
      </ul>
      <div className="sector-research-followups">
        <details>
          <summary>Compare the largest gap with a randomly selected sector</summary>
          <p>{average === null ? "No completed pairs yet." :
            `Average difference in reversal: ${percentPoint(average)}. The largest gap reversed in ${completed.filter(pair => pair.leader > 0).length} of ${completed.length} pairs; the comparison sector reversed in ${completed.filter(pair => pair.baseline > 0).length}.`}
          </p>
          <p>{completed.length} completed · {pairs.length - completed.length} pending. Five-session windows can overlap.</p>
        </details>
        <details>
          <summary>Did the largest sector gaps reverse?</summary>
          <p>We track the session's largest absolute gap. A reversal means the sector moved in the opposite direction relative to Nifty 50 over the next five sessions.</p>
          {settled.length
            ? <><p>{reversed} of {settled.length} completed sessions reversed.</p>
                <ul>{settled.slice(0, 14).map(row => <li key={row.session}>
                  {sessionDate(row.session)} · {row.name} · Initial gap {percentPoint(row.residual)} · Five-session excess {percentPoint(row.outcome.excess)}
                </li>)}</ul>
                <p>Windows may overlap. Returns exclude trading costs.</p></>
            : <p>Awaiting the first completed five-session observation.</p>}
          {pending > 0 && <p>{pending} {pending === 1 ? "session awaits" : "sessions await"} an outcome.</p>}
        </details>
      </div>
      <p className="research-source">Source: <a href="/data/sector-review.json">sector research ledger</a>.</p>
    </> : <ResearchState status={status} dataset="sector research" emptyMessage="No sector observations are saved yet." onRetry={retry} />}
  </section>;
}
