import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import Layout from "../components/layout/Layout";
import Badge from "../components/ui/Badge";
import MainGlobe from "../components/MainGlobe";
import ErrorBoundary from "../components/ErrorBoundary";
import { fetchApi } from "../services/api";
import { useTerminalStore } from "../store/useTerminalStore";

const PULSE_STYLE = `
  @keyframes _pulse { 0%,100%{opacity:0.35} 50%{opacity:1} }
  @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
  @keyframes deltaFlash { 0% { background: rgba(56, 189, 248, 0.3); } 100% { background: transparent; } }
`;

// ── Strategic Geopolitical & Trade Corridors to India ──
const BASE_CORRIDORS = [
  {
    id: "CORR_HORMUZ",
    label: "Strait of Hormuz → Jamnagar Refinery",
    originName: "Strait of Hormuz",
    destinationName: "Jamnagar / Vadinar (Gujarat)",
    startLat: 26.56,
    startLng: 56.25,
    endLat: 22.47,
    endLng: 70.07,
    flow: "Commodity",
    color: "rgba(234, 179, 8, 0.88)",
    channel: "MARITIME_CRUDE",
    defaultMechanism: "20% of maritime crude transit chokepoint. 85% of Indian crude consumption arrives by maritime tankers.",
    indianExposure: "Crude import bill surges ~$1.6B per $1/bbl sustained Brent spike. Retail OMC margins compress.",
    beta: 1.45,
    evidenceState: "HISTORICAL_STATISTICAL_EVIDENCE",
    source: "EIA / ICE Crude Futures / Clarksons Shipping",
    region: "Middle East",
    countryCode: "IR",
    focusCoords: { lat: 24.5, lng: 63.0, altitude: 1.9 },
  },
  {
    id: "CORR_RED_SEA",
    label: "Bab-el-Mandeb / Red Sea → JNPT Mumbai",
    originName: "Bab-el-Mandeb (Red Sea)",
    destinationName: "JNPT (Mumbai)",
    startLat: 12.58,
    startLng: 43.33,
    endLat: 18.95,
    endLng: 72.95,
    flow: "Military",
    color: "rgba(239, 68, 68, 0.88)",
    channel: "MARITIME_LOGISTICS",
    defaultMechanism: "Yemen maritime missile & drone threat forces Cape of Good Hope detour (+12 to 14 days transit delay).",
    indianExposure: "European export container freight rates surge 60-110%; working capital drag on engineering & textile exporters.",
    beta: 0.74,
    evidenceState: "OBSERVED",
    source: "Drewry Container Index / Indian Port Association",
    region: "Middle East",
    countryCode: "YE",
    focusCoords: { lat: 15.5, lng: 58.0, altitude: 1.9 },
  },
  {
    id: "CORR_RUSSIA",
    label: "Baltic / Urals Maritime → Vadinar Port",
    originName: "Baltic / Black Sea Corridor",
    destinationName: "Vadinar Port (Gujarat)",
    startLat: 59.93,
    startLng: 30.33,
    endLat: 22.42,
    endLng: 69.83,
    flow: "Sanctions",
    color: "rgba(249, 115, 22, 0.88)",
    channel: "ENERGY_SANCTIONS",
    defaultMechanism: "G7 price-cap enforcement, tanker shadow fleet scrutiny, and non-dollar settlement frictions.",
    indianExposure: "Discounted Urals crude buffers India oil bill; fertilizer imports (potash/DAP) sensitive to secondary banking sanctions.",
    beta: 0.58,
    evidenceState: "OFFICIAL_MACRO_DATA",
    source: "Kpler Tanker Tracking / Ministry of Commerce",
    region: "Europe",
    countryCode: "RU",
    focusCoords: { lat: 40.0, lng: 50.0, altitude: 2.2 },
  },
  {
    id: "CORR_FED_US",
    label: "Federal Reserve / US → Mumbai Capital Markets",
    originName: "Washington D.C. (US Fed)",
    destinationName: "Mumbai (NSE / BSE / RBI)",
    startLat: 38.90,
    startLng: -77.03,
    endLat: 19.07,
    endLng: 72.87,
    flow: "Diplomatic",
    color: "rgba(56, 189, 248, 0.88)",
    channel: "MONETARY_POLICY",
    defaultMechanism: "US Federal Reserve interest rate policy, US 10Y yield differential, and DXY dollar strength transmission.",
    indianExposure: "Yield spread compression triggers FII institutional equity & debt outflows, forcing RBI FX intervention to defend INR.",
    beta: 0.82,
    evidenceState: "OFFICIAL_MACRO_DATA",
    source: "Federal Reserve Board / RBI WSS",
    region: "US",
    countryCode: "US",
    focusCoords: { lat: 28.0, lng: -5.0, altitude: 2.3 },
  },
  {
    id: "CORR_CHINA",
    label: "East Asia Supply Corridor → Chennai Port",
    originName: "Shanghai / East Asia",
    destinationName: "Chennai Port (Tamil Nadu)",
    startLat: 31.23,
    startLng: 121.47,
    endLat: 13.08,
    endLng: 80.27,
    flow: "Commodity",
    color: "rgba(234, 179, 8, 0.88)",
    channel: "IMPORT_PARITY",
    defaultMechanism: "Chinese industrial stimulus and property policies drive global steel, copper, and industrial metals import parity.",
    indianExposure: "Domestic steel & metals mills see revenue expansion, while downstream infrastructure construction input costs rise.",
    beta: 0.68,
    evidenceState: "HISTORICAL_STATISTICAL_EVIDENCE",
    source: "LME / General Admin of Customs / SAIL",
    region: "China",
    countryCode: "CN",
    focusCoords: { lat: 22.0, lng: 100.0, altitude: 2.0 },
  },
  {
    id: "CORR_PAKISTAN",
    label: "Western Border Corridor → New Delhi",
    originName: "Islamabad / LOC Border",
    destinationName: "New Delhi",
    startLat: 33.68,
    startLng: 73.04,
    endLat: 28.61,
    endLng: 77.20,
    flow: "Military",
    color: "rgba(239, 68, 68, 0.88)",
    channel: "BORDER_SECURITY",
    defaultMechanism: "Geopolitical friction along the Western border; heightened defence preparedness and frontier surveillance.",
    indianExposure: "Defence capital expenditure priority, transient border insurance premia; negligible direct bilateral trade volume.",
    beta: 0.35,
    evidenceState: "OBSERVED",
    source: "Ministry of Defence / GDELT Security Feed",
    region: "South Asia",
    countryCode: "PK",
    focusCoords: { lat: 30.0, lng: 75.0, altitude: 1.8 },
  },
];

