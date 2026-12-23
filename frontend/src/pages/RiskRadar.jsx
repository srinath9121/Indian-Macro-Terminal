import { useState } from "react";
import Layout from "../components/layout/Layout";
import Section from "../components/ui/Section";
import Badge from "../components/ui/Badge";
import { useTerminalStore } from "../store/useTerminalStore";
import { isSession } from "../research/savedMarket.mjs";
import { formatAlertTimestamp, readAlertSnapshot } from "../research/alertSnapshot.mjs";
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
  if (!Number.isFinite(v)) return "var(--text-muted)";
  if (v >= 70) return "var(--accent-red)";
  if (v >= 50) return "var(--accent-amber)";
  return "var(--accent-teal)";
}

const clampScore = value => Math.max(0, Math.min(100, Math.round(value)));

function observationDate(value) {
  if (typeof value !== "string") return null;
  if (isSession(value)) return value;
  const nseDate = value.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
  if (!nseDate) return null;
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const month = months.indexOf(nseDate[2].toLowerCase()) + 1;
  const iso = `${nseDate[3]}-${String(month).padStart(2, "0")}-${nseDate[1].padStart(2, "0")}`;
  return isSession(iso) ? iso : null;
}

function datedInput(row, valueKey, dateKey, positive = true) {
  const value = row?.[valueKey];
  const date = observationDate(row?.[dateKey]);
  const quality = [row?.freshness, row?.status, row?.provenance].join(" ").toUpperCase();
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  if (!Number.isFinite(value) || (positive && value <= 0) || !date || date > today ||
      /UNAVAILABLE|BLOCKED|STALE/.test(quality)) return null;
  const source = [row?.source, row?.quote_source, row?.provenance].find(v => typeof v === "string" && v.trim());
  return { value, date, source };
}

