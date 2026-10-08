import React, { useState, useEffect } from "react";
import { NavLink, Link, useLocation } from "react-router-dom";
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
      { path: "/evidence",    label: "Evidence Vault", code: "EVD", icon: FileText },
      { path: "/alerts",      label: "Live Alerts",    code: "ALT", icon: Bell },
      { path: "/backtest",    label: "Backtester",     code: "BKT", icon: FlaskConical },
    ]
  }
];

export default function Sidebar({ collapsed, setCollapsed, mobileOpen = false, onMobileClose = null }) {
  const location = useLocation();
  const { toggleTheme, isDark } = useTheme();

  useEffect(() => {
    const handler = (e) => {
      if (e.key === "[" && !e.target.matches("input,textarea")) {
        setCollapsed((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [setCollapsed]);

  return (
    <>
      {/* ── MOBILE BACKDROP ── */}
      {mobileOpen && (
        <div
          onClick={onMobileClose}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.75)",
            zIndex: 998,
          }}
        />
      )}

      <aside
        className={`sidebar-nav ${mobileOpen ? "mobile-open" : ""}`}
        style={{
          width: collapsed ? 52 : 196,
          transition: "width 0.12s cubic-bezier(0.4, 0, 0.2, 1), transform 0.2s ease",
          background: "var(--nav)",
          borderRight: "1px solid var(--border-default)",
          height: "100vh",
          position: "sticky",
          top: 0,
          zIndex: mobileOpen ? 999 : 110,
          display: "flex",
          flexDirection: "column",
          flexShrink: 0,
          userSelect: "none",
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
            background: "#07090d",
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
              style={{
                width: 24,
                height: 24,
                borderRadius: 2,
                background: "#0f1520",
                border: "1px solid #1f2937",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 10.5,
                color: "var(--accent-teal)",
                cursor: "pointer",
                flexShrink: 0,
                fontFamily: "var(--mono)",
                fontWeight: 800,
                letterSpacing: "0.05em",
              }}
            >
              IN
            </div>

            {!collapsed && (
              <div style={{ overflow: "hidden", whiteSpace: "nowrap" }}>
                <div style={{ color: "var(--text-primary)", fontSize: 11, fontWeight: 700, fontFamily: "var(--mono)", letterSpacing: "0.06em", lineHeight: 1.1 }}>
                  INDIA INTEL
                </div>
                <div style={{ color: "var(--text-muted)", fontSize: 8.5, fontFamily: "var(--mono)", letterSpacing: "0.03em" }}>
                  TERMINAL v4.2
                </div>
              </div>
            )}
          </Link>

          {/* Close button on mobile or collapse indicator */}
          {mobileOpen && (
            <button
              onClick={onMobileClose}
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
          padding: "6px 4px",
          display: "flex",
          flexDirection: "column",
          gap: 2,
          overflowY: "auto",
        }}
      >
        {NAV_GROUPS.map((group, gIdx) => (
          <div key={group.title} style={{ marginBottom: 6 }}>
            {!collapsed ? (
              <div
                style={{
                  fontSize: 8.5,
                  fontWeight: 700,
                  fontFamily: "var(--mono)",
                  color: "var(--text-micro)",
                  letterSpacing: "0.09em",
                  textTransform: "uppercase",
                  padding: "6px 8px 3px 8px",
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
                    textDecoration: "none",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: collapsed ? "7px 0" : "5px 8px",
                    justifyContent: collapsed ? "center" : "flex-start",
                    borderRadius: 2,
                    background: isActive ? "#111722" : "transparent",
                    color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
                    borderLeft: isActive ? "2px solid var(--accent-teal)" : "2px solid transparent",
                    transition: "background 0.1s ease",
                  }}
                  className="hover:bg-[#0e131d]"
                >
                  <span style={{ width: 18, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, opacity: isActive ? 1 : 0.75 }}>
                    <item.icon size={13} strokeWidth={1.8} style={{ color: isActive ? "var(--accent-teal)" : "var(--text-muted)" }} />
                  </span>

                  {!collapsed && (
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", overflow: "hidden" }}>
                      <span style={{ fontSize: 11, fontFamily: "var(--sans)", fontWeight: isActive ? 600 : 450, letterSpacing: "0.01em", whiteSpace: "nowrap", textOverflow: "ellipsis", overflow: "hidden" }}>
                        {item.label}
                      </span>
                      <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: isActive ? "var(--accent-teal)" : "var(--text-micro)", fontWeight: 600, marginLeft: 4 }}>
                        {item.code}
                      </span>
                    </div>
                  )}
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
          padding: "6px 8px",
          display: "flex",
          flexDirection: "column",
          gap: 4,
          background: "#07090d",
        }}
      >
        <button
          onClick={() => setCollapsed(!collapsed)}
          style={{
            border: "1px solid var(--border-default)",
            background: "#0c1018",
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
    </aside>
    </>
  );
}
