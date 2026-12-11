import React, { useState, useEffect } from "react";
import { fetchApi } from "../../services/api";

const PRESET_TEMPLATES = [
  { id: "tpl_brent_up_20", name: "Brent +20% Shock", shock_variable: "BRENT_CRUDE", shock_value: 20.0, shock_unit: "PERCENT", baseline_method: "LATEST_OBSERVED", horizon: "20D", scenario_type: "UPSIDE_SHOCK" },
  { id: "tpl_brent_down_20", name: "Brent -20% De-escalation", shock_variable: "BRENT_CRUDE", shock_value: -20.0, shock_unit: "PERCENT", baseline_method: "LATEST_OBSERVED", horizon: "20D", scenario_type: "DOWNSIDE_SHOCK" },
  { id: "tpl_usdinr_up_5", name: "USD/INR +5% Outflow", shock_variable: "USDINR", shock_value: 5.0, shock_unit: "PERCENT", baseline_method: "LATEST_OBSERVED", horizon: "20D", scenario_type: "UPSIDE_SHOCK" },
  { id: "tpl_rbi_hike_100", name: "RBI +100 bps Hike", shock_variable: "RBI_POLICY_RATE", shock_value: 100.0, shock_unit: "BASIS_POINTS", baseline_method: "LATEST_OBSERVED", horizon: "20D", scenario_type: "UPSIDE_SHOCK" },
  { id: "tpl_copper_up_15", name: "Copper +15% Capex", shock_variable: "COPPER", shock_value: 15.0, shock_unit: "PERCENT", baseline_method: "LATEST_OBSERVED", horizon: "20D", scenario_type: "UPSIDE_SHOCK" },
];

