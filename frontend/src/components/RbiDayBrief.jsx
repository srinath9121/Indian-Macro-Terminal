import { ChevronDown } from "lucide-react";
import { closes, periods, relativeReturns } from "../research/rbiDayBrief.mjs";

const signed = value => (value > 0 ? "+" : "") + value.toFixed(2);
const price = value => value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const statementUrl = "https://rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=59694";
const closeUrl = file => `https://archives.nseindia.com/content/indices/ind_close_all_${file}.csv`;
const closeDate = file => `${file.slice(4)}-${file.slice(2, 4)}-${file.slice(0, 2)}`;
const comparisons = periods.map(([label, start, end]) => ({
  label, start, end, ...relativeReturns(start, end),
}));
const scale = Math.max(1, Math.ceil(Math.max(...comparisons.flatMap(({ bank, market }) => [Math.abs(bank), Math.abs(market)]))));

function ReturnRow({ label, value, series }) {
  const extent = Math.abs(value) / scale * 50;
  return <div className="desk-return">
    <dt>{label}</dt>
    <dd>
      {signed(value)}%
      <span className="desk-return__track" aria-hidden="true">
        <span className="desk-return__bar" data-series={series}
          style={{ left: `${value < 0 ? 50 - extent : 50}%`, width: `${extent}%` }} />
      </span>
    </dd>
  </div>;
}

function EvidenceColumn() {
  return <aside className="desk-evidence research-citation" aria-labelledby="rbi-sources-title">
    <h3 id="rbi-sources-title">Sources &amp; timestamps</h3>
    <p className="desk-evidence__note">Release date and market sessions, not update times.</p>
    <ul className="desk-evidence__sources">
      <li><a href={statementUrl}>RBI policy statement</a><time dateTime="2025-02-07">7 Feb 2025</time></li>
      {closes.map(row => <li key={row.file}>
        <a href={closeUrl(row.file)}>NSE closing file<span className="sr-only"> for {row.date}</span></a>
        <time dateTime={closeDate(row.file)}>{row.date}</time>
      </li>)}
    </ul>
    <details className="desk-proof">
      <summary>Prices and calculation <ChevronDown size={15} aria-hidden="true" /></summary>
      <ul className="desk-proof__rows">
        {closes.map(row => <li key={row.file}>
          <strong>{row.date}</strong>
          <dl className="desk-proof__prices">
            <div><dt>Bank Nifty</dt><dd>{price(row.bank)}</dd></div>
            <div><dt>Nifty 50</dt><dd>{price(row.market)}</dd></div>
          </dl>
        </li>)}
      </ul>
      <p className="desk-proof__method">Return = 100 × (ending close ÷ starting close − 1). The gap is Bank Nifty return minus Nifty 50 return.</p>
    </details>
  </aside>;
}

export default function RbiDayBrief() {
  return <section id="policy-replay" aria-labelledby="rbi-day-title" className="research-section desk-brief">
    <header className="research-section-heading">
      <span>Historical RBI decision</span><time dateTime="2025-02-07">7 February 2025</time>
    </header>
    <div className="desk-brief__editorial">
      <article className="desk-brief__article">
        <h2 id="rbi-day-title">Bank Nifty fell more on rate-cut day</h2>
        <p className="desk-brief__description">The RBI cut the repo rate by 25 basis points to 6.25% and kept its stance neutral.</p>
        <p className="desk-brief__readout">Banks lagged the broader market that day but fell less over the next five sessions. The returns don't show what caused either move.</p>
        <figure className="desk-brief__comparison" aria-labelledby="rbi-returns-title">
          <figcaption id="rbi-returns-title">Closing returns</figcaption>
          <div className="desk-periods">
            {comparisons.map(({ label, start, end, bank, market, gap }) =>
              <div key={label} className="desk-period">
                <h3>{label}</h3>
                <p className="desk-period__dates">{start.date} to {end.date}</p>
                <dl>
                  <ReturnRow label="Bank Nifty" value={bank} series="bank" />
                  <ReturnRow label="Nifty 50" value={market} series="market" />
                </dl>
                <div className="desk-axis" aria-hidden="true"><span>−{scale}%</span><span>0%</span><span>+{scale}%</span></div>
                <dl className="desk-relative">
                  <div className="desk-gap"><dt>Bank minus market</dt><dd data-direction={Math.sign(gap)}>{signed(gap)} pp</dd></div>
                </dl>
              </div>
            )}
          </div>
          <p className="desk-scale">Same scale for both periods. pp = percentage points.</p>
        </figure>
      </article>
      <EvidenceColumn />
    </div>
  </section>;
}
