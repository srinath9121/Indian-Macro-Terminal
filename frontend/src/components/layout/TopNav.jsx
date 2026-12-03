import { useState, useEffect, useMemo, useRef } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useTerminalStore } from "../../store/useTerminalStore";
import { useTheme } from "../../hooks/useTheme";
import TickValue from "../ui/TickValue";
import { SakugaInput } from "../common/SakugaControls";
import {
  Home, TrendingUp, BarChart3, Globe, Flame, Shuffle,
  Activity, Search, Crosshair, Radio, FileText, Bell,
  FlaskConical, Gauge, ShieldAlert, Sliders, X, Menu, Terminal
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
      { path: "/", label: "Overview & Intelligence", code: "HOM", desc: "Real-time macro surveillance and sovereign risk gauges" },
    ],
  },
  {
    id: "markets",
    label: "Markets",
    icon: TrendingUp,
    defaultPath: "/markets",
    tabs: [
      { path: "/markets", label: "Equities & F&O", code: "MKT", desc: "Top traded equities and derivatives positioning" },
      { path: "/pulse", label: "Market Pulse", code: "PLS", desc: "Institutional order bias and composite market momentum" },
      { path: "/adani-intel", label: "Adani Intel", code: "ADN", desc: "Conglomerate debt and forensic exposure tracking" },
      { path: "/backtest", label: "Backtester", code: "BKT", desc: "Historical regime backtesting and event replay" },
    ],
  },
  {
    id: "macro",
    label: "Macro",
    icon: BarChart3,
    defaultPath: "/macro",
    tabs: [
      { path: "/macro", label: "Macro & RBI", code: "MAC", desc: "Monetary policy, yield curves, and systemic liquidity" },
      { path: "/transmission", label: "Transmission", code: "TRX", desc: "7-stage global catalyst propagation network" },
      { path: "/exposure", label: "Exposure Desk", code: "EXP", desc: "Point-in-time audited corporate commodity sensitivities" },
    ],
  },
  {
    id: "risk",
    label: "Risk",
    icon: Globe,
    defaultPath: "/geo-map",
    tabs: [
      { path: "/geo-map", label: "Global Risk", code: "GEO", desc: "Geopolitical corridors, trade routes, and chokepoints" },
      { path: "/anomalies", label: "Anomalies", code: "ANM", desc: "Cross-asset volume and statistical anomaly scan" },
      { path: "/risk-radar", label: "Risk Radar", code: "RSK", desc: "Multi-factor India Stress Index (IMSI) monitor" },
      { path: "/alerts", label: "Live Alerts", code: "ALT", desc: "Rule engine alerts and real-time triggers" },
    ],
  },
  {
    id: "commodities",
    label: "Commodities",
    icon: Flame,
    defaultPath: "/commodities",
    tabs: [
      { path: "/commodities", label: "Energy & Metals", code: "COM", desc: "Brent crude, Gold, Silver landed price transmission" },
    ],
  },
  {
    id: "intelligence",
    label: "Intelligence",
    icon: Search,
    defaultPath: "/investigate",
    tabs: [
      { path: "/investigate", label: "AI Investigator", code: "INV", desc: "Hypothesis testing, case files, and evidentiary audit" },
      { path: "/evidence", label: "Evidence Vault", code: "EVD", desc: "Immutable intelligence lineage and regulatory filings" },
      { path: "/events", label: "Catalyst Feed", code: "EVT", desc: "Real-time regulatory and macro event stream" },
    ],
  },
];

