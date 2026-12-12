import { useState } from "react";
import useSavedDataset from "../hooks/useSavedDataset";
import ResearchState from "../components/ui/ResearchState";
import { latestSectorSession, points, readSectorRows, savedTimestamp, sessionDate, signed } from "../research/savedMarket.mjs";
import "./markets-desk.css";

export default function SectorSessionOverview() {
  const { status, data, retry } = useSavedDataset("/data/sector-review.json", readSectorRows);
  const [selectedSymbol, setSelectedSymbol] = useState("");
  const { rows, session } = latestSectorSession(data ?? []);
  const largest = rows.reduce((previous, row) => !previous || Math.abs(row.observed) > Math.abs(previous.observed) ? row : previous, null);
  const selected = rows.find(row => row.symbol === selectedSymbol) ?? largest;
  const scale = Math.max(1, Math.ceil(Math.abs(largest?.observed ?? 0)));
  const rise = rows.filter(row => row.observed > 0).length;
  const fall = rows.filter(row => row.observed < 0).length;
  const flat = rows.length - rise - fall;
  const saved = savedTimestamp(selected?.recorded_at);

  return (
    <section className="research-section" aria-labelledby="sector-heading">
      <div className="research-section-heading">
        <h2 id="sector-heading">Sector returns</h2>
        {session && <span>Close on <time dateTime={session}>{sessionDate(session)}</time></span>}
      </div>
      {!selected ? <ResearchState status={status} dataset="sector closes" emptyMessage="No daily sector closes are saved yet." onRetry={retry} /> :
        <div className="sector-desk">
          <div className="sector-comparison">
            <p className="sector-counts">{rows.length} tracked · {rise} rose · {fall} fell{flat ? ` · ${flat} unchanged` : ""}</p>
            <div className="sector-row sector-row-labels" aria-hidden="true">
              <span>Sector</span>
              <span className="sector-axis"><span>−{scale}%</span><span>0</span><span>+{scale}%</span></span>
              <span>Daily move</span>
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
                    <strong data-direction={direction}>{signed(row.observed)}</strong>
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
              <div><dt>Recorded</dt><dd>{saved ? <time dateTime={saved.iso}>{saved.display}</time> : "Time not recorded"}</dd></div>
            </dl>
            <p className="research-source">Source: <a href="/data/sector-review.json">sector close ledger</a>, using Yahoo Finance closes.</p>
          </aside>
        </div>
      }
    </section>
  );
}
