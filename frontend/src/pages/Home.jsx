import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import Layout from "../components/layout/Layout";
import { fetchApi } from "../services/api";
import MarketBenchmarks from "../components/MarketBenchmarks";
import RbiDayBrief from "../components/RbiDayBrief";
import SectorReview from "../components/SectorReview";

const HEALTH_COLORS = {
  HEALTHY: "var(--accent-green)",
  DEGRADED: "var(--accent-amber)",
  STALE: "var(--text-muted)",
  ERROR: "var(--accent-red)",
  UNAVAILABLE: "var(--text-micro)",
};

const HEALTH_COMPONENTS = [
  { key: "market_data", label: "MARKET" },
  { key: "macro", label: "MACRO" },
  { key: "news", label: "NEWS" },
  { key: "evidence", label: "EVIDENCE" },
  { key: "provenance", label: "PROVENANCE" },
];

function buildTransmissionStages(story) {
  if (!story) return [];

  const chain = Array.isArray(story.transmission_chain) ? story.transmission_chain : [];
  const exposures = Array.isArray(story.company_exposures) ? story.company_exposures : [];

  return [
    {
      key: "shock",
      label: "01 · SHOCK",
      state: story.what_happened?.epistemic_state,
      summary: story.what_happened?.summary,
      source: story.what_happened?.source,
      nodes: chain.slice(0, 1),
    },
    {
      key: "fx",
      label: "02 · FX & INFLATION",
      state: story.why_it_matters?.epistemic_state,
      summary: story.why_it_matters?.summary,
      source: story.why_it_matters?.authority,
      nodes: chain.slice(1, 3),
    },
    {
      key: "policy",
      label: "03 · RBI & LIQUIDITY",
      summary: chain[3]
        ? "The story includes this combined policy and currency step, but the snapshot does not provide a separate RBI or liquidity measure."
        : "This snapshot does not specify a distinct RBI or liquidity step.",
      nodes: chain.slice(3, 4),
    },
    {
      key: "equity",
      label: "04 · EQUITY IMPACT",
      summary: exposures.length
        ? "Company exposures are listed with their stated evidence labels and limitations."
        : "This snapshot does not provide company-level exposures.",
      nodes: chain.slice(4),
      exposures,
    },
  ];
}