/* Robust matching: supports exact path, sub-paths, and prefix */
function findActiveCategory(pathname) {
  const cleanPath = pathname.split("?")[0].split("#")[0];
  for (const cat of NAV_CATEGORIES) {
    for (const tab of cat.tabs) {
      if (tab.path === cleanPath || (tab.path !== "/" && cleanPath.startsWith(tab.path))) {
        return cat;
      }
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
  const navigate = useNavigate();
  const marketData = useTerminalStore((s) => s.marketData);
  const globalSignal = useTerminalStore((s) => s.globalSignal);
  const wsConnected = useTerminalStore((s) => s.wsConnected);
  const isBackendWaking = useTerminalStore((s) => s.isBackendWaking);
  const lastUpdated = useTerminalStore((s) => s.lastUpdated);
  const { cycleTheme, currentThemeConfig } = useTheme();

  /* Command Palette State */
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef(null);

  /* Terminal Mode Toggle state (local preference for density) */
  const [terminalMode, setTerminalMode] = useState(() => localStorage.getItem("imt-terminal-mode") === "true");
  const terminalBtnRef = useRef(null);
  const themeBtnRef = useRef(null);

  const toggleTerminalMode = () => {
    setTerminalMode((prev) => {
      const next = !prev;
      localStorage.setItem("imt-terminal-mode", String(next));
      document.body.classList.toggle("terminal-dense", next);
      const fx = window.SakugaFX;
      if (fx && terminalBtnRef.current) {
        fx.syncPalette?.();
        const c = fx.at(terminalBtnRef.current);
        if (next) {
          fx.wob(c.x, c.y, { dir: 1, r: 12, life: 0.3 });
          fx.sfx("kachi", c.x - 16, c.y + 24, { size: 36, rot: -0.06, life: 0.55 });
        } else {
          fx.ticks(c.x, c.y, { n: 3, r: 10, len: 6, life: 0.25 });
        }
      }
      return next;
    });
  };

  const handleCycleTheme = () => {
    cycleTheme();
    const fx = window.SakugaFX;
    if (fx && themeBtnRef.current) {
      setTimeout(() => {
        fx.syncPalette?.();
        const c = fx.at(themeBtnRef.current);
        fx.ticks(c.x, c.y, { n: 4, r: 12, len: 7, life: 0.28 });
      }, 0);
    }
  };

  /* Global Keyboard Listener for Ctrl+K */
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setCommandPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  /* Focus input when palette opens */
  useEffect(() => {
    if (commandPaletteOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    } else {
      setSearchQuery("");
    }
  }, [commandPaletteOpen]);

  /* Mobile menu state & Body Scroll Lock */
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  useEffect(() => {
    setMobileMenuOpen(false);
    setCommandPaletteOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (mobileMenuOpen || commandPaletteOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenuOpen, commandPaletteOpen]);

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

  /* Filter items for Command Palette */
  const allRoutes = useMemo(() => {
    return NAV_CATEGORIES.flatMap((c) =>
      c.tabs.map((t) => ({ ...t, category: c.label, icon: c.icon }))
    );
  }, []);

  const filteredCommands = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return allRoutes;
    return allRoutes.filter(
      (r) =>
        r.label.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        (r.desc && r.desc.toLowerCase().includes(q))
    );
  }, [searchQuery, allRoutes]);

  /* Sakuga Tabs element ref */
  const sakugaTabsRef = useRef(null);

  /* Sync active tab index with URL location without triggering redundant landing effects */
  const activeCategoryIndex = useMemo(() => {
    const idx = NAV_CATEGORIES.findIndex((cat) => cat.id === activeCategory.id);
    return idx >= 0 ? idx : 0;
  }, [activeCategory.id]);

  useEffect(() => {
    const syncSelected = () => {
      if (sakugaTabsRef.current && sakugaTabsRef.current.selected !== activeCategoryIndex) {
        sakugaTabsRef.current.selected = activeCategoryIndex;
      }
    };
    syncSelected();
    const raf = requestAnimationFrame(syncSelected);
    return () => cancelAnimationFrame(raf);
  }, [activeCategoryIndex]);

  useEffect(() => {
    const el = sakugaTabsRef.current;
    if (!el) return;
    const onTabChange = (e) => {
      const val = e.detail?.value;
      const targetCat = NAV_CATEGORIES.find((cat) => cat.id === val);
      if (targetCat && targetCat.defaultPath !== location.pathname) {
        navigate(targetCat.defaultPath);
      }
    };
    el.addEventListener("change", onTabChange);
    return () => el.removeEventListener("change", onTabChange);
  }, [location.pathname, navigate]);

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
    <>
      <header className="sticky top-0 z-50 flex flex-col select-none">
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
        <nav className="bg-surface border-b border-border-subtle flex items-center justify-between px-4 h-12 text-sm transition-colors duration-150">
          {/* ── LEFT: Brand + Category Switcher ── */}
          <div className="flex items-center gap-2 min-w-0">
            {/* Mobile hamburger */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden bg-surface-inset border border-border-subtle text-accent-teal font-mono text-xs px-2.5 py-1 rounded cursor-pointer flex items-center gap-1 mr-1"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
            >
              {mobileMenuOpen ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
            </button>

            {/* Brand Logo */}
            <Link
              to="/"
              className="flex items-center gap-2 no-underline hover:opacity-85 transition-opacity shrink-0 mr-4"
              title="India Macro Terminal Home"
            >
              <img src="/logo.png" alt="India Intel" className="w-6 h-6 object-contain" />
              <span className="font-mono text-xs font-bold tracking-wider text-text-primary hidden sm:inline">
                INDIA INTEL
              </span>
            </Link>

            {/* Category Links (<sakuga-tabs> Navigation) */}
            <div className="hidden md:flex items-center">
              <sakuga-tabs
                ref={sakugaTabsRef}
                label="Terminal Navigation Categories"
                selected={activeCategoryIndex}
              >
                {NAV_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </sakuga-tabs>
            </div>
          </div>

          {/* ── CENTER: Ctrl + K Command Search Bar ── */}
          <div className="flex items-center justify-center flex-1 max-w-sm mx-4">
            <button
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Open terminal search"
              className="w-full flex items-center justify-between px-3 py-1.5 rounded bg-surface-inset border border-border-subtle hover:border-accent-teal/40 text-text-muted hover:text-text-primary transition-all cursor-pointer group text-xs"
              title="Quick Search (Ctrl + K)"
            >
              <div className="flex items-center gap-2 truncate">
                <Search size={14} className="text-text-muted group-hover:text-accent-teal transition-colors" />
                <span className="font-sans truncate">Search terminal...</span>
              </div>
              <kbd className="hidden sm:inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface border border-border-subtle text-text-muted font-semibold">
                Ctrl K
              </kbd>
            </button>
          </div>

          {/* ── RIGHT: Session Status + Telemetry Strip ── */}
          <div className="flex items-center gap-2.5 shrink-0">
            {/* Session badge */}
            <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded border shrink-0 ${
              isMarketOpen ? "bg-market-bullish-bg border-market-bullish/20" : "bg-surface-inset border-border-subtle"
            }`}>
              <span className={`w-2 h-2 rounded-full ${isMarketOpen ? "bg-market-bullish" : "bg-text-muted"}`} />
              <span className={`text-[11px] font-mono font-bold tracking-wider ${
                isMarketOpen ? "text-market-bullish" : "text-text-muted"
              }`}>{sessionLabel}</span>
            </div>

            {/* WS / Poll indicator */}
            <div className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded bg-surface-inset border border-border-subtle">
              <span className={`w-1.5 h-1.5 rounded-full ${wsConnected ? "bg-market-bullish" : "bg-market-neutral"}`} />
              <span className={`text-[10px] font-mono font-bold ${wsConnected ? "text-market-bullish" : "text-market-neutral"}`}>
                {wsConnected ? "WS:5s" : "POLL"}
              </span>
            </div>

            {/* Theme switcher */}
            <button
              ref={themeBtnRef}
              onClick={handleCycleTheme}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-inset border border-border-subtle hover:border-accent-primary/40 cursor-pointer text-text-secondary hover:text-text-primary transition-all shadow-xs"
              title={`Active Theme: ${currentThemeConfig.label} (Click to switch)`}
              style={{ fontSize: 11, fontFamily: "var(--mono)" }}
            >
              <span style={{ color: "var(--accent-primary)", fontSize: 14 }}>{currentThemeConfig.icon}</span>
              <span className="font-bold tracking-wide">{currentThemeConfig.code}</span>
            </button>

            {/* Clock */}
            <div className="hidden lg:block text-xs">
              <LiveClock />
            </div>

            {lastUpdated && (
              <span className="text-text-muted text-[10px] font-mono hidden 2xl:inline">
                SYNC {new Date(lastUpdated).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "Asia/Kolkata" })}
              </span>
            )}
          </div>
        </nav>

        {/* ══════════ ROW 2: PERSISTENT SECONDARY TABS & STREAMING TICKER ══════════ */}
        <nav className="bg-surface border-b border-border-subtle flex items-center justify-between px-4 h-9">
          {/* Left: Secondary Context Tabs */}
          <div
            className="flex items-center gap-1 overflow-x-auto min-w-0"
            style={{ scrollbarWidth: "none" }}
          >
            {activeTabs.map((tab) => {
              const isActive = location.pathname === tab.path;
              return (
                <NavLink
                  key={tab.path}
                  to={tab.path}
                  className="relative px-3 py-1.5 text-[13px] font-medium no-underline shrink-0 transition-colors"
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

          {/* Right: Embedded Ticker Strip + Mode Toggle (Matches Groww's Terminal Switch) */}
          <div className="flex items-center gap-3 shrink-0 ml-3">
            {/* Inline Benchmark Ticker */}
            <div
              className="hidden lg:flex items-center gap-3.5 overflow-x-auto"
              style={{ scrollbarWidth: "none" }}
            >
              <TickerItem label="NIFTY" data={nifty} />
              <TickerItem label="SENSEX" data={sensex} />
              <TickerItem label="VIX" data={vix} format={fmt2} invertColor />
            </div>

            {/* Groww-style Terminal Mode Action Button */}
            <button
              ref={terminalBtnRef}
              onClick={toggleTerminalMode}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium transition-colors cursor-pointer ${
                terminalMode
                  ? "bg-accent-teal/10 border-accent-teal text-accent-teal font-semibold"
                  : "bg-surface-inset border-border-subtle text-text-secondary hover:text-text-primary"
              }`}
              title="Toggle Institutional Terminal Workspace density"
            >
              <Sliders size={12} />
              <span className="hidden sm:inline font-sans">Terminal</span>
            </button>
          </div>
        </nav>

        {/* ══════════ MOBILE DROPDOWN DRAWER ══════════ */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <>
              {/* Semi-transparent backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileMenuOpen(false)}
                className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 md:hidden"
              />

              <motion.nav
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.15 }}
                id="mobile-nav-drawer" aria-label="Mobile navigation" className="mobile-nav-drawer md:hidden bg-surface border-b border-border-subtle shadow-xl max-h-[75vh] overflow-y-auto z-50 relative"
              >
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
              </motion.nav>
            </>
          )}
        </AnimatePresence>
      </header>

      {/* ══════════ GLOBAL COMMAND PALETTE (CTRL + K) ══════════ */}
      <AnimatePresence>
        {commandPaletteOpen && (
          <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCommandPaletteOpen(false)}
              className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            />

            {/* Modal Dialog */}
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: -10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -10 }}
              transition={{ duration: 0.15 }}
              className="relative w-full max-w-xl bg-surface border border-border-default rounded-md shadow-2xl overflow-hidden z-10"
            >
              {/* Input Header */}
              <div className="flex items-center px-3.5 py-2.5 border-b border-border-subtle bg-surface-inset">
                <Search size={15} className="text-accent-teal mr-2.5 shrink-0" />
                <div className="flex-1 min-w-0 mr-2">
                  <SakugaInput
                    ref={searchInputRef}
                    label="Command Palette Search"
                    type="search"
                    value={searchQuery}
                    onChange={(val) => setSearchQuery(val)}
                    placeholder="Jump to route, benchmark, model, or tool (e.g. Markets, Crude, RBI)..."
                    style={{ width: "100%", "--sk-input-width": "100%" }}
                  />
                </div>
                <button
                  onClick={() => setCommandPaletteOpen(false)}
                  className="text-text-muted hover:text-text-primary p-0.5 rounded cursor-pointer"
                  title="Close (Esc)"
                >
                  <X size={14} />
                </button>
              </div>

              {/* Filtered Commands List */}
              <div className="max-h-72 overflow-y-auto p-1.5 divide-y divide-border-subtle/50">
                {filteredCommands.length === 0 ? (
                  <div className="py-6 text-center text-xs text-text-muted font-sans">
                    No matching routes or indicators found for "{searchQuery}"
                  </div>
                ) : (
                  filteredCommands.map((item) => (
                    <button
                      key={item.path}
                      onClick={() => {
                        navigate(item.path);
                        setCommandPaletteOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded hover:bg-surface-inset text-left transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <item.icon size={14} className="text-text-muted group-hover:text-accent-teal transition-colors shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-text-primary font-sans truncate">
                            {item.label}
                          </div>
                          {item.desc && (
                            <div className="text-[10px] text-text-muted truncate font-sans">
                              {item.desc}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 ml-2">
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-surface border border-border-subtle text-text-muted font-semibold">
                          {item.code}
                        </span>
                        <span className="text-[10px] font-mono text-text-muted">
                          {item.category}
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>

              {/* Footer Shortcut Hints */}
              <div className="px-3 py-1.5 bg-surface-inset border-t border-border-subtle flex items-center justify-between text-[10px] text-text-muted font-mono">
                <div className="flex items-center gap-3">
                  <span>↑↓ Navigate</span>
                  <span>↵ Select</span>
                  <span>ESC Close</span>
                </div>
                <span>16 Terminal Modules</span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
