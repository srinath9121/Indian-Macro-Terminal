import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import Layout from "../components/layout/Layout";
import TrustInspector from "../components/intel/TrustInspector";

const EXPOSURE_VULNERABILITY = [
  { commodity: "Crude Oil (Brent / Urals)", importShare: "87.4%", annualBill: "$138.2 Bn", priceSpot: "$85.12/bbl", shockThreshold: ">$90/bbl", sensitivity: "+$10/bbl historically associated with ~35-45 bps CPI pass-through & ~0.4% CAD pressure", status: "HIGH VULNERABILITY", tone: "red", sectors: "OMCs, Aviation, Paints, Chemicals" },
  { commodity: "Coking Coal (Aus / Russian)", importShare: "82.1%", annualBill: "$19.4 Bn", priceSpot: "$264/t", shockThreshold: ">$300/t", sensitivity: "Disclosures indicate +$50/t coking coal price associated with ~150-180 bps primary steel margin headwind absent price pass-through", status: "ELEVATED", tone: "amber", sectors: "Primary Steel (TATASTEEL, JSWSTEEL)" },
  { commodity: "Liquefied Natural Gas (LNG)", importShare: "48.2%", annualBill: "$14.8 Bn", priceSpot: "$13.40/MMBtu", shockThreshold: ">$16/MMBtu", sensitivity: "APM domestic gas allocation cuts require spot LNG blending at market tariffs", status: "ELEVATED", tone: "amber", sectors: "City Gas Distribution (ATGL, IGL, MGL), Fertilizers" },
  { commodity: "Edible Oils (Palm & Soy)", importShare: "58.0%", annualBill: "$16.2 Bn", priceSpot: "$980/t", shockThreshold: ">$1,100/t", sensitivity: "Food basket CPI transmission observed with empirical 30-45 day lag", status: "MODERATE", tone: "green", sectors: "FMCG, Edible Oil Refiners (AWL, PATANJALI)" },
  { commodity: "Active Pharma Ingredients (API)", importShare: "68.5%", annualBill: "$4.8 Bn", priceSpot: "Index 108.4", shockThreshold: ">120.0", sensitivity: "Key starting material (KSM) price shocks affect formulation operating margins", status: "MODERATE", tone: "green", sectors: "Pharma Formulations (SUNPHARMA, DRREDDY)" },
  { commodity: "Gold & Bullion", importShare: "92.0%", annualBill: "$45.6 Bn", priceSpot: "₹76,240/10g", shockThreshold: ">₹80,000/10g", sensitivity: "Merchandise trade deficit widening historically moderated by customs duty adjustments", status: "WATCH", tone: "amber", sectors: "Jewellery Retail (TITAN, KALYAN)" },
];

const SECTOR_SENSITIVITY_MATRIX = [
  { sector: "Oil Marketing (OMCs)", oilBeta: -0.84, fxBeta: -0.62, rateBeta: -0.15, netExposure: "CRITICAL NEGATIVE", diagnostic: "Retail price administration historically leaves refining crack spread compression as earnings sensitivity channel." },
  { sector: "Aviation & Airlines", oilBeta: -0.78, fxBeta: -0.71, rateBeta: -0.42, netExposure: "HIGH NEGATIVE", diagnostic: "ATF constitutes 38-42% of operational costs; dollar aircraft leases create sensitivity to rupee depreciation." },
  { sector: "Paints & Adhesives", oilBeta: -0.65, fxBeta: -0.40, rateBeta: -0.20, netExposure: "HIGH NEGATIVE", diagnostic: "Monomer and solvent feedstock derived from petroleum distillation fractions." },
  { sector: "Primary Metals & Steel", oilBeta: +0.22, fxBeta: +0.35, rateBeta: -0.55, netExposure: "MODERATE POSITIVE", diagnostic: "Export realization gains from weak INR historically partially offset imported coking coal costs." },
  { sector: "IT Services", oilBeta: -0.05, fxBeta: +0.72, rateBeta: -0.48, netExposure: "NET BENEFICIARY", diagnostic: "Disclosed constant currency notes indicate 100 bps USD/INR move historically associated with 25-32 bps EBIT margin expansion post-hedging." },
  { sector: "Pharmaceuticals", oilBeta: -0.12, fxBeta: +0.55, rateBeta: -0.10, netExposure: "NET BENEFICIARY", diagnostic: "US generic sales realization in rupee terms historically provides positive margin cushion against imported API price surges." },
];

