import { useState, useEffect, useMemo } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { useTerminalStore } from "../../store/useTerminalStore";
import { useTheme } from "../../hooks/useTheme";
import TickValue from "../ui/TickValue";
import {
  Home, TrendingUp, BarChart3, Globe, Flame, Shuffle,
  Activity, Search, Crosshair, Radio, FileText, Bell,
  FlaskConical, Gauge, ShieldAlert,
} from "lucide-react";

const fmtIdx = (v) => Number(v).toLocaleString("en-IN", { maximumFractionDigits: 1 });
const fmt2 = (v) => Number(v).toFixed(2);

/* ─────────────────────────────────────────────────────────
   TOP-LEVEL CATEGORIES (Row 1) + SUB-TABS (Row 2)
   Maps all 16 sidebar items into a Groww-style 2-tier nav.
   ───────────────────────────────────────────────────────── */
const NAV_CATEGORIES = [
  {
    id: "home",
    label: "Home",
    icon: Home,
    defaultPath: "/",
    tabs: [
      { path: "/", label: "Overview", code: "HOM" },
    ],
  },
  {
    id: "markets",
    label: "Markets",
    icon: TrendingUp,
    defaultPath: "/markets",
    tabs: [
      { path: "/markets", label: "Equities & F&O", code: "MKT" },
      { path: "/pulse", label: "Market Pulse", code: "PLS" },
      { path: "/adani-intel", label: "Adani Intel", code: "ADN" },
      { path: "/backtest", label: "Backtester", code: "BKT" },
    ],
  },
  {
    id: "macro",
    label: "Macro",
    icon: BarChart3,
    defaultPath: "/macro",
    tabs: [
      { path: "/macro", label: "Macro & RBI", code: "MAC" },
      { path: "/transmission", label: "Transmission", code: "TRX" },
      { path: "/exposure", label: "Exposure Desk", code: "EXP" },
    ],
  },
  {
    id: "risk",
    label: "Risk",
    icon: Globe,
    defaultPath: "/geo-map",
    tabs: [
      { path: "/geo-map", label: "Global Risk", code: "GEO" },
      { path: "/anomalies", label: "Anomalies", code: "ANM" },
      { path: "/risk-radar", label: "Risk Radar", code: "RSK" },
      { path: "/alerts", label: "Live Alerts", code: "ALT" },
    ],
  },
  {
    id: "commodities",
    label: "Commodities",
    icon: Flame,
    defaultPath: "/commodities",
    tabs: [
      { path: "/commodities", label: "Commodities", code: "COM" },
    ],
  },
  {
    id: "intelligence",
    label: "Intelligence",
    icon: Search,
    defaultPath: "/investigate",
    tabs: [
      { path: "/investigate", label: "AI Investigator", code: "INV" },
      { path: "/evidence", label: "Evidence Vault", code: "EVD" },
      { path: "/events", label: "Catalyst Feed", code: "EVT" },
    ],
  },
];

/* Find which category the current route belongs to */
function findActiveCategory(pathname) {
  for (const cat of NAV_CATEGORIES) {
    for (const tab of cat.tabs) {
      if (tab.path === pathname) return cat;
    }
  }
  return NAV_CATEGORIES[0];
}