export default function Home() {
  const [snapshot, setSnapshot] = useState(null);
  const [status, setStatus] = useState("Checking subsystems…");
  const [selectedTransmissionStage, setSelectedTransmissionStage] = useState(null);
  useEffect(() => {
    let active = true;
    let timer;
    async function refresh() {
      try {
        const data = await fetchApi("/home");
        if (!active) return;
        if (!data?.system_health) throw new Error("Missing diagnostics");
        setSnapshot(data);
        setStatus("");
      } catch {
        if (active) setStatus("Refresh unavailable. Any displayed diagnostics are from the last successful check.");
      } finally {
        if (active) timer = setTimeout(refresh, 30000);
      }
    }
    refresh();
    return () => { active = false; clearTimeout(timer); };
  }, []);
  const systemHealth = snapshot?.system_health;
  const transmissionStages = buildTransmissionStages(snapshot?.dominant_story);
  const selectedStage = transmissionStages.find(stage => stage.key === selectedTransmissionStage);
  return (
    <Layout>
      <main className="mx-auto grid w-full max-w-5xl gap-5 pb-8 text-text-primary">
        <RbiDayBrief />
        <SectorReview />
        <MarketBenchmarks compact />
        <nav aria-label="Macro research" className="flex flex-wrap gap-4 text-sm text-accent-teal">
          <Link to="/transmission">Transmission map</Link>
          <Link to="/macro">RBI &amp; macro</Link>
        </nav>
        <details className="border border-border-subtle bg-surface p-4">
          <summary className="cursor-pointer font-semibold">Explore an illustrative oil shock</summary>
          <p className="mt-2 text-sm text-text-secondary">This worked example uses a fixed Hormuz scenario. Its figures are illustrative.</p>
          {/* ── INTERACTIVE MACRO-TO-MARKET TRANSMISSION MAP ── */}
          <section className="mt-4 bg-surface-inset border border-border-subtle rounded-card p-3.5" aria-label="Macro-to-market transmission">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-1.5">
                <Compass size={13} className="text-accent-teal" aria-hidden="true" />
                <h3 className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-muted">
                  Macro-to-Market Transmission
                </h3>
              </div>
              <Link to="/transmission" className="text-[10px] font-mono text-accent-teal hover:underline flex items-center gap-1">
                View Full Graph →
              </Link>
            </div>

            {transmissionStages.length > 0 ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
                  {transmissionStages.map((stage) => {
                    const isSelected = selectedTransmissionStage === stage.key;
                    const preview = stage.nodes[0] || stage.summary || "No stage detail is specified in this snapshot.";
                    return (
                      <button
                        key={stage.key}
                        type="button"
                        onClick={() => setSelectedTransmissionStage(isSelected ? null : stage.key)}
                        aria-expanded={isSelected}
                        className={"min-w-0 w-full rounded border p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-teal " +
                          (isSelected
                            ? "border-accent-teal bg-surface text-text-primary"
                            : "border-border-subtle bg-surface hover:border-accent-teal/50")}
                      >
                        <span className="block text-[9px] font-mono font-bold tracking-wide text-accent-teal">{stage.label}</span>
                        <span className="mt-1 block text-[11px] font-medium leading-relaxed text-text-primary break-words">{preview}</span>
                        {stage.state && <span className="mt-2 inline-block text-[9px] font-mono uppercase text-text-muted">{stage.state}</span>}
                      </button>
                    );
                  })}
                </div>

                {selectedStage && (
                  <div className="mt-3 rounded border border-border-subtle bg-surface p-3" aria-live="polite">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="text-[10px] font-mono font-bold uppercase tracking-wide text-text-primary">{selectedStage.label}</h4>
                      <button
                        type="button"
                        onClick={() => setSelectedTransmissionStage(null)}
                        className="text-[9px] font-mono text-text-muted hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-teal"
                      >
                        CLOSE
                      </button>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-text-secondary">
                      {selectedStage.summary || "No summary is specified for this stage in the current snapshot."}
                    </p>
                    {selectedStage.source && (
                      <p className="mt-2 text-[10px] font-mono text-text-muted">Source / authority: {selectedStage.source}</p>
                    )}
                    {selectedStage.nodes.length > 0 && (
                      <ol className="mt-2 space-y-1">
                        {selectedStage.nodes.map((node, index) => (
                          <li key={index} className="text-[10px] leading-relaxed text-text-secondary">{node}</li>
                        ))}
                      </ol>
                    )}
                    {selectedStage.exposures?.length > 0 && (
                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {selectedStage.exposures.map((exposure) => (
                          <div key={exposure.symbol} className="rounded border border-border-subtle p-2">
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <strong className="text-[10px] font-mono text-text-primary">{exposure.symbol}</strong>
                              <span className="text-[9px] font-mono text-text-muted">{exposure.evidence_state || "STATE NOT PROVIDED"}</span>
                            </div>
                            <p className="mt-1 text-[10px] leading-relaxed text-text-secondary">{exposure.exposure_channel || "Exposure channel not specified."}</p>
                            {exposure.uncertainty && <p className="mt-1 text-[9px] leading-relaxed text-text-muted">Limit: {exposure.uncertainty}</p>}
                          </div>
                        ))}
                      </div>
                    )}
                    <p className="mt-3 text-[9px] leading-relaxed text-text-muted">
                      This map groups the story's stated chain. It does not estimate the size or certainty of each causal link.
                    </p>
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-text-muted">No transmission chain is available in this Home snapshot.</p>
            )}
          </section>
        </details>
        <details className="border border-border-subtle bg-surface p-4">
          <summary className="cursor-pointer font-semibold">Data health</summary>
          {status && <p role="status" className="my-2 text-sm">{status}</p>}
          {systemHealth && (
          <section
            id="home-system-health-details"
            aria-label="Home system health diagnostics"
            className="bg-surface border border-border-subtle rounded-card p-3 shadow-card"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
              <h2 className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-primary">
                Subsystem diagnostics
              </h2>
              <span className="text-[9px] font-mono text-text-muted">
                {systemHealth.checked_at
                  ? `CHECKED ${new Date(systemHealth.checked_at).toLocaleString()}`
                  : "CHECK TIME NOT PROVIDED"}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2">
              {HEALTH_COMPONENTS.map(({ key, label }) => {
                const status = String(systemHealth[key] || "UNAVAILABLE").toUpperCase();
                return (
                  <div key={key} className="min-w-0 bg-surface-inset border border-border-subtle rounded p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[10px] font-mono font-bold text-text-secondary">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ background: HEALTH_COLORS[status] || HEALTH_COLORS.UNAVAILABLE }}
                          aria-hidden="true"
                        />
                        {label}
                      </span>
                      <span className="text-[9px] font-mono text-text-muted">{status}</span>
                    </div>
                    <p className="mt-2 text-[10px] leading-relaxed text-text-secondary break-words">
                      {systemHealth.details?.[key] || "No diagnostic detail was provided for this subsystem."}
                    </p>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[9px] text-text-muted">
              These checks describe subsystem availability. Data freshness is specific to each dataset.
            </p>
          </section>
        )}
        </details>
        <nav aria-label="Research desks" className="flex flex-wrap gap-5 text-sm text-accent-teal">
          <Link to="/markets">Markets</Link>
          <Link to="/evidence">Evidence</Link><Link to="/backtest">Historical scenarios</Link>
        </nav>
      </main>
    </Layout>
  );
}