export default function RiskRadar() {
  const { macroData, marketData, alertsData } = useTerminalStore();
  const [selectedFactor, setSelectedFactor] = useState(null);

  const brent = datedInput(macroData?.brent_crude, "price", "observed_on");
  const vix = datedInput(marketData?.vix, "price", "observed_on");
  const fiiNet = datedInput(marketData?.fii_flows, "net_value", "date", false);
  const inflation = datedInput(macroData?.inflation, "value", "observation_period", false);
  const usdInr = datedInput(macroData?.usd_inr, "price", "observed_on");

  const macroRisk = brent && inflation ? clampScore((brent.value - 60) / 40 * 60 + inflation.value * 4) : null;
  const marketRisk = vix ? clampScore(vix.value * 3.5) : null;
  const liqRisk = fiiNet ? clampScore(Math.max(0, -fiiNet.value) / 100) : null;
  const commodRisk = brent ? clampScore((brent.value - 60) / 40 * 100) : null;
  const volRisk = vix ? clampScore(vix.value * 4) : null;
  const show = input => input ? `${input.value.toLocaleString("en-IN")} (${input.date})` : "Unavailable";

  const risks = [
    ["MACRO RISK", macroRisk, `Indicative CPI ${show(inflation)} and Brent ${show(brent)} formula; not measured macro risk.`, Gauge],
    ["MARKET RISK", marketRisk, `India VIX proxy: ${show(vix)}. Not a calibrated probability.`, TrendingDown],
    ["LIQUIDITY RISK", liqRisk, `FII outflow proxy: ${show(fiiNet)} Cr. Net flow alone does not measure liquidity.`, Landmark],
    ["CREDIT RISK", null, "No verified credit-spread input available.", Activity],
    ["GEOPOLITICAL RISK", null, "No verified incident-risk measure; Brent alone does not measure geopolitical risk.", Anchor],
    ["COMMODITY RISK", commodRisk, `Brent price proxy: ${show(brent)}. Not a calibrated risk measure.`, Flame],
    ["VOLATILITY RISK", volRisk, `India VIX proxy: ${show(vix)}. Not a separate volatility model.`, Zap],
  ];
  const sortedRisks = risks.filter(([, value]) => Number.isFinite(value)).sort((a, b) => b[1] - a[1]);
  // No overall score when required inputs are unmeasured.
  const overall = sortedRisks.length === risks.length
    ? Math.round(risks.reduce((sum, [, value]) => sum + value, 0) / risks.length) : null;
  const alerts = readAlertSnapshot(alertsData);

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }} className="animate-fade-in">
        
        <div className="risk-radar-grid">
          
          {/* R1: OVERALL RISK SCORE (CALIBRATED SCIENTIFIC GALVANOMETER) */}
          <Section title="OVERALL RISK SCORE">
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, padding: "20px 0" }}>
              <div style={{ position: "relative", width: 160, height: 80, overflow: "hidden" }}>
                <div style={{ width: 160, height: 160, borderRadius: "50%", border: "10px solid var(--border-default)", position: "absolute", top: 0 }} />
                {overall !== null && <div style={{
                  width: 160, height: 160, borderRadius: "50%", 
                  border: `10px solid ${riskColor(overall)}`, 
                  position: "absolute", top: 0,
                  clipPath: `polygon(0 0, 100% 0, 100% 50%, 0 50%)`,
                  transform: `rotate(${(overall / 100) * 180 - 180}deg)`,
                  transition: "transform 0.6s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.4s ease"
                }} />}
                <div style={{ position: "absolute", bottom: 0, width: "100%", textAlign: "center" }}>
                   <div style={{ color: riskColor(overall), fontSize: 35, fontWeight: 900, fontFamily: "var(--mono)", fontVariantNumeric: "tabular-nums" }}>{overall ?? "—"}</div>
                   <div style={{ color: "var(--text-muted)", fontSize: "0.65rem", fontFamily: "var(--mono)", textTransform: "uppercase", letterSpacing: "0.08em" }}>INDEX</div>
                </div>
              </div>
              <Badge color={overall === null ? "grey" : "yellow"}>
                {overall === null ? "NOT MEASURED" : "INDICATIVE ESTIMATE"}
              </Badge>
              
              {/* 30-Day Trend Line */}
              <div style={{ marginTop: 4, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                <div className="type-micro" style={{ color: "var(--text-muted)", letterSpacing: 0.5 }}>30D RISK TREND</div>
                <span className="type-micro">Historical risk trend unavailable</span>
                <span className="type-micro">{sortedRisks.length}/{risks.length} indicative factors available; not a current risk assessment.</span>
              </div>
            </div>
          </Section>

          {/* R2: RISK RADAR BREAKDOWN ACCORDION / INTERACTIVE FACTOR BARS */}
          <Section title="INDICATIVE FACTOR BREAKDOWN (CLICK TO INSPECT)">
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
                      <span style={{ color: riskColor(value), fontWeight: 700, fontFamily: "var(--mono)", fontVariantNumeric: "tabular-nums" }}>{value === null ? "Unavailable" : value + "/100"}</span>
                    </div>
                    <div style={{ height: 4, width: "100%", background: "var(--border-default)", borderRadius: 2, overflow: "hidden" }}>
                      <div style={{ height: "100%", width: `${value ?? 0}%`, background: riskColor(value), transition: "width 0.6s cubic-bezier(0.16, 1, 0.3, 1)" }} />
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

          {/* TOP INDICATIVE FACTORS */}
          <Section title="TOP INDICATIVE FACTORS">
             <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {sortedRisks.length === 0 && <p className="type-micro">No dated inputs available for ranking.</p>}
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
                       {value >= 70 ? "HIGH ESTIMATE" : "ESTIMATE"}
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
                   { l: "BRENT CRUDE", input: brent, format: v => `$${v.toFixed(2)} / bbl` },
                   { l: "INDIA VIX", input: vix, format: v => v.toFixed(2) },
                   { l: "FII FLOWS", input: fiiNet, format: v => `₹${v.toLocaleString("en-IN", { signDisplay: "exceptZero" })} Cr` },
                   { l: "USD/INR", input: usdInr, format: v => `₹${v.toFixed(2)}` },
                 ].map(d => (
                   <div key={d.l} style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--border-default)", paddingBottom: 6 }}>
                      <span style={{ color: "var(--text-muted)", fontSize: 10, fontFamily: "var(--mono)" }}>{d.l}</span>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ color: "var(--text-primary)", fontSize: 11, fontWeight: 700, fontFamily: "var(--mono)" }}>{d.input ? d.format(d.input.value) : "Unavailable"}</div>
                        <div style={{ color: "var(--text-muted)", fontSize: 8, fontFamily: "var(--mono)", marginTop: 2 }}>{d.input ? `Observation: ${d.input.date}${d.input.source ? " / " + d.input.source : ""}` : "Dated input unavailable"}</div>
                      </div>
                   </div>
                 ))}
              </div>
           </Section>

           {/* Section 4.7 Rich format alerts */}
           <Section title="RISK ALERTS">
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                 <p className="type-micro">{alerts.scanLabel}</p>
                 {alerts.records.length === 0 ? (
                   <p className="type-micro">{alerts.scanAvailable ? "No alerts reported in this scan; not proof of normal risk." : "Alert data unavailable."}</p>
                 ) : alerts.records.slice(0, 5).map((a, i) => {
                   const dot = a.priority === "High" ? "var(--accent-red)" : a.priority === "Medium" ? "var(--accent-amber)" : a.priority === "Low" ? "var(--accent-teal)" : "var(--text-muted)";
                   const recorded = formatAlertTimestamp(a.timestamp);
                   return (
                     <div key={a.id || i} style={{ display: "flex", gap: 10, alignItems: "flex-start", borderBottom: "1px solid var(--border-default)", paddingBottom: 8 }}>
                       <span style={{ width: 6, height: 6, borderRadius: "50%", background: dot, marginTop: 3, flexShrink: 0 }} />
                       <div>
                         <div style={{ color: "var(--text-primary)", fontSize: 10, fontWeight: 600, fontFamily: "var(--mono)" }}>{a.title}</div>
                         <div style={{ color: "var(--text-muted)", fontSize: 8, fontFamily: "var(--mono)", marginTop: 2 }}>{recorded ? `Recorded ${recorded}` : "Recorded time unavailable"} · {a.priority || "Priority unknown"}</div>
                         <div className="type-micro">{observationDate(a.observed_on) ? `Observation: ${a.observed_on}` : "Observation date unavailable"}</div>
                       </div>
                     </div>
                   );
                 })}
              </div>
           </Section>

           {/* Section 4.7 Defensive Bias amber color */}
           <Section title="MITIGATION STRATEGY">
              <div className="panel-card border-accent-amber" style={{ padding: 14 }}>
                 <div style={{ color: "var(--accent-amber)", fontSize: 10, fontWeight: 700, fontFamily: "var(--mono)", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                    <ShieldAlert size={13} style={{ color: "var(--accent-amber)" }} />
                    NOT A TRADE SIGNAL
                 </div>
                 <p style={{ color: "var(--text-secondary)", fontSize: 10, fontFamily: "var(--mono)", lineHeight: 1.6 }}>
                    These dated inputs support illustrative thresholds only. No verified overall risk assessment or trade recommendation is available.
                 </p>
              </div>
           </Section>
        </div>

      </div>
    </Layout>
  );
}
