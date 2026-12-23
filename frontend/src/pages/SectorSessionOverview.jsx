import { useState } from "react";
import useSavedDataset from "../hooks/useSavedDataset";
import ResearchState from "../components/ui/ResearchState";
import { latestSectorSession, sectorIsStale, points, readSectorRows, savedTimestamp, sessionDate, signed } from "../research/savedMarket.mjs";
import "./markets-desk.css";

const TRACKED = {
  "^CNXIT": "IT", "^CNXAUTO": "Auto", "^CNXFMCG": "FMCG", "^CNXMETAL": "Metal",
  "^CNXPHARMA": "Pharma", "^CNXREALTY": "Realty", "^CNXENERGY": "Energy",
};

const signedPp = value => signed(value).replace("%", " pp");

function niftyForSession(benchmarks, session) {
  if (!session) return null;
  const matches = benchmarks?.filter(row => row.symbol === "^NSEI" && row.session === session) ?? [];
  const fileDate = session.split("-").reverse().join("");
  const row = matches[0];
  return matches.length === 1 && Number.isFinite(row.pChange)
    && row.source.endsWith(`ind_close_all_${fileDate}.csv`) ? row : null;
}

function SectorLeadership({ observations }) {
  const days = new Map();
  for (const row of observations) {
    if (!days.has(row.session)) days.set(row.session, []);
    days.get(row.session).push(row);
  }
  const sessions = [...days.keys()].sort().reverse().slice(0, 5)
    .map(day => latestSectorSession(days.get(day)));

  return (
    <section className="research-section sector-history" aria-labelledby="sector-history-title">
      <div className="research-section-heading">
        <h2 id="sector-history-title">Sector leadership</h2>
        {sessions.length > 0 && <span>{sessions.length} saved {sessions.length === 1 ? "session" : "sessions"}</span>}
      </div>
      {sessions.length === 0 ? <p>No saved sessions to compare.</p> : <>
        <p className="sector-history-note">See whether the latest leaders held up across recorded sessions. Missing trading days are not filled in.</p>
        <div className="sector-history-scroll">
          <table aria-labelledby="sector-history-title">
            <thead><tr><th scope="col">Session</th><th scope="col">Highest return</th><th scope="col">Lowest return</th><th scope="col">Sectors up</th></tr></thead>
            <tbody>{sessions.map(({ session, rows }) => {
              const leader = rows[0];
              const laggard = rows.length > 1 ? rows.at(-1) : null;
              const up = rows.filter(row => row.observed > 0).length;
              return <tr key={session}>
                <th scope="row"><time dateTime={session}>{sessionDate(session)}</time></th>
                <td>{leader.name} <span data-direction={Math.sign(leader.observed)}>{signed(leader.observed)}</span></td>
                <td>{laggard ? <>{laggard.name} <span data-direction={Math.sign(laggard.observed)}>{signed(laggard.observed)}</span></> : "Only one sector reported"}</td>
                <td>{up} of {rows.length} reported</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        <p className="research-source">Source: <a href="/data/sector-review.json">saved sector close ledger</a> (Yahoo Finance). Ranks use the sectors that reported on each date.</p>
      </>}
    </section>
  );
}

const readSectorHealth = payload => payload?.pages?.markets?.sectors ?? null;

export default function SectorSessionOverview({ benchmarks = null }) {
  const { status, data, retry } = useSavedDataset("/data/sector-review.json", readSectorRows);
  const sectorHealth = useSavedDataset("/api/health/pages", readSectorHealth).data;
  const [selectedSymbol, setSelectedSymbol] = useState("");
  const { rows, session } = latestSectorSession(data ?? []);
  const largest = rows.reduce((previous, row) => !previous || Math.abs(row.observed) > Math.abs(previous.observed) ? row : previous, null);
  const selected = rows.find(row => row.symbol === selectedSymbol) ?? largest;
  const scale = Math.max(1, Math.ceil(Math.abs(largest?.observed ?? 0)));
  const rise = rows.filter(row => row.observed > 0).length;
  const fall = rows.filter(row => row.observed < 0).length;
  const flat = rows.length - rise - fall;
  const leader = rows[0];
  const laggard = rows.at(-1);
  const seen = new Set(rows.map(row => row.symbol));
  const missing = Object.entries(TRACKED).filter(([symbol]) => !seen.has(symbol)).map(([, name]) => name);
  const benchmark = niftyForSession(benchmarks, session);
  const saved = savedTimestamp(selected?.recorded_at);

  return (
    <>
    <section className="research-section" aria-labelledby="sector-heading">
      <div className="research-section-heading">
        <h2 id="sector-heading">Sector returns</h2>
        {session && <span>Saved session · <time dateTime={session}>{sessionDate(session)}</time></span>}
      </div>
      {sectorIsStale(sectorHealth, session) && <p className="research-source" role="status">Sector data for {sessionDate(sectorHealth.expected_on)} is not published yet. Showing the last saved session.</p>}
      {!selected ? <ResearchState status={status} dataset="sector closes" emptyMessage="No daily sector closes are saved yet." onRetry={retry} /> :
        <>
          <div className="sector-session-brief" aria-label="Sector session summary">
            <p>
              <strong>{Object.keys(TRACKED).length - missing.length} of {Object.keys(TRACKED).length} tracked sectors reported.</strong>{" "}
              {rise} rose, {fall} fell{flat ? `, ${flat} unchanged` : ""}.
              {missing.length > 0 && <> Missing: {missing.join(", ")}.</>}
            </p>
            <p>
              Highest: <strong>{leader.name} {signed(leader.observed)}</strong>
              {leader !== laggard && <> · Lowest: <strong>{laggard.name} {signed(laggard.observed)}</strong></>}
            </p>
            <p>{benchmark
              ? <>Nifty 50: <strong>{signed(benchmark.pChange)}</strong> · <a href={benchmark.source}>NSE close, same session</a></>
              : <>Nifty 50 comparison unavailable for this session. Other dates are not substituted.</>}</p>
          </div>
          <div className="sector-desk">
          <div className="sector-comparison">
            <div className="sector-row sector-row-labels" aria-hidden="true">
              <span>Sector</span>
              <span className="sector-axis"><span>−{scale}%</span><span>0</span><span>+{scale}%</span></span>
              <span>Daily move</span>
              <span>vs Nifty</span>
            </div>
            <ul aria-label="Sector returns, highest first" className="sector-list">
              {rows.map(row => {
                const width = Math.abs(row.observed) / scale * 50;
                const direction = Math.sign(row.observed);
                return <li key={row.symbol}>
                  <button data-terminal-control="data" type="button" className="sector-row" aria-controls="sector-reading"
                    aria-pressed={selected.symbol === row.symbol} onClick={() => setSelectedSymbol(row.symbol)}>
                    <span>{row.name}</span>
                    <span className="sector-track" aria-hidden="true">
                      <span data-direction={direction} style={{ width: `${width}%`, left: `${direction < 0 ? 50 - width : 50}%` }} />
                    </span>
                    <strong className="sector-return" data-direction={direction}>{signed(row.observed)}</strong>
                    <span className="sector-relative" aria-label={benchmark
                      ? `${signedPp(row.observed - benchmark.pChange)} versus Nifty 50`
                      : "Nifty 50 comparison unavailable"}>{benchmark ? signedPp(row.observed - benchmark.pChange) : "—"}</span>
                  </button>
                </li>;
              })}
            </ul>
          </div>
          <aside id="sector-reading" className="sector-reading" aria-labelledby="sector-reading-title" aria-live="polite">
            <h3 id="sector-reading-title">{selected.name}</h3>
            <dl className="research-facts">
              <div><dt>Index</dt><dd>{selected.symbol}</dd></div>
              <div><dt>Close (points)</dt><dd>{points(selected.close)}</dd></div>
              <div><dt>Daily move</dt><dd data-direction={Math.sign(selected.observed)}>{signed(selected.observed)}</dd></div>
              <div><dt>vs Nifty 50</dt><dd>{benchmark ? signedPp(selected.observed - benchmark.pChange) : "Not available"}</dd></div>
              <div><dt>Recorded</dt><dd>{saved ? <time dateTime={saved.iso}>{saved.display}</time> : "Time not recorded"}</dd></div>
            </dl>
            <p className="research-source">Sectors: <a href="/data/sector-review.json">saved close ledger</a> (Yahoo Finance). Relative move is sector return minus Nifty 50 return, in percentage points.</p>
          </aside>
          </div>
        </>
      }
    </section>
    {status === "ready" && <SectorLeadership observations={data ?? []} />}
    </>
  );
}