const CANONICAL_UNIVERSE = [
  { symbol: "RELIANCE", name: "Reliance Industries", sector: "Energy / Retail / Telecom" },
  { symbol: "BPCL", name: "Bharat Petroleum", sector: "Energy / Refining & Mktg" },
  { symbol: "TATAMOTORS", name: "Tata Motors", sector: "Automobiles / JLR" },
  { symbol: "HDFCBANK", name: "HDFC Bank", sector: "Financial Services" },
  { symbol: "TCS", name: "Tata Consultancy Services", sector: "Information Technology" },
  { symbol: "INFY", name: "Infosys", sector: "Information Technology" },
  { symbol: "JSWSTEEL", name: "JSW Steel", sector: "Metals & Mining" },
  { symbol: "ADANIPORTS", name: "Adani Ports & SEZ", sector: "Infrastructure" },
];

export default function Exposure() {
  const [selectedCompany, setSelectedCompany] = useState("BPCL");
  const [searchQuery, setSearchQuery] = useState("");
  const [companySnapshot, setCompanySnapshot] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeTrustMetric, setActiveTrustMetric] = useState(null);

  const filteredUniverse = CANONICAL_UNIVERSE.filter((c) =>
    c.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.sector.toLowerCase().includes(searchQuery.toLowerCase())
  );

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    fetch(`/api/fundamentals/snapshot/${selectedCompany}`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load snapshot");
        return res.json();
      })
      .then((data) => {
        if (isMounted) {
          setCompanySnapshot(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error("Fundamental snapshot fetch error:", err);
        if (isMounted) setLoading(false);
      });
    return () => { isMounted = false; };
  }, [selectedCompany]);

  const snap = companySnapshot;

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        
        {/* HEADER BAR */}
        <div
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-default)",
            borderRadius: 2,
            padding: "8px 12px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.04em" }}>
              INDIA MACRO & CORPORATE TRANSMISSION WORKSTATION
            </div>
            <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontFamily: "var(--sans)", marginTop: 2 }}>
              Point-in-Time balance-sheet transmission, input-cost sensitivity, and audited factor disclosures.
            </div>
          </div>

          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-teal)", background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", padding: "2px 6px", borderRadius: 2, fontWeight: 700 }}>
              PIT AUDIT SAFE: known_at &le; t
            </span>
            <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-amber)", background: "var(--badge-amber-bg)", border: "1px solid var(--border-subtle)", padding: "2px 6px", borderRadius: 2, fontWeight: 700 }}>
              SEBI CONSOLIDATED TTM
            </span>
          </div>
        </div>

        {/* SECTION 1: CORPORATE FUNDAMENTALS & TRANSMISSION DESK (PHASE 5) */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "10px 12px" }}>
          
          {/* TOP CONTROLS & TICKER RAIL */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, borderBottom: "1px solid var(--border-default)", paddingBottom: 6, flexWrap: "wrap", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 10, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                Target Entity:
              </span>
              
              {/* E2: High-speed search bar */}
              <div style={{ position: "relative" }}>
                <input
                  type="text"
                  placeholder="FILTER TICKERS..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setSearchQuery("");
                    if (e.key === "Enter" && filteredUniverse.length > 0) {
                      setSelectedCompany(filteredUniverse[0].symbol);
                    }
                  }}
                  style={{
                    padding: "2px 8px",
                    background: "var(--bg-inset)",
                    border: "1px solid var(--border-default)",
                    color: "var(--text-primary)",
                    fontSize: 9,
                    fontFamily: "var(--mono)",
                    borderRadius: 2,
                    outline: "none",
                    width: 140,
                  }}
                />
              </div>

              {/* Ticker pills with sliding indicator */}
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap", position: "relative" }}>
                {filteredUniverse.map((c) => {
                  const isSelected = selectedCompany === c.symbol;
                  return (
                    <button
                      key={c.symbol}
                      className="tactile-press"
                      onClick={() => setSelectedCompany(c.symbol)}
                      style={{
                        position: "relative",
                        fontFamily: "var(--mono)",
                        fontSize: 9.5,
                        fontWeight: 700,
                        padding: "2px 8px",
                        background: "transparent",
                        color: isSelected ? "#000" : "var(--text-secondary)",
                        border: `1px solid ${isSelected ? "var(--accent-teal)" : "var(--border-default)"}`,
                        borderRadius: 2,
                        cursor: "pointer",
                        zIndex: 1,
                        transition: "color 0.15s ease",
                      }}
                    >
                      {isSelected && (
                        <motion.div
                          layoutId="activeExposureEntityPill"
                          transition={{ type: "spring", damping: 30, stiffness: 400 }}
                          style={{
                            position: "absolute",
                            inset: 0,
                            background: "var(--accent-teal)",
                            borderRadius: 1,
                            zIndex: -1,
                          }}
                        />
                      )}
                      {c.symbol}
                    </button>
                  );
                })}
              </div>
            </div>

            {snap && (
              <div style={{ display: "flex", gap: 8, fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)", alignItems: "center" }}>
                <span>ISIN: <strong style={{ color: "var(--text-primary)" }}>{snap.company_id}</strong></span>
                <span>Period End: <strong style={{ color: "var(--text-primary)" }}>{snap.latest_period_end}</strong></span>
                <span>Filing: <strong style={{ color: "var(--accent-teal)" }}>{snap.latest_publication_date}</strong></span>
                <span>Lag: <strong style={{ color: "var(--text-primary)" }}>{snap.staleness_days}d</strong></span>
                
                <button
                  className="tactile-press"
                  onClick={() => setActiveTrustMetric({
                    label: `${snap.symbol || selectedCompany} Factor Exposure & PIT Disclosures`,
                    value: `ISIN: ${snap.company_id}`,
                    period: snap.latest_period_end,
                    published: snap.latest_publication_date,
                    source: "Official NSE/BSE Quarterly Filings & SEBI Consolidated Disclosures",
                    calculation: "Point-in-time balance sheet regression with known_at <= t constraint against Brent crude, USD/INR, and sovereign yield benchmarks.",
                    regime: snap.operating_margin_regime,
                  })}
                  style={{
                    background: "var(--bg-inset)",
                    border: "1px solid var(--accent-teal)",
                    color: "var(--accent-teal)",
                    padding: "2px 6px",
                    borderRadius: 2,
                    fontSize: 8.5,
                    fontFamily: "var(--mono)",
                    cursor: "pointer",
                    fontWeight: 700,
                  }}
                >
                  AUDIT DRAWER ↗
                </button>
              </div>
            )}
          </div>

          {loading ? (
            <div style={{ padding: "24px 0", textAlign: "center", fontFamily: "var(--mono)", fontSize: 11, color: "var(--text-muted)" }}>
              Fetching Point-in-Time Fundamental Snapshot & Disclosures...
            </div>
          ) : snap ? (
            <div>
              {/* PRIMARY FINANCIAL METRICS GRID */}
              <div className="exposure-metrics-grid">
                
                {/* Revenue TTM */}
                <div
                  onClick={() => setActiveTrustMetric({
                    label: "Revenue (TTM)",
                    value: `₹${(snap.revenue_ttm_cr || 0).toLocaleString()} Cr`,
                    period: snap.latest_period_end,
                    published: snap.latest_publication_date,
                    source: "Official NSE/BSE Quarterly Filings (Consolidated)",
                    calculation: "Sum of latest 4 quarterly reported operating revenues prior to point-in-time cutoff.",
                    regime: snap.revenue_growth_regime
                  })}
                  style={{ background: "var(--bg-inset)", border: "1px solid var(--border-default)", padding: "6px 8px", borderRadius: 2, cursor: "pointer" }}
                >
                  <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", textTransform: "uppercase" }}>Revenue TTM</div>
                  <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", marginTop: 2 }}>
                    ₹{snap.revenue_ttm_cr ? `${(snap.revenue_ttm_cr / 1000).toFixed(1)}k Cr` : "N/A"}
                  </div>
                  <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", marginTop: 2, color: (snap.revenue_growth_yoy_pct || 0) >= 0 ? "var(--accent-green)" : "var(--accent-red)" }}>
                    YoY: {snap.revenue_growth_yoy_pct !== null ? `${snap.revenue_growth_yoy_pct > 0 ? "+" : ""}${snap.revenue_growth_yoy_pct}%` : "—"} ({snap.revenue_growth_regime})
                  </div>
                </div>

                {/* Operating / EBITDA Margin */}
                <div
                  onClick={() => setActiveTrustMetric({
                    label: "EBITDA Margin",
                    value: `${snap.ebitda_margin_pct}%`,
                    period: snap.latest_period_end,
                    published: snap.latest_publication_date,
                    source: "Company Financial Statements",
                    calculation: "(TTM Operating Profit + Depreciation) / TTM Revenue * 100",
                    regime: snap.operating_margin_regime
                  })}
                  style={{ background: "var(--bg-inset)", border: "1px solid var(--border-default)", padding: "6px 8px", borderRadius: 2, cursor: "pointer" }}
                >
                  <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", textTransform: "uppercase" }}>EBITDA Margin</div>
                  <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)", marginTop: 2 }}>
                    {snap.ebitda_margin_pct !== null ? `${snap.ebitda_margin_pct}%` : "N/A"}
                  </div>
                  <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", marginTop: 2, color: snap.operating_margin_regime === "COMPRESSING" ? "var(--accent-red)" : snap.operating_margin_regime === "EXPANDING" ? "var(--accent-green)" : "var(--text-muted)" }}>
                    Regime: {snap.operating_margin_regime}
                  </div>
                </div>

                {/* Net Debt */}
                <div
                  onClick={() => setActiveTrustMetric({
                    label: "Net Debt",
                    value: snap.net_debt_cr !== null ? `₹${snap.net_debt_cr.toLocaleString()} Cr` : "N/A",
                    period: snap.latest_period_end,
                    published: snap.latest_publication_date,
                    source: "Consolidated Balance Sheet Notes",
                    calculation: "Total Gross Borrowings - (Cash & Cash Equivalents + Current Liquid Investments)",
                    regime: snap.leverage_regime
                  })}
                  style={{ background: "var(--bg-inset)", border: "1px solid var(--border-default)", padding: "6px 8px", borderRadius: 2, cursor: "pointer" }}
                >
                  <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", textTransform: "uppercase" }}>Net Debt</div>
                  <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: (snap.net_debt_cr || 0) > 0 ? "var(--accent-amber)" : "var(--accent-green)", marginTop: 2 }}>
                    {snap.net_debt_cr !== null ? `₹${(snap.net_debt_cr / 1000).toFixed(1)}k Cr` : "N/A"}
                  </div>
                  <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", marginTop: 2, color: "var(--text-muted)" }}>
                    D/E: {snap.debt_to_equity !== null ? `${snap.debt_to_equity.toFixed(2)}x` : "0.0x"} ({snap.leverage_regime})
                  </div>
                </div>

                {/* Interest Coverage */}
                <div
                  onClick={() => setActiveTrustMetric({
                    label: "Interest Coverage",
                    value: snap.interest_coverage !== null ? `${snap.interest_coverage}x` : (snap.total_debt_cr === 0 ? "Debt-Free / Infinite" : "Unavailable"),
                    period: snap.latest_period_end,
                    published: snap.latest_publication_date,
                    source: "Profit & Loss Account",
                    calculation: "EBIT_ttm / Finance Costs_ttm (guarded against zero/negative denominators; never defaulted to 0)",
                    regime: (snap.interest_coverage || 99) < 2.0 ? "VULNERABLE" : "SOUND"
                  })}
                  style={{ background: "var(--bg-inset)", border: "1px solid var(--border-default)", padding: "6px 8px", borderRadius: 2, cursor: "pointer" }}
                >
                  <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", textTransform: "uppercase" }}>Interest Coverage</div>
                  <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: snap.interest_coverage === null ? "var(--accent-teal)" : snap.interest_coverage < 2.0 ? "var(--accent-red)" : "var(--accent-green)", marginTop: 2 }}>
                    {snap.interest_coverage !== null ? `${snap.interest_coverage}x` : (snap.total_debt_cr === 0 ? "Debt-Free" : "N/A")}
                  </div>
                  <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", marginTop: 2, color: "var(--text-muted)" }}>
                    {snap.interest_coverage !== null && snap.interest_coverage < 2.0 ? "Fragile Buffer (<2x)" : "Adequate Solvency"}
                  </div>
                </div>

                {/* Cash Conversion Cycle (Working Capital) */}
                <div
                  onClick={() => setActiveTrustMetric({
                    label: "Cash Conversion Cycle",
                    value: snap.cash_conversion_cycle_days !== null ? `${snap.cash_conversion_cycle_days} Days` : "Not Applicable (Financial)",
                    period: snap.latest_period_end,
                    published: snap.latest_publication_date,
                    source: "Balance Sheet Operating Schedules",
                    calculation: "DSO (Receivables/Revenue*365) + DIO (Inventory/COGS*365) - DPO (Payables/COGS*365)",
                    regime: "WORKING_CAPITAL_EFFICIENCY"
                  })}
                  style={{ background: "var(--bg-inset)", border: "1px solid var(--border-default)", padding: "6px 8px", borderRadius: 2, cursor: "pointer" }}
                >
                  <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", textTransform: "uppercase" }}>Working Capital CCC</div>
                  <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", marginTop: 2 }}>
                    {snap.cash_conversion_cycle_days !== null ? `${snap.cash_conversion_cycle_days}d` : "Bank N/A"}
                  </div>
                  <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", marginTop: 2, color: "var(--text-muted)" }}>
                    {snap.dso_days ? `DSO ${snap.dso_days}d / DIO ${snap.dio_days}d` : "Deposit Model"}
                  </div>
                </div>

                {/* Valuation Multiple */}
                <div
                  onClick={() => setActiveTrustMetric({
                    label: "Valuation Multiples",
                    value: `P/E: ${snap.pe_ratio}x | EV/EBITDA: ${snap.ev_to_ebitda}x`,
                    period: snap.latest_period_end,
                    published: snap.latest_publication_date,
                    source: "EOD Market Settlement vs TTM Diluted PAT",
                    calculation: "Market Capitalisation / TTM Consolidated PAT. EV = MktCap + NetDebt.",
                    regime: "VALUATION_CONTEXT"
                  })}
                  style={{ background: "var(--bg-inset)", border: "1px solid var(--border-default)", padding: "6px 8px", borderRadius: 2, cursor: "pointer" }}
                >
                  <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", textTransform: "uppercase" }}>P/E Multiple</div>
                  <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)", marginTop: 2 }}>
                    {snap.pe_ratio !== null ? `${snap.pe_ratio}x` : "N/A"}
                  </div>
                  <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", marginTop: 2, color: "var(--text-muted)" }}>
                    P/B: {snap.pb_ratio ? `${snap.pb_ratio}x` : "—"} | EV: {snap.ev_to_ebitda ? `${snap.ev_to_ebitda}x` : "—"}
                  </div>
                </div>

              </div>

              {/* TRUST UX INSPECTOR (DIRECTIVE 26) */}
              {activeTrustMetric && (
                <div style={{ background: "var(--bg-inset)", border: "1px solid var(--accent-teal)", padding: "6px 10px", borderRadius: 2, marginBottom: 8, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-teal)", fontWeight: 700, textTransform: "uppercase" }}>
                      [TRUST AUDIT] {activeTrustMetric.label}: {activeTrustMetric.value}
                    </span>
                    <span style={{ fontSize: 9, color: "var(--text-muted)", marginLeft: 8 }}>
                      Filing Period: <strong>{activeTrustMetric.period}</strong> | Published: <strong>{activeTrustMetric.published}</strong> | Source: <strong>{activeTrustMetric.source}</strong>
                    </span>
                    <div style={{ fontSize: 8.5, color: "var(--text-secondary)", fontFamily: "var(--mono)", marginTop: 2 }}>
                      Methodology: {activeTrustMetric.calculation}
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveTrustMetric(null)}
                    style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer", fontFamily: "var(--mono)", fontSize: 10 }}
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* TWO COLUMN WORKSPACE: DISCLOSED EXPOSURES + TRANSMISSION GRAPH EDGES */}
              <div className="exposure-split-grid">
                
                {/* DISCLOSED FACTOR EXPOSURES */}
                <div style={{ background: "var(--bg-inset)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
                  <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>Audited Factor Exposures (Commodity, FX & Rate)</span>
                    <span style={{ fontSize: 8.5, color: "var(--accent-teal)" }}>ANNUAL REPORT NOTES</span>
                  </div>
                  <div style={{ overflowX: "auto" }}>
                    <table className="terminal-table">
                      <thead>
                        <tr>
                          <th>Factor</th>
                          <th>Type</th>
                          <th style={{ textAlign: "right" }}>Exposure Magnitude</th>
                          <th>Direction</th>
                          <th>Hedged</th>
                          <th style={{ textAlign: "right" }}>Evidence State</th>
                        </tr>
                      </thead>
                      <tbody>
                        {snap.exposures && snap.exposures.length > 0 ? (
                          snap.exposures.map((e, idx) => (
                            <tr key={idx}>
                              <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>{e.factor}</td>
                              <td style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>{e.exposure_type}</td>
                              <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-primary)" }}>
                                {e.magnitude !== null ? `${e.magnitude} ${e.unit}` : "NOT MEASURED"}
                              </td>
                              <td style={{ fontFamily: "var(--mono)", fontSize: 9, fontWeight: 700, color: e.direction === "NEGATIVE" ? "var(--accent-red)" : e.direction === "POSITIVE" ? "var(--accent-green)" : "var(--text-muted)" }}>
                                {e.direction}
                              </td>
                              <td style={{ fontFamily: "var(--mono)", fontSize: 9, color: "var(--text-secondary)" }}>
                                {e.hedged_fraction !== null ? `${(e.hedged_fraction * 100).toFixed(0)}%` : "—"}
                              </td>
                              <td style={{ textAlign: "right" }}>
                                <span style={{
                                  fontSize: 8.5,
                                  fontFamily: "var(--mono)",
                                  fontWeight: 700,
                                  color: e.evidence_state === "OBSERVED" ? "var(--accent-teal)" : e.evidence_state === "CALCULATED" ? "var(--accent-green)" : "var(--text-muted)"
                                }}>
                                  {e.evidence_state}
                                </span>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr><td colSpan="6" style={{ textAlign: "center", color: "var(--text-muted)", fontSize: 9 }}>No disclosed factor exposure records</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* BALANCE-SHEET TRANSMISSION EDGES */}
                <div style={{ background: "var(--bg-inset)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
                  <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>Financial Channel Transmission Edges</span>
                    <span style={{ fontSize: 8.5, color: "var(--text-muted)" }}>SHOCK &rarr; CHANNEL &rarr; TARGET</span>
                  </div>
                  <div style={{ overflowX: "auto" }}>
                    <table className="terminal-table">
                      <thead>
                        <tr>
                          <th>Shock</th>
                          <th>Financial Channel</th>
                          <th>Target</th>
                          <th style={{ textAlign: "right" }}>Beta (β)</th>
                          <th style={{ textAlign: "right" }}>Corr (ρ)</th>
                          <th style={{ textAlign: "right" }}>Stability</th>
                        </tr>
                      </thead>
                      <tbody>
                        {snap.transmission_edges && snap.transmission_edges.length > 0 ? (
                          snap.transmission_edges.map((ed, idx) => (
                            <tr key={idx}>
                              <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>{ed.shock_factor}</td>
                              <td style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-teal)" }}>{ed.financial_channel}</td>
                              <td style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>{ed.fundamental_target}</td>
                              <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 700, color: ed.historical_beta < 0 ? "var(--accent-red)" : "var(--accent-green)" }}>
                                {ed.historical_beta !== null ? `${ed.historical_beta > 0 ? "+" : ""}${ed.historical_beta.toFixed(2)}` : "—"}
                              </td>
                              <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>
                                {ed.correlation !== null ? ed.correlation.toFixed(2) : "—"}
                              </td>
                              <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontSize: 8.5, color: ed.beta_stability === "STABLE" ? "var(--accent-green)" : "var(--accent-amber)" }}>
                                {ed.beta_stability}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr><td colSpan="6" style={{ textAlign: "center", color: "var(--text-muted)", fontSize: 9 }}>No transmission edges mapped for entity</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

              </div>

            </div>
          ) : null}

        </div>

        {/* SECTION 2: COMMODITY IMPORT VULNERABILITY TABLE */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
          <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>India Sovereign Commodity Import Vulnerability & Pass-Through</span>
            <span style={{ fontSize: 8.5, color: "var(--accent-teal)" }}>MACRO SENSITIVITIES</span>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table className="terminal-table">
              <thead>
                <tr>
                  <th>Commodity</th>
                  <th style={{ textAlign: "right" }}>Import Dep %</th>
                  <th style={{ textAlign: "right" }}>Annual Outflow</th>
                  <th style={{ textAlign: "right" }}>Current Spot</th>
                  <th style={{ textAlign: "right" }}>Shock Threshold</th>
                  <th>Sensitivity / Macro Transmission</th>
                  <th>Impacted Sectors</th>
                  <th style={{ textAlign: "right" }}>Vulnerability</th>
                </tr>
              </thead>
              <tbody>
                {EXPOSURE_VULNERABILITY.map((c) => (
                  <tr key={c.commodity} className="tactile-row">
                    <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>{c.commodity}</td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>{c.importShare}</td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>{c.annualBill}</td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>{c.priceSpot}</td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--accent-amber)" }}>{c.shockThreshold}</td>
                    <td style={{ fontSize: 9.5, color: "var(--text-muted)", maxWidth: 280 }}>{c.sensitivity}</td>
                    <td style={{ fontSize: 9, color: "var(--text-secondary)" }}>{c.sectors}</td>
                    <td style={{ textAlign: "right" }}>
                      <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", fontWeight: 700, color: c.tone === "red" ? "var(--accent-red)" : c.tone === "amber" ? "var(--accent-amber)" : "var(--accent-green)" }}>
                        {c.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* SECTION 3: SECTORAL BETA & SENSITIVITY MATRIX */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
          <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>Indian Sectoral Elasticity Matrix (Oil, FX, Rate Betas)</span>
            <span style={{ fontSize: 8.5, color: "var(--text-muted)" }}>HISTORICAL COVARIANCE 3Y</span>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table className="terminal-table">
              <thead>
                <tr>
                  <th>NSE Sector Group</th>
                  <th style={{ textAlign: "right" }}>Crude Oil Beta (β)</th>
                  <th style={{ textAlign: "right" }}>USD/INR Beta (β)</th>
                  <th style={{ textAlign: "right" }}>10Y Yield Beta (β)</th>
                  <th>Net Regime Exposure</th>
                  <th>Analytical Diagnostic</th>
                </tr>
              </thead>
              <tbody>
                {SECTOR_SENSITIVITY_MATRIX.map((s) => (
                  <tr key={s.sector} className="tactile-row">
                    <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>{s.sector}</td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 600, color: s.oilBeta < 0 ? "var(--accent-red)" : "var(--accent-green)" }}>
                      {s.oilBeta > 0 ? "+" : ""}{s.oilBeta.toFixed(2)}
                    </td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 600, color: s.fxBeta < 0 ? "var(--accent-red)" : "var(--accent-green)" }}>
                      {s.fxBeta > 0 ? "+" : ""}{s.fxBeta.toFixed(2)}
                    </td>
                    <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 600, color: s.rateBeta < 0 ? "var(--accent-red)" : "var(--accent-green)" }}>
                      {s.rateBeta > 0 ? "+" : ""}{s.rateBeta.toFixed(2)}
                    </td>
                    <td style={{ fontFamily: "var(--mono)", fontSize: 9, fontWeight: 700, color: s.netExposure.includes("CRITICAL") || s.netExposure.includes("HIGH") ? "var(--accent-red)" : s.netExposure.includes("BENEFICIARY") ? "var(--accent-green)" : "var(--accent-amber)" }}>
                      {s.netExposure}
                    </td>
                    <td style={{ fontSize: 9.5, color: "var(--text-muted)" }}>{s.diagnostic}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* E1: TRUST & POINT-IN-TIME PROVENANCE INSPECTOR DRAWER */}
        <TrustInspector item={activeTrustMetric} onClose={() => setActiveTrustMetric(null)} />

      </div>
    </Layout>
  );
}
