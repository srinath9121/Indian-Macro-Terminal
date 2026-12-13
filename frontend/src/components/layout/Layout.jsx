import { useEffect } from "react";
import TopNav from "./TopNav";
import Footer from "./Footer";
import { useTerminalStore } from "../../store/useTerminalStore";
import { useLocation } from "react-router-dom";
import { useWebSocketFeed } from "../../hooks/useWebSocketFeed";

const ROUTE_META = {
  "/": {
    title: "India Intelligence — Home",
    desc: "Official economic releases, benchmark closes, and reproducible research on India.",
  },
  "/markets": {
    title: "India Intelligence — Markets",
    desc: "NSE benchmark indices, multi-asset order flow, delivery percentages, and F&O derivatives positioning.",
  },
  "/macro": {
    title: "India Intelligence — Macro",
    desc: "Explore dated official releases for Indian inflation, GDP growth, and RBI policy, including earlier vintages.",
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
    desc: "Illustrative research scenarios for connecting global events to Indian markets.",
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
 * Layout — Full-width canvas with double-tier top navigation.
 * No sidebar. Content gets 100% horizontal width.
 */
function LiveFeeds() {
  const startPolling = useTerminalStore((s) => s.startPolling);
  useWebSocketFeed();
  useEffect(() => {
    const id = startPolling(15000);
    return () => clearInterval(id);
  }, [startPolling]);
  return null;
}

export default function Layout({ children, noPadding = false }) {
  const location = useLocation();
  const useSavedReleases = location.pathname === "/" || location.pathname === "/macro";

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
  }, [location.pathname]);

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh", background: "var(--bg)", overflowX: "hidden" }}>
      {/* ── DOUBLE-TIER TOP NAVIGATION ── */}
      {!useSavedReleases && <LiveFeeds />}
      <TopNav />

      {/* ── FULL-WIDTH MAIN CONTENT ── */}
      <main
        key={location.pathname}
        className="page-enter"
        style={{
          ...(noPadding
            ? { padding: 0, height: "calc(100vh - 74px)", maxHeight: "calc(100vh - 74px)", overflow: "hidden" }
            : { padding: "10px 16px", flex: 1 }),
          width: "100%",
          maxWidth: "100%",
          boxSizing: "border-box",
        }}
      >
        {children}
      </main>

      {!noPadding && <Footer />}
    </div>
  );
}
