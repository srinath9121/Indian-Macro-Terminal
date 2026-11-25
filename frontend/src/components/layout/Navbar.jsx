import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTerminalStore } from "../../store/useTerminalStore";
import TickValue from "../ui/TickValue";

const fmtIdx = (v) => Number(v).toLocaleString("en-IN", { maximumFractionDigits: 1 });
const fmt2 = (v) => Number(v).toFixed(2);

const PAGE_NAMES = {
  "/": "Overview & Macro Surveillance",
  "/markets": "Top Traded Equities & Derivatives",
  "/events": "Geopolitical & Economic Catalysts",
  "/pulse": "Market Pulse & Risk Score",
  "/transmission": "Global → India Transmission Pipeline",
  "/exposure": "Sovereign & Sectoral Sensitivity Desk",
  "/macro": "Macro Indicators & Monetary Policy",
  "/geo-map": "Geopolitical Risk & Maritime Corridors",
  "/anomalies": "Cross-Asset Anomaly Surveillance",
  "/adani-intel": "Forensic Intelligence Desk",
  "/investigate": "AI Investigator & Case Files",
  "/evidence": "Evidence Vault & Lineage Inspector",
  "/alerts": "Intelligence Alerts & Rule Engine",
  "/backtest": "Historical Regime Backtester",
  "/commodities": "Commodities & Landed Price Transmission",
  "/risk-radar": "Multi-Factor Stress Index (IMSI)",
};