export default function ScenarioDesk() {
  const [shockVariable, setShockVariable] = useState("BRENT_CRUDE");
  const [shockValue, setShockValue] = useState(20.0);
  const [shockUnit, setShockUnit] = useState("PERCENT");
  const [baselineMethod, setBaselineMethod] = useState("LATEST_OBSERVED");
  const [horizon, setHorizon] = useState("20D");
  const [scenarioType, setScenarioType] = useState("UPSIDE_SHOCK");

  const [scenarioResult, setScenarioResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState("sectors"); // sectors, companies, stages, sensitivity, analogues
  const [inspectorData, setInspectorData] = useState(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  // Run initial simulation
  useEffect(() => {
    runSimulation();
  }, []);

  async function runSimulation(overrideParams = {}) {
    setLoading(true);
    try {
      const payload = {
        shock_variable: overrideParams.shock_variable || shockVariable,
        shock_value: overrideParams.shock_value !== undefined ? overrideParams.shock_value : shockValue,
        shock_unit: overrideParams.shock_unit || shockUnit,
        baseline_method: overrideParams.baseline_method || baselineMethod,
        horizon: overrideParams.horizon || horizon,
        scenario_type: overrideParams.scenario_type || scenarioType,
        scenario_name: `${overrideParams.shock_variable || shockVariable} ${overrideParams.shock_value !== undefined ? overrideParams.shock_value : shockValue}${overrideParams.shock_unit === "BASIS_POINTS" ? " bps" : "%"} Shock`,
      };

      const res = await fetchApi("/scenarios/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res && res.scenario_id) {
        setScenarioResult(res);
      }
    } catch (err) {
      console.error("Simulation run error:", err);
    } finally {
      setLoading(false);
    }
  }

  function handleApplyTemplate(tpl) {
    setShockVariable(tpl.shock_variable);
    setShockValue(tpl.shock_value);
    setShockUnit(tpl.shock_unit);
    setBaselineMethod(tpl.baseline_method);
    setHorizon(tpl.horizon);
    setScenarioType(tpl.scenario_type);
    runSimulation(tpl);
  }

  async function openInspector() {
    if (!scenarioResult?.scenario_id) return;
    try {
      const insp = await fetchApi(`/scenarios/inspector/${scenarioResult.scenario_id}`);
      setInspectorData(insp);
      setInspectorOpen(true);
    } catch (err) {
      console.error("Failed to load scenario inspector:", err);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>

      {/* ── TOP TELEMETRY & SEMANTIC SEPARATION BANNER (Directive 30) ── */}
      <div
        style={{
          background: "var(--bg-inset)",
          border: "1px solid var(--border-default)",
          borderRadius: 2,
          padding: "8px 12px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
          <div>
            <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", letterSpacing: "0.08em" }}>
              CURRENT OBSERVED STATE
            </div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
              {scenarioResult?.shock?.baseline_value ?? "--"} {scenarioResult?.shock?.native_unit}
              <span style={{ fontSize: 9, color: "var(--text-muted)", fontWeight: 400, marginLeft: 6 }}>
                [{scenarioResult?.shock?.baseline_source || "LIVE"}]
              </span>
            </div>
          </div>

          <div style={{ color: "var(--border-default)", fontSize: 18, fontWeight: 300 }}>➔</div>

          <div>
            <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-amber)", letterSpacing: "0.08em" }}>
              HYPOTHETICAL ANALYST SCENARIO
            </div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>
              {scenarioResult?.shock?.shocked_value ?? "--"} {scenarioResult?.shock?.native_unit}
              <span style={{ fontSize: 10, fontFamily: "var(--mono)", fontWeight: 700, color: scenarioResult?.shock?.shock_direction === "UP" ? "var(--accent-red)" : "var(--accent-green)", marginLeft: 6 }}>
                ({scenarioResult?.shock?.percentage_change > 0 ? "+" : ""}{scenarioResult?.shock?.percentage_change?.toFixed(1)}%)
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", background: "var(--badge-amber-bg)", color: "var(--accent-amber)", border: "1px solid var(--border-subtle)", padding: "3px 8px", borderRadius: 2 }}>
            HORIZON: {scenarioResult?.horizon || horizon} ({scenarioResult?.horizon === "20D" ? "Medium-Term" : scenarioResult?.horizon})
          </span>
          <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", background: "var(--badge-red-bg)", color: "var(--accent-red)", border: "1px solid var(--border-subtle)", padding: "3px 8px", borderRadius: 2, fontWeight: 700 }}>
            SIMULATION ONLY · NO BUY/SELL
          </span>
          <button
            onClick={openInspector}
            style={{
              background: "var(--bg-panel-alt)",
              border: "1px solid var(--accent-teal)",
              color: "var(--accent-teal)",
              padding: "4px 10px",
              fontSize: 9,
              fontFamily: "var(--mono)",
              fontWeight: 700,
              cursor: "pointer",
              borderRadius: 2,
            }}
          >
            AUDIT: "WHY?" INSPECTOR
          </button>
        </div>
      </div>

      {/* ── INTERACTIVE SHOCK CONTROL CONSOLE (Directives 4, 6) ── */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "10px 12px" }}>
        
        {/* TEMPLATE QUICK PRESETS */}
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10, borderBottom: "1px solid var(--border-subtle)", paddingBottom: 8 }}>
          <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)", marginRight: 4 }}>INSTITUTIONAL TEMPLATES:</span>
          {PRESET_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              onClick={() => handleApplyTemplate(tpl)}
              style={{
                background: shockVariable === tpl.shock_variable && shockValue === tpl.shock_value ? "var(--accent-teal)" : "var(--bg-inset)",
                color: shockVariable === tpl.shock_variable && shockValue === tpl.shock_value ? "var(--bg-base)" : "var(--text-secondary)",
                border: "1px solid var(--border-default)",
                borderRadius: 2,
                padding: "3px 8px",
                fontSize: 8.5,
                fontFamily: "var(--mono)",
                cursor: "pointer",
                fontWeight: 600,
              }}
            >
              {tpl.name}
            </button>
          ))}
        </div>

        {/* CONTROLS ROW */}
        <div style={{ display: "grid", gridTemplateColumns: "1.8fr 1.2fr 1fr 1fr 1fr auto", gap: 8, alignItems: "flex-end" }}>
          
          {/* 1. Variable */}
          <div>
            <label style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", display: "block", marginBottom: 3 }}>
              MACRO SHOCK VARIABLE
            </label>
            <select
              value={shockVariable}
              onChange={(e) => setShockVariable(e.target.value)}
              style={{
                width: "100%",
                background: "var(--bg-inset)",
                color: "var(--text-primary)",
                border: "1px solid var(--border-default)",
                padding: "5px 8px",
                fontSize: 10,
                fontFamily: "var(--mono)",
                borderRadius: 2,
              }}
            >
              <option value="BRENT_CRUDE">Brent Crude (USD/barrel)</option>
              <option value="WTI_CRUDE">WTI Crude (USD/barrel)</option>
              <option value="USDINR">USD/INR Foreign Exchange (₹/$)</option>
              <option value="RBI_POLICY_RATE">RBI Repo Policy Rate (%)</option>
              <option value="GSEC_YIELD">10Y Indian G-Sec Yield (%)</option>
              <option value="COPPER">Copper Metal (USD/lb)</option>
              <option value="GOLD">Gold Bullion (USD/troy_oz)</option>
              <option value="NATURAL_GAS">Natural Gas (USD/MMBtu)</option>
            </select>
          </div>

          {/* 2. Magnitude */}
          <div>
            <label style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", display: "block", marginBottom: 3 }}>
              SHOCK MAGNITUDE
            </label>
            <div style={{ display: "flex", gap: 4 }}>
              <input
                type="number"
                step={shockUnit === "BASIS_POINTS" ? "25" : "1"}
                value={shockValue}
                onChange={(e) => setShockValue(parseFloat(e.target.value) || 0)}
                style={{
                  width: "100%",
                  background: "var(--bg-inset)",
                  color: "var(--text-primary)",
                  border: "1px solid var(--border-default)",
                  padding: "5px 8px",
                  fontSize: 10,
                  fontFamily: "var(--mono)",
                  fontWeight: 700,
                  borderRadius: 2,
                }}
              />
            </div>
          </div>

          {/* 3. Unit */}
          <div>
            <label style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", display: "block", marginBottom: 3 }}>
              SHOCK UNIT
            </label>
            <select
              value={shockUnit}
              onChange={(e) => setShockUnit(e.target.value)}
              style={{
                width: "100%",
                background: "var(--bg-inset)",
                color: "var(--text-primary)",
                border: "1px solid var(--border-default)",
                padding: "5px 8px",
                fontSize: 10,
                fontFamily: "var(--mono)",
                borderRadius: 2,
              }}
            >
              <option value="PERCENT">Percent (%)</option>
              <option value="BASIS_POINTS">Basis Points (bps)</option>
              <option value="PERCENT_POINTS">Pct Points (pp)</option>
              <option value="ABSOLUTE">Absolute Units</option>
            </select>
          </div>

          {/* 4. Baseline */}
          <div>
            <label style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", display: "block", marginBottom: 3 }}>
              BASELINE METHOD
            </label>
            <select
              value={baselineMethod}
              onChange={(e) => setBaselineMethod(e.target.value)}
              style={{
                width: "100%",
                background: "var(--bg-inset)",
                color: "var(--text-primary)",
                border: "1px solid var(--border-default)",
                padding: "5px 8px",
                fontSize: 10,
                fontFamily: "var(--mono)",
                borderRadius: 2,
              }}
            >
              <option value="LATEST_OBSERVED">Latest Observed EOD</option>
              <option value="HISTORICAL_AVERAGE">252D Historical Average</option>
            </select>
          </div>

          {/* 5. Horizon */}
          <div>
            <label style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", display: "block", marginBottom: 3 }}>
              HORIZON
            </label>
            <select
              value={horizon}
              onChange={(e) => setHorizon(e.target.value)}
              style={{
                width: "100%",
                background: "var(--bg-inset)",
                color: "var(--text-primary)",
                border: "1px solid var(--border-default)",
                padding: "5px 8px",
                fontSize: 10,
                fontFamily: "var(--mono)",
                borderRadius: 2,
              }}
            >
              <option value="1D">1D (Flash Sentiment)</option>
              <option value="5D">5D (Initial Reprice)</option>
              <option value="20D">20D (Economic Pass)</option>
              <option value="60D">60D (Quarterly Margin)</option>
            </select>
          </div>

          {/* Run Button */}
          <div>
            <button
              onClick={() => runSimulation()}
              disabled={loading}
              style={{
                background: "var(--accent-teal)",
                color: "var(--bg-base)",
                border: "none",
                padding: "6px 14px",
                fontSize: 10,
                fontFamily: "var(--mono)",
                fontWeight: 700,
                borderRadius: 2,
                cursor: loading ? "wait" : "pointer",
                height: 28,
              }}
            >
              {loading ? "SIMULATING..." : "▶ RUN SIMULATION"}
            </button>
          </div>

        </div>
      </div>

      {/* ── 3-STAGE BOUNDED TRANSMISSION PATHWAYS (Directives 10, 11, 12) ── */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "10px 12px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, borderBottom: "1px solid var(--border-subtle)", paddingBottom: 4 }}>
          <span style={{ fontSize: 10, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>
            BOUNDED 3-STAGE ECONOMIC TRANSMISSION MECHANISM (MAX DEPTH = 3)
          </span>
          <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
            Strictly distinguished: Direct vs Indirect channels · Non-causal empirical pathways
          </span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
          {scenarioResult?.transmission_stages?.map((st) => (
            <div key={st.stage_number} style={{ background: "var(--bg-inset)", border: "1px solid var(--border-default)", borderRadius: 2, padding: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                  STAGE {st.stage_number}: {st.channel_type}
                </span>
                <span style={{ fontSize: 7.5, fontFamily: "var(--mono)", color: st.direction === "NEGATIVE" ? "var(--accent-red)" : (st.direction === "POSITIVE" ? "var(--accent-green)" : "var(--accent-amber)"), background: "var(--bg-panel-alt)", padding: "1px 5px", border: "1px solid var(--border-subtle)" }}>
                  {st.direction}
                </span>
              </div>
              <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>
                {st.stage_name}
              </div>
              <div style={{ fontSize: 9, color: "var(--text-secondary)", lineHeight: 1.35, marginBottom: 6 }}>
                {st.mechanism}
              </div>
              <div style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-muted)", borderTop: "1px solid var(--border-subtle)", paddingTop: 4 }}>
                {st.metrics_note}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── WORKSPACE SUB-TABS (Sectors, Companies, Sensitivity, Analogues) ── */}
      <div style={{ display: "flex", gap: 6, borderBottom: "1px solid var(--border-default)", paddingBottom: 6 }}>
        {[
          { id: "sectors", label: "SECTOR SENSITIVITY & IMPACT", count: scenarioResult?.sector_impacts?.length },
          { id: "companies", label: "COMPANY BALANCE-SHEET & F&O", count: scenarioResult?.company_impacts?.length },
          { id: "sensitivity", label: "SENSITIVITY LADDER (+10 / +20 / +30%)" },
          { id: "analogues", label: "HISTORICAL BACKTEST ANALOGUES", count: scenarioResult?.historical_analogues?.length },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveSubTab(tab.id)}
            style={{
              background: activeSubTab === tab.id ? "var(--bg-panel-alt)" : "transparent",
              color: activeSubTab === tab.id ? "var(--accent-teal)" : "var(--text-secondary)",
              border: `1px solid ${activeSubTab === tab.id ? "var(--accent-teal)" : "var(--border-default)"}`,
              borderRadius: 2,
              padding: "4px 10px",
              fontSize: 9.5,
              fontFamily: "var(--mono)",
              fontWeight: activeSubTab === tab.id ? 700 : 500,
              cursor: "pointer",
            }}
          >
            {tab.label} {tab.count !== undefined && <span style={{ opacity: 0.6 }}>({tab.count})</span>}
          </button>
        ))}
      </div>

      {/* ── SUB-TAB 1: SECTOR SENSITIVITY TABLE (Directives 8, 16) ── */}
      {activeSubTab === "sectors" && (
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
          <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>Modelled Sector Return Impacts (Historical Beta Elasticity)</span>
            <span style={{ fontSize: 8.5, color: "var(--accent-teal)" }}>90% CONFIDENCE INTERVALS SHOWN</span>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="terminal-table">
              <thead>
                <tr>
                  <th>Sector</th>
                  <th>Transmission Channel</th>
                  <th style={{ textAlign: "right" }}>Beta (β)</th>
                  <th style={{ textAlign: "right" }}>Window (N)</th>
                  <th style={{ textAlign: "right" }}>Est Return Impact</th>
                  <th style={{ textAlign: "right" }}>90% Conf Interval</th>
                  <th style={{ textAlign: "center" }}>Uncertainty</th>
                  <th>Offsetting Factors</th>
                </tr>
              </thead>
              <tbody>
                {scenarioResult?.sector_impacts?.map((sec, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>{sec.sector}</td>
                    <td style={{ fontSize: 9.5, color: "var(--text-secondary)" }}>{sec.channel}</td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: sec.historical_beta > 0 ? "var(--accent-green)" : "var(--accent-red)" }}>
                      {sec.historical_beta > 0 ? "+" : ""}{sec.historical_beta.toFixed(2)}
                    </td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                      {sec.sample_size}d
                    </td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 700, color: sec.estimated_return_impact_pct > 0 ? "var(--accent-green)" : "var(--accent-red)" }}>
                      {sec.estimated_return_impact_pct > 0 ? "+" : ""}{sec.estimated_return_impact_pct.toFixed(1)}%
                    </td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontSize: 9, color: "var(--text-muted)" }}>
                      [{sec.lower_bound_pct.toFixed(1)}%, {sec.upper_bound_pct.toFixed(1)}%]
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <span style={{ fontSize: 8, fontFamily: "var(--mono)", padding: "1px 5px", borderRadius: 2, background: sec.uncertainty === "LOW" ? "var(--badge-green-bg)" : (sec.uncertainty === "MEDIUM" ? "var(--badge-amber-bg)" : "var(--badge-red-bg)"), color: sec.uncertainty === "LOW" ? "var(--accent-green)" : (sec.uncertainty === "MEDIUM" ? "var(--accent-amber)" : "var(--accent-red)") }}>
                        {sec.uncertainty}
                      </span>
                    </td>
                    <td style={{ fontSize: 8.5, color: "var(--text-muted)" }}>
                      {sec.offsetting_factors?.join("; ") || "None documented"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── SUB-TAB 2: COMPANY BALANCE-SHEET & DERIVATIVE TRANSMISSION (Directives 26, 27, 28, 29) ── */}
      {activeSubTab === "companies" && (
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
          <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>Company Financial Statement Transmission & F&O / Anomaly Context</span>
            <span style={{ fontSize: 8.5, color: "var(--accent-teal)" }}>AUDITED DISCLOSURES ONLY · NO FABRICATED VALUES</span>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="terminal-table">
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Disclosed Exposure</th>
                  <th>Financial Channel</th>
                  <th>Target Metric</th>
                  <th style={{ textAlign: "right" }}>Est Financial Shift</th>
                  <th style={{ textAlign: "right" }}>Est Market Move</th>
                  <th>F&O Context (Phase 4)</th>
                  <th>Anomaly State (Phase 6)</th>
                  <th style={{ textAlign: "center" }}>Evidence State</th>
                </tr>
              </thead>
              <tbody>
                {scenarioResult?.company_impacts?.map((c, idx) => (
                  <tr key={idx} style={{ background: c.evidence_state === "NOT_MEASURED" ? "rgba(255,255,255,0.01)" : "transparent" }}>
                    <td>
                      <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{c.symbol}</div>
                      <div style={{ fontSize: 8.5, color: "var(--text-muted)" }}>{c.name}</div>
                    </td>
                    <td style={{ fontSize: 9.5 }}>
                      {c.exposure_magnitude !== null ? (
                        <span style={{ fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>
                          {c.exposure_magnitude} {c.exposure_unit} ({c.exposure_direction})
                        </span>
                      ) : (
                        <span style={{ color: "var(--text-muted)", fontStyle: "italic" }}>Not Disclosed</span>
                      )}
                    </td>
                    <td style={{ fontSize: 9, color: "var(--text-muted)" }}>{c.financial_channel}</td>
                    <td style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-teal)" }}>{c.fundamental_metric_affected}</td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                      {c.estimated_fundamental_impact !== null ? (
                        `${c.estimated_fundamental_impact > 0 ? "+" : ""}${c.estimated_fundamental_impact} ${c.estimated_fundamental_unit.replace(/_/g, " ")}`
                      ) : (
                        <span style={{ color: "var(--text-muted)" }}>--</span>
                      )}
                    </td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 700, color: c.estimated_market_impact_pct > 0 ? "var(--accent-green)" : (c.estimated_market_impact_pct < 0 ? "var(--accent-red)" : "var(--text-muted)") }}>
                      {c.estimated_market_impact_pct !== null ? (
                        `${c.estimated_market_impact_pct > 0 ? "+" : ""}${c.estimated_market_impact_pct.toFixed(1)}%`
                      ) : (
                        <span style={{ color: "var(--text-muted)" }}>NOT MEASURED</span>
                      )}
                    </td>
                    <td style={{ fontSize: 8.5 }}>
                      {c.derivative_positioning_context ? (
                        <span style={{ fontFamily: "var(--mono)", color: "var(--accent-amber)" }}>
                          {c.derivative_positioning_context.positioning_state}
                        </span>
                      ) : (
                        <span style={{ color: "var(--text-muted)" }}>N/A</span>
                      )}
                    </td>
                    <td style={{ fontSize: 8.5 }}>
                      {c.anomaly_context?.is_anomalous ? (
                        <span style={{ fontFamily: "var(--mono)", color: "var(--accent-red)", fontWeight: 700 }}>
                          [ANOMALY] {c.anomaly_context.latest_severity}
                        </span>
                      ) : (
                        <span style={{ color: "var(--text-muted)" }}>NORMAL</span>
                      )}
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <span style={{ fontSize: 7.5, fontFamily: "var(--mono)", padding: "1px 4px", borderRadius: 2, background: c.evidence_state === "OBSERVED" ? "var(--badge-green-bg)" : (c.evidence_state === "NOT_MEASURED" ? "var(--bg-inset)" : "var(--border-subtle)"), color: c.evidence_state === "OBSERVED" ? "var(--accent-green)" : (c.evidence_state === "NOT_MEASURED" ? "var(--text-muted)" : "var(--accent-teal)") }}>
                        {c.evidence_state}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── SUB-TAB 3: SENSITIVITY LADDER (Directive 17) ── */}
      {activeSubTab === "sensitivity" && (
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: 12 }}>
          <div style={{ fontSize: 10, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", marginBottom: 8 }}>
            SCENARIO SENSITIVITY LADDER (+10% / +20% / +30% MAGNITUDE RESPONSE)
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
            {scenarioResult?.sensitivity_analysis?.map((pt, idx) => (
              <div key={idx} style={{ background: "var(--bg-inset)", border: "1px solid var(--border-default)", borderRadius: 2, padding: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-subtle)", paddingBottom: 4, marginBottom: 8 }}>
                  <span style={{ fontSize: 11, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                    SHOCK: {pt.shock_magnitude_pct > 0 ? "+" : ""}{pt.shock_magnitude_pct}%
                  </span>
                  <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                    {pt.sovereign_drag_note}
                  </span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {Object.entries(pt.sector_impacts).map(([sec, imp]) => (
                    <div key={sec} style={{ display: "flex", justifyContent: "space-between", fontSize: 9 }}>
                      <span style={{ color: "var(--text-secondary)" }}>{sec}</span>
                      <span style={{ fontFamily: "var(--mono)", fontWeight: 700, color: imp > 0 ? "var(--accent-green)" : "var(--accent-red)" }}>
                        {imp > 0 ? "+" : ""}{imp.toFixed(1)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── SUB-TAB 4: HISTORICAL BACKTEST ANALOGUES (Directive 22) ── */}
      {activeSubTab === "analogues" && (
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: 12 }}>
          <div style={{ fontSize: 10, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", marginBottom: 8 }}>
            HISTORICAL SHOCK EPISODES & MODEL CALIBRATION BACKTEST
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {scenarioResult?.historical_analogues?.map((ep, idx) => (
              <div key={idx} style={{ background: "var(--bg-inset)", border: "1px solid var(--border-default)", borderRadius: 2, padding: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: "var(--accent-teal)" }}>
                    {ep.episode_name}
                  </span>
                  <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                    {ep.episode_date}
                  </span>
                </div>
                <div style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-secondary)", marginBottom: 6 }}>
                  ACTUAL HISTORICAL SHOCK: <strong style={{ color: "var(--text-primary)" }}>{ep.actual_shock_pct > 0 ? "+" : ""}{ep.actual_shock_pct}%</strong>
                </div>
                <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", marginBottom: 4 }}>
                  ACTUAL SECTOR PERFORMANCE DURING EPISODE:
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                  {Object.entries(ep.actual_sector_outcomes).map(([sName, sPerf]) => (
                    <div key={sName} style={{ display: "flex", justifyContent: "space-between", fontSize: 8.5 }}>
                      <span style={{ color: "var(--text-secondary)" }}>{sName}</span>
                      <span style={{ fontFamily: "var(--mono)", fontWeight: 700, color: sPerf > 0 ? "var(--accent-green)" : "var(--accent-red)" }}>
                        {sPerf > 0 ? "+" : ""}{sPerf}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── TRUST / "WHY?" PROVENANCE INSPECTOR DRAWER (Directives 30, 35) ── */}
      {inspectorOpen && inspectorData && (
        <div
          style={{
            background: "var(--bg-inset)",
            border: "1px solid var(--accent-teal)",
            borderRadius: 2,
            padding: 12,
            marginTop: 6,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-subtle)", paddingBottom: 6, marginBottom: 8 }}>
            <div>
              <span style={{ fontSize: 11, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                TRANSMISSION & ASSUMPTIONS INSPECTOR: {inspectorData.scenario_name}
              </span>
              <span style={{ fontSize: 8.5, color: "var(--text-muted)", marginLeft: 8 }}>
                Version {inspectorData.methodology_version}
              </span>
            </div>
            <button
              onClick={() => setInspectorOpen(false)}
              style={{
                background: "transparent",
                border: "none",
                color: "var(--text-muted)",
                fontSize: 12,
                cursor: "pointer",
                fontFamily: "var(--mono)",
              }}
            >
              [✕] CLOSE
            </button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr", gap: 10, fontSize: 9 }}>
            
            {/* Box 1: Mathematical Specification */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", padding: 8, borderRadius: 2 }}>
              <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-teal)", fontWeight: 700, marginBottom: 4 }}>
                MATHEMATICAL TRANSMISSION FORMULA
              </div>
              <div style={{ fontFamily: "var(--mono)", color: "var(--text-primary)", marginBottom: 6 }}>
                {inspectorData.transmission_methodology?.formula}
              </div>
              <div style={{ color: "var(--text-secondary)", lineHeight: 1.4 }}>
                {inspectorData.transmission_methodology?.statistical_note}
              </div>
            </div>

            {/* Box 2: Documented Assumptions */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", padding: 8, borderRadius: 2 }}>
              <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-amber)", fontWeight: 700, marginBottom: 4 }}>
                EXPLICIT MODEL ASSUMPTIONS
              </div>
              <ul style={{ margin: 0, paddingLeft: 12, color: "var(--text-secondary)" }}>
                {inspectorData.assumptions?.map((asm, aIdx) => (
                  <li key={aIdx} style={{ marginBottom: 3 }}>{asm}</li>
                ))}
              </ul>
            </div>

            {/* Box 3: Model Limitations */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", padding: 8, borderRadius: 2 }}>
              <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-red)", fontWeight: 700, marginBottom: 4 }}>
                DOCUMENTED MODEL LIMITATIONS
              </div>
              <ul style={{ margin: 0, paddingLeft: 12, color: "var(--text-muted)" }}>
                {inspectorData.model_limitations?.map((lim, lIdx) => (
                  <li key={lIdx} style={{ marginBottom: 3 }}>{lim}</li>
                ))}
              </ul>
            </div>

          </div>

          <div style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--accent-amber)", marginTop: 8, borderTop: "1px solid var(--border-subtle)", paddingTop: 4 }}>
            {inspectorData.disclaimer}
          </div>
        </div>
      )}

    </div>
  );
}
