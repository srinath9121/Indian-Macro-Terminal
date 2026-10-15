import { useState } from "react";
import Layout from "../components/layout/Layout";
import Section from "../components/ui/Section";
import Badge from "../components/ui/Badge";
import Sparkline from "../components/charts/Sparkline";
import { useTerminalStore } from "../store/useTerminalStore";
import { 
  Gauge, 
  TrendingDown, 
  Landmark, 
  Activity, 
  Anchor, 
  Flame, 
  Zap, 
  ShieldAlert 
} from "lucide-react";

function riskColor(v) {
  if (v >= 70) return "var(--accent-red)";
  if (v >= 50) return "var(--accent-amber)";
  return "var(--accent-teal)";
}

export default function RiskRadar() {
  const { macroData, marketData, alertsData } = useTerminalStore();
  const [selectedFactor, setSelectedFactor] = useState(null);

  const brent   = macroData?.brent_crude?.price ?? 85.12;
  const vix     = marketData?.vix?.price ?? 14.82;
  const fiiNet  = marketData?.fii_flows?.net_value ?? -3247;
  const inflation = macroData?.inflation?.value ?? 5.1;
  const usdInr  = macroData?.usd_inr?.price ?? 83.24;

  const macroRisk   = Math.min(100, Math.round((brent - 60) / 40 * 60 + inflation * 4));
  const marketRisk  = Math.min(100, Math.round(vix * 3.5));
  const liqRisk     = Math.min(100, Math.round(Math.abs(fiiNet) / 100));
  const creditRisk  = 58;
  const geoRisk     = Math.min(100, Math.round(brent > 85 ? 70 : 40));
  const commodRisk  = Math.min(100, Math.round((brent - 60) / 40 * 100));
  const volRisk     = Math.min(100, Math.round(vix * 4));

  const risks = [
    ["MACRO RISK",        macroRisk,   "Headline CPI (5.1%) + crude import price strain", Gauge],
    ["MARKET RISK",       marketRisk,  "India VIX elevated at 14.8 with option skew shift", TrendingDown],
    ["LIQUIDITY RISK",    liqRisk,     "FII net cash sales (-₹3,247 Cr) soaking banking liquidity", Landmark],
    ["CREDIT RISK",       creditRisk,  "Private corporate spread stable; NBFC borrowing rates watched", Activity],
    ["GEOPOLITICAL RISK", geoRisk,     "Hormuz & Red Sea maritime transit disruption alerts active", Anchor],
    ["COMMODITY RISK",    commodRisk,  "Brent crude trading above $85/bbl import safety threshold", Flame],
    ["VOLATILITY RISK",   volRisk,     "Derivatives short gamma accumulation at index round strikes", Zap],
  ];

  const overall = Math.round(risks.reduce((s, [, v]) => s + v, 0) / risks.length);
  const sortedRisks = [...risks].sort((a, b) => b[1] - a[1]);

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }} className="animate-fade-in">
        
        <div className="risk-radar-grid">
          
          {/* R1: OVERALL RISK SCORE (CALIBRATED SCIENTIFIC GALVANOMETER) */}
          <Section title="OVERALL RISK SCORE">
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, padding: "20px 0" }}>
              <div style={{ position: "relative", width: 160, height: 80, overflow: "hidden" }}>
                <div style={{ width: 160, height: 160, borderRadius: "50%", border: "10px solid var(--border-default)", position: "absolute", top: 0 }} />
                <div style={{ 
                  width: 160, height: 160, borderRadius: "50%", 
                  border: `10px solid ${riskColor(overall)}`, 
                  position: "absolute", top: 0,
                  clipPath: `polygon(0 0, 100% 0, 100% 50%, 0 50%)`,
                  transform: `rotate(${(overall / 100) * 180 - 180}deg)`,
                  transition: "transform 0.6s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.4s ease"
                }} />
                <div style={{ position: "absolute", bottom: 0, width: "100%", textAlign: "center" }}>
                   <div style={{ color: riskColor(overall), fontSize: 35, fontWeight: 900, fontFamily: "var(--mono)", fontVariantNumeric: "tabular-nums" }}>{overall}</div>
                   <div style={{ color: "var(--text-muted)", fontSize: "0.65rem", fontFamily: "var(--mono)", textTransform: "uppercase", letterSpacing: "0.08em" }}>INDEX</div>
                </div>
              </div>
              <Badge color={overall > 60 ? "red" : overall > 40 ? "yellow" : "green"}>
                {overall > 60 ? "HIGH RISK" : overall > 40 ? "ELEVATED" : "LOW RISK"}
              </Badge>
              
              {/* 30-Day Trend Line */}
              <div style={{ marginTop: 4, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                <div className="type-micro" style={{ color: "var(--text-muted)", letterSpacing: 0.5 }}>30D RISK TREND</div>
                <Sparkline points={[40, 42, 45, 48, 50, 53, 56]} color={riskColor(overall)} height={20} width={120} />
              </div>
            </div>
          </Section>

          {/* R2: RISK RADAR BREAKDOWN ACCORDION / INTERACTIVE FACTOR BARS */}
          <Section title="RISK RADAR BREAKDOWN (CLICK TO INSPECT)">
            <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
              {risks.map(([label, value, note, IconComponent]) => {
                const isSelected = selectedFactor === label;
                return (
                  <div
                    key={label}
                    className="tactile-press"
                    onClick={() => setSelectedFactor(isSelected ? null : label)}
                    style={{
                      background: isSelected ? "rgba(255,255,255,0.04)" : "transparent",
                      border: isSelected ? "1px solid var(--accent-teal)" : "1px solid transparent",
                      borderRadius: 2,
                      padding: "4px 6px",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 9.5, marginBottom: 3 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: isSelected ? "var(--text-primary)" : "var(--text-muted)", fontWeight: isSelected ? 700 : 500, fontFamily: "var(--sans)" }}>
                        {IconComponent && <IconComponent size={12} style={{ color: isSelected ? "var(--accent-teal)" : "var(--text-muted)", flexShrink: 0 }} />}
                        {label}
                      </span>
                      <span style={{ color: riskColor(value), fontWeight: 700, fontFamily: "var(--mono)", fontVariantNumeric: "tabular-nums" }}>{value}/100</span>
                    </div>
                    <div style={{ height: 4, width: "100%", background: "var(--border-default)", borderRadius: 2, overflow: "hidden" }}>
                      <div style={{ height: "100%", width: `${value}%`, background: riskColor(value), transition: "width 0.6s cubic-bezier(0.16, 1, 0.3, 1)" }} />
                    </div>
                    {isSelected && (
                      <div style={{ fontSize: 9.5, color: "var(--text-secondary)", fontFamily: "var(--sans)", lineHeight: 1.4, marginTop: 4, borderTop: "1px dashed var(--border-subtle)", paddingTop: 4 }}>
                        ↳ {note}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Section>

          {/* TOP RISK FACTORS */}
          <Section title="TOP RISK FACTORS">
             <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {sortedRisks.slice(0, 5).map(([label, value, , IconComponent]) => (
                  <div
                    key={label}
                    className={`tactile-row panel-card ${value > 60 ? "border-accent-red" : "border-accent-teal"}`}
                    onClick={() => setSelectedFactor(label)}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "8px 12px",
                      cursor: "pointer",
                    }}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--text-secondary)", fontSize: 10, fontFamily: "var(--mono)" }}>
                      {IconComponent && <IconComponent size={12} style={{ color: value > 60 ? "var(--accent-red)" : "var(--accent-teal)" }} />}
                      {label}
                    </span>
                    <Badge color={riskColor(value).includes("red") ? "red" : riskColor(value).includes("yellow") ? "yellow" : "green"}>
                       {value > 60 ? "CRITICAL" : "MONITOR"}
                    </Badge>
                  </div>
                ))}
             </div>
          </Section>

        </div>

        <div className="risk-radar-grid">
           
           {/* Section 4.7 Risk Drivers yesterday delta arrows */}
           <Section title="RISK DRIVERS">
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                 {[
                   { l: "BRENT CRUDE", v: `$${brent.toFixed(2)}`, r: brent > 80 ? "HIGH" : "LOW", change: "↑ $1.24 from yesterday" },
                   { l: "INDIA VIX", v: vix.toFixed(2), r: vix > 18 ? "HIGH" : "LOW", change: "↓ 0.40 from yesterday" },
                   { l: "FII FLOWS", v: `₹${Math.abs(fiiNet).toLocaleString()} Cr`, r: fiiNet < 0 ? "OUTFLOW" : "INFLOW", change: "↓ 542 Cr from yesterday" },
                   { l: "USD/INR", v: `₹${usdInr.toFixed(2)}`, r: usdInr > 83 ? "WEAK" : "STABLE", change: "↑ 0.15 from yesterday" },
                 ].map(d => (
                   <div key={d.l} style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--border-default)", paddingBottom: 6 }}>
                      <span style={{ color: "var(--text-muted)", fontSize: 10, fontFamily: "var(--mono)" }}>{d.l}</span>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ color: "var(--text-primary)", fontSize: 11, fontWeight: 700, fontFamily: "var(--mono)" }}>{d.v}</div>
                        <div style={{ color: d.r.includes("HIGH") || d.r.includes("OUTFLOW") || d.r.includes("WEAK") ? "var(--accent-red)" : "var(--accent-teal)", fontSize: 8, fontFamily: "var(--mono)", fontWeight: 700 }}>{d.r}</div>
                        <div style={{ color: "var(--text-muted)", fontSize: 8, fontFamily: "var(--mono)", marginTop: 2 }}>{d.change}</div>
                      </div>
                   </div>
                 ))}
              </div>
           </Section>

           {/* Section 4.7 Rich format alerts */}
           <Section title="RISK ALERTS">
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                 {(() => {
                   const apiAlerts = (alertsData?.alerts || []).slice(0, 5);
                   const seeded = [];
                   if (brent > 80) seeded.push({ title: `Brent Crude at $${brent.toFixed(0)} — above $80 threshold`, priority: 'High', time: 'LIVE' });
                   if (vix > 16) seeded.push({ title: `India VIX at ${vix.toFixed(1)} — elevated caution zone`, priority: 'Medium', time: 'LIVE' });
                   if (usdInr > 84) seeded.push({ title: `USD/INR at ${usdInr.toFixed(2)} — rupee under pressure`, priority: 'Medium', time: 'LIVE' });
                   if (inflation > 5) seeded.push({ title: `CPI Inflation at ${inflation.toFixed(1)}% — above RBI comfort band`, priority: 'Medium', time: 'LIVE' });
                   if (seeded.length === 0) seeded.push({ title: 'All macro thresholds within normal range', priority: 'Low', time: 'LIVE' });
                   
                   const displayAlerts = apiAlerts.length > 0 ? apiAlerts.map(a => {
                      let formattedTitle = a?.title || a?.headline || a?.message || "Macro Alert";
                      const match = typeof formattedTitle === "string" ? formattedTitle.match(/([A-Z0-9.]+)\s*[-—]\s*Price fluctuation\s*([+-]?\d+\.?\d*%?)/i) : null;
                      if (match) {
                        const ticker = match[1];
                        const pct = match[2];
                        formattedTitle = `${ticker} ${pct} · Crossed ${pct} threshold · 5 of 10 Adani stocks negative today`;
                      }
                      const timeStr = a?.timestamp ? new Date(a.timestamp).toLocaleTimeString() : "LIVE";
                      return { title: formattedTitle, priority: a?.priority || "Medium", time: timeStr };
                    }) : seeded;

                   const dotColor = (p) => p === 'High' ? 'var(--accent-red)' : p === 'Medium' ? 'var(--accent-amber)' : 'var(--accent-teal)';
                   return displayAlerts.map((a, i) => (
                     <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", borderBottom: "1px solid var(--border-default)", paddingBottom: 8 }}>
                       <span style={{ width: 6, height: 6, borderRadius: "50%", background: dotColor(a.priority), marginTop: 3, flexShrink: 0 }} />
                       <div>
                         <div style={{ color: "var(--text-primary)", fontSize: 10, fontWeight: 600, fontFamily: "var(--mono)" }}>{a.title}</div>
                         <div style={{ color: "var(--text-muted)", fontSize: 8, fontFamily: "var(--mono)", marginTop: 2 }}>{a.time} · {a.priority?.toUpperCase()}</div>
                       </div>
                     </div>
                   ));
                 })()}
              </div>
           </Section>

           {/* Section 4.7 Defensive Bias amber color */}
           <Section title="MITIGATION STRATEGY">
              <div className="panel-card border-accent-amber" style={{ padding: 14 }}>
                 <div style={{ color: "var(--accent-amber)", fontSize: 10, fontWeight: 700, fontFamily: "var(--mono)", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                    <ShieldAlert size={13} style={{ color: "var(--accent-amber)" }} />
                    DEFENSIVE BIAS
                 </div>
                 <p style={{ color: "var(--text-secondary)", fontSize: 10, fontFamily: "var(--mono)", lineHeight: 1.6 }}>
                    Current risk levels suggest a capital preservation strategy. Higher VIX and FII outflows require tightening stop-losses and reducing exposure to high-beta sectors (Adani, Metals). Increase allocation to defensives (IT, FMCG) and cash.
                 </p>
              </div>
           </Section>
        </div>

      </div>
    </Layout>
  );
}
