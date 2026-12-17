import { ChevronDown } from "lucide-react";
import "./rbi-day-brief.css";
import { closes, periods, relativeReturns } from "../research/rbiDayBrief.mjs";

const signed = value => (value > 0 ? "+" : "") + value.toFixed(2);
const price = value => value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const statementUrl = "https://rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=59694";
const closeUrl = file => `https://archives.nseindia.com/content/indices/ind_close_all_${file}.csv`;
const closeDate = file => `${file.slice(4)}-${file.slice(2, 4)}-${file.slice(0, 2)}`;
const comparisons = periods.map(([label, start, end]) => ({
  label, start, end, ...relativeReturns(start, end),
}));
const values = comparisons.flatMap(({ bank, market }) => [bank, market]);
const low = Math.min(-1, Math.floor(Math.min(...values)));
const high = Math.max(1, Math.ceil(Math.max(...values)));
const position = value => `${(value - low) / (high - low) * 100}%`;
const percent = value => `${signed(value).replace("-", "−")}%`;

function ReturnDot({ label, value, series }) {
  return <>
    <span className="rbi-dot" data-series={series} style={{ "--point": position(value) }} aria-hidden="true" />
    <p className="rbi-dot-label" data-series={series} style={{ "--point": position(value) }}>
      {label} <strong>{percent(value)}</strong>
    </p>
  </>;
}

function EvidenceColumn() {
  return <details className="desk-proof research-citation">
    <summary>Sources &amp; calculation <ChevronDown size={15} aria-hidden="true" /></summary>
    <p className="desk-evidence__note">Release date and market sessions, not update times.</p>
    <ul className="desk-evidence__sources">
      <li><a href={statementUrl}>RBI policy statement</a><time dateTime="2025-02-07">7 Feb 2025</time></li>
      {closes.map(row => <li key={row.file}>
        <a href={closeUrl(row.file)}>NSE closing file<span className="sr-only"> for {row.date}</span></a>
        <time dateTime={closeDate(row.file)}>{row.date}</time>
      </li>)}
    </ul>
      <ul className="desk-proof__rows">
        {closes.map(row => <li key={row.file}>
          <strong>{row.date}</strong>
          <dl className="desk-proof__prices">
            <div><dt>Bank Nifty</dt><dd>{price(row.bank)}</dd></div>
            <div><dt>Nifty 50</dt><dd>{price(row.market)}</dd></div>
          </dl>
        </li>)}
      </ul>
      <p className="desk-proof__method">Return = 100 × (ending close ÷ starting close − 1).</p>
  </details>;
}

export default function RbiDayBrief() {
  return <section id="policy-replay" aria-labelledby="rbi-day-title" className="research-section rbi-replay">
    <header className="research-section-heading">
      <span>Historical example</span><time dateTime="2025-02-07">7 February 2025</time>
    </header>
    <h2 id="rbi-day-title">How did bank stocks move on RBI rate-cut day?</h2>
    <p>Bank Nifty fell more than the wider market on the day, but less over the next five trading days.</p>
    <figure className="rbi-dot-chart" aria-labelledby="rbi-returns-title" style={{ "--zero": position(0) }}>
      <figcaption id="rbi-returns-title">Change between closing prices</figcaption>
      <div className="rbi-dot-axis" aria-hidden="true">
        <span>{percent(low).replace(".00", "")}</span><span>0%</span><span>{percent(high).replace(".00", "")}</span>
      </div>
      {comparisons.map(({ label, start, end, bank, market }) =>
        <div className="rbi-dot-row" key={label}>
          <h3>{label === "Decision day" ? label : "Next five trading days"}</h3>
          <p className="rbi-dot-dates">{start.date} to {end.date}</p>
          <div className="rbi-dot-plot">
            <span className="rbi-dot-guide" aria-hidden="true" />
            <span className="rbi-dot-connector" aria-hidden="true"
              style={{ "--from": position(Math.min(bank, market)), "--to": position(Math.max(bank, market)) }} />
            <ReturnDot label="Bank Nifty" value={bank} series="bank" />
            <ReturnDot label="Nifty 50" value={market} series="market" />
          </div>
        </div>
      )}
    </figure>
    <p className="rbi-replay__note">The RBI lowered its policy rate to 6.25%. These price moves do not tell us what caused them.</p>
    <EvidenceColumn />
  </section>;
}
