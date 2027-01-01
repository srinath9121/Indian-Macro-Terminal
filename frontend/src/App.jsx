import { BrowserRouter, Routes, Route } from "react-router-dom";
import { lazy, Suspense, useState } from "react";
import TerminalBootScreen from "./components/ui/TerminalBootScreen";
import ResearchNotice from "./components/ui/ResearchNotice";

// Eager load — always needed
import Home from "./pages/Home";

// Lazy load — only when navigated to
const Pulse        = lazy(() => import("./pages/Pulse"));
const Events       = lazy(() => import("./pages/Events"));
const Macro        = lazy(() => import("./pages/Macro"));
const Markets      = lazy(() => import("./pages/Markets"));
const GeoMap       = lazy(() => import("./pages/GeoMap"));
const Commodities  = lazy(() => import("./pages/Commodities"));
const Exposure     = lazy(() => import("./pages/Exposure"));
const RiskRadar    = lazy(() => import("./pages/RiskRadar"));
const AdaniIntel   = lazy(() => import("./pages/AdaniIntel"));
const Anomalies    = lazy(() => import("./pages/Anomalies"));
const Alerts       = lazy(() => import("./pages/Alerts"));
const Backtest     = lazy(() => import("./pages/Backtest"));
const Transmission = lazy(() => import("./pages/Transmission"));
const Investigate  = lazy(() => import("./pages/Investigate"));
const Evidence     = lazy(() => import("./pages/Evidence"));
const NotFound     = lazy(() => import("./pages/NotFound"));

/** Animated loading skeleton while lazy chunks hydrate */
function PageLoader() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "60vh",
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
      }}
    >
      <sakuga-progress label="Loading module" style={{ "--sk-progress-width": "240px" }} />
      <span
        style={{
          color: "var(--text-muted)",
          fontFamily: "var(--mono)",
          fontSize: 10,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          marginTop: 16,
        }}
      >
        Loading Module
      </span>
    </div>
  );
}

export default function App() {
  const [booted, setBooted] = useState(() => {
    if (window.location.pathname === "/macro" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return true;
    try { return sessionStorage.getItem("imt_booted") === "1"; } catch { return false; }
  });

  const handleBootReady = () => {
    try { sessionStorage.setItem("imt_booted", "1"); } catch {}
    setBooted(true);
  };

  return (
    <BrowserRouter>
      {!booted && <TerminalBootScreen onReady={handleBootReady} />}
      {booted && <ResearchNotice />}
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* CORE */}
          <Route path="/"             element={<Home />} />
          <Route path="/markets"      element={<Markets />} />
          <Route path="/events"       element={<Events />} />
          <Route path="/pulse"        element={<Pulse />} />

          {/* ANALYSIS */}
          <Route path="/transmission" element={<Transmission />} />
          <Route path="/exposure"     element={<Exposure />} />
          <Route path="/commodities"  element={<Commodities />} />
          <Route path="/macro"        element={<Macro />} />
          <Route path="/geo-map"      element={<GeoMap />} />
          <Route path="/anomalies"    element={<Anomalies />} />
          <Route path="/adani-intel"  element={<AdaniIntel />} />

          {/* INTELLIGENCE */}
          <Route path="/investigate"  element={<Investigate />} />
          <Route path="/evidence"     element={<Evidence />} />
          <Route path="/alerts"       element={<Alerts />} />
          <Route path="/risk-radar"   element={<RiskRadar />} />

          {/* RESEARCH */}
          <Route path="/backtest"     element={<Backtest />} />

          {/* FALLBACK */}
          <Route path="*"             element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

