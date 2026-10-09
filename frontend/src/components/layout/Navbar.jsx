import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useTerminalStore } from "../../store/useTerminalStore";
import TickValue from "../ui/TickValue";

const fmtIdx = (v) => Number(v).toLocaleString("en-IN", { maximumFractionDigits: 1 });
const fmt2 = (v) => Number(v).toFixed(2);

const PAGE_NAMES = {
  "/": "HOME",
  "/markets": "MULTI-ASSET MARKETS & SECTORS",
  "/events": "CATALYST & GEOPOLITICAL EVENTS",
  "/pulse": "CATALYST & GEOPOLITICAL EVENTS",
  "/transmission": "GLOBAL → INDIA TRANSMISSION MAP",
  "/exposure": "SOVEREIGN & SECTORAL EXPOSURE DESK",
  "/macro": "MACRO INDICATORS & RBI LIQUIDITY",
  "/geo-map": "GLOBAL GEOPOLITICAL RISK GLOBE",
  "/anomalies": "CROSS-ASSET & COMPANY ANOMALY SURVEILLANCE",
  "/adani-intel": "CROSS-ASSET & COMPANY ANOMALY SURVEILLANCE",
  "/investigate": "INVESTIGATION DESK · CASE FILE",
  "/evidence": "INTELLIGENCE EVIDENCE REPOSITORY",
  "/alerts": "PARAMETRIC SIGNALS & RULE ENGINE",
  "/backtest": "HISTORICAL REGIME BACKTESTER",
  "/commodities": "COMMODITIES & INDIA IMPACT TRANSMISSION",
  "/risk-radar": "MULTI-FACTOR INDIA STRESS INDEX (IMSI)",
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
  return <span className="navbar-clock" style={{ color: "var(--text-secondary)", fontSize: 10.5, fontFamily: "var(--mono)", letterSpacing: "0.04em" }}>{time}</span>;
}

