import { useState, useEffect } from "react";
import Layout from "../components/layout/Layout";
import Badge from "../components/ui/Badge";
import MainGlobe from "../components/MainGlobe";
import ErrorBoundary from "../components/ErrorBoundary";
import { fetchApi } from "../services/api";

const PULSE_STYLE = `
  @keyframes _pulse { 0%,100%{opacity:0.35} 50%{opacity:1} }
  @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
`;

const ARCS_DATA = [
  { startLat: 32.4, startLng: 53.7, endLat: 20.6, endLng: 78.9, color: "rgba(234,179,8,0.8)",  label: "Iran",    flow: "Commodity",  commodity: "oil" },
  { startLat: 61.5, startLng: 105.3, endLat: 20.6, endLng: 78.9, color: "rgba(249,115,22,0.8)", label: "Russia",  flow: "Sanctions",  commodity: "oil" },
  { startLat: 35.9, startLng: 104.2, endLat: 20.6, endLng: 78.9, color: "rgba(239,68,68,0.8)",  label: "China",   flow: "Military",   commodity: "metals" },
  { startLat: 30.4, startLng: 69.3,  endLat: 20.6, endLng: 78.9, color: "rgba(239,68,68,0.8)",  label: "Pakistan",flow: "Military",   commodity: null },
  { startLat: 37.1, startLng: -95.7, endLat: 20.6, endLng: 78.9, color: "rgba(59,130,246,0.8)", label: "USA",     flow: "Diplomatic", commodity: null },
  { startLat: 23.9, startLng: 45.1,  endLat: 20.6, endLng: 78.9, color: "rgba(234,179,8,0.8)",  label: "Saudi",   flow: "Commodity",  commodity: "oil" },
];

const LEGEND_ITEMS = [
  { name: "US", color: "rgba(59,130,246,0.8)", impact: "→ NIFTY IT", flow: "Diplomatic" },
  { name: "Middle East", color: "rgba(249,115,22,0.8)", impact: "→ BRENT", flow: "Commodity" },
  { name: "Russia", color: "rgba(234,179,8,0.8)", impact: "→ BRENT", flow: "Sanctions" },
  { name: "China", color: "rgba(239,68,68,0.8)", impact: "→ METALS", flow: "Military" }
];

const REGION_DATA = [
  { name: "Middle East", countries: ["IR", "SA", "IL", "PS", "YE", "IQ"], impact: "Iran Hormuz risk. India imports 85% of crude via sea." },
  { name: "China",        countries: ["CN"],                                impact: "FII outflow risk. IT supply chain pressure." },
  { name: "US",           countries: ["US"],                                impact: "Fed rate sensitivity. Dollar strength = INR weakness." },
  { name: "Europe",       countries: ["RU", "UA", "DE", "FR", "GB"],        impact: "Russia sanctions impact oil/fertilizer supply." },
];

