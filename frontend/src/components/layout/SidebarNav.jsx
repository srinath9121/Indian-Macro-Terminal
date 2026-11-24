import { useEffect } from "react";
import { NavLink, Link, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useTheme } from "../../hooks/useTheme";
import {
  Home,
  TrendingUp,
  BarChart3,
  Globe,
  Flame,
  Shuffle,
  Activity,
  Search,
  Crosshair,
  Radio,
  FileText,
  Bell,
  FlaskConical,
  Gauge,
  ShieldAlert,
} from "lucide-react";

const NAV_GROUPS = [
  {
    title: "PRIMARY DOMAINS",
    items: [
      { path: "/",            label: "Home",           code: "HOM", icon: Home },
      { path: "/markets",     label: "Markets",        code: "MKT", icon: TrendingUp },
      { path: "/macro",       label: "Macro & RBI",    code: "MAC", icon: BarChart3 },
      { path: "/geo-map",     label: "Global Risk",    code: "GEO", icon: Globe },
      { path: "/commodities", label: "Commodities",    code: "COM", icon: Flame },
      { path: "/transmission",label: "Transmission",   code: "TRX", icon: Shuffle },
      { path: "/anomalies",   label: "Anomalies",      code: "ANM", icon: Activity },
      { path: "/investigate", label: "AI Investigator",code: "INV", icon: Search },
    ]
  },
  {
    title: "ANALYTICAL TOOLS",
    items: [
      { path: "/exposure",    label: "Exposure Desk",  code: "EXP", icon: Crosshair },
      { path: "/events",      label: "Catalyst Feed",  code: "EVT", icon: Radio },
      { path: "/pulse",       label: "Market Pulse",   code: "PLS", icon: Activity },
      { path: "/adani-intel", label: "Adani Intel",    code: "ADN", icon: ShieldAlert },
      { path: "/evidence",    label: "Evidence Vault", code: "EVD", icon: FileText },
      { path: "/alerts",      label: "Live Alerts",    code: "ALT", icon: Bell },
      { path: "/risk-radar",  label: "Risk Radar",     code: "RSK", icon: Gauge },
      { path: "/backtest",    label: "Backtester",     code: "BKT", icon: FlaskConical },
    ]
  }
];

