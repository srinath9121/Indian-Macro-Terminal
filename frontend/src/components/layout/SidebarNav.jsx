import React, { useState, useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useTheme } from "../../hooks/useTheme";

const NAV_GROUPS = [
  {
    title: "CORE",
    items: [
      { path: "/",            label: "Command Center", code: "CMD", icon: "⌂" },
      { path: "/markets",     label: "Markets",        code: "MKT", icon: "📈" },
      { path: "/events",      label: "Events",         code: "EVT", icon: "⚡" },
    ]
  },
  {
    title: "ANALYSIS",
    items: [
      { path: "/transmission",label: "Transmission",   code: "TRX", icon: "⇄" },
      { path: "/exposure",    label: "Exposure",       code: "EXP", icon: "🎯" },
      { path: "/macro",       label: "Macro & RBI",    code: "MAC", icon: "📊" },
      { path: "/geo-map",     label: "Global Risk",    code: "GEO", icon: "🌍" },
      { path: "/anomalies",   label: "Anomalies",      code: "ANM", icon: "▲" },
    ]
  },
  {
    title: "INTELLIGENCE",
    items: [
      { path: "/investigate", label: "Investigation",  code: "INV", icon: "⌕" },
      { path: "/evidence",    label: "Evidence",       code: "EVD", icon: "📁" },
      { path: "/alerts",      label: "Alerts",         code: "ALT", icon: "🔔" },
    ]
  },
  {
    title: "RESEARCH",
    items: [
      { path: "/backtest",    label: "Backtester",     code: "BKT", icon: "🔬" },
    ]
  }
];

export default function Sidebar({ collapsed, setCollapsed }) {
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
    <aside
      style={{
        width: collapsed ? 52 : 196,
        transition: "width 0.12s cubic-bezier(0.4, 0, 0.2, 1)",
        background: "var(--nav)",
        borderRight: "1px solid var(--border-default)",
        height: "100vh",
        position: "sticky",
        top: 0,
        zIndex: 110,
        display: "flex",
        flexDirection: "column",
        flexShrink: 0,
        userSelect: "none",
      }}
    >
      {/* ── TOP: INSTITUTIONAL BRAND IDENTIFIER ── */}
      <div
        style={{
          height: 40,
          display: "flex",
          alignItems: "center",
          padding: "0 10px",
          gap: 8,
          borderBottom: "1px solid var(--border-default)",
          background: "#07090d",
        }}
      >
        <div
          onClick={() => setCollapsed(!collapsed)}
          title="Toggle Navigation [ [ ]"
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
                  <span style={{ fontSize: 12, width: 18, textAlign: "center", flexShrink: 0, opacity: isActive ? 1 : 0.75 }}>
                    {item.icon}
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
  );
}