function RegionCard({ region, score }) {
  const color = score >= 70 ? "var(--accent-red)" : score >= 45 ? "var(--accent-amber)" : "var(--accent-teal)";
  const label = score >= 70 ? "HIGH" : score >= 45 ? "ELEVATED" : "STABLE";
  return (
    <div
      className="tactile-row"
      style={{
        background: "rgba(10, 14, 20, 0.82)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        border: "1px solid rgba(255, 255, 255, 0.08)",
        borderLeft: `3px solid ${color}`,
        borderRadius: 2,
        padding: "8px 10px",
        boxShadow: "0 4px 16px rgba(0,0,0,0.35)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 3 }}>
        <div style={{ color: "var(--text-primary)", fontSize: 11, fontWeight: 700, fontFamily: "var(--mono)" }}>{region.name.toUpperCase()}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <span style={{ color, fontSize: 13, fontWeight: 900, fontFamily: "var(--mono)" }}>{score}</span>
        </div>
      </div>
      <div className="type-micro" style={{ color: "var(--text-secondary)", lineHeight: 1.35 }}>{region.impact}</div>
    </div>
  );
}

export default function GeoMap() {
  const [gdeltData, setGdeltData]     = useState(null);
  const [countryScores, setCountryScores] = useState({});
  const [selectedCountry, setSelectedCountry] = useState(null);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [loading, setLoading]         = useState(true);

  useEffect(() => {
    if (!document.getElementById('_geomap-pulse')) {
      const s = document.createElement('style');
      s.id = '_geomap-pulse';
      s.textContent = PULSE_STYLE;
      document.head.appendChild(s);
    }
  }, []);

  useEffect(() => {
    async function load() {
      const data = await fetchApi("/gdelt/india-events");
      if (data) {
        setGdeltData(data);
        const scores = {};
        (data.events || []).forEach(e => {
          if (e.country_code) {
            scores[e.country_code] = Math.max(scores[e.country_code] || 0, Math.min(100, Math.abs(e.goldstein || 0) * 10));
          }
        });
        setCountryScores(scores);
      }
      setLoading(false);
    }
    load();
    const interval = setInterval(load, 900000); // 15 min
    return () => clearInterval(interval);
  }, []);

  const gti = gdeltData?.gti ?? 50;
  const gtiLabel = gdeltData?.gti_label ?? "MODERATE";
  const gtiColor = gti >= 80 ? "var(--accent-red)" : gti >= 60 ? "var(--accent-amber)" : gti >= 35 ? "#60a5fa" : "var(--accent-teal)";

  const regionScores = REGION_DATA.map((region, idx) => {
    const events = (gdeltData?.events || []).filter(e =>
      region.countries.includes(e.country_code || "")
    );
    const score = events.length > 0
      ? Math.min(100, Math.round(events.reduce((acc, e) => acc + Math.abs(e.goldstein || 0), 0) / events.length * 10))
      : Math.round(35 + ((region.name.charCodeAt(0) + idx * 7) % 20));
    return { ...region, score };
  });

  const formatTime24 = () => {
    const d = gdeltData?.timestamp ? new Date(gdeltData.timestamp) : new Date();
    return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }) + " IST";
  };

  const displayedArcs = selectedRoute
    ? ARCS_DATA.filter((a) => a.label.toLowerCase() === selectedRoute.toLowerCase() || (selectedRoute === "Middle East" && (a.label === "Iran" || a.label === "Saudi")))
    : ARCS_DATA;

  return (
    <Layout noPadding={true}>
      <div className="geomap-container" style={{ position: "relative", width: "100%", height: "calc(100vh - 52px)", overflow: "hidden", background: "#05070a" }}>
        
        {/* Globe Container (Full Screen) */}
        <div className="geomap-globe-wrap" style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }}>
          <ErrorBoundary fallback={<div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", color: "var(--text-muted)", fontFamily: "var(--mono)", fontSize: 11 }}>GLOBE UNAVAILABLE</div>}>
            <MainGlobe
              gtiValue={gti}
              countryScores={countryScores}
              arcsData={displayedArcs}
              onCountryClick={(name) => setSelectedCountry(name)}
            />
          </ErrorBoundary>
        </div>

        {/* GM1: Overlay Left Panel (Translucent Floating HUD) */}
        <div className="geomap-overlay-left" style={{ position: "absolute", top: 16, left: 16, width: 280, display: "flex", flexDirection: "column", gap: 8, zIndex: 10 }}>
          {/* Header */}
          <div style={{ background: "rgba(10, 14, 20, 0.82)", backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)", border: "1px solid rgba(255,255,255,0.08)", borderTop: "1px solid rgba(255,255,255,0.18)", boxShadow: "0 8px 32px rgba(0,0,0,0.5)", borderRadius: 2, padding: "10px 12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <span style={{ color: "var(--text-primary)", fontSize: 13, fontWeight: 700, fontFamily: "var(--mono)" }}>GLOBAL RISK HUD</span>
              <Badge color="green">LIVE</Badge>
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <div style={{ color: gtiColor, fontSize: 26, fontWeight: 900, fontFamily: "var(--mono)" }}>{gti.toFixed(1)}</div>
              <div style={{ color: gtiColor, fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700 }}>{gtiLabel}</div>
            </div>
            <div className="type-micro" style={{ color: "var(--text-muted)", marginTop: 4 }}>
               {loading ? (
                  <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div style={{ width: 8, height: 8, border: "2px solid var(--border-default)", borderTop: "2px solid var(--accent-teal)", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
                    FETCHING GDELT...
                  </span>
                ) : (
                  <span>Updated {formatTime24()}</span>
                )}
            </div>
          </div>

          {/* GM2: Active Trade Arcs with Clickable Focus */}
          <div style={{ background: "rgba(10, 14, 20, 0.82)", backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)", border: "1px solid rgba(255,255,255,0.08)", borderTop: "1px solid rgba(255,255,255,0.18)", boxShadow: "0 8px 32px rgba(0,0,0,0.5)", borderRadius: 2, padding: "10px 12px" }}>
             <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
               <div className="type-label">ACTIVE TRADE ARCS</div>
               {selectedRoute && (
                 <button onClick={() => setSelectedRoute(null)} style={{ background: "none", border: "none", color: "var(--accent-teal)", fontSize: 8.5, fontFamily: "var(--mono)", cursor: "pointer", fontWeight: 700 }}>SHOW ALL</button>
               )}
             </div>
              {LEGEND_ITEMS.map((item, i) => {
                const isSelected = selectedRoute === item.name;
                return (
                  <div
                    key={i}
                    className="tactile-press"
                    onClick={() => setSelectedRoute(isSelected ? null : item.name)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "4px 6px",
                      borderRadius: 2,
                      background: isSelected ? "rgba(255,255,255,0.06)" : "transparent",
                      border: isSelected ? `1px solid ${item.color}` : "1px solid transparent",
                      cursor: "pointer",
                      marginBottom: 4,
                    }}
                  >
                    <div style={{ width: 6, height: 6, borderRadius: "50%", background: item.color, flexShrink: 0 }} />
                    <div style={{ flex: 1, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ color: "var(--text-primary)", fontSize: 11.5, fontWeight: isSelected ? 700 : 600, fontFamily: "var(--sans)" }}>
                        {item.name}
                      </span>
                      <span style={{ color: item.color, fontSize: 9, fontWeight: 700, fontFamily: "var(--mono)", background: `${item.color.replace('0.8', '0.12')}`, border: `1px solid ${item.color.replace('0.8', '0.25')}`, borderRadius: 2, padding: "1px 5px" }}>{item.flow}</span>
                    </div>
                  </div>
                );
              })}
          </div>

           {/* Flow Legend */}
            <div style={{ background: "rgba(10, 14, 20, 0.82)", backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)", border: "1px solid rgba(255,255,255,0.08)", borderTop: "1px solid rgba(255,255,255,0.18)", boxShadow: "0 8px 32px rgba(0,0,0,0.5)", borderRadius: 2, padding: "10px 12px" }}>
              <div className="type-label" style={{ marginBottom: 8 }}>FLOW TYPES</div>
              {[
                ["rgba(234,179,8,0.8)",  "Commodity",  "Oil, Gas, Metals trade routes"],
                ["rgba(239,68,68,0.8)",  "Military",   "Border tension, defense risk"],
                ["rgba(59,130,246,0.8)", "Diplomatic", "Policy, sanctions, FII impact"],
                ["rgba(249,115,22,0.8)", "Sanctions",  "Trade restrictions, supply risk"],
              ].map(([c, label, desc]) => (
                <div key={label} style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 6 }}>
                  <div style={{ width: 6, height: 6, borderRadius: "50%", background: c, marginTop: 4, flexShrink: 0 }} />
                  <div>
                    <span style={{ color: "var(--text-primary)", fontSize: 11, fontFamily: "var(--sans)", fontWeight: 700 }}>{label}</span>
                    <div style={{ color: "var(--text-muted)", fontSize: 9.5, fontFamily: "var(--sans)", marginTop: 1 }}>{desc}</div>
                  </div>
                </div>
              ))}
            </div>
        </div>

        {/* GM1: Overlay Right Panel (Translucent Floating HUD) */}
        <div className="geomap-overlay-right" style={{ position: "absolute", top: 16, right: 16, width: 300, display: "flex", flexDirection: "column", gap: 8, zIndex: 10 }}>
            {/* Impact Signals */}
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {[
                { label: "Middle East → BRENT", signal: "WATCH",    reason: "Iran Hormuz risk. India imports 85% of crude via sea.", color: "var(--accent-amber)" },
                { label: "China → NIFTY IT",    signal: "WATCH",    reason: "Supply chain pressure. FII risk-off.", color: "var(--accent-amber)" },
                { label: "Russia → USDINR",     signal: "MONITOR",  reason: "Energy import bill. Fertilizer supply. Rupee pressure.", color: "#60a5fa" },
                { label: "USA → FII FLOWS",     signal: "POSITIVE", reason: "Fed pause = FII inflows.", color: "var(--accent-teal)" },
              ].map((s, i) => (
                <div key={i} style={{ background: "rgba(10, 14, 20, 0.82)", backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)", border: `1px solid rgba(255,255,255,0.08)`, borderLeft: `3px solid ${s.color}`, boxShadow: "0 8px 32px rgba(0,0,0,0.5)", borderRadius: 2, padding: "8px 10px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                    <span style={{ color: "var(--text-primary)", fontSize: 11, fontWeight: 700, fontFamily: "var(--mono)" }}>{s.label}</span>
                    <span style={{ 
                      color: s.color, 
                      fontSize: 9, 
                      fontWeight: 700, 
                      fontFamily: "var(--mono)", 
                      background: `${s.color}15`, 
                      border: `1px solid ${s.color}33`, 
                      borderRadius: 2, 
                      padding: "1px 6px" 
                    }}>{s.signal}</span>
                  </div>
                  <div className="type-micro" style={{ color: "var(--text-secondary)", lineHeight: 1.4 }}>{s.reason}</div>
                </div>
              ))}
            </div>

            {/* Region Detail Cards */}
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
               <div className="type-label" style={{ marginTop: 2, padding: "0 2px" }}>INDIA IMPACT BY REGION</div>
              {regionScores.map(r => (
                <RegionCard key={r.name} region={r} score={r.score} />
              ))}
            </div>
        </div>

        {selectedCountry && (
          <div style={{ position: "absolute", bottom: 20, left: "50%", transform: "translateX(-50%)", background: "rgba(10, 14, 20, 0.88)", backdropFilter: "blur(16px)", border: "1px solid var(--accent-teal)", borderRadius: 2, padding: "6px 14px", color: "var(--text-primary)", fontSize: 11, fontFamily: "var(--mono)", zIndex: 10, boxShadow: "0 8px 32px rgba(0,0,0,0.5)" }}>
            Selected: <span style={{ fontWeight: 700, color: "var(--accent-teal)" }}>{selectedCountry}</span> — <button onClick={() => setSelectedCountry(null)} style={{ background: "none", border: "none", color: "var(--accent-teal)", cursor: "pointer", fontSize: 10.5, fontFamily: "var(--mono)", fontWeight: 700, marginLeft: 8 }}>✕ Clear</button>
          </div>
        )}
      </div>
    </Layout>
  );
}
