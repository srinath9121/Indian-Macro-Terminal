import React from "react";

import { closes, periods, relativeReturns } from "../research/rbiDayBrief.mjs";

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
        const { bank, market, gap } = relativeReturns(start, end);
        return <div key={label} className="min-w-0 border border-border-subtle p-3">
          <h2 className="text-sm font-semibold">{label}</h2>
          <p className="text-xs text-text-muted">{start.date} to {end.date}</p>
          <dl className="mt-2 space-y-1 text-sm tabular-nums">
            <div className="flex justify-between gap-2"><dt>Bank Nifty</dt><dd>{signed(bank)}%</dd></div>
            <div className="flex justify-between gap-2"><dt>Nifty 50</dt><dd>{signed(market)}%</dd></div>
            <div className="flex justify-between gap-2 font-semibold"><dt>Bank minus market</dt><dd>{signed(gap)} pp</dd></div>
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