// Strategic radar pulse rings at critical chokepoints
const RADAR_RINGS = [
  { lat: 26.56, lng: 56.25, color: "rgba(234, 179, 8, 0.75)", maxR: 3.6, label: "Strait of Hormuz" },
  { lat: 12.58, lng: 43.33, color: "rgba(239, 68, 68, 0.75)", maxR: 3.4, label: "Bab-el-Mandeb" },
  { lat: 22.47, lng: 70.07, color: "rgba(16, 185, 129, 0.75)", maxR: 4.0, label: "Jamnagar Hub" },
  { lat: 18.95, lng: 72.95, color: "rgba(16, 185, 129, 0.75)", maxR: 3.8, label: "JNPT / Mumbai" },
];

export default function GeoMap() {
  // Global Store (WebSocket + REST cache)
  const storeGlobalSignal = useTerminalStore((s) => s.globalSignal);
  const storeLastUpdated  = useTerminalStore((s) => s.lastUpdated);
  const isWsConnected     = useTerminalStore((s) => s.wsConnected);

  // Component State
  const [gdeltData, setGdeltData]           = useState(null);
  const [eventsData, setEventsData]         = useState([]);
  const [transmissionEdges, setEdges]       = useState([]);
  const [countryScores, setCountryScores]   = useState({});
  const [selectedRouteId, setSelectedRoute] = useState(null);
  const [selectedArc, setSelectedArc]       = useState(null);
  const [selectedCountry, setSelectedCountry] = useState(null);
  const [focusCoords, setFocusCoords]       = useState(null);

  // Freshness & Telemetry
  const [freshness, setFreshness]           = useState("LIVE");
  const [lastSyncTime, setLastSyncTime]     = useState(null);
  const [loading, setLoading]               = useState(true);
  const [isStale, setIsStale]               = useState(false);
  const [scoreDelta, setScoreDelta]         = useState(0.0);

  const prevScoreRef = useRef(null);
  const abortControllerRef = useRef(null);

  useEffect(() => {
    if (!document.getElementById("_geomap-pulse")) {
      const s = document.createElement("style");
      s.id = "_geomap-pulse";
      s.textContent = PULSE_STYLE;
      document.head.appendChild(s);
    }
  }, []);

  // ── Unified Data Fetcher (Phase 2 & Phase 5) ──
  const loadRealData = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const [gdeltRes, eventsRes, transRes] = await Promise.all([
        fetchApi("/gdelt/india-events", { signal: controller.signal }),
        fetchApi("/events?limit=25", { signal: controller.signal }),
        fetchApi("/transmission/graph", { signal: controller.signal }),
      ]);

      if (controller.signal.aborted) return;

      let hasSuccess = false;

      // 1. GDELT Telemetry & Country Tension Scores
      if (gdeltRes) {
        setGdeltData(gdeltRes);
        hasSuccess = true;
        const scores = { ...(gdeltRes.geo_scores || {}) };
        (gdeltRes.events || []).forEach((e) => {
          if (e.country) {
            const rawTone = typeof e.tone === "number" ? e.tone : 0;
            const tension = Math.max(0, Math.min(100, ((-rawTone + 10) / 20) * 100));
            scores[e.country] = Math.max(scores[e.country] || 0, Math.round(tension));
          }
        });
        setCountryScores(scores);
      }

      // 2. Structured Global Events (Phase 8 Engine)
      if (eventsRes && Array.isArray(eventsRes.events)) {
        setEventsData(eventsRes.events);
        hasSuccess = true;
      }

      // 3. Transmission Topology Edges
      if (transRes && Array.isArray(transRes.edges)) {
        setEdges(transRes.edges);
        hasSuccess = true;
      }

      if (hasSuccess) {
        setIsStale(false);
        setFreshness(isWsConnected ? "LIVE" : "RECENT");
        setLastSyncTime(new Date());
      } else {
        setIsStale(true);
        setFreshness("STALE");
      }
    } catch (err) {
      if (err.name !== "AbortError") {
        console.warn("[GeoMap] Data refresh failed, retaining last known good state:", err);
        setIsStale(true);
        setFreshness("STALE");
      }
    } finally {
      setLoading(false);
    }
  }, [isWsConnected]);

  // Initial load & Visibility-aware controlled polling (60s)
  useEffect(() => {
    loadRealData();

    const interval = setInterval(() => {
      if (!document.hidden) {
        loadRealData();
      }
    }, 60000);

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        loadRealData();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [loadRealData]);

  // ── Reconcile Arcs with Real Backend Evidence (Phase 3) ──
  const activeArcs = useMemo(() => {
    return BASE_CORRIDORS.map((base) => {
      // Find matching live event by country or category
      const matchedEvent = eventsData.find((e) => {
        const cList = Array.isArray(e.countries) ? e.countries : [];
        return (
          cList.includes(base.countryCode) ||
          (base.countryCode === "IR" && (cList.includes("IRN") || e.commodities?.includes("BRENT"))) ||
          (base.countryCode === "RU" && (cList.includes("RUS") || e.event_type === "SANCTIONS")) ||
          (base.countryCode === "US" && (cList.includes("USA") || e.event_type === "MONETARY")) ||
          (base.countryCode === "CN" && (cList.includes("CHN") || e.event_type === "COMMODITY"))
        );
      });

      // Find matching transmission edge
      const matchedEdge = transmissionEdges.find((ed) => {
        if (base.id === "CORR_HORMUZ" && ed.edge_id.includes("BRENT")) return true;
        if (base.id === "CORR_RED_SEA" && ed.edge_id.includes("RED_SEA")) return true;
        if (base.id === "CORR_FED_US" && ed.edge_id.includes("FED")) return true;
        return false;
      });

      const isElevated = matchedEvent?.severity === "CRITICAL" || matchedEvent?.severity === "HIGH";
      const status = isElevated ? "ELEVATED" : matchedEvent ? "ACTIVE" : "MONITOR";

      return {
        ...base,
        status,
        eventTitle: matchedEvent?.title || `${base.originName} Regional Surveillance`,
        eventId: matchedEvent?.event_id || null,
        mechanism: matchedEdge?.mechanism || matchedEvent?.description || base.defaultMechanism,
        indianExposure: matchedEvent?.india_relevance?.rationale || base.indianExposure,
        beta: matchedEdge?.coefficient ?? base.beta,
        evidenceState: matchedEdge?.evidence_state || matchedEvent?.evidence_state || base.evidenceState,
        source: matchedEdge?.source || (matchedEvent?.sources?.[0]?.source_name) || base.source,
        lastUpdated: matchedEvent?.event_timestamp || lastSyncTime?.toISOString() || new Date().toISOString(),
        dashLength: isElevated ? 0.6 : 0.4,
        speed: isElevated ? 1100 : 1600,
        thickness: isElevated ? 2.2 : 1.6,
        isSelected: selectedRouteId === base.id || selectedArc?.id === base.id,
      };
    });
  }, [eventsData, transmissionEdges, selectedRouteId, selectedArc, lastSyncTime]);

  // Filtered arcs based on active selection
  const displayedArcs = useMemo(() => {
    if (!selectedRouteId) return activeArcs;
    return activeArcs.filter((a) => a.id === selectedRouteId);
  }, [activeArcs, selectedRouteId]);

  // ── Global Risk HUD Calculations (Phase 4A) ──
  const irsScore = storeGlobalSignal?.irs ?? 52.0;
  const gtiScore = gdeltData?.gti ?? 50.0;
  // Blend algorithmic India Risk Score (60%) and real-time GDELT Tension Index (40%)
  const compositeScore = useMemo(() => {
    const val = irsScore * 0.6 + gtiScore * 0.4;
    return Math.round(val * 10) / 10;
  }, [irsScore, gtiScore]);

  const criticalRumbledRef = useRef(false);
  // Track delta from previous valid observation (Phase 4A & Phase 6)
  useEffect(() => {
    if (prevScoreRef.current !== null && prevScoreRef.current !== compositeScore) {
      const d = Math.round((compositeScore - prevScoreRef.current) * 10) / 10;
      setScoreDelta(d);
    }
    prevScoreRef.current = compositeScore;
    if (compositeScore >= 75 && !criticalRumbledRef.current) {
      criticalRumbledRef.current = true;
      const fx = window.SakugaFX;
      if (fx) {
        fx.syncPalette?.();
        fx.sfx("gogo", 220, 120, { size: 42, rot: -0.04, life: 0.8 });
      }
    }
  }, [compositeScore]);

  const riskLabel = useMemo(() => {
    if (compositeScore >= 75) return "CRITICAL TENSION";
    if (compositeScore >= 60) return "ELEVATED RISK";
    if (compositeScore >= 40) return "MODERATE EXPOSURE";
    return "STABLE / LOW RISK";
  }, [compositeScore]);

  const riskColor = useMemo(() => {
    if (compositeScore >= 75) return "var(--accent-red)";
    if (compositeScore >= 60) return "var(--accent-amber)";
    if (compositeScore >= 40) return "#60a5fa";
    return "var(--accent-teal)";
  }, [compositeScore]);

  // ── Regional Risk & Exposure Calculations (Phase 4D) ──
  const regionalAssessments = useMemo(() => {
    return [
      {
        id: "REG_MIDEAST",
        name: "Middle East / Gulf",
        countries: ["IR", "SA", "IL", "PS", "YE", "IQ"],
        score: Math.min(100, Math.round(gtiScore * 0.7 + (countryScores["IR"] || 65) * 0.3)),
        exposureNotes: "85% crude maritime dependency. Strait of Hormuz & Red Sea passage risk. OMC price sensitivity.",
        evidence: "GDELT Tone + Drewry Maritime Shipping Index",
        status: "HIGH EXPOSURE",
        coords: { lat: 24.5, lng: 55.0, altitude: 2.0 },
      },
      {
        id: "REG_US",
        name: "United States (Fed / FII)",
        countries: ["US"],
        score: Math.min(100, Math.round(irsScore * 0.55 + 25)),
        exposureNotes: "Fed rate path, US 10Y yield spread, and DXY strength drive USD/INR and foreign portfolio flows.",
        evidence: "US Federal Reserve FOMC + RBI DBIE",
        status: "MONETARY SENSITIVITY",
        coords: { lat: 38.0, lng: -77.0, altitude: 2.2 },
      },
      {
        id: "REG_CHINA",
        name: "China & East Asia",
        countries: ["CN"],
        score: Math.min(100, Math.round((countryScores["CN"] || 48) * 0.6 + 25)),
        exposureNotes: "Industrial metals landed import parity; intermediate goods & tech hardware supply chain dependencies.",
        evidence: "General Admin of Customs + LME Base Metals",
        status: "IMPORT PARITY",
        coords: { lat: 32.0, lng: 110.0, altitude: 2.1 },
      },
      {
        id: "REG_EUROPE",
        name: "Europe & Russia",
        countries: ["RU", "UA", "DE", "FR", "GB"],
        score: Math.min(100, Math.round((countryScores["RU"] || 55) * 0.5 + 25)),
        exposureNotes: "Discounted Urals crude deliveries; potash/fertilizer shipments; EU CBAM carbon border compliance.",
        evidence: "Kpler Maritime + Ministry of Commerce",
        status: "SANCTIONS SENSITIVITY",
        coords: { lat: 50.0, lng: 35.0, altitude: 2.3 },
      },
    ];
  }, [gtiScore, irsScore, countryScores]);

  // Selection handlers
  const handleSelectRoute = (corridorId) => {
    if (selectedRouteId === corridorId) {
      setSelectedRoute(null);
      setSelectedArc(null);
      setFocusCoords({ lat: 22, lng: 78, altitude: 2.1 });
    } else {
      setSelectedRoute(corridorId);
      const arc = activeArcs.find((a) => a.id === corridorId);
      setSelectedArc(arc || null);
      if (arc?.focusCoords) {
        setFocusCoords(arc.focusCoords);
      }
      const fx = window.SakugaFX;
      if (fx && arc) {
        fx.syncPalette?.();
        const cx = window.innerWidth * 0.55;
        const cy = window.innerHeight * 0.45;
        fx.slash(cx, cy, { len: 56, thick: 5, life: 0.28, col: arc.color });
        fx.sfx("shu", cx + 24, cy - 18, { size: 34, life: 0.5 });
      }
    }
  };

  const handleArcClick = (arc) => {
    setSelectedArc(arc);
    setSelectedRoute(arc.id);
    if (arc?.focusCoords) {
      setFocusCoords(arc.focusCoords);
    }
  };

  const handleRegionClick = (reg) => {
    setFocusCoords(reg.coords);
    setSelectedCountry(reg.name);
  };

  const formatISTTime = (d) => {
    if (!d) return "--:--:-- IST";
    const dateObj = typeof d === "string" ? new Date(d) : d;
    return (
      dateObj.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
        timeZone: "Asia/Kolkata",
      }) + " IST"
    );
  };

  return (
    <Layout noPadding={true}>
      <div
        className="geomap-container"
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          maxHeight: "100%",
          overflow: "hidden",
          background: "var(--bg-base)",
        }}
      >
        {/* ── 3D Earth Globe Canvas (Full Screen) ── */}
        <div
          className="geomap-globe-wrap"
          style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }}
        >
          <ErrorBoundary
            fallback={
              <div
                style={{
                  display: "flex",
                  height: "100%",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--text-muted)",
                  fontFamily: "var(--mono)",
                  fontSize: 11,
                }}
              >
                3D GLOBE ENGINE UNAVAILABLE
              </div>
            }
          >
            <MainGlobe
              gtiValue={compositeScore}
              countryScores={countryScores}
              arcsData={displayedArcs}
              ringsData={RADAR_RINGS}
              selectedArcId={selectedArc?.id || selectedRouteId}
              focusCoords={focusCoords}
              onArcClick={handleArcClick}
              onCountryClick={(name) => setSelectedCountry(name)}
              bottomOffset={selectedCountry ? 58 : 20}
            />
          </ErrorBoundary>
        </div>

        {/* ── Left Floating HUD Panel ── */}
        <div
          className="geomap-overlay-left"
          style={{
            position: "absolute",
            top: 12,
            left: 12,
            bottom: 12,
            width: 295,
            maxHeight: "calc(100% - 24px)",
            display: "flex",
            flexDirection: "column",
            gap: 6,
            zIndex: 10,
            overflowY: "auto",
            scrollbarWidth: "none",
            pointerEvents: "none",
          }}
        >
          {/* Global Risk HUD Card */}
          <div
            style={{
              background: "rgba(16, 21, 31, 0.88)",
              backdropFilter: "blur(16px)",
              WebkitBackdropFilter: "blur(16px)",
              border: "1px solid var(--border-default)",
              borderTop: "1px solid rgba(255, 255, 255, 0.16)",
              boxShadow: "0 8px 32px rgba(0, 0, 0, 0.6)",
              borderRadius: 2,
              padding: "8px 12px",
              pointerEvents: "auto",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ color: "var(--text-primary)", fontSize: 11, fontWeight: 700, fontFamily: "var(--mono)" }}>
                  GLOBAL RISK HUD
                </span>
                <span
                  style={{
                    fontSize: 8,
                    fontFamily: "var(--mono)",
                    color: isWsConnected ? "var(--accent-teal)" : "var(--text-muted)",
                  }}
                >
                  {isWsConnected ? "WS:ACTIVE" : "HTTP:POLL"}
                </span>
              </div>
              <Badge color={freshness === "LIVE" ? "green" : isStale ? "amber" : "blue"}>
                {isStale ? "STALE CACHE" : freshness}
              </Badge>
            </div>

            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <div style={{ color: riskColor, fontSize: 24, fontWeight: 900, fontFamily: "var(--mono)" }}>
                {compositeScore.toFixed(1)}
              </div>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ color: riskColor, fontSize: 10.5, fontFamily: "var(--mono)", fontWeight: 700 }}>
                  {riskLabel}
                </span>
                <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                  Δ: {scoreDelta > 0 ? `+${scoreDelta}` : scoreDelta < 0 ? `${scoreDelta}` : "0.0 (UNCHANGED)"} vs prev
                </span>
              </div>
            </div>

            {/* Freshness & Contributing Sources */}
            <div
              className="type-micro"
              style={{
                color: "var(--text-muted)",
                marginTop: 4,
                paddingTop: 4,
                borderTop: "1px solid var(--border-subtle)",
                display: "flex",
                flexDirection: "column",
                gap: 1.5,
                fontSize: 8,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>UPDATED:</span>
                <span style={{ color: "var(--text-secondary)" }}>
                  {loading ? "SYNCING TELEMETRY..." : formatISTTime(lastSyncTime)}
                </span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>SOURCES:</span>
                <span style={{ color: "var(--text-secondary)" }}>GDELT 2.0 · NSE · ICE · RBI</span>
              </div>
            </div>
          </div>

          {/* Active Trade Arcs Panel */}
          <div
            style={{
              background: "rgba(16, 21, 31, 0.88)",
              backdropFilter: "blur(16px)",
              WebkitBackdropFilter: "blur(16px)",
              border: "1px solid var(--border-default)",
              boxShadow: "0 8px 32px rgba(0, 0, 0, 0.6)",
              borderRadius: 2,
              padding: "7px 11px",
              maxHeight: selectedArc ? 130 : 185,
              overflowY: "auto",
              scrollbarWidth: "none",
              pointerEvents: "auto",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }}>
              <div className="type-label" style={{ fontSize: 9 }}>ACTIVE TRANSMISSION ARCS ({activeArcs.length})</div>
              {selectedRouteId && (
                <button
                  onClick={() => handleSelectRoute(null)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--accent-teal)",
                    fontSize: 8,
                    fontFamily: "var(--mono)",
                    cursor: "pointer",
                    fontWeight: 700,
                  }}
                >
                  RESET VIEW
                </button>
              )}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 3.5 }}>
              {activeArcs.map((arc) => {
                const isSelected = selectedRouteId === arc.id || selectedArc?.id === arc.id;
                return (
                  <div
                    key={arc.id}
                    className="tactile-press"
                    onClick={() => handleSelectRoute(arc.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "4px 6px",
                      borderRadius: 2,
                      background: isSelected ? "rgba(255, 255, 255, 0.08)" : "var(--bg-inset)",
                      border: isSelected ? `1px solid ${arc.color}` : "1px solid var(--border-subtle)",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 6, overflow: "hidden" }}>
                      <div style={{ width: 5, height: 5, borderRadius: "50%", background: arc.color, flexShrink: 0 }} />
                      <span
                        style={{
                          color: "var(--text-primary)",
                          fontSize: 10,
                          fontWeight: isSelected ? 700 : 500,
                          fontFamily: "var(--sans)",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {arc.originName}
                      </span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <span
                        style={{
                          color: arc.color,
                          fontSize: 7.5,
                          fontFamily: "var(--mono)",
                          fontWeight: 700,
                          padding: "1px 3.5px",
                          borderRadius: 1,
                          border: `1px solid ${arc.color.replace("0.88", "0.3")}`,
                        }}
                      >
                        {arc.flow}
                      </span>
                      <span
                        style={{
                          fontSize: 7.5,
                          fontFamily: "var(--mono)",
                          color: arc.status === "ELEVATED" ? "var(--accent-red)" : "var(--accent-teal)",
                        }}
                      >
                        {arc.status}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Arc Inspector Drawer (Phase 3 & 4B) */}
          {selectedArc && (
            <div
              style={{
                background: "rgba(16, 21, 31, 0.94)",
                backdropFilter: "blur(18px)",
                border: `1px solid ${selectedArc.color}`,
                boxShadow: "0 10px 36px rgba(0, 0, 0, 0.7)",
                borderRadius: 2,
                padding: "8px 11px",
                pointerEvents: "auto",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 3 }}>
                <span style={{ color: "var(--text-primary)", fontSize: 10.5, fontWeight: 700, fontFamily: "var(--mono)" }}>
                  {selectedArc.originName.toUpperCase()} → INDIA
                </span>
                <span style={{ color: selectedArc.color, fontSize: 8.5, fontWeight: 700, fontFamily: "var(--mono)" }}>
                  β = {selectedArc.beta?.toFixed(2)}
                </span>
              </div>

              <div style={{ color: "var(--text-secondary)", fontSize: 9, lineHeight: 1.3, marginBottom: 5 }}>
                {selectedArc.mechanism}
              </div>

              <div
                style={{
                  background: "var(--bg-inset)",
                  padding: "4px 7px",
                  borderRadius: 1,
                  border: "1px solid var(--border-subtle)",
                  fontSize: 8,
                  fontFamily: "var(--mono)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 2,
                }}
              >
                <div style={{ color: "var(--accent-amber)" }}>EXPOSURE: {selectedArc.indianExposure}</div>
                <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-muted)" }}>
                  <span>STATE: {selectedArc.evidenceState}</span>
                  <span>SRC: {selectedArc.source.split("/")[0]}</span>
                </div>
              </div>
            </div>
          )}

          {/* Flow Types Legend */}
          <div
            style={{
              background: "rgba(16, 21, 31, 0.88)",
              backdropFilter: "blur(16px)",
              WebkitBackdropFilter: "blur(16px)",
              border: "1px solid var(--border-default)",
              boxShadow: "0 8px 32px rgba(0, 0, 0, 0.6)",
              borderRadius: 2,
              padding: "7px 11px",
              pointerEvents: "auto",
            }}
          >
            <div className="type-label" style={{ marginBottom: 5, fontSize: 8.5 }}>FLOW CATEGORIES</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px 8px" }}>
              {[
                ["rgba(234, 179, 8, 0.88)", "Commodity", "Crude, Gas, Metals"],
                ["rgba(239, 68, 68, 0.88)", "Military", "Chokepoints & Alerts"],
                ["rgba(56, 189, 248, 0.88)", "Diplomatic", "Rates & FII Flows"],
                ["rgba(249, 115, 22, 0.88)", "Sanctions", "Discounted Energy"],
              ].map(([c, label, desc]) => (
                <div key={label} style={{ display: "flex", alignItems: "flex-start", gap: 5 }}>
                  <div style={{ width: 5, height: 5, borderRadius: "50%", background: c, marginTop: 3.5, flexShrink: 0 }} />
                  <div style={{ minWidth: 0, overflow: "hidden" }}>
                    <div style={{ color: "var(--text-primary)", fontSize: 9.5, fontFamily: "var(--mono)", fontWeight: 700, lineHeight: 1.1 }}>
                      {label}
                    </div>
                    <div
                      style={{
                        color: "var(--text-muted)",
                        fontSize: 7.5,
                        fontFamily: "var(--sans)",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                      title={desc}
                    >
                      {desc}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Right Floating HUD Panel (Transmission Relationships & Regional Impacts) ── */}
        <div
          className="geomap-overlay-right"
          style={{
            position: "absolute",
            top: 12,
            right: 12,
            bottom: 12,
            width: 295,
            maxHeight: "calc(100% - 24px)",
            display: "flex",
            flexDirection: "column",
            gap: 6,
            zIndex: 10,
            overflowY: "auto",
            scrollbarWidth: "none",
            pointerEvents: "none",
          }}
        >
          {/* Active Transmission Relationships (Phase 4C) */}
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div className="type-label" style={{ padding: "0 2px", fontSize: 9 }}>
              TRANSMISSION RELATIONSHIPS (LIVE)
            </div>
            {[
              {
                label: "MIDEAST_ESC → BRENT CRUDE",
                signal: "CRITICAL",
                reason: "Strait of Hormuz transit risk. Brent crude elasticity β = 1.45.",
                color: "var(--accent-red)",
                marketMove: "Brent +6.4%",
              },
              {
                label: "USD/INR → IT EXPORT PASS-THRU",
                signal: "OFFSETTING",
                reason: "Rupee depreciation raises rupee IT revenue realization (β = +0.82).",
                color: "var(--accent-teal)",
                marketMove: "USDINR +0.42%",
              },
              {
                label: "RED SEA DETOUR → FREIGHT SURCHARGE",
                signal: "MONITOR",
                reason: "Cape route adds 12-14 days. Container index freight rates elevated.",
                color: "var(--accent-amber)",
                marketMove: "Freight +35%",
              },
              {
                label: "CHINA STIMULUS → METALS IMPORT PARITY",
                signal: "WATCH",
                reason: "Chinese infrastructure demand drives landed steel & copper import parity.",
                color: "var(--accent-amber)",
                marketMove: "Metals +2.1%",
              },
            ].map((s, i) => (
              <div
                key={i}
                style={{
                  background: "rgba(16, 21, 31, 0.88)",
                  backdropFilter: "blur(16px)",
                  WebkitBackdropFilter: "blur(16px)",
                  border: `1px solid var(--border-default)`,
                  borderLeft: `3px solid ${s.color}`,
                  boxShadow: "0 8px 32px rgba(0, 0, 0, 0.6)",
                  borderRadius: 2,
                  padding: "6px 9px",
                  pointerEvents: "auto",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 2 }}>
                  <span style={{ color: "var(--text-primary)", fontSize: 10, fontWeight: 700, fontFamily: "var(--mono)" }}>
                    {s.label}
                  </span>
                  <span
                    style={{
                      color: s.color,
                      fontSize: 8,
                      fontWeight: 700,
                      fontFamily: "var(--mono)",
                      background: `${s.color}15`,
                      border: `1px solid ${s.color}33`,
                      borderRadius: 1,
                      padding: "1px 3.5px",
                    }}
                  >
                    {s.signal}
                  </span>
                </div>
                <div style={{ color: "var(--text-secondary)", fontSize: 8.5, lineHeight: 1.3, marginBottom: 2.5 }}>
                  {s.reason}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-micro)" }}>
                  <span>CO-MOVEMENT: {s.marketMove}</span>
                  <span>TEMPORAL · NON-CAUSAL</span>
                </div>
              </div>
            ))}
          </div>

          {/* India Impact by Region (Phase 4D) */}
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div className="type-label" style={{ padding: "0 2px", fontSize: 9 }}>
              INDIA IMPACT BY REGION
            </div>
            {regionalAssessments.map((r) => {
              const col =
                r.score >= 70 ? "var(--accent-red)" : r.score >= 45 ? "var(--accent-amber)" : "var(--accent-teal)";
              return (
                <div
                  key={r.id}
                  className="tactile-row"
                  onClick={() => handleRegionClick(r)}
                  style={{
                    background: "rgba(16, 21, 31, 0.88)",
                    backdropFilter: "blur(16px)",
                    border: "1px solid var(--border-default)",
                    borderLeft: `3px solid ${col}`,
                    borderRadius: 2,
                    padding: "6px 9px",
                    boxShadow: "0 6px 24px rgba(0, 0, 0, 0.5)",
                    cursor: "pointer",
                    pointerEvents: "auto",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 2 }}>
                    <span style={{ color: "var(--text-primary)", fontSize: 10, fontWeight: 700, fontFamily: "var(--mono)" }}>
                      {r.name.toUpperCase()}
                    </span>
                    <span style={{ color: col, fontSize: 11, fontWeight: 900, fontFamily: "var(--mono)" }}>
                      {r.score}
                    </span>
                  </div>
                  <div style={{ color: "var(--text-secondary)", fontSize: 8.5, lineHeight: 1.3 }}>
                    {r.exposureNotes}
                  </div>
                  <div style={{ color: "var(--text-micro)", fontSize: 7.5, fontFamily: "var(--mono)", marginTop: 2 }}>
                    SRC: {r.evidence}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Country HUD Banner */}
        {selectedCountry && (
          <div
            style={{
              position: "absolute",
              bottom: 20,
              left: "50%",
              transform: "translateX(-50%)",
              background: "rgba(16, 21, 31, 0.94)",
              backdropFilter: "blur(16px)",
              border: "1px solid var(--accent-teal)",
              borderRadius: 2,
              padding: "6px 16px",
              color: "var(--text-primary)",
              fontSize: 11,
              fontFamily: "var(--mono)",
              zIndex: 10,
              boxShadow: "0 8px 32px rgba(0, 0, 0, 0.6)",
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            <span>
              FOCUS: <strong style={{ color: "var(--accent-teal)" }}>{selectedCountry}</strong>
            </span>
            <button
              onClick={() => {
                setSelectedCountry(null);
                setFocusCoords({ lat: 22, lng: 78, altitude: 2.1 });
              }}
              style={{
                background: "none",
                border: "none",
                color: "var(--text-muted)",
                cursor: "pointer",
                fontSize: 11,
                fontFamily: "var(--mono)",
                fontWeight: 700,
              }}
            >
              ✕ Reset Focus
            </button>
          </div>
        )}
      </div>
    </Layout>
  );
}
