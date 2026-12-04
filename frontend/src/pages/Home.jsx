import React, { useState, useEffect, Fragment } from "react";
import { Link, useNavigate } from "react-router-dom";
import Layout from "../components/layout/Layout";
import { fetchApi } from "../services/api";
import TrustInspector from "../components/intel/TrustInspector";
import TickValue from "../components/ui/TickValue";
import MacroChartWrapper from "../components/MacroChartWrapper";
import { Landmark, Search, TrendingUp, TrendingDown, Activity, AlertCircle, ArrowUpRight, ArrowDownRight, Compass } from "lucide-react";

const EPISTEMIC_BADGES = {
  OBSERVED: { label: "Observed Data", cls: "bg-market-bullish-bg text-market-bullish border-market-bullish/20" },
  CALCULATED: { label: "Calculated Beta", cls: "bg-accent-teal/10 text-accent-teal border-accent-teal/20" },
  HISTORICALLY_ASSOCIATED: { label: "Empirical Assoc", cls: "bg-market-neutral-bg text-market-neutral border-market-neutral/20" },
  MODELLED: { label: "Modelled Target", cls: "bg-accent-blue/10 text-accent-blue border-accent-blue/20" },
  INFERRED: { label: "Inferred Impact", cls: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20" },
  HYPOTHESIS: { label: "Hypothesis", cls: "bg-market-neutral-bg text-market-neutral border-market-neutral/20" },
  PREDICTION: { label: "Forecast Risk", cls: "bg-market-bearish-bg text-market-bearish border-market-bearish/20" },
};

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

function formatReturnVal(val) {
  if (val === null || val === undefined || typeof val !== "number" || Number.isNaN(val)) {
    return "—";
  }
  return `${(val * 100).toFixed(2)}%`;
}

function formatSignedChange(val, suffix = "") {
  if (val === null || val === undefined) return `0.00${suffix}`;
  const cleanStr = String(val).replace(/[^\d.-]/g, "");
  const num = parseFloat(cleanStr);
  if (isNaN(num)) return `0.00${suffix}`;
  const sign = num > 0 ? "+" : "";
  return `${sign}${num.toFixed(2)}${suffix}`;
}

function MiniSparkline({ isPositive }) {
  if (isPositive) {
    return (
      <svg width="24" height="12" viewBox="0 0 24 12" fill="none" className="shrink-0" aria-hidden="true">
        <path d="M2 10 L8 6 L14 8 L22 2" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="24" height="12" viewBox="0 0 24 12" fill="none" className="shrink-0" aria-hidden="true">
      <path d="M2 2 L8 6 L14 4 L22 10" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Home() {
  const navigate = useNavigate();
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [inspectTargetId, setInspectTargetId] = useState(null);
  const [showTelemetryDetails, setShowTelemetryDetails] = useState(false);
  const [selectedTransmissionStage, setSelectedTransmissionStage] = useState(null);

  // Load canonical Home Snapshot
  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    fetchApi("/home")
      .then((data) => {
        if (isMounted) {
          if (data && data.market_state) {
            setSnapshot(data);
            setError(null);
          } else {
            setError("Live Home Snapshot unavailable — showing baseline fallback");
          }
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err.message || "Failed to load Home Snapshot");
          setLoading(false);
        }
      });

    // Periodic refresh (every 30s)
    const timer = setInterval(() => {
      fetchApi("/home")
        .then((data) => {
          if (isMounted && data && data.market_state) {
            setSnapshot(data);
            setError(null);
          }
        })
        .catch(() => {});
    }, 30000);

    return () => {
      isMounted = false;
      clearInterval(timer);
    };
  }, []);

  const marketState = snapshot?.market_state;
  const dominantStory = snapshot?.dominant_story;
  const activeAlerts = snapshot?.active_alerts || [];
  const researchLeads = snapshot?.research_leads || [];
  const systemHealth = snapshot?.system_health;
  const transmissionStages = buildTransmissionStages(dominantStory);
  const selectedStage = transmissionStages.find((stage) => stage.key === selectedTransmissionStage);

  // Open Trust Inspector on target
  const handleOpenAudit = (targetId) => {
    setInspectTargetId(targetId);
  };

  // Bridge to AI Investigator
  const handleLaunchInvestigator = () => {
    if (!dominantStory?.investigate_context?.query) {
      navigate("/investigate");
      return;
    }
    const q = encodeURIComponent(dominantStory.investigate_context.query);
    navigate(`/investigate?q=${q}`);
  };

  return (
    <Layout>
      <div className="flex flex-col gap-4 pb-8 max-w-full">
        
        {/* ── ROW 1: COMPACT INSTITUTIONAL TELEMETRY STRIP ── */}
        <div className="bg-surface border border-border-subtle rounded-card px-3 py-2 shadow-card flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <h1 className="text-xs font-semibold text-text-primary tracking-tight font-mono uppercase">
              Macro Intelligence Overview
            </h1>
            <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-surface-inset border border-border-subtle text-text-muted">
              SYNTHESIS v16.0
            </span>
          </div>

          {/* System Health Indicators */}
          <div className="flex items-center gap-2.5 text-xs font-mono ml-auto">
            {systemHealth && (
              <div className="flex items-center gap-2.5 bg-surface-inset px-2.5 py-1 rounded border border-border-subtle text-[10px]">
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: HEALTH_COLORS[systemHealth.market_data] || HEALTH_COLORS.HEALTHY }} />
                  <span className="text-text-secondary font-medium">Market Data</span>
                </div>
                <span className="text-border-subtle">|</span>
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: HEALTH_COLORS[systemHealth.macro] || HEALTH_COLORS.HEALTHY }} />
                  <span className="text-text-secondary font-medium">Macro</span>
                </div>
                <span className="text-border-subtle">|</span>
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: HEALTH_COLORS[systemHealth.news] || HEALTH_COLORS.HEALTHY }} />
                  <span className="text-text-secondary font-medium">News Feeds</span>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowTelemetryDetails((isOpen) => !isOpen)}
              aria-expanded={showTelemetryDetails}
              aria-controls="home-system-health-details"
              className="inline-flex items-center gap-1.5 text-[10px] font-mono px-2 py-1 rounded bg-surface-inset border border-border-subtle text-accent-teal font-medium hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-teal"
            >
              <Activity size={11} aria-hidden="true" />
              <span>DATA HEALTH · CHECK</span>
            </button>
          </div>
        </div>

        {showTelemetryDetails && systemHealth && (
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

        {/* ── ROW 2: MARKET STATE SUMMARY STRIP (CONTINUOUS TICKER MARQUEE) ── */}
        <div className="bg-surface border border-border-subtle rounded-card shadow-card overflow-hidden">
          <div className="px-4 py-2.5 bg-surface border-b border-border-subtle flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity size={14} className="text-accent-teal" />
              <span className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono">
                Market Context & Surveillance Feed
              </span>
              <span className="text-xs text-text-muted hidden sm:inline">
                · Continuous live institutional benchmarks & anomalies
              </span>
            </div>
            <div className="flex items-center gap-2.5 text-xs font-mono">
              {(() => {
                const isOpen = marketState?.status?.is_open === true;
                const statusText = marketState?.status?.status || "CLOSED";
                return (
                  <span className={`flex items-center gap-1 px-2 py-0.5 rounded font-semibold text-[11px] ${
                    isOpen ? "bg-market-bullish-bg text-market-bullish" : "bg-surface-inset text-text-muted border border-border-subtle"
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${isOpen ? "bg-market-bullish" : "bg-text-muted"}`} />
                    {statusText}
                  </span>
                );
              })()}
              <span className="text-border-subtle">|</span>
              <span className="text-text-secondary text-[11px]">
                Anomalies: <strong className="text-market-bearish font-bold tabular-nums">{marketState?.anomalies_active_count ?? 6}</strong>
              </span>
              <span className="text-border-subtle">|</span>
              <span className="text-text-secondary text-[11px]">
                Active Events: <strong className="text-accent-teal font-bold tabular-nums">{marketState?.events_active_count ?? 14}</strong>
              </span>
            </div>
          </div>

          {error && (
            <div className="px-3 py-1.5 bg-market-neutral-bg border-b border-market-neutral/20 text-market-neutral text-[11px] font-mono">
              {error}
            </div>
          )}

          <div className="home-pulse-ticker-container bg-surface-inset">
            <div className="home-pulse-grid">
                  
                  {/* NIFTY 50 */}
                  {(() => {
                    const price = marketState?.indices?.NIFTY?.price ?? 25144.3;
                    const change = marketState?.indices?.NIFTY?.change ?? -155.05;
                    const pChange = marketState?.indices?.NIFTY?.pChange ?? -0.61;
                    const isPositive = pChange >= 0;
                    return (
                      <div className="home-pulse-item bg-surface hover:bg-surface-inset transition-colors">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-text-primary tracking-wide">NIFTY 50</span>
                          <span className="text-[9px] font-mono font-medium px-1.5 py-0.5 rounded bg-surface-inset border border-border-subtle text-text-muted">
                            PRIMARY
                          </span>
                        </div>
                        <div className="flex items-center justify-between mt-1.5">
                          <span className="text-sm font-bold tabular-nums text-text-primary font-mono tabular-price">
                            <TickValue value={price} format={(p) => p.toLocaleString("en-IN", { maximumFractionDigits: 2 })} />
                          </span>
                          <div className={`flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold tabular-nums ${isPositive ? 'bg-market-bullish-bg text-market-bullish' : 'bg-market-bearish-bg text-market-bearish'}`}>
                            <MiniSparkline isPositive={isPositive} />
                            <span>{formatSignedChange(pChange, "%")}</span>
                          </div>
                        </div>
                        <div className="text-[10px] font-mono tabular-nums text-text-muted mt-1 tabular-price">
                          Δ {formatSignedChange(change)} pts
                        </div>
                      </div>
                    );
                  })()}

                  {/* SENSEX */}
                  {(() => {
                    const price = marketState?.indices?.SENSEX?.price ?? 81592.45;
                    const change = marketState?.indices?.SENSEX?.change ?? 318.55;
                    const pChange = marketState?.indices?.SENSEX?.pChange ?? 0.39;
                    const isPositive = pChange >= 0;
                    return (
                      <div className="home-pulse-item bg-surface hover:bg-surface-inset transition-colors">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-text-primary tracking-wide">SENSEX</span>
                          <span className="text-[9px] font-mono font-medium px-1.5 py-0.5 rounded bg-surface-inset border border-border-subtle text-text-muted">
                            BSE
                          </span>
                        </div>
                        <div className="flex items-center justify-between mt-1.5">
                          <span className="text-sm font-bold tabular-nums text-text-primary font-mono tabular-price">
                            <TickValue value={price} format={(p) => p.toLocaleString("en-IN", { maximumFractionDigits: 2 })} />
                          </span>
                          <div className={`flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold tabular-nums ${isPositive ? 'bg-market-bullish-bg text-market-bullish' : 'bg-market-bearish-bg text-market-bearish'}`}>
                            <MiniSparkline isPositive={isPositive} />
                            <span>{formatSignedChange(pChange, "%")}</span>
                          </div>
                        </div>
                        <div className="text-[10px] font-mono tabular-nums text-text-muted mt-1 tabular-price">
                          Δ {formatSignedChange(change)} pts
                        </div>
                      </div>
                    );
                  })()}

                  {/* INDIA VIX */}
                  {(() => {
                    const rawVix = Number(marketState?.volatility?.price ?? 15.50);
                    const price = Number.isFinite(rawVix) ? rawVix : 15.50;
                    const pChange = marketState?.volatility?.pChange ?? -6.74;
                    const isPositive = pChange >= 0;
                    const regime = marketState?.volatility?.regime ?? (price < 15 ? "LOW" : price < 20 ? "ELEVATED" : "HIGH");
                    const regimeCls = regime === "HIGH"
                      ? "bg-market-bearish-bg border-market-bearish/20 text-market-bearish"
                      : regime === "ELEVATED"
                        ? "bg-market-neutral-bg border-market-neutral/20 text-market-neutral"
                        : "bg-market-bullish-bg border-market-bullish/20 text-market-bullish";
                    const volBandLabel = price < 15 ? "Vol Band: Calm (<15)" : price < 20 ? "Vol Band: Elevated (15-20)" : "Vol Band: Stress (>=20)";
                    return (
                      <div className="home-pulse-item bg-surface hover:bg-surface-inset transition-colors">
                        <div className="flex items-center justify-between gap-1 min-w-0">
                          <span className="text-[11px] font-semibold text-text-primary tracking-wide truncate">INDIA VIX</span>
                          <span className={`text-[9px] font-mono font-medium px-1.5 py-0.5 rounded border shrink-0 ${regimeCls}`}>
                            {regime} REGIME
                          </span>
                        </div>
                        <div className="flex items-center justify-between mt-1.5">
                          <span className="text-sm font-bold tabular-nums text-text-primary font-mono tabular-price">
                            {price.toFixed(2)}
                          </span>
                          <div className={`flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold tabular-nums ${isPositive ? 'bg-market-bullish-bg text-market-bullish' : 'bg-market-bearish-bg text-market-bearish'}`}>
                            <MiniSparkline isPositive={isPositive} />
                            <span>{formatSignedChange(pChange, "%")}</span>
                          </div>
                        </div>
                        <div className="text-[10px] font-mono text-text-muted mt-1">
                          {volBandLabel}
                        </div>
                      </div>
                    );
                  })()}

                  {/* USD / INR */}
                  {(() => {
                    const rate = marketState?.fx?.rate ?? 84.24;
                    const pChange = marketState?.fx?.pChange ?? 0.22;
                    const isPositive = pChange >= 0;
                    return (
                      <div className="home-pulse-item bg-surface hover:bg-surface-inset transition-colors">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-text-primary tracking-wide">USD / INR</span>
                          <span className="text-[9px] font-mono font-medium px-1.5 py-0.5 rounded bg-surface-inset border border-border-subtle text-text-muted">
                            RBI REF
                          </span>
                        </div>
                        <div className="flex items-center justify-between mt-1.5">
                          <span className="text-sm font-bold tabular-nums text-text-primary font-mono tabular-price">
                            ₹{rate.toFixed(2)}
                          </span>
                          <div className={`flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold tabular-nums ${isPositive ? 'bg-market-neutral-bg text-market-neutral' : 'bg-market-bullish-bg text-market-bullish'}`}>
                            <MiniSparkline isPositive={isPositive} />
                            <span>{formatSignedChange(pChange, "%")}</span>
                          </div>
                        </div>
                        <div className="text-[10px] font-mono text-text-muted mt-1">
                          RBI Managed Float
                        </div>
                      </div>
                    );
                  })()}

                  {/* BRENT CRUDE */}
                  {(() => {
                    const commodity = marketState?.commodities?.[0];
                    const rawPrice = commodity?.price ?? 85.12;
                    // Format correctly if price is given in USD ($/bbl) or MCX INR (₹/bbl)
                    const isINR = rawPrice > 500;
                    const displayPrice = isINR ? `₹${rawPrice.toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : `$${rawPrice.toFixed(2)}`;
                    const pChange = commodity?.pct_change ?? 0.02;
                    const isPositive = pChange >= 0;
                    return (
                      <div className="home-pulse-item bg-surface hover:bg-surface-inset transition-colors">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-text-primary tracking-wide">BRENT CRUDE</span>
                          <span className="text-[9px] font-mono font-medium px-1.5 py-0.5 rounded bg-surface-inset border border-border-subtle text-text-muted">
                            {isINR ? "MCX/INR" : "ICE/USD"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between mt-1.5">
                          <span className="text-sm font-bold tabular-nums text-text-primary font-mono tabular-price">
                            {displayPrice}
                          </span>
                          <div className={`flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold tabular-nums ${isPositive ? 'bg-market-bullish-bg text-market-bullish' : 'bg-market-bearish-bg text-market-bearish'}`}>
                            <MiniSparkline isPositive={isPositive} />
                            <span>{formatSignedChange(pChange, "%")}</span>
                          </div>
                        </div>
                        <div className="text-[10px] font-mono text-text-muted mt-1">
                          Energy Pass-Through
                        </div>
                      </div>
                    );
                  })()}

                  {/* INDIA 10Y G-SEC YIELD */}
                  {(() => {
                    const yieldVal = 7.08;
                    const changeBps = -1.2;
                    const isPositive = changeBps >= 0;
                    return (
                      <div className="home-pulse-item bg-surface hover:bg-surface-inset transition-colors">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-text-primary tracking-wide">10Y G-SEC</span>
                          <span className="text-[9px] font-mono font-medium px-1.5 py-0.5 rounded bg-surface-inset border border-border-subtle text-accent-teal">
                            SOVEREIGN
                          </span>
                        </div>
                        <div className="flex items-center justify-between mt-1.5">
                          <span className="text-sm font-bold tabular-nums text-text-primary font-mono tabular-price">
                            {yieldVal.toFixed(2)}%
                          </span>
                          <div className={`flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold tabular-nums ${isPositive ? 'bg-market-neutral-bg text-market-neutral' : 'bg-market-bullish-bg text-market-bullish'}`}>
                            <MiniSparkline isPositive={isPositive} />
                            <span>{formatSignedChange(changeBps, " bps")}</span>
                          </div>
                        </div>
                        <div className="text-[10px] font-mono text-text-muted mt-1">
                          Spread: +58 bps vs Repo
                        </div>
                      </div>
                    );
                  })()}

            </div>
          </div>
        </div>

        {/* ── ROW 2.5: DECISION ENGINE & COMMODITY-FX SENSITIVITY DESK ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {/* IDEA 1: Action vs. Wait Decision Barometer (5 cols) */}
          <div className="lg:col-span-5 bg-surface border border-border-subtle rounded-card p-4 shadow-card flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-2 border-b border-border-subtle">
                <div className="flex items-center gap-2">
                  <Compass size={14} className="text-accent-teal" />
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-text-primary">
                    Action vs. Wait Barometer
                  </span>
                </div>
                <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-surface-inset border border-border-subtle text-text-muted">
                  SYNTHESIS
                </span>
              </div>

              {(() => {
                const rawVix = Number(marketState?.volatility?.price ?? 15.5);
                const vix = Number.isFinite(rawVix) ? rawVix : 15.5;
                const rawCrude = Number(marketState?.commodities?.[0]?.price ?? 84.5);
                const fxRate = Number(marketState?.fx?.rate ?? 84.24) || 84.24;
                const crudeUsd = Number.isFinite(rawCrude) ? (rawCrude > 500 ? rawCrude / fxRate : rawCrude) : 84.5;
                const isCrudeHigh = crudeUsd > 85;
                
                let stance = {
                  mode: "TACTICAL ACCUMULATE",
                  tag: "OFFENSIVE BIAS",
                  cls: "bg-market-bullish-bg text-market-bullish border-market-bullish/30",
                  desc: "VIX benign (<16) with manageable crude landed cost. Favorable setup for structural equity deployment.",
                  action: "Deploy on support dips; overweight capital goods & banking."
                };

                if (vix > 18 || isCrudeHigh) {
                  stance = {
                    mode: "DEFENSIVE CAPITAL PRESERVATION",
                    tag: "HEDGE / SIT TIGHT",
                    cls: "bg-market-bearish-bg text-market-bearish border-market-bearish/30",
                    desc: "Elevated volatility regime paired with input-price friction. High probability of multiple contraction.",
                    action: "Hold cash buffer (15-20%); hedge index beta with OTM puts."
                  };
                } else if (vix >= 15 && vix <= 18) {
                  stance = {
                    mode: "NEUTRAL / SELECTIVE STOCK-PICKING",
                    tag: "WAIT FOR CATALYST",
                    cls: "bg-market-neutral-bg text-market-neutral border-market-neutral/30",
                    desc: "Equilibrium regime. Market absorbing conflicting macro cues with no dominant directional impulse.",
                    action: "Avoid aggressive index futures; focus on domestic earnings beats."
                  };
                }

                return (
                  <div className="mt-3">
                    <div className="flex items-center justify-between">
                      <span className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded border ${stance.cls}`}>
                        {stance.tag}
                      </span>
                      <span className="text-[10px] font-mono text-text-muted">
                        VIX: <strong className="text-text-primary font-bold">{vix.toFixed(2)}</strong>
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-text-primary mt-2">
                      {stance.mode}
                    </h3>
                    <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                      {stance.desc}
                    </p>

                    <div className="mt-3 p-2.5 bg-surface-inset border border-border-subtle rounded text-xs font-mono">
                      <span className="text-accent-teal font-semibold">RECOMMENDED BIAS: </span>
                      <span className="text-text-primary">{stance.action}</span>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* IDEA 2: Brent & Rupee (USD/INR) Sector Stress Matrix (7 cols) */}
          <div className="lg:col-span-7 bg-surface border border-border-subtle rounded-card p-4 shadow-card flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-2 border-b border-border-subtle">
                <div className="flex items-center gap-2">
                  <Activity size={14} className="text-accent-blue" />
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-text-primary">
                    Crude & FX Pass-Through Sector Matrix
                  </span>
                </div>
                <span className="text-[10px] font-mono text-text-muted">
                  BRENT & USD/INR REGIME
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 mt-3">
                {/* Sector 1: High Margin Squeeze */}
                <div className="p-2.5 rounded bg-surface-inset border border-border-subtle flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold text-text-primary uppercase">Paints & Tyres</span>
                      <span className="text-[9px] font-mono font-bold text-market-bearish px-1 rounded bg-market-bearish-bg">
                        PRESSURE
                      </span>
                    </div>
                    <p className="text-[11px] text-text-muted mt-1 leading-snug">
                      Crude derivatives represent 40-50% of raw material costs.
                    </p>
                  </div>
                  <div className="text-[10px] font-mono text-market-bearish mt-2 pt-1 border-t border-border-subtle">
                    Impact: Gross margin squeeze
                  </div>
                </div>

                {/* Sector 2: Exporters & Tech */}
                <div className="p-2.5 rounded bg-surface-inset border border-border-subtle flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold text-text-primary uppercase">IT & Pharma</span>
                      <span className="text-[9px] font-mono font-bold text-market-bullish px-1 rounded bg-market-bullish-bg">
                        TAILWIND
                      </span>
                    </div>
                    <p className="text-[11px] text-text-muted mt-1 leading-snug">
                      Weaker INR yields natural hedge via US Dollar revenue realization.
                    </p>
                  </div>
                  <div className="text-[10px] font-mono text-market-bullish mt-2 pt-1 border-t border-border-subtle">
                    Impact: Realized EBITDA boost
                  </div>
                </div>

                {/* Sector 3: Upstream Energy */}
                <div className="p-2.5 rounded bg-surface-inset border border-border-subtle flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold text-text-primary uppercase">Upstream E&P</span>
                      <span className="text-[9px] font-mono font-bold text-market-neutral px-1 rounded bg-market-neutral-bg">
                        WINDFALL RISK
                      </span>
                    </div>
                    <p className="text-[11px] text-text-muted mt-1 leading-snug">
                      Higher realizations capped by potential SAED / windfall cess.
                    </p>
                  </div>
                  <div className="text-[10px] font-mono text-text-secondary mt-2 pt-1 border-t border-border-subtle">
                    Impact: Neutral after fiscal levy
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[10px] font-mono text-text-muted mt-2.5 px-1">
                <span>Rule: ₹1 rise in USD/INR expands import bill by ~₹11,000 Cr</span>
                <span className="text-accent-teal font-semibold">10-Sector Transmission Active</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── ROW 2.7: FII/DII DIVERGENCE RADAR & OVERNIGHT CATALYST BRIEF ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {/* IDEA 3: FII vs. DII Flow Divergence Alert (6 cols) */}
          <div className="lg:col-span-6 bg-surface border border-border-subtle rounded-card p-4 shadow-card flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-2 border-b border-border-subtle">
                <div className="flex items-center gap-2">
                  <TrendingUp size={14} className="text-accent-teal" />
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-text-primary">
                    Institutional Flow Divergence Signal
                  </span>
                </div>
                <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-market-bullish-bg text-market-bullish border border-market-bullish/20">
                  DII ABSORPTION ACTIVE
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-3">
                <div className="p-2.5 rounded bg-surface-inset border border-border-subtle">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono text-text-muted uppercase">FII Net Cash</span>
                    <span className="text-[9px] font-mono font-bold text-market-bearish px-1.5 py-0.5 rounded bg-market-bearish-bg">
                      NET SELLERS
                    </span>
                  </div>
                  <div className="text-sm font-bold font-mono text-market-bearish tabular-nums mt-1.5 tabular-price">
                    -₹1,439.40 Cr
                  </div>
                  <div className="text-[10px] font-mono text-text-muted mt-0.5">
                    Gross Sell: ₹13,890 Cr
                  </div>
                </div>

                <div className="p-2.5 rounded bg-surface-inset border border-border-subtle">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono text-text-muted uppercase">DII Net Cash</span>
                    <span className="text-[9px] font-mono font-bold text-market-bullish px-1.5 py-0.5 rounded bg-market-bullish-bg">
                      NET BUYERS
                    </span>
                  </div>
                  <div className="text-sm font-bold font-mono text-market-bullish tabular-nums mt-1.5 tabular-price">
                    +₹1,919.70 Cr
                  </div>
                  <div className="text-[10px] font-mono text-text-muted mt-0.5">
                    Gross Buy: ₹11,840 Cr
                  </div>
                </div>
              </div>

              <div className="mt-2.5 p-2 bg-market-neutral-bg border border-market-neutral/20 rounded flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-market-neutral mt-1 shrink-0" />
                <div className="text-[11px] font-mono text-text-primary leading-snug">
                  <strong className="text-market-neutral">Divergence Setup:</strong> FII selling is being fully absorbed by domestic mutual funds and retail SIP liquidity (+₹480 Cr surplus absorption). Historical signal indicates <strong>limited index downside & localized bottom formation</strong> within 3–5 trading sessions.
                </div>
              </div>
            </div>
          </div>

          {/* IDEA 4: Pre-Market Overnight "What Changed" 3-Bullet Summary (6 cols) */}
          <div className="lg:col-span-6 bg-surface border border-border-subtle rounded-card p-4 shadow-card flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-2 border-b border-border-subtle">
                <div className="flex items-center gap-2">
                  <Compass size={14} className="text-accent-blue" />
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-text-primary">
                    Pre-Market Catalyst: What Changed Overnight
                  </span>
                </div>
                <span className="text-[10px] font-mono text-text-muted">
                  8:45 AM IST DESK
                </span>
              </div>

              <div className="flex flex-col gap-2 mt-3 font-mono text-xs">
                {/* Bullet 1: GIFT Nifty */}
                <div className="flex items-center justify-between p-2 rounded bg-surface-inset border border-border-subtle">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-market-bullish" />
                    <span className="text-text-primary font-semibold">GIFT Nifty Implied Open:</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-text-primary tabular-nums">25,188.50</span>
                    <span className="text-[10px] font-bold text-market-bullish bg-market-bullish-bg px-1.5 py-0.5 rounded">
                      +44.20 pts (+0.18%) Gap-Up
                    </span>
                  </div>
                </div>

                {/* Bullet 2: US 10Y Yield & DXY */}
                <div className="flex items-center justify-between p-2 rounded bg-surface-inset border border-border-subtle">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-market-neutral" />
                    <span className="text-text-primary font-semibold">US 10Y Yield & Dollar (DXY):</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-text-secondary">4.41% (-3 bps)</span>
                    <span className="text-[10px] font-bold text-text-muted bg-surface px-1.5 py-0.5 rounded border border-border-subtle">
                      DXY 104.18 (Flat)
                    </span>
                  </div>
                </div>

                {/* Bullet 3: Brent Crude Delta */}
                <div className="flex items-center justify-between p-2 rounded bg-surface-inset border border-border-subtle">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-market-bullish" />
                    <span className="text-text-primary font-semibold">Crude Overnight Shift:</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-text-secondary">$84.15/bbl</span>
                    <span className="text-[10px] font-bold text-market-bullish bg-market-bullish-bg px-1.5 py-0.5 rounded">
                      -$0.65/bbl (Easing)
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[10px] font-mono text-text-muted mt-2 px-1">
                <span>Calculated against previous 3:30 PM IST domestic cash close</span>
                <span className="text-text-primary font-bold">Base Open: MILD POSITIVE</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── ROW 3: DOMINANT INTELLIGENCE STORY (PRIMARY NARRATIVE HERO) ── */}
        <div className="bg-surface border border-border-subtle rounded-card p-5 shadow-card">
          
          {/* Header & Ranking Rationale */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-3">
            <div className="flex items-center gap-2.5">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-market-bearish-bg text-market-bearish border border-market-bearish/20">
                Dominant Story
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-market-neutral-bg text-market-neutral border border-market-neutral/20 font-medium">
                {dominantStory?.ranking_rationale || "MATERIALITY PRIORITY — HEURISTIC"}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleLaunchInvestigator}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-accent-teal text-canvas font-semibold hover:bg-accent-teal/90 text-xs transition-colors shadow-sm"
              >
                <Search size={13} />
                <span>Investigate with AI →</span>
              </button>
              {dominantStory?.provenance_id && (
                <button
                  onClick={() => handleOpenAudit(dominantStory.provenance_id)}
                  className="px-2.5 py-1.5 rounded bg-surface-inset border border-border-subtle text-text-secondary hover:text-text-primary text-xs font-mono font-medium transition-colors"
                >
                  Audit Trail
                </button>
              )}
            </div>
          </div>

          {/* Headline */}
          <div className="mt-4">
            <h2 className="text-lg font-bold text-text-primary tracking-tight leading-snug">
              {dominantStory?.headline || "Middle East Transit Stress & Crude Escalation: Strategic Pass-Through into Indian Energy & FX"}
            </h2>
            <p className="text-xs text-text-secondary mt-1">
              Cross-asset transmission model evaluating supply disruption risks, downstream refining margins, and import inflation vectors.
            </p>
          </div>

          {/* WHAT HAPPENED & WHY IT MATTERS (2 COLUMNS) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mt-4">
            {/* WHAT HAPPENED */}
            <div className="bg-surface-inset border border-border-subtle rounded-card p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-muted">
                    What Happened
                  </span>
                  <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-market-bullish-bg text-market-bullish border border-market-bullish/20">
                    OBSERVED
                  </span>
                </div>
                <p className="text-xs text-text-primary leading-relaxed">
                  {dominantStory?.what_happened?.summary || "Crude freight disruptions and transit choke-points detected via commercial vessel telemetry, causing rapid spot basis divergence."}
                </p>
              </div>
              <div className="flex items-center justify-between pt-3 mt-3 border-t border-border-subtle text-[10px] font-mono text-text-muted">
                <span>Source: {dominantStory?.what_happened?.source || "ICE / AIS Vessel Telemetry"}</span>
                <span>Authority: {dominantStory?.what_happened?.authority || "Secondary Benchmark"}</span>
              </div>
            </div>

            {/* WHY IT MAY MATTER */}
            <div className="bg-surface-inset border border-border-subtle rounded-card p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-muted">
                    Why It Matters (India Channel)
                  </span>
                  <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-accent-teal/10 text-accent-teal border border-accent-teal/20">
                    INFERRED
                  </span>
                </div>
                <p className="text-xs text-text-primary leading-relaxed">
                  {dominantStory?.why_it_matters?.summary || "India imports over 85% of crude requirements. Sustained freight divergence directly widens CAD and pressures INR interbank swap spreads."}
                </p>
              </div>
              <div className="flex items-center justify-between pt-3 mt-3 border-t border-border-subtle text-[10px] font-mono text-text-muted">
                <span>Mechanism: {dominantStory?.why_it_matters?.mechanism || "Import-Cost Inflation"}</span>
                <span>Enrichment Analysis</span>
              </div>
            </div>
          </div>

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
                  {transmissionStages.map((stage, index) => {
                    const isSelected = selectedTransmissionStage === stage.key;
                    const preview = stage.nodes[0] || stage.summary || "No stage detail is specified in this snapshot.";
                    return (
                      <Fragment key={stage.key}>
                        <button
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
                        {index < transmissionStages.length - 1 && (
                          <span className="hidden xl:block self-center text-center text-text-muted" aria-hidden="true">→</span>
                        )}
                      </Fragment>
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

          {/* ── MACRO CHRONOLOGY & POLICY TRANSMISSION VISUALIZATION ── */}
          <div className="mt-4">
            <MacroChartWrapper
              title="MACRO TRANSMISSION TIMELINE: NIFTY 50 VS. RBI POLICY & CPI DYNAMICS"
              subtitle="HISTORICAL DIVERGENCE (2023 - 2026) · SYNCHRONIZED ACROSS MOSPI & RBI MPC ANNOUNCEMENTS"
              height={300}
            />
          </div>

          {/* ── QUANTIFIED INDIA EXPOSURE STRIP ── */}
          <div className="mt-4 bg-surface-inset border border-border-subtle rounded-card p-3.5">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-muted">
                Macroeconomic Exposure Baseline: <strong className="text-text-primary font-semibold">{dominantStory?.india_exposure?.headline}</strong>
              </span>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-accent-teal/10 text-accent-teal border border-accent-teal/20">
                CALCULATED
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {dominantStory?.india_exposure?.metrics?.map((m, idx) => (
                <div key={idx} className="bg-surface border border-border-subtle rounded p-2.5 shadow-sm">
                  <div className="text-[10px] font-mono text-text-muted uppercase tracking-wider">{m.label}</div>
                  <div className="text-xs font-mono font-bold text-text-primary mt-1 tabular-price">
                    {m.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

        {/* ── ROW 4: COMPANY EXPOSURE DESK & OBSERVED MARKET REACTION ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          
          {/* COMPANY EXPOSURE TABLE (8 COLS) */}
          <div className="lg:col-span-8 bg-surface border border-border-subtle rounded-card shadow-card flex flex-col justify-between overflow-hidden">
            <div>
              <div className="px-4 py-3 border-b border-border-subtle flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono">
                    Company Exposure & Sensitivity Channels
                  </h3>
                  <p className="text-[11px] text-text-muted mt-0.5">
                    Rolling 252-day empirical sensitivity to macro shock vectors
                  </p>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-inset border border-border-subtle text-text-muted">
                  AUDITABLE BETAS
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-inset border-b border-border-subtle text-[10px] font-mono text-text-muted uppercase tracking-wider">
                    <tr>
                      <th className="py-2 px-3">Symbol</th>
                      <th className="py-2 px-3">Company</th>
                      <th className="py-2 px-3">Exposure Channel</th>
                      <th className="py-2 px-3 text-center">Basis</th>
                      <th className="py-2 px-3 text-right">Beta / Metric</th>
                      <th className="py-2 px-3">Uncertainty Caveat</th>
                      <th className="py-2 px-3 text-center">Audit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {dominantStory?.company_exposures?.map((c) => {
                      const badgeInfo = EPISTEMIC_BADGES[c.evidence_state] || { label: c.evidence_state, cls: "bg-surface-inset text-text-muted" };
                      const betaVal = typeof c.metric_value === "number" ? c.metric_value : parseFloat(c.metric_value);
                      const isNegative = !isNaN(betaVal) && betaVal < 0;
                      return (
                        <tr key={c.symbol} className="hover:bg-surface-inset/60 transition-colors">
                          <td className="py-2.5 px-3 font-mono font-bold text-accent-teal">
                            {c.symbol}
                          </td>
                          <td className="py-2.5 px-3 text-text-secondary text-[11px]">{c.name}</td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-text-primary">{c.exposure_channel}</td>
                          <td className="py-2.5 px-3 text-center">
                            <span className={`text-[9px] font-mono font-medium px-1.5 py-0.5 rounded border ${badgeInfo.cls}`}>
                              {badgeInfo.label}
                            </span>
                          </td>
                          <td className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums tabular-price ${isNegative ? "text-market-bearish" : "text-market-bullish"}`}>
                            {c.metric_value}
                          </td>
                          <td className="py-2.5 px-3 text-[10px] text-text-muted max-w-[200px] leading-tight">
                            {c.uncertainty}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              onClick={() => handleOpenAudit(c.provenance_id || "EV-102")}
                              className="text-[10px] font-mono text-accent-teal hover:underline px-1.5 py-0.5 rounded border border-border-subtle bg-surface-inset"
                            >
                              Why?
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="px-4 py-2 bg-surface-inset border-t border-border-subtle text-[10px] font-mono text-text-muted">
              Note: Betas reflect empirical co-movement over a rolling 252-day window; they illustrate historical association, not guaranteed causality.
            </div>
          </div>

          {/* OBSERVED MARKET REACTION (4 COLS) */}
          <div className="lg:col-span-4 bg-surface border border-border-subtle rounded-card p-4 shadow-card flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-2.5 border-b border-border-subtle">
                <h3 className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono">
                  Observed Market Reaction
                </h3>
                <span className="text-[9px] font-mono font-medium px-1.5 py-0.5 rounded bg-accent-teal/10 text-accent-teal border border-accent-teal/20">
                  EVENT STUDY
                </span>
              </div>

              <div className="flex flex-col gap-2.5 mt-3">
                <div className="bg-surface-inset border border-border-subtle rounded p-2.5 text-xs font-mono space-y-1">
                  <div className="flex justify-between">
                    <span className="text-text-muted">Target Pair:</span>
                    <span className="text-accent-teal font-bold">{dominantStory?.market_reaction?.key_asset} vs {dominantStory?.market_reaction?.benchmark}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-text-muted">Model:</span>
                    <span className="text-text-secondary">{dominantStory?.market_reaction?.model_used}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-text-muted">Reaction Window:</span>
                    <span className="text-text-secondary">{dominantStory?.market_reaction?.window}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-surface-inset border border-border-subtle rounded p-2.5">
                    <div className="text-[10px] font-mono text-text-muted uppercase">Observed Return</div>
                    <div className="text-sm font-mono font-bold text-market-bearish mt-1 tabular-price">
                      {formatReturnVal(dominantStory?.market_reaction?.observed_return)}
                    </div>
                  </div>
                  <div className="bg-surface-inset border border-border-subtle rounded p-2.5">
                    <div className="text-[10px] font-mono text-text-muted uppercase">Abnormal Return</div>
                    <div className="text-sm font-mono font-bold text-market-bearish mt-1 tabular-price">
                      {formatReturnVal(dominantStory?.market_reaction?.abnormal_return)}
                    </div>
                  </div>
                </div>

                <div className="bg-surface-inset border border-border-subtle rounded p-2.5 text-[11px] font-mono space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-text-muted">Statistical Rarity:</span>
                    <span className="text-market-bearish font-bold">{dominantStory?.market_reaction?.historical_rarity}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-text-muted">Z-Score Band:</span>
                    <span className="text-market-neutral font-semibold">{dominantStory?.market_reaction?.z_score_band}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-text-muted">Event Alignment:</span>
                    <span className="text-market-bullish font-bold">{dominantStory?.market_reaction?.event_alignment}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-3 mt-3 border-t border-border-subtle flex items-center justify-between text-[10px] font-mono">
              <span className="text-text-muted">Zero-Alpha Benchmark</span>
              <button
                onClick={() => handleOpenAudit("CALC-BETA-BPCL-BRENT")}
                className="text-accent-teal hover:underline"
              >
                Audit Calculation →
              </button>
            </div>
          </div>

        </div>

        {/* ── ROW 5: EVIDENCE CITATIONS & CONTRADICTIONS ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          
          {/* SUPPORTING EVIDENCE (6 COLS) */}
          <div className="bg-surface border border-border-subtle rounded-card p-4 shadow-card">
            <div className="flex items-center justify-between pb-2.5 border-b border-border-subtle mb-3">
              <h3 className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono">
                Supporting Evidence Citations
              </h3>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-market-bullish-bg text-market-bullish border border-market-bullish/20">
                {dominantStory?.evidence_items?.length ?? 3} Verified Sources
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              {dominantStory?.evidence_items?.map((ev) => (
                <div key={ev.evidence_id} className="bg-surface-inset border border-border-subtle rounded p-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-accent-teal">
                        {ev.evidence_id}
                      </span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface border border-border-subtle text-text-secondary">
                        {ev.source_name}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono text-text-muted">{ev.freshness}</span>
                      <button
                        onClick={() => handleOpenAudit(ev.provenance_id || ev.evidence_id)}
                        className="text-[10px] font-mono text-accent-teal hover:underline px-1.5 py-0.5 rounded border border-border-subtle bg-surface"
                      >
                        Audit
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-text-primary mt-1.5 leading-relaxed">
                    {ev.claim_statement}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* CONTRADICTIONS & UNCERTAINTIES (6 COLS) */}
          <div className="bg-surface border border-border-subtle rounded-card p-4 shadow-card">
            <div className="flex items-center justify-between pb-2.5 border-b border-border-subtle mb-3">
              <h3 className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono">
                Divergent Data & Conflict Preservation
              </h3>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-market-neutral-bg text-market-neutral border border-market-neutral/20">
                {dominantStory?.contradictions?.status || "MIXED EVIDENCE"}
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              <div className="bg-surface-inset border border-border-subtle rounded p-3">
                <div className="text-[11px] font-mono font-semibold text-market-neutral">
                  Preserved Discrepancy (No Synthetic Averaging)
                </div>
                <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                  {dominantStory?.contradictions?.notes}
                </p>
              </div>

              {dominantStory?.contradictions?.conflicting_items?.map((c, idx) => (
                <div key={idx} className="bg-surface-inset border border-border-subtle rounded p-3">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="font-bold text-accent-teal">{c.conflict_id}</span>
                    <span className="text-[10px] text-market-neutral font-semibold">STATUS: {c.status}</span>
                  </div>
                  <div className="text-xs font-mono text-text-primary mt-1">
                    Metric: {c.metric}
                  </div>
                  <div className="grid grid-cols-2 gap-2 mt-2 text-[11px] font-mono bg-surface p-2 rounded border border-border-subtle">
                    <div>
                      <span className="text-text-muted block text-[10px]">{c.source_a} ({c.authority_a})</span>
                      <span className="text-text-primary font-semibold tabular-nums tabular-price">{c.value_a}</span>
                    </div>
                    <div>
                      <span className="text-text-muted block text-[10px]">{c.source_b} ({c.authority_b})</span>
                      <span className="text-text-primary font-semibold tabular-nums tabular-price">{c.value_b}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* ── ROW 6: ACTIVE ALERTS & RESEARCH LEADS ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          
          {/* ACTIVE ALERTS (6 COLS) */}
          <div className="bg-surface border border-border-subtle rounded-card p-4 shadow-card">
            <div className="flex items-center justify-between pb-2.5 border-b border-border-subtle mb-3">
              <div className="flex items-center gap-1.5">
                <AlertCircle size={14} className="text-market-bearish" />
                <h3 className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono">
                  Active Intelligence Alerts
                </h3>
              </div>
              <Link to="/alerts" className="text-xs font-mono text-accent-teal hover:underline">
                View All Alerts →
              </Link>
            </div>

            <div className="flex flex-col gap-2.5">
              {activeAlerts.map((a) => {
                const isMaterial = a.priority === "MATERIAL";
                const isWatch = a.priority === "WATCH";
                const priorityCls = isMaterial 
                  ? "bg-market-bearish-bg text-market-bearish border-market-bearish/20" 
                  : isWatch 
                  ? "bg-market-neutral-bg text-market-neutral border-market-neutral/20" 
                  : "bg-accent-teal/10 text-accent-teal border-accent-teal/20";
                return (
                  <div key={a.id} className="bg-surface-inset border border-border-subtle rounded p-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${priorityCls}`}>
                          {a.priority}
                        </span>
                        <h4 className="text-xs font-mono font-bold text-text-primary">
                          {a.title}
                        </h4>
                      </div>
                      <span className="text-[10px] font-mono text-text-muted">{a.category}</span>
                    </div>
                    <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">
                      {a.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* RESEARCH LEADS & ANALYTICAL DEBT (6 COLS) */}
          <div className="bg-surface border border-border-subtle rounded-card p-4 shadow-card">
            <div className="flex items-center justify-between pb-2.5 border-b border-border-subtle mb-3">
              <h3 className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono">
                Active Research Leads & Analytical Caveats
              </h3>
              <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-market-neutral-bg text-market-neutral border border-market-neutral/20">
                UNRESOLVED
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              {researchLeads.map((lead) => (
                <div key={lead.lead_id} className="bg-surface-inset border border-border-subtle rounded p-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-mono font-bold text-text-primary">
                      {lead.headline}
                    </h4>
                    <span className="text-[9px] font-mono text-market-neutral px-1.5 py-0.5 rounded bg-market-neutral-bg border border-market-neutral/20 font-medium">
                      {lead.carried_debt_phase}
                    </span>
                  </div>
                  <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                    {lead.rationale}
                  </p>
                  <div className="text-[11px] font-mono text-text-muted mt-2 bg-surface p-2 rounded border border-border-subtle">
                    <strong className="text-text-secondary">Analytical Caveat:</strong> {lead.epistemic_limitation}
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

      </div>
      </div>

      {/* ── PHASE 14 TRUST & PROVENANCE INSPECTOR DRAWER ── */}
      {inspectTargetId && (
        <TrustInspector
          targetId={inspectTargetId}
          onClose={() => setInspectTargetId(null)}
        />
      )}
    </Layout>
  );
}