/* ── LIVE CLOCK ── */
function LiveClock() {
  const [time, setTime] = useState("");
  useEffect(() => {
    const tick = () => {
      setTime(
        new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit", minute: "2-digit", second: "2-digit",
          hour12: false, timeZone: "Asia/Kolkata",
        }) + " IST"
      );
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return <span className="text-text-secondary text-xs font-mono tracking-wider">{time}</span>;
}

/* ─────────────────────────────────────────────────────
   MAIN COMPONENT: Double-Tier Top Navigation Bar
   ───────────────────────────────────────────────────── */
export default function TopNav() {
  const location = useLocation();
  const marketData = useTerminalStore((s) => s.marketData);
  const globalSignal = useTerminalStore((s) => s.globalSignal);
  const wsConnected = useTerminalStore((s) => s.wsConnected);
  const isBackendWaking = useTerminalStore((s) => s.isBackendWaking);
  const lastUpdated = useTerminalStore((s) => s.lastUpdated);
  const { cycleTheme, currentThemeConfig } = useTheme();

  /* Normalize market data across HTTP / WS / fallback shapes */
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

  const activeCategory = useMemo(() => findActiveCategory(location.pathname), [location.pathname]);
  const activeTabs = activeCategory.tabs;
  const showSubTabs = activeTabs.length > 1;

  /* Mobile menu state */
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  useEffect(() => setMobileMenuOpen(false), [location.pathname]);

  /* Render a ticker item */
  const TickerItem = ({ label, data, format = fmtIdx, invertColor = false }) => {
    if (!data) return null;
    const pct = Number(data.pct_change ?? data.pChange ?? 0);
    const isPositive = pct >= 0;
    const colorClass = invertColor
      ? (isPositive ? "text-market-neutral" : "text-market-bullish")
      : (isPositive ? "text-market-bullish" : "text-market-bearish");
    return (
      <div className="flex items-center gap-1 font-mono text-xs tabular-nums shrink-0">
        <span className="text-text-muted text-[10px] font-medium">{label}</span>
        <span className="text-text-primary font-bold"><TickValue value={data.price} format={format} /></span>
        <span className={`text-[11px] font-semibold ${colorClass}`}>
          {isPositive ? "+" : ""}{pct.toFixed(2)}%
        </span>
      </div>
    );
  };

  return (
    <header className="sticky top-0 z-50 flex flex-col">
      {/* ── BACKEND WAKING BANNER ── */}
      {isBackendWaking && !wsConnected && (
        <div className="bg-market-neutral-bg border-b border-market-neutral/20 text-market-neutral text-[11px] font-mono px-3 py-1 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-market-neutral" />
            <span className="font-semibold tracking-wide">Waking Live Compute Engine — Showing Latest EOD Snapshot</span>
          </div>
          <span className="text-[10px] text-text-muted hidden sm:inline">Render free-tier cold start (~30-50s) · Static datasets active</span>
        </div>
      )}

      {/* ══════════ ROW 1: PRIMARY NAVBAR (Global Header) ══════════ */}
      <nav className="bg-surface border-b border-border-subtle flex items-center justify-between px-3 h-10 text-xs transition-colors duration-150">
        {/* ── LEFT: Brand + Category Links ── */}
        <div className="flex items-center gap-1 min-w-0">
          {/* Mobile hamburger */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden bg-surface-inset border border-border-subtle text-accent-teal font-mono text-[10px] px-2 py-0.5 rounded cursor-pointer flex items-center gap-1 mr-1"
            aria-label="Toggle Navigation Menu"
          >
            <span>{mobileMenuOpen ? "✕" : "☰"}</span>
          </button>

          {/* Brand Logo */}
          <Link
            to="/"
            className="flex items-center gap-1.5 no-underline hover:opacity-85 transition-opacity shrink-0 mr-3"
            title="India Macro Terminal Home"
          >
            <img src="/logo.png" alt="India Intel" className="w-5 h-5 object-contain" />
            <span className="font-mono text-[11px] font-bold tracking-wider text-text-primary hidden sm:inline">
              INDIA INTEL
            </span>
          </Link>

          {/* Category Links (desktop) */}
          <div className="hidden md:flex items-center gap-0.5">
            {NAV_CATEGORIES.map((cat) => {
              const isActive = activeCategory.id === cat.id;
              return (
                <NavLink
                  key={cat.id}
                  to={cat.defaultPath}
                  className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[12px] font-medium transition-colors no-underline ${
                    isActive
                      ? "text-text-primary bg-surface-inset"
                      : "text-text-muted hover:text-text-primary hover:bg-surface-inset/50"
                  }`}
                >
                  <cat.icon size={14} strokeWidth={isActive ? 2.2 : 1.8} />
                  <span className="font-sans">{cat.label}</span>
                </NavLink>
              );
            })}
          </div>
        </div>

        {/* ── CENTER: Ticker Strip ── */}
        <div
          className="hidden lg:flex items-center gap-3 overflow-x-auto px-3 mx-2"
          style={{
            scrollbarWidth: "none",
            maskImage: "linear-gradient(to right, transparent, black 8px, black calc(100% - 8px), transparent)",
            WebkitMaskImage: "linear-gradient(to right, transparent, black 8px, black calc(100% - 8px), transparent)",
          }}
        >
          <TickerItem label="NIFTY" data={nifty} />
          <TickerItem label="SENSEX" data={sensex} />
          <TickerItem label="BANK" data={bankNifty} />
          <TickerItem label="USD/INR" data={usdInr} format={fmt2} invertColor />
          <TickerItem label="VIX" data={vix} format={fmt2} invertColor />
        </div>

        {/* ── RIGHT: Session Status + Telemetry ── */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Session badge */}
          <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded border shrink-0 ${
            isMarketOpen ? "bg-market-bullish-bg border-market-bullish/20" : "bg-surface-inset border-border-subtle"
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${isMarketOpen ? "bg-market-bullish" : "bg-text-muted"}`} />
            <span className={`text-[10px] font-mono font-bold tracking-wider ${
              isMarketOpen ? "text-market-bullish" : "text-text-muted"
            }`}>{sessionLabel}</span>
          </div>

          {/* WS / Poll indicator */}
          <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded bg-surface-inset border border-border-subtle">
            <span className={`w-1.5 h-1.5 rounded-full ${wsConnected ? "bg-market-bullish" : "bg-market-neutral"}`} />
            <span className={`text-[10px] font-mono font-bold ${wsConnected ? "text-market-bullish" : "text-market-neutral"}`}>
              {wsConnected ? "WS:5s" : "POLL"}
            </span>
          </div>

          {/* Theme switcher */}
          <button
            onClick={cycleTheme}
            className="hidden sm:flex items-center gap-1 px-2 py-0.5 rounded bg-surface-inset border border-border-subtle cursor-pointer text-text-secondary hover:text-text-primary transition-colors"
            title={`Theme: ${currentThemeConfig.label} (Click to cycle)`}
            style={{ fontSize: 10, fontFamily: "var(--mono)" }}
          >
            <span style={{ color: "var(--accent-primary)", fontSize: 12 }}>{currentThemeConfig.icon}</span>
            <span className="font-semibold hidden xl:inline">{currentThemeConfig.code}</span>
          </button>

          {/* Clock */}
          <div className="hidden md:block">
            <LiveClock />
          </div>

          {lastUpdated && (
            <span className="text-text-muted text-[10px] font-mono hidden xl:inline">
              SYNC {new Date(lastUpdated).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "Asia/Kolkata" })}
            </span>
          )}
        </div>
      </nav>

      {/* ══════════ ROW 2: SECONDARY SUB-TABS (Context-Specific) ══════════ */}
      {showSubTabs && (
        <nav className="bg-surface border-b border-border-subtle flex items-center justify-between px-3 h-8">
          <div
            className="flex items-center gap-0 overflow-x-auto"
            style={{ scrollbarWidth: "none" }}
          >
            {activeTabs.map((tab) => {
              const isActive = location.pathname === tab.path;
              return (
                <NavLink
                  key={tab.path}
                  to={tab.path}
                  className="relative px-3 py-1.5 text-[12px] font-medium no-underline shrink-0 transition-colors"
                  style={{ color: isActive ? "var(--text-primary)" : "var(--text-muted)" }}
                >
                  <span className="font-sans">{tab.label}</span>
                  {isActive && (
                    <motion.div
                      layoutId="activeSubTab"
                      transition={{ type: "spring", damping: 30, stiffness: 400 }}
                      className="absolute bottom-0 left-1 right-1 h-[2px] rounded-full"
                      style={{ background: "var(--accent-teal)" }}
                    />
                  )}
                </NavLink>
              );
            })}
          </div>

          {/* Right side: compact code badge */}
          <span className="text-[9px] font-mono text-text-muted tracking-wider hidden sm:inline shrink-0 ml-2">
            {activeCategory.label.toUpperCase()} DOMAIN
          </span>
        </nav>
      )}

      {/* ══════════ MOBILE DROPDOWN MENU ══════════ */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-surface border-b border-border-subtle shadow-lg max-h-[70vh] overflow-y-auto">
          {NAV_CATEGORIES.map((cat) => (
            <div key={cat.id} className="border-b border-border-subtle last:border-b-0">
              <div className="px-3 py-1.5 text-[9px] font-mono font-bold text-text-muted tracking-wider uppercase bg-surface-inset">
                {cat.label}
              </div>
              {cat.tabs.map((tab) => {
                const isActive = location.pathname === tab.path;
                return (
                  <NavLink
                    key={tab.path}
                    to={tab.path}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between px-4 py-2.5 text-[13px] no-underline transition-colors ${
                      isActive
                        ? "text-text-primary bg-surface-inset font-medium"
                        : "text-text-secondary hover:bg-surface-inset/50"
                    }`}
                  >
                    <span className="font-sans">{tab.label}</span>
                    <span className="text-[9px] font-mono text-text-muted">{tab.code}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}

          {/* Mobile ticker strip */}
          <div className="px-3 py-2 bg-surface-inset border-t border-border-subtle flex flex-wrap gap-3">
            <TickerItem label="NIFTY" data={nifty} />
            <TickerItem label="SENSEX" data={sensex} />
            <TickerItem label="VIX" data={vix} format={fmt2} invertColor />
          </div>

          {/* Mobile theme + status */}
          <div className="px-3 py-2 bg-surface-inset border-t border-border-subtle flex items-center justify-between">
            <button
              onClick={cycleTheme}
              className="flex items-center gap-1.5 px-2 py-1 rounded bg-surface border border-border-subtle cursor-pointer text-text-secondary"
              style={{ fontSize: 10, fontFamily: "var(--mono)" }}
            >
              <span style={{ color: "var(--accent-primary)", fontSize: 12 }}>{currentThemeConfig.icon}</span>
              <span className="font-semibold">{currentThemeConfig.label.toUpperCase()}</span>
            </button>
            <LiveClock />
          </div>
        </div>
      )}
    </header>
  );
}