export default function Navbar({ onToggleMobileNav = null }) {
  const location  = useLocation();
  const pageTitle  = PAGE_NAMES[location.pathname] || "SYSTEM TERMINAL";
  const lastUpdated = useTerminalStore((s) => s.lastUpdated);
  const wsConnected = useTerminalStore((s) => s.wsConnected);
  const marketData  = useTerminalStore((s) => s.marketData);

  const indices = marketData?.indices || {};
  const nifty = indices.nifty;
  const sensex = indices.sensex;
  const bankNifty = indices.bank_nifty;
  const vix = indices.vix;
  const usdInr = indices.usd_inr;

  return (
    <nav
      className="material-chrome"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "0 12px",
        height: 36,
        position: "sticky",
        top: 0,
        zIndex: 100,
        fontSize: 11,
      }}
    >
      {/* ── LEFT: BREADCRUMB & SESSION STATUS ── */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: "auto", flexShrink: 0 }}>
        {/* Mobile menu trigger */}
        <button
          onClick={onToggleMobileNav}
          className="mobile-nav-btn tactile-press"
          aria-label="Open Navigation Menu"
          style={{
            background: "rgba(12, 16, 24, 0.75)",
            border: "1px solid rgba(255, 255, 255, 0.08)",
            color: "var(--accent-teal)",
            fontFamily: "var(--mono)",
            fontSize: 10,
            padding: "2px 7px",
            borderRadius: 2,
            cursor: "pointer",
            display: "none",
            alignItems: "center",
            gap: 4,
          }}
        >
          <span>☰</span>
          <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: "0.04em" }}>NAV</span>
        </button>

        <div
          className="material-badge"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            padding: "2px 6px",
            borderRadius: 2,
          }}
        >
          <span style={{ width: 5, height: 5, borderRadius: "50%", background: "var(--accent-green)", flexShrink: 0 }} />
          <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-green)", letterSpacing: "0.06em" }}>NSE LIVE</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <span style={{ color: "var(--text-muted)", fontSize: 9, fontFamily: "var(--mono)", letterSpacing: "0.05em" }}>VIEW:</span>
          <span style={{ color: "var(--text-primary)", fontSize: 10.5, fontWeight: 700, fontFamily: "var(--mono)", letterSpacing: "0.03em" }}>
            {pageTitle}
          </span>
        </div>
      </div>

      {/* ── CENTER: COMPACT STREAMING TICKER STRIP ── */}
      <div
        className="navbar-ticker-strip"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          overflowX: "auto",
          scrollbarWidth: "none",
          maskImage: "linear-gradient(to right, transparent, black 12px, black calc(100% - 12px), transparent)",
          WebkitMaskImage: "linear-gradient(to right, transparent, black 12px, black calc(100% - 12px), transparent)",
          padding: "0 8px",
        }}
      >
        {nifty && (
          <div style={{ display: "flex", alignItems: "center", gap: 4, fontFamily: "var(--mono)", fontSize: 10, fontVariantNumeric: "tabular-nums" }}>
            <span style={{ color: "var(--text-muted)", fontWeight: 650, letterSpacing: "0.04em" }}>NIFTY</span>
            <span style={{ color: "var(--text-primary)", fontWeight: 700, letterSpacing: "-0.01em" }}><TickValue value={nifty.price} format={fmtIdx} /></span>
            <span style={{ color: Number(nifty.pct_change) >= 0 ? "var(--accent-green)" : "var(--accent-red)", fontSize: 9.5, letterSpacing: "-0.01em" }}>
              {Number(nifty.pct_change) >= 0 ? "+" : ""}{Number(nifty.pct_change).toFixed(2)}%
            </span>
          </div>
        )}

        {sensex && (
          <div style={{ display: "flex", alignItems: "center", gap: 4, fontFamily: "var(--mono)", fontSize: 10, fontVariantNumeric: "tabular-nums" }}>
            <span style={{ color: "var(--text-muted)", fontWeight: 650, letterSpacing: "0.04em" }}>SENSEX</span>
            <span style={{ color: "var(--text-primary)", fontWeight: 700, letterSpacing: "-0.01em" }}><TickValue value={sensex.price} format={fmtIdx} /></span>
            <span style={{ color: Number(sensex.pct_change) >= 0 ? "var(--accent-green)" : "var(--accent-red)", fontSize: 9.5, letterSpacing: "-0.01em" }}>
              {Number(sensex.pct_change) >= 0 ? "+" : ""}{Number(sensex.pct_change).toFixed(2)}%
            </span>
          </div>
        )}

        {bankNifty && (
          <div style={{ display: "flex", alignItems: "center", gap: 4, fontFamily: "var(--mono)", fontSize: 10, fontVariantNumeric: "tabular-nums" }}>
            <span style={{ color: "var(--text-muted)", fontWeight: 650, letterSpacing: "0.04em" }}>BANK</span>
            <span style={{ color: "var(--text-primary)", fontWeight: 700, letterSpacing: "-0.01em" }}><TickValue value={bankNifty.price} format={fmtIdx} /></span>
            <span style={{ color: Number(bankNifty.pct_change) >= 0 ? "var(--accent-green)" : "var(--accent-red)", fontSize: 9.5, letterSpacing: "-0.01em" }}>
              {Number(bankNifty.pct_change) >= 0 ? "+" : ""}{Number(bankNifty.pct_change).toFixed(2)}%
            </span>
          </div>
        )}

        {usdInr && (
          <div style={{ display: "flex", alignItems: "center", gap: 4, fontFamily: "var(--mono)", fontSize: 10, fontVariantNumeric: "tabular-nums" }}>
            <span style={{ color: "var(--text-muted)", fontWeight: 650, letterSpacing: "0.04em" }}>USD/INR</span>
            <span style={{ color: "var(--text-primary)", fontWeight: 700, letterSpacing: "-0.01em" }}><TickValue value={usdInr.price} format={fmt2} /></span>
            <span style={{ color: Number(usdInr.pct_change) >= 0 ? "var(--accent-red)" : "var(--accent-green)", fontSize: 9.5, letterSpacing: "-0.01em" }}>
              {Number(usdInr.pct_change) >= 0 ? "+" : ""}{Number(usdInr.pct_change).toFixed(2)}%
            </span>
          </div>
        )}

        {vix && (
          <div style={{ display: "flex", alignItems: "center", gap: 4, fontFamily: "var(--mono)", fontSize: 10, fontVariantNumeric: "tabular-nums" }}>
            <span style={{ color: "var(--text-muted)", fontWeight: 650, letterSpacing: "0.04em" }}>VIX</span>
            <span style={{ color: "var(--text-primary)", fontWeight: 700, letterSpacing: "-0.01em" }}><TickValue value={vix.price} format={fmt2} /></span>
            <span style={{ color: Number(vix.pct_change) >= 0 ? "var(--accent-red)" : "var(--accent-green)", fontSize: 9.5, letterSpacing: "-0.01em" }}>
              {Number(vix.pct_change) >= 0 ? "+" : ""}{Number(vix.pct_change).toFixed(2)}%
            </span>
          </div>
        )}
      </div>

      {/* ── RIGHT: TELEMETRY & SYSTEM SYNC ── */}
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div
          className="material-badge"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            padding: "2px 7px",
            borderRadius: 2,
          }}
        >
          <span
            style={{
              width: 5,
              height: 5,
              borderRadius: "50%",
              background: wsConnected ? "var(--accent-green)" : "var(--accent-amber)",
              display: "inline-block",
            }}
          />
          <span style={{ color: wsConnected ? "var(--accent-green)" : "var(--accent-amber)", fontSize: 9, fontWeight: 700, fontFamily: "var(--mono)", letterSpacing: "0.04em" }}>
            {wsConnected ? "WS:5s" : "HTTP:POLL"}
          </span>
        </div>

        <LiveClock />

        {lastUpdated && (
          <span className="navbar-sync-timestamp" style={{ color: "var(--text-micro)", fontSize: 8.5, fontFamily: "var(--mono)", letterSpacing: "0.02em" }}>
            SYNC {new Date(lastUpdated).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "Asia/Kolkata" })}
          </span>
        )}
      </div>
    </nav>
  );
}
