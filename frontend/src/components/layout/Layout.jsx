import { useState, useEffect } from "react";
import Navbar from "./Navbar";
import SidebarNav from "./SidebarNav";
import Footer from "./Footer";
import { useTerminalStore } from "../../store/useTerminalStore";
import { useLocation } from "react-router-dom";
import { useWebSocketFeed } from "../../hooks/useWebSocketFeed";

const ROUTE_META = {
  "/": {
    title: "India Intelligence — Home",
    desc: "Real-time market pulse, sovereign risk gauges, and regime detection for Indian financial markets.",
  },
  "/markets": {
    title: "India Intelligence — Markets",
    desc: "NSE benchmark indices, multi-asset order flow, delivery percentages, and F&O derivatives positioning.",
  },
  "/macro": {
    title: "India Intelligence — Macro",
    desc: "Macro-economic indicators, G-Sec sovereign yield curve, RBI policy rates, and systemic liquidity.",
  },
  "/transmission": {
    title: "India Intelligence — Transmission",
    desc: "Deterministic 7-stage economic transmission topology tracking global catalyst impacts on Indian sectors.",
  },
  "/commodities": {
    title: "India Intelligence — Commodities",
    desc: "Global energy, precious, and industrial metals pricing with empirical India import cost transmission.",
  },
  "/anomalies": {
    title: "India Intelligence — Anomalies",
    desc: "Cross-asset anomaly surveillance matrix with multiple-testing correction and delivery volume z-scores.",
  },
  "/investigate": {
    title: "India Intelligence — AI Investigator",
    desc: "Hypothesis testing, evidentiary retrieval, contradiction resolution, and cross-source intelligence synthesis.",
  },
  "/exposure": {
    title: "India Intelligence — Exposure Desk",
    desc: "Point-in-time audited corporate fundamentals, commodity factor sensitivities, and sectoral exposures.",
  },
  "/geo-map": {
    title: "India Intelligence — Global Risk",
    desc: "Global geopolitical event tracking, active trade route arcs, and spillover transmission channels.",
  },
  "/events": {
    title: "India Intelligence — Catalyst Feed",
    desc: "Geopolitical and regulatory event surveillance radar with deterministic transmission chain mapping.",
  },
  "/pulse": {
    title: "India Intelligence — Market Pulse",
    desc: "Composite market bias, institutional flow tracking, and ecosystem health overview.",
  },
  "/adani-intel": {
    title: "India Intelligence — Adani Intel",
    desc: "Forensic ecosystem surveillance, debt exposure, and causal transmission tracking.",
  },
  "/evidence": {
    title: "India Intelligence — Evidence Vault",
    desc: "Immutable intelligence evidence repository, citation lineages, and corporate disclosure filings.",
  },
  "/alerts": {
    title: "India Intelligence — Live Alerts",
    desc: "Parametric rule engine and real-time surveillance threshold monitoring across Indian assets.",
  },
  "/backtest": {
    title: "India Intelligence — Backtester",
    desc: "Historical regime backtesting and forensic event scenario validation for empirical models.",
  },
  "/risk-radar": {
    title: "India Intelligence — Risk Radar",
    desc: "Multi-factor India Stress Index (IMSI) composite score and systemic vulnerability indicators.",
  },
};

/**
 * Layout — wraps every page.
 * Starts data polling on mount.
 * Option 3: Collapsible Left Sidebar Rail + Top status bar + Terminal Footer.
 */
export default function Layout({ children, noPadding = false }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const startPolling = useTerminalStore((s) => s.startPolling);
  const location = useLocation();

  // PRIMARY data feed: WebSocket push from backend
  useWebSocketFeed();

  useEffect(() => {
    const id = startPolling(15000);
    return () => clearInterval(id);
  }, []);

  // Synchronize route-specific document title & meta description
  useEffect(() => {
    const meta = ROUTE_META[location.pathname] || {
      title: "India Intelligence — Terminal",
      desc: "Institutional economic, transmission, and market intelligence terminal for Indian markets.",
    };
    document.title = meta.title;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute("content", meta.desc);
    }
    setMobileOpen(false); // Close mobile drawer when route changes
  }, [location.pathname]);

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "var(--bg)", overflowX: "hidden" }}>
      {/* ── OPTION 3: VERTICAL LEFT SIDEBAR ── */}
      <SidebarNav
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />

      {/* ── RIGHT MAIN CONTENT AREA ── */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        <Navbar onToggleMobileNav={() => setMobileOpen(true)} />
        <main
          key={location.pathname}
          className="page-enter"
          style={{
            ...(noPadding
              ? { padding: 0, height: "calc(100vh - 42px - 28px)", maxHeight: "calc(100vh - 42px - 28px)", overflow: "hidden" }
              : { padding: "10px 12px" }),
            flex: 1,
            width: "100%",
            maxWidth: "100%",
            boxSizing: "border-box",
          }}
        >
          {children}
        </main>
        <Footer />
      </div>
    </div>
  );
}

