import React, { useEffect, useState } from "react";

import { sectorFollowup } from "../research/sectorFollowup.mjs";

const signed = n => (n > 0 ? "+" : "") + n.toFixed(2);

export default function SectorReview() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/data/sector-review.json", { signal: controller.signal, cache: "no-cache" })
      .then(async response => {
        if (!response.ok) throw new Error("Unavailable");
        const book = await response.json();
        if (book.version !== 1 || !Array.isArray(book.observations)) throw new Error("Unsupported ledger");
        setRows(book.observations);
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, []);
  const latest = rows?.reduce((day, row) => row.session > day ? row.session : day, "");
  const ranked = (rows || []).filter(row => row.session === latest)
    .sort((a, b) => Math.abs(b.residual) - Math.abs(a.residual));
  const { settled, reversed, pending } = sectorFollowup(rows || []);
  return <section className="border border-border-subtle bg-surface p-4 sm:p-6">
    <h2 className="text-lg font-semibold">Which sectors moved unusually?</h2>
    <p className="my-2 text-sm text-text-secondary">The gap is the sector’s daily return minus the move implied by its historical relationship with NIFTY 50.</p>
    {latest ? <>
      <p className="my-4 text-xs font-mono">Close on {latest} · {ranked.length} of 7 sectors · Yahoo Finance</p>
      <ul className="divide-y divide-border-subtle">{ranked.map(row =>
        <li key={row.symbol}><details className="py-3">
          <summary className="cursor-pointer"><strong>{row.name}</strong><span className="float-right font-mono tabular-nums">{signed(row.residual)} pp</span></summary>
          <p className="my-2 text-sm">Observed {signed(row.observed)}% · Model estimate {signed(row.expected)}% · Market beta {row.beta.toFixed(2)}</p>
          <p className="text-xs text-text-muted">First recorded {row.recorded_at}. Model fitted to the preceding 60 aligned daily returns.</p>
        </details></li>)}</ul>
    </> : <p role="status" className="my-4 text-sm">{error ? "The sector record could not be loaded." : rows ? "Awaiting the first scheduled observation with sufficient price history." : "Loading sector closes…"}</p>}
    <details className="mt-4 text-sm">
      <summary className="cursor-pointer">Did the largest sector gaps reverse?</summary>
      <p className="my-2 text-text-secondary">For each session, we track the largest absolute gap recorded that day. A reversal means the sector moved in the opposite direction relative to NIFTY 50 over the next five sessions.</p>
      {settled.length > 0 ? <>
        <p className="font-semibold">{reversed} of {settled.length} completed sessions reversed.</p>
        <ul className="my-2 divide-y divide-border-subtle">{settled.slice(0, 14).map(row =>
          <li key={row.session} className="py-2">{row.session} · {row.name} · Initial gap {signed(row.residual)} pp · Five-session excess {signed(row.outcome.excess)} pp</li>)}</ul>
        <p className="text-xs text-text-muted">Five-session windows can overlap. Returns use closing prices and exclude trading costs.</p>
      </> : <p>Awaiting the first completed five-session observation.</p>}
      {pending > 0 && <p className="mt-2">{pending} sessions awaiting an outcome.</p>}
    </details>
  </section>;
}