function LiveClock() {
  const [time, setTime] = useState("");
  useEffect(() => {
    const tick = () => {
      setTime(
        new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
          timeZone: "Asia/Kolkata",
        }) + " IST"
      );
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return <span className="text-text-secondary text-xs font-mono tracking-wider">{time}</span>;
}

export default function Navbar({ onToggleMobileNav = null }) {
  const location  = useLocation();
  const pageTitle  = PAGE_NAMES[location.pathname] || "Institutional Terminal";
  const lastUpdated = useTerminalStore((s) => s.lastUpdated);
  const wsConnected = useTerminalStore((s) => s.wsConnected);
  const isBackendWaking = useTerminalStore((s) => s.isBackendWaking);
  const marketData  = useTerminalStore((s) => s.marketData);
  const globalSignal = useTerminalStore((s) => s.globalSignal);

  const rawIndices = marketData?.indices && !Array.isArray(marketData.indices) ? marketData.indices : {};
  const nifty = rawIndices.nifty || marketData?.nifty || marketData?.NIFTY;
  const sensex = rawIndices.sensex || marketData?.sensex || marketData?.SENSEX;
  const bankNifty = rawIndices.bank_nifty || marketData?.bank_nifty || marketData?.BANKNIFTY;
  const vix = rawIndices.vix || marketData?.vix || marketData?.INDIAVIX;
  const usdInr = rawIndices.usd_inr || marketData?.usd_inr || marketData?.["USD/INR"];

  const sessionStatus = globalSignal?.status;
  const isMarketOpen = sessionStatus?.is_open === true;
  const sessionLabel = sessionStatus?.status
    ? (isMarketOpen ? "NSE LIVE" : sessionStatus.status)
    : (isBackendWaking ? "WAKING" : "NSE CLOSED");

  return (
    <header className="sticky top-0 z-50 flex flex-col">
      {isBackendWaking && !wsConnected && (
        <div className="bg-market-neutral-bg border-b border-market-neutral/20 text-market-neutral text-[11px] font-mono px-3 py-1 flex items-center justify-between transition-all">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-market-neutral animate-pulse" />
            <span className="font-semibold tracking-wide">Waking Live Compute Engine — Showing Latest EOD Snapshot</span>
          </div>
          <span className="text-[10px] text-text-muted hidden sm:inline">Render free-tier cold start (~30-50s) · Static datasets active</span>
        </div>
      )}
      <nav
        className="bg-surface border-b border-border-subtle flex items-center justify-between px-3 h-9 text-xs transition-colors duration-150"
      >
      {/* ── LEFT: BRAND LOGO, BREADCRUMB & SESSION STATUS ── */}
      <div className="flex items-center gap-2.5 min-w-0 shrink-0">
        {/* Mobile menu trigger */}
        <button
          onClick={onToggleMobileNav}
          className="mobile-nav-btn md:hidden bg-surface-inset border border-border-subtle text-accent-teal font-mono text-[10px] px-2 py-0.5 rounded cursor-pointer flex items-center gap-1"
          aria-label="Open Navigation Menu"
        >
          <span>☰</span>
          <span className="font-bold">NAV</span>
        </button>

        {/* Main Logo */}
        <Link
          to="/"
          className="flex items-center gap-1.5 no-underline hover:opacity-85 transition-opacity"
          title="India Macro Terminal Home"
        >
          <img
            src="/logo.png"
            alt="India Intel"
            className="w-5 h-5 object-contain"
          />
          <span className="font-mono text-[11px] font-bold tracking-wider text-text-primary hidden sm:inline">
            INDIA INTEL
          </span>
        </Link>

        <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded border shrink-0 ${
          isMarketOpen
            ? "bg-market-bullish-bg border-market-bullish/20"
            : "bg-surface-inset border-border-subtle"
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full ${isMarketOpen ? "bg-market-bullish" : "bg-text-muted"}`} />
          <span className={`text-[10px] font-mono font-bold tracking-wider ${
            isMarketOpen ? "text-market-bullish" : "text-text-muted"
          }`}>{sessionLabel}</span>
        </div>
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-text-muted text-[10px] uppercase font-mono font-medium hidden sm:inline">VIEW:</span>
          <span className="text-text-primary text-xs font-semibold tracking-tight min-w-0 truncate">
            {pageTitle}
          </span>
        </div>
      </div>

      {/* ── CENTER: COMPACT STREAMING TICKER STRIP ── */}
      <div
        className="navbar-ticker-strip flex items-center gap-3.5 overflow-x-auto px-2"
        style={{
          scrollbarWidth: "none",
          maskImage: "linear-gradient(to right, transparent, black 8px, black calc(100% - 8px), transparent)",
          WebkitMaskImage: "linear-gradient(to right, transparent, black 8px, black calc(100% - 8px), transparent)",
        }}
      >
        {nifty && (
          <div className="flex items-center gap-1 font-mono text-xs tabular-nums tabular-price">
            <span className="text-text-muted text-[10px] font-medium">NIFTY</span>
            <span className="text-text-primary font-bold"><TickValue value={nifty.price} format={fmtIdx} /></span>
            <span className={`text-[11px] font-semibold ${Number(nifty.pct_change) >= 0 ? "text-market-bullish" : "text-market-bearish"}`}>
              {Number(nifty.pct_change) >= 0 ? "+" : ""}{Number(nifty.pct_change).toFixed(2)}%
            </span>
          </div>
        )}

        {sensex && (
          <div className="flex items-center gap-1 font-mono text-xs tabular-nums tabular-price">
            <span className="text-text-muted text-[10px] font-medium">SENSEX</span>
            <span className="text-text-primary font-bold"><TickValue value={sensex.price} format={fmtIdx} /></span>
            <span className={`text-[11px] font-semibold ${Number(sensex.pct_change) >= 0 ? "text-market-bullish" : "text-market-bearish"}`}>
              {Number(sensex.pct_change) >= 0 ? "+" : ""}{Number(sensex.pct_change).toFixed(2)}%
            </span>
          </div>
        )}

        {bankNifty && (
          <div className="flex items-center gap-1 font-mono text-xs tabular-nums tabular-price">
            <span className="text-text-muted text-[10px] font-medium">BANK</span>
            <span className="text-text-primary font-bold"><TickValue value={bankNifty.price} format={fmtIdx} /></span>
            <span className={`text-[11px] font-semibold ${Number(bankNifty.pct_change) >= 0 ? "text-market-bullish" : "text-market-bearish"}`}>
              {Number(bankNifty.pct_change) >= 0 ? "+" : ""}{Number(bankNifty.pct_change).toFixed(2)}%
            </span>
          </div>
        )}

        {usdInr && (
          <div className="flex items-center gap-1 font-mono text-xs tabular-nums tabular-price">
            <span className="text-text-muted text-[10px] font-medium">USD/INR</span>
            <span className="text-text-primary font-bold"><TickValue value={usdInr.price} format={fmt2} /></span>
            <span className={`text-[11px] font-semibold ${Number(usdInr.pct_change) >= 0 ? "text-market-neutral" : "text-market-bullish"}`}>
              {Number(usdInr.pct_change) >= 0 ? "+" : ""}{Number(usdInr.pct_change).toFixed(2)}%
            </span>
          </div>
        )}

        {vix && (
          <div className="flex items-center gap-1 font-mono text-xs tabular-nums tabular-price">
            <span className="text-text-muted text-[10px] font-medium">VIX</span>
            <span className="text-text-primary font-bold"><TickValue value={vix.price} format={fmt2} /></span>
            <span className={`text-[11px] font-semibold ${Number(vix.pct_change) >= 0 ? "text-market-bearish" : "text-market-bullish"}`}>
              {Number(vix.pct_change) >= 0 ? "+" : ""}{Number(vix.pct_change).toFixed(2)}%
            </span>
          </div>
        )}
      </div>

      {/* ── RIGHT: TELEMETRY & SYSTEM SYNC ── */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-surface-inset border border-border-subtle">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              wsConnected ? "bg-market-bullish" : "bg-market-neutral"
            }`}
          />
          <span className={`text-[10px] font-mono font-bold ${
            wsConnected ? "text-market-bullish" : "text-market-neutral"
          }`}>
            {wsConnected ? "WS:5s" : "POLL"}
          </span>
        </div>

        <LiveClock />

        {lastUpdated && (
          <span className="text-text-muted text-[10px] font-mono hidden md:inline">
            SYNC {new Date(lastUpdated).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "Asia/Kolkata" })}
          </span>
        )}
      </div>
    </nav>
  </header>
  );
}
