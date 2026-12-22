import { useState, useEffect, useMemo, useRef } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useTerminalStore } from "../../store/useTerminalStore";
import ThemePicker from "./ThemePicker";
import TickValue from "../ui/TickValue";
import { SakugaInput } from "../common/SakugaControls";
import "./terminal-nav.css";
import {
  Home, TrendingUp, BarChart3, Globe, Flame, Shuffle,
  Search, Crosshair, Radio, FileText, Bell,
  FlaskConical, Gauge, ShieldAlert, List, X, Menu, Terminal, Clock
} from "lucide-react";

const researchRoutes = new Set(["/", "/macro", "/markets", "/geo-map"]);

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
      { path: "/", label: "Research overview", code: "HOM", desc: "Dated RBI decision and original market records" },
    ],
  },
  {
    id: "macro",
    label: "Macro",
    icon: BarChart3,
    defaultPath: "/macro",
    tabs: [
      { path: "/macro", label: "Macro & RBI", code: "MAC", desc: "Dated policy, inflation and growth comparisons" },
      { path: "/transmission", label: "Transmission", code: "TRX", desc: "7-stage global catalyst propagation network" },
      { path: "/exposure", label: "Exposure Desk", code: "EXP", desc: "Point-in-time audited corporate commodity sensitivities" },
    ],
  },
  {
    id: "markets",
    label: "Markets",
    icon: TrendingUp,
    defaultPath: "/markets",
    tabs: [
      { path: "/markets", label: "Sector closes", code: "MKT", desc: "Compare recorded sector and benchmark returns" },
      { path: "/pulse", label: "Market Pulse", code: "PLS", desc: "Institutional order bias and composite market momentum" },
      { path: "/adani-intel", label: "Adani Intel", code: "ADN", desc: "Conglomerate debt and forensic exposure tracking" },
      { path: "/backtest", label: "Backtester", code: "BKT", desc: "Historical regime backtesting and event replay" },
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
    id: "risk",
    label: "Risk",
    icon: Globe,
    defaultPath: "/geo-map",
    tabs: [
      { path: "/geo-map", label: "Global Risk", code: "GEO", desc: "Illustrative global-to-India market scenarios" },
      { path: "/anomalies", label: "Anomalies", code: "ANM", desc: "Cross-asset volume and statistical anomaly scan" },
      { path: "/risk-radar", label: "Risk Radar", code: "RSK", desc: "Multi-factor India Stress Index (IMSI) monitor" },
      { path: "/alerts", label: "Live Alerts", code: "ALT", desc: "Rule engine alerts and real-time triggers" },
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
const istClockFormat = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

function LiveClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <time className="terminal-nav-clock" dateTime={now.toISOString()} title="Indian Standard Time">
      <Clock size={14} strokeWidth={1.75} aria-hidden="true" />
      <span>{istClockFormat.format(now)} IST</span>
    </time>
  );
}

/* ─────────────────────────────────────────────────────
   MAIN COMPONENT: Double-Tier Top Navigation Bar
   ───────────────────────────────────────────────────── */
export default function TopNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const isResearchView = researchRoutes.has(location.pathname);
  const marketData = useTerminalStore((s) => s.marketData);
  const globalSignal = useTerminalStore((s) => s.globalSignal);
  const wsConnected = useTerminalStore((s) => s.wsConnected);
  const isBackendWaking = useTerminalStore((s) => s.isBackendWaking);
  const lastUpdated = useTerminalStore((s) => s.lastUpdated);

  /* Command Palette State */
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef(null);

  /* Terminal Mode Toggle state (local preference for density) */
  const [terminalMode, setTerminalMode] = useState(() => localStorage.getItem("imt-terminal-mode") === "true");
  const terminalBtnRef = useRef(null);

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
      <header className="terminal-chrome sticky top-0 z-50 flex flex-col select-none">
        {/* ── BACKEND WAKING BANNER ── */}
        {!isResearchView && isBackendWaking && !wsConnected && (
          <div className="terminal-nav-notice">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-market-neutral" />
              <span>Showing saved market data while the feed connects</span>
            </div>
          </div>
        )}

        {/* ══════════ ROW 1: PRIMARY NAVBAR (Global Header) ══════════ */}
        <nav aria-label="Terminal tools" className="terminal-nav-primary bg-surface border-b border-border-subtle flex items-center justify-between px-4">
          {/* ── LEFT: Brand + Category Switcher ── */}
          <div className="flex items-center gap-2 min-w-0">
            {/* Mobile hamburger */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="terminal-nav-button terminal-nav-icon lg:hidden"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
            >
              {mobileMenuOpen ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
            </button>

            {/* Brand Logo */}
            <Link
              to="/"
              className="terminal-brand"
              aria-label="Indian Macro Terminal Home"
            >
              <img src="/favicon.svg" alt="" width="36" height="36" />
              <span className="hidden sm:inline">India Macro</span>
            </Link>

            {/* Category Links (<sakuga-tabs> Navigation) */}
            <div className="hidden lg:flex items-center">
              <sakuga-tabs class="terminal-section-tabs"
                ref={sakugaTabsRef}
                label="Terminal Navigation Categories"
                effect-on-select=""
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
          <div className="terminal-nav-search flex items-center justify-center flex-1 min-w-0">
            <button
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Open terminal search"
              className="terminal-nav-button terminal-nav-search-button"
              title="Quick Search (Ctrl + K)"
            >
              <div className="flex items-center gap-2 truncate">
                <Search size={15} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
                <span className="truncate">Search</span>
              </div>
              <kbd className="terminal-nav-shortcut hidden xl:inline-flex">
                Ctrl K
              </kbd>
            </button>
          </div>

          {/* ── RIGHT: Session Status + Telemetry Strip ── */}
          <div className="terminal-nav-tools flex items-center shrink-0">
            {!isResearchView && <>{/* Session badge */}
            <div className="terminal-nav-status flex items-center gap-1.5 shrink-0" title={sessionLabel}>
              <span className={`w-2 h-2 rounded-full ${isMarketOpen ? "bg-market-bullish" : "bg-text-muted"}`} />
              <span className={`terminal-nav-status-label ${isMarketOpen ? "text-market-bullish" : "text-text-muted"}`}>{sessionLabel}</span>
            </div>

            {/* WS / Poll indicator */}
            <div className="hidden xl:flex items-center gap-1.5 text-xs">
              <span className={`w-1.5 h-1.5 rounded-full ${wsConnected ? "bg-market-bullish" : "bg-market-neutral"}`} />
              <span className={`terminal-nav-status-label ${wsConnected ? "text-market-bullish" : "text-text-muted"}`}>
                {wsConnected ? "Live feed" : "Polling"}
              </span>
            </div>

            </>}<ThemePicker />

            <LiveClock />
            {!isResearchView && lastUpdated && (
              <span className="text-text-muted text-[10px] font-mono hidden 2xl:inline">
                SYNC {new Date(lastUpdated).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "Asia/Kolkata" })}
              </span>
            )}
          </div>
        </nav>

        {/* ══════════ ROW 2: PERSISTENT SECONDARY TABS & STREAMING TICKER ══════════ */}
        <nav aria-label="Current section" className="terminal-nav-secondary bg-surface border-b border-border-subtle flex items-center justify-between px-4">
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
                  className="terminal-subnav-link relative no-underline shrink-0"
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
            {!isResearchView && <>{/* Inline Benchmark Ticker */}
            <div
              className="hidden lg:flex items-center gap-3.5 overflow-x-auto"
              style={{ scrollbarWidth: "none" }}
            >
              <TickerItem label="NIFTY" data={nifty} />
              <TickerItem label="SENSEX" data={sensex} />
              <TickerItem label="VIX" data={vix} format={fmt2} invertColor />
            </div>

            </>}{/* Groww-style Terminal Mode Action Button */}
            <button
              ref={terminalBtnRef}
              onClick={toggleTerminalMode}
              className="terminal-nav-button terminal-nav-density"
              aria-pressed={terminalMode}
              aria-label="Toggle compact view"
              title="Toggle compact view"
            >
              <List size={15} strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">Compact view</span>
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
                className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden"
              />

              <motion.nav
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.15 }}
                id="mobile-nav-drawer" aria-label="Mobile navigation" className="mobile-nav-drawer lg:hidden bg-surface border-b border-border-subtle shadow-xl max-h-[75vh] overflow-y-auto z-50 relative"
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
                <button data-terminal-control="icon" type="button"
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
                    <button data-terminal-control="result" type="button"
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
