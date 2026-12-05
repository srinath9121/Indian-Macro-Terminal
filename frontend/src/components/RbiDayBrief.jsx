import React from "react";

const closes = [
  { date: "6 Feb 2025", file: "06022025", bank: 50382.10, market: 23603.35 },
  { date: "7 Feb 2025", file: "07022025", bank: 50158.85, market: 23559.95 },
  { date: "14 Feb 2025", file: "14022025", bank: 49099.45, market: 22929.25 },
];
const periods = [
  ["Decision day", closes[0], closes[1]],
  ["Next five trading sessions", closes[1], closes[2]],
];
const change = (start, end) => 100 * (end / start - 1);
const signed = value => (value > 0 ? "+" : "") + value.toFixed(2);
const price = value => value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function RbiDayBrief() {
  return <section aria-labelledby="rbi-day-title" className="min-w-0 border border-border-subtle bg-surface p-4 sm:p-6">
    <p className="font-mono text-xs text-text-muted">Historical RBI brief · <time dateTime="2025-02-07">7 February 2025</time></p>
    <h1 id="rbi-day-title" className="mt-1 text-xl font-semibold">Bank Nifty fell more on rate-cut day</h1>
    <p className="mt-2 text-sm text-text-secondary">The RBI cut its policy repo rate by 25 basis points to 6.25% and kept its stance neutral.</p>
    <a className="mt-2 inline-block text-sm text-accent-teal underline" href="https://rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=59694">Read the RBI statement</a>
    <div className="mt-4 grid gap-2 sm:grid-cols-2">
      {periods.map(([label, start, end]) => {
        const bank = change(start.bank, end.bank);
        const market = change(start.market, end.market);
        return <div key={label} className="min-w-0 border border-border-subtle p-3">
          <h2 className="text-sm font-semibold">{label}</h2>
          <p className="text-xs text-text-muted">{start.date} to {end.date}</p>
          <dl className="mt-2 space-y-1 text-sm tabular-nums">
            <div className="flex justify-between gap-2"><dt>Bank Nifty</dt><dd>{signed(bank)}%</dd></div>
            <div className="flex justify-between gap-2"><dt>Nifty 50</dt><dd>{signed(market)}%</dd></div>
            <div className="flex justify-between gap-2 font-semibold"><dt>Bank minus market</dt><dd>{signed(bank - market)} pp</dd></div>
          </dl>
        </div>;
      })}
    </div>
    <p className="mt-3 text-xs text-text-secondary">These closing prices show how banks moved relative to the broad market. They cannot isolate the effect of the RBI decision.</p>
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-accent-teal">View prices and calculation</summary>
      <ul className="mt-2 space-y-2 text-xs tabular-nums">
        {closes.map(row => <li key={row.file}>
          <a className="text-accent-teal underline" href={`https://archives.nseindia.com/content/indices/ind_close_all_${row.file}.csv`}>NSE closes · {row.date}</a>
          <p>Bank Nifty {price(row.bank)} · Nifty 50 {price(row.market)}</p>
        </li>)}
      </ul>
      <p className="mt-2 text-xs">Return = 100 × (ending close ÷ starting close − 1). The gap is Bank Nifty return minus Nifty 50 return.</p>
    </details>
  </section>;
}
