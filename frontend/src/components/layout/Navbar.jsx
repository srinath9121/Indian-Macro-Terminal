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
      style={{
        background: "#090c12",
        borderBottom: "1px solid var(--border-default)",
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
          className="mobile-nav-btn"
          aria-label="Open Navigation Menu"
          style={{
            background: "#0c1018",
            border: "1px solid var(--border-default)",
            color: "var(--accent-teal)",
            fontFamily: "var(--mono)",
            fontSize: 10,
            padding: "2px 6px",
            borderRadius: 2,
            cursor: "pointer",
            display: "none",
            alignItems: "center",
            gap: 4,
          }}
        >
          <span>☰</span>
          <span style={{ fontSize: 9, fontWeight: 700 }}>NAV</span>
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 5, padding: "2px 5px", background: "#06080c", border: "1px solid #1a2230", borderRadius: 2 }}>
          <span style={{ width: 5, height: 5, borderRadius: "50%", background: "var(--accent-green)" }} />
          <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-green)", letterSpacing: "0.05em" }}>NSE LIVE</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <span style={{ color: "var(--text-muted)", fontSize: 9.5, fontFamily: "var(--mono)" }}>VIEW:</span>
          <span style={{ color: "var(--text-primary)", fontSize: 10.5, fontWeight: 700, fontFamily: "var(--mono)", letterSpacing: "0.02em" }}>
            {pageTitle}
          </span>
        </div>
      </div>

      {/* ── CENTER: COMPACT STREAMING TICKER STRIP ── */}
      <div className="navbar-ticker-strip" style={{ display: "flex", alignItems: "center", gap: 14, overflowX: "auto", scrollbarWidth: "none" }}>
        {nifty && (
          <div style={{ display: "flex", alignItems: "center", gap: 4, fontFamily: "var(--mono)", fontSize: 10 }}>
            <span style={{ color: "var(--text-muted)", fontWeight: 600 }}>NIFTY</span>
            <span style={{ color: "var(--text-primary)", fontWeight: 700 }}><TickValue value={nifty.price} format={fmtIdx} /></span>
            <span style={{ color: Number(nifty.pct_change) >= 0 ? "var(--accent-green)" : "var(--accent-red)", fontSize: 9.5 }}>
              {Number(nifty.pct_change) >= 0 ? "+" : ""}{Number(nifty.pct_change).toFixed(2)}%
            </span>
          </div>
        )}

        {sensex && (
          <div style={{ display: "flex", alignItems: "center", gap: 4, fontFamily: "var(--mono)", fontSize: 10 }}>
            <span style={{ color: "var(--text-muted)", fontWeight: 600 }}>SENSEX</span>
            <span style={{ color: "var(--text-primary)", fontWeight: 700 }}><TickValue value={sensex.price} format={fmtIdx} /></span>
            <span style={{ color: Number(sensex.pct_change) >= 0 ? "var(--accent-green)" : "var(--accent-red)", fontSize: 9.5 }}>
              {Number(sensex.pct_change) >= 0 ? "+" : ""}{Number(sensex.pct_change).toFixed(2)}%
            </span>
          </div>
        )}

        {bankNifty && (
          <div style={{ display: "flex", alignItems: "center", gap: 4, fontFamily: "var(--mono)", fontSize: 10 }}>
            <span style={{ color: "var(--text-muted)", fontWeight: 600 }}>BANK</span>
            <span style={{ color: "var(--text-primary)", fontWeight: 700 }}><TickValue value={bankNifty.price} format={fmtIdx} /></span>
            <span style={{ color: Number(bankNifty.pct_change) >= 0 ? "var(--accent-green)" : "var(--accent-red)", fontSize: 9.5 }}>
              {Number(bankNifty.pct_change) >= 0 ? "+" : ""}{Number(bankNifty.pct_change).toFixed(2)}%
            </span>
          </div>
        )}

        {usdInr && (
          <div style={{ display: "flex", alignItems: "center", gap: 4, fontFamily: "var(--mono)", fontSize: 10 }}>
            <span style={{ color: "var(--text-muted)", fontWeight: 600 }}>USD/INR</span>
            <span style={{ color: "var(--text-primary)", fontWeight: 700 }}><TickValue value={usdInr.price} format={fmt2} /></span>
            <span style={{ color: Number(usdInr.pct_change) >= 0 ? "var(--accent-red)" : "var(--accent-green)", fontSize: 9.5 }}>
              {Number(usdInr.pct_change) >= 0 ? "+" : ""}{Number(usdInr.pct_change).toFixed(2)}%
            </span>
          </div>
        )}

        {vix && (
          <div style={{ display: "flex", alignItems: "center", gap: 4, fontFamily: "var(--mono)", fontSize: 10 }}>
            <span style={{ color: "var(--text-muted)", fontWeight: 600 }}>VIX</span>
            <span style={{ color: "var(--text-primary)", fontWeight: 700 }}><TickValue value={vix.price} format={fmt2} /></span>
            <span style={{ color: Number(vix.pct_change) >= 0 ? "var(--accent-red)" : "var(--accent-green)", fontSize: 9.5 }}>
              {Number(vix.pct_change) >= 0 ? "+" : ""}{Number(vix.pct_change).toFixed(2)}%
            </span>
          </div>
        )}
      </div>

      {/* ── RIGHT: TELEMETRY & SYSTEM SYNC ── */}
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 5, background: "#07090d", padding: "2px 6px", borderRadius: 2, border: "1px solid var(--border-default)" }}>
          <span
            style={{
              width: 5,
              height: 5,
              borderRadius: "50%",
              background: wsConnected ? "var(--accent-green)" : "var(--accent-amber)",
              display: "inline-block",
            }}
          />
          <span style={{ color: wsConnected ? "var(--accent-green)" : "var(--accent-amber)", fontSize: 9, fontWeight: 700, fontFamily: "var(--mono)" }}>
            {wsConnected ? "WS:5s" : "HTTP:POLL"}
          </span>
        </div>

        <LiveClock />

        {lastUpdated && (
          <span className="navbar-sync-timestamp" style={{ color: "var(--text-micro)", fontSize: 8.5, fontFamily: "var(--mono)" }}>
            SYNC {new Date(lastUpdated).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "Asia/Kolkata" })}
          </span>
        )}
      </div>
    </nav>
  );
}