export default function Sidebar({ collapsed, setCollapsed, mobileOpen = false, onMobileClose = null }) {
  const location = useLocation();
  const { theme, cycleTheme, currentThemeConfig, isDark = true } = useTheme();

  useEffect(() => {
    const handler = (e) => {
      if (e.key === "[" && !e.target.matches("input,textarea")) {
        setCollapsed((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [setCollapsed]);

  const targetWidth = mobileOpen ? 230 : (collapsed ? 56 : 210);

  return (
    <>
      {/* ── MOBILE BACKDROP ── */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            onClick={onMobileClose}
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0, 0, 0, 0.75)",
              backdropFilter: "blur(4px)",
              WebkitBackdropFilter: "blur(4px)",
              zIndex: 998,
            }}
          />
        )}
      </AnimatePresence>

      <motion.aside
        className={`sidebar-nav ${mobileOpen ? "mobile-open" : ""}`}
        animate={{ width: targetWidth }}
        transition={{
          type: "spring",
          damping: 28,
          stiffness: 300,
          mass: 0.8,
        }}
        style={{
          background: "var(--bg-card)",
          borderRight: "1px solid var(--border-default)",
          height: "100vh",
          maxHeight: "100vh",
          position: "sticky",
          top: 0,
          alignSelf: "flex-start",
          zIndex: mobileOpen ? 999 : 110,
          display: "flex",
          flexDirection: "column",
          flexShrink: 0,
          userSelect: "none",
          overflowX: "hidden",
        }}
      >
        {/* ── TOP: INSTITUTIONAL BRAND IDENTIFIER (CLICKABLE LOGO → HOME) ── */}
        <div
          style={{
            height: 40,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 10px",
            borderBottom: "1px solid var(--border-default)",
            background: "var(--bg-darker)",
          }}
        >
          <Link
            to="/"
            onClick={() => { if (onMobileClose) onMobileClose(); }}
            title="Return to Home Terminal [ / ]"
            aria-label="Return to Home Terminal"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              textDecoration: "none",
              overflow: "hidden",
              flex: 1,
            }}
          >
            <div
              className="tactile-press"
              style={{
                width: 28,
                height: 28,
                borderRadius: 3,
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                flexShrink: 0,
                overflow: "hidden",
                padding: 3,
              }}
            >
              <img
                src="/logo.png"
                alt="Logo"
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                  display: "block",
                }}
              />
            </div>

            <AnimatePresence initial={false}>
              {!collapsed && (
                <motion.div
                  initial={{ opacity: 0, width: 0 }}
                  animate={{ opacity: 1, width: "auto" }}
                  exit={{ opacity: 0, width: 0 }}
                  transition={{ duration: 0.15, ease: [0.2, 0, 0, 1] }}
                  style={{ overflow: "hidden", whiteSpace: "nowrap" }}
                >
                  <div style={{ color: "var(--text-primary)", fontSize: 11, fontWeight: 700, fontFamily: "var(--sans)", letterSpacing: "0.04em", lineHeight: 1.1 }}>
                    INDIA INTEL
                  </div>
                  <div style={{ color: "var(--text-muted)", fontSize: 8.5, fontFamily: "var(--mono)", letterSpacing: "0.03em" }}>
                    TERMINAL v4.2
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </Link>

          {/* Close button on mobile or collapse indicator */}
          {mobileOpen && (
            <button
              onClick={onMobileClose}
              className="tactile-press"
              aria-label="Close navigation menu"
              style={{
                background: "transparent",
                border: "none",
                color: "var(--text-muted)",
                fontSize: 12,
                cursor: "pointer",
                fontFamily: "var(--mono)",
                padding: "2px 4px",
              }}
              title="Close menu"
            >
              ✕
            </button>
          )}
        </div>

      {/* ── NAVIGATION LIST ── */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          padding: "6px 4px",
          display: "flex",
          flexDirection: "column",
          gap: 2,
          overflowY: "auto",
          overflowX: "hidden",
        }}
      >
        {NAV_GROUPS.map((group, gIdx) => (
          <div key={group.title} style={{ marginBottom: 6 }}>
            {!collapsed ? (
              <div
                style={{
                  fontSize: 9,
                  fontWeight: 700,
                  fontFamily: "var(--sans)",
                  color: "var(--text-micro)",
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  padding: "8px 10px 4px 10px",
                }}
              >
                {group.title}
              </div>
            ) : gIdx > 0 ? (
              <div style={{ height: 1, background: "var(--border-subtle)", margin: "4px 8px" }} />
            ) : null}

            {group.items.map((item) => {
              const isActive = location.pathname === item.path;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() => { if (onMobileClose) onMobileClose(); }}
                  title={collapsed ? `${item.label} [${item.code}]` : undefined}
                  style={{
                    position: "relative",
                    textDecoration: "none",
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: collapsed ? "8px 0" : "7px 10px",
                    margin: "1px 0",
                    justifyContent: collapsed ? "center" : "flex-start",
                    borderRadius: 9999,
                    background: isActive ? (isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(15, 118, 110, 0.08)") : "transparent",
                    color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
                    transition: "background 0.1s ease",
                  }}
                  className="tactile-press-subtle"
                >
                  {/* Fluid sliding active rail pill indicator */}
                  {isActive && (
                    <motion.div
                      layoutId="activeNavPill"
                      transition={{ type: "spring", damping: 26, stiffness: 320 }}
                      style={{
                        position: "absolute",
                        left: 0,
                        top: 4,
                        bottom: 4,
                        width: 2.5,
                        background: "var(--accent-teal)",
                        borderRadius: "0 2px 2px 0",
                      }}
                    />
                  )}

                  <span style={{ width: 22, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, opacity: isActive ? 1 : 0.85 }}>
                    <item.icon size={17} strokeWidth={isActive ? 2.1 : 1.8} style={{ color: isActive ? "var(--accent-teal)" : "var(--text-muted)" }} />
                  </span>

                  <AnimatePresence initial={false}>
                    {!collapsed && (
                      <motion.div
                        initial={{ opacity: 0, width: 0 }}
                        animate={{ opacity: 1, width: "auto" }}
                        exit={{ opacity: 0, width: 0 }}
                        transition={{ duration: 0.15, ease: [0.2, 0, 0, 1] }}
                        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", overflow: "hidden" }}
                      >
                        <span style={{ fontSize: 15, fontFamily: "var(--sans)", fontWeight: isActive ? 650 : 450, letterSpacing: "-0.01em", lineHeight: "20px", whiteSpace: "nowrap", textOverflow: "ellipsis", overflow: "hidden" }}>
                          {item.label}
                        </span>
                        <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: isActive ? "var(--accent-teal)" : "var(--text-micro)", fontWeight: 600, marginLeft: 6, padding: "1px 4px", borderRadius: 3, background: "rgba(255,255,255,0.03)" }}>
                          {item.code}
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </NavLink>
              );
            })}
          </div>
        ))}
      </div>

      {/* ── FOOTER: SYSTEM TELEMETRY & CONTROLS ── */}
      <div
        style={{
          borderTop: "1px solid var(--border-default)",
          padding: "8px 8px 10px 8px",
          display: "flex",
          flexDirection: "column",
          gap: 5,
          background: "var(--bg-darker)",
          marginTop: "auto",
          flexShrink: 0,
        }}
      >
        {/* Triple Dark Mode Switcher (Midnight Focus, Bloomberg Amber, OLED Obsidian) */}
        <button
          onClick={cycleTheme}
          className="tactile-press"
          style={{
            border: "1px solid var(--border-default)",
            background: "var(--bg-inset)",
            borderRadius: 2,
            padding: "4px 6px",
            display: "flex",
            alignItems: "center",
            justifyContent: collapsed ? "center" : "space-between",
            cursor: "pointer",
            color: "var(--text-secondary)",
            width: "100%",
            fontSize: 9.5,
            fontFamily: "var(--mono)",
          }}
          title={`Active: ${currentThemeConfig.label} (Click to cycle themes)`}
        >
          <span style={{ color: "var(--accent-primary)", fontSize: 11 }}>{currentThemeConfig.icon}</span>
          {!collapsed && (
            <>
              <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>{currentThemeConfig.label.toUpperCase()}</span>
              <span style={{ fontSize: 8, color: "var(--accent-primary)", fontWeight: 700 }}>
                {currentThemeConfig.code}
              </span>
            </>
          )}
        </button>

        <button
          onClick={() => setCollapsed(!collapsed)}
          className="tactile-press"
          style={{
            border: "1px solid var(--border-default)",
            background: "var(--bg-inset)",
            borderRadius: 2,
            padding: "4px 6px",
            display: "flex",
            alignItems: "center",
            justifyContent: collapsed ? "center" : "space-between",
            cursor: "pointer",
            color: "var(--text-muted)",
            width: "100%",
            fontSize: 9.5,
            fontFamily: "var(--mono)",
          }}
          title="Toggle sidebar [ [ ]"
        >
          <span>{collapsed ? "⇥" : "⇤"}</span>
          {!collapsed && (
            <>
              <span>COLLAPSE</span>
              <span style={{ fontSize: 8.5, color: "var(--text-micro)" }}>[ ]</span>
            </>
          )}
        </button>

        {!collapsed && (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "2px 2px 0 2px",
              color: "var(--text-micro)",
              fontSize: 8,
              fontFamily: "var(--mono)",
              letterSpacing: "0.04em",
            }}
          >
            <span>FEED: FAST-POLL</span>
            <span style={{ color: "var(--accent-green)" }}>● 5s</span>
          </div>
        )}
      </div>
    </motion.aside>
    </>
  );
}
