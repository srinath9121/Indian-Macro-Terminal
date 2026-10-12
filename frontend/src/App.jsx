import { BrowserRouter, Routes, Route } from "react-router-dom";
import { lazy, Suspense } from "react";

// Eager load — always needed
import Home from "./pages/Home";
import SmoothScrollProvider from "./components/ui/SmoothScrollProvider";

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
      <div style={{ display: "flex", gap: 6 }}>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: "var(--accent-teal)",
              display: "inline-block",
              animation: `_pulse 1.2s ease-in-out ${i * 0.2}s infinite`,
            }}
          />
        ))}
      </div>
      <span
        style={{
          color: "var(--text-muted)",
          fontFamily: "var(--mono)",
          fontSize: 10,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
        }}
      >
        Loading Module
      </span>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <SmoothScrollProvider>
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
          <Route path="/geomap"       element={<GeoMap />} />
          <Route path="/anomalies"    element={<Anomalies />} />
          <Route path="/adani-intel"  element={<AdaniIntel />} />
          <Route path="/adani"        element={<AdaniIntel />} />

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
      </SmoothScrollProvider>
    </BrowserRouter>
  );
}

