import React, { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import Layout from "../components/layout/Layout";
import { useTerminalStore } from "../store/useTerminalStore";
import Sparkline from "../components/charts/Sparkline";
import TransmissionGraph from "../components/intel/TransmissionGraph";
import InstitutionalTable from "../components/ui/InstitutionalTable";
import TickValue from "../components/ui/TickValue";

// ── Static seed datasets (active if backend is priming) ─────────────────────
const BENCHMARK_SEEDS = [
  { key: "nifty",      sym: "NIFTY 50",   type: "EQUITY", price: 24117.65, chg: 181.95, pct: 0.76,  spark: [23850, 23920, 23900, 24040, 24117.65] },
  { key: "bank_nifty", sym: "BANK NIFTY", type: "BANKING", price: 55403.60, chg: 3.25,   pct: 0.01,  spark: [55100, 55250, 55080, 55380, 55403.60] },
  { key: "vix",        sym: "INDIA VIX",  type: "VOL",     price: 14.20,    chg: -0.40,  pct: -2.74, spark: [15.2, 14.9, 14.6, 14.4, 14.20] },
  { key: "usd_inr",    sym: "USD / INR",  type: "FX",      price: 83.24,    chg: 0.08,   pct: 0.10,  spark: [83.15, 83.18, 83.22, 83.20, 83.24] },
  { key: "brent",      sym: "BRENT CRUDE",type: "ENERGY",  price: 85.12,    chg: 3.88,   pct: 4.80,  spark: [81.5, 82.2, 83.4, 84.1, 85.12] },
  { key: "gold",       sym: "GOLD (10g)", type: "BULLION", price: 76240.0,  chg: 865.0,  pct: 1.15,  spark: [74800, 75200, 75600, 75900, 76240] },
];

const SOVEREIGN_RISK_FACTORS = [
  { factor: "System Liquidity (LAF)", value: "+₹1.62L Cr", status: "SURPLUS", level: "LOW RISK", score: 18, tone: "green", detail: "RBI absorption mode" },
  { factor: "10Y G-Sec Sovereign Yield", value: "7.042%", status: "STABLE", level: "NORMAL", score: 32, tone: "green", detail: "Spread vs US 10Y: +262 bps" },
  { factor: "Headline CPI Inflation", value: "5.10% YoY", status: "STICKY", level: "ELEVATED", score: 58, tone: "amber", detail: "Food basket volatility" },
  { factor: "FII Net Flow Pressure", value: "-₹3,247 Cr", status: "OUTFLOW", level: "HIGH DRAG", score: 74, tone: "red", detail: "DII Absorbed +₹4,102 Cr" },
  { factor: "FX Reserves / Import Cover", value: "$674.2 Bn", status: "ROBUST", level: "LOW RISK", score: 12, tone: "green", detail: "11.2 months import cover" },
];

const TRANSMISSION_CHANNELS = [
  {
    source: "Middle-East Transit Stress",
    target: "OMCs & Aviation Margins",
    transmission: "Brent $85.12 → Refining Crack Spreads (-$1.8/bbl) → OMC EBITDA -3.2%",
    severity: "HIGH SEVERITY",
    tag: "ENERGY PASS-THROUGH",
    tone: "red",
  },
  {
    source: "US 10Y Yield Firming (4.42%)",
    target: "Large-Cap Banking Constituents",
    transmission: "Rate spread compression → FII Equity Outflow (-₹3,247 Cr) → HDFC/ICICI drag",
    severity: "ELEVATED",
    tag: "CAPITAL FLIGHT",
    tone: "amber",
  },
  {
    source: "Red Sea Freight Rate Surge",
    target: "Engineering & Auto Exports",
    transmission: "Shanghai-Rotterdam container spot +140% → Cape routing +14 days",
    severity: "MODERATE",
    tag: "SUPPLY CHAIN",
    tone: "amber",
  },
  {
    source: "LNG Spot Dislocation ($13.40)",
    target: "City Gas Distribution (CGD)",
    transmission: "APM gas deficit → Open market LNG blending → CGD margin squeeze",
    severity: "WATCH",
    tag: "FEEDSTOCK SURGE",
    tone: "green",
  },
];

const ACTIVE_ANOMALIES_SUMMARY = [
  { symbol: "ADANIPORTS", sector: "INFRA", price: "1,421.20", change: "+4.82%", zScore: "+3.1σ", oi: "+18%", severity: "HIGH", tone: "red" },
  { symbol: "ADANIPOWER", sector: "UTILITY", price: "597.85", change: "-1.60%", zScore: "+3.4σ", oi: "+18.6%", severity: "CRITICAL", tone: "red" },
  { symbol: "TATAMOTORS", sector: "AUTO", price: "982.10", change: "+2.15%", zScore: "+3.4σ", oi: "+22%", severity: "HIGH", tone: "red" },
  { symbol: "BPCL", sector: "ENERGY", price: "612.30", change: "-2.40%", zScore: "+3.2σ", oi: "+19%", severity: "HIGH", tone: "red" },
  { symbol: "HDFCBANK", sector: "BANK", price: "1,004.30", change: "-2.11%", zScore: "+2.8σ", oi: "+11%", severity: "ELEVATED", tone: "amber" },
  { symbol: "USDINR-FUT", sector: "FX", price: "83.26", change: "+0.12%", zScore: "+3.2σ", oi: "+31%", severity: "ELEVATED", tone: "amber" },
];

const CATALYST_TIMELINE = [
  { time: "23:02", event: "Brent crude oil shock detected (+4.8% to $85.12/bbl)", impact: "Direct compression on Indian OMC gross refining margins; USD/INR spot up to 83.24.", tone: "red" },
  { time: "22:57", event: "FII net equity selling increased to -₹3,247 Cr", impact: "DII absorbing flow (+₹4,102 Cr) preventing benchmark break below 24,000 support.", tone: "red" },
  { time: "22:44", event: "Geopolitical escalation: drone intercept in Red Sea corridor", impact: "Container freight rates increase +140%; Europe-bound Indian export logistics delayed.", tone: "red" },
  { time: "22:15", event: "RBI absorbs ₹1.62 Lakh Crore under Standing Deposit Facility", impact: "Interbank weighted call rate (WACR) stable at 6.48% within operational corridor.", tone: "green" },
  { time: "21:30", event: "US 10Y sovereign yield touches 4.42% following ISM print", impact: "Spread vs Indian 10Y (7.042%) narrows to 262 bps; foreign debt inflows moderate.", tone: "amber" },
];

export default function Home() {
  const { marketData, macroData, globalSignal } = useTerminalStore();

  const irsScore = macroData?.irs?.score ?? 67;
  const irsZone  = macroData?.irs?.zone ?? "HIGH STRESS";
  const regimeState = globalSignal?.state || "RISK-OFF";
  const regimeConf  = globalSignal?.confidence || 78;

  // Real-time instrument integration
  const instruments = useMemo(() => {
    return BENCHMARK_SEEDS.map((seed) => {
      const live =
        marketData?.indices?.[seed.key] ||
        marketData?.[seed.key] ||
        null;

      const price = live?.price ?? seed.price;
      const pct   = live?.pct_change ?? seed.pct;
      const chg   = live?.change ?? seed.chg;

      const isPositive = pct >= 0;
      const isVix = seed.key === "vix";
      const isFx = seed.key === "usd_inr";
      
      let tone = isPositive ? "green" : "red";
      if (isVix) tone = pct <= 0 ? "green" : "red";
      if (isFx)  tone = pct <= 0 ? "green" : "amber";

      return {
        ...seed,
        price,
        pct,
        chg,
        tone,
      };
    });
  }, [marketData]);

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        
        {/* ── ROW 1: INDIA MARKET PULSE STRIP (5 INSTRUMENTS) ── */}
        <div style={{ background: "#0d1117", border: "1px solid var(--border-default)", borderRadius: 2 }}>
          <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>INDIA MARKET PULSE</span>
            <span style={{ fontSize: 8.5, color: "var(--accent-green)", fontFamily: "var(--mono)", fontWeight: 700 }}>
              ● REAL-TIME TELEMETRY
            </span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0, 1fr))", divideX: "1px solid var(--border-subtle)" }}>
            {instruments.map((inst, idx) => {
              const isPos = inst.pct >= 0;
              const color = inst.tone === "green" ? "var(--accent-green)" : inst.tone === "red" ? "var(--accent-red)" : "var(--accent-amber)";
              return (
                <div
                  key={inst.sym}
                  style={{
                    padding: "8px 10px",
                    borderLeft: idx > 0 ? "1px solid var(--border-subtle)" : undefined,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700 }}>
                      {inst.sym}
                    </span>
                    <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-micro)", background: "#06080c", padding: "1px 4px", border: "1px solid #1a2230", borderRadius: 2 }}>
                      {inst.type}
                    </span>
                  </div>

                  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 4 }}>
                    <span style={{ fontSize: 14, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                      <TickValue
                        value={inst.price}
                        format={(p) => (typeof p === "number" ? (p > 1000 ? p.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : p.toFixed(2)) : p)}
                      />
                    </span>
                    <span style={{ fontSize: 10.5, fontFamily: "var(--mono)", fontWeight: 700, color }}>
                      {isPos ? "+" : ""}{inst.pct.toFixed(2)}%
                    </span>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 4, paddingTop: 4, borderTop: "1px solid var(--border-subtle)" }}>
                    <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-micro)" }}>
                      Δ {inst.chg >= 0 ? "+" : ""}{inst.chg.toFixed(2)}
                    </span>
                    <div style={{ width: 55, height: 14 }}>
                      <Sparkline points={inst.spark} color={color} height={14} width={55} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── ROW 2: MARKET REGIME & INDIA SOVEREIGN RISK ── */}
        <div className="grid-12">
          
          {/* MARKET REGIME (6 COLS) */}
          <div className="col-span-6" style={{ background: "#0d1117", border: "1px solid var(--border-default)", borderRadius: 2, padding: "8px 10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700, letterSpacing: "0.05em" }}>
                MARKET REGIME DETECTOR
              </span>
              <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-teal)", background: "#06080c", padding: "1px 6px", border: "1px solid #1a2230", borderRadius: 2 }}>
                AUTOMATED INFERENCE
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginTop: 6 }}>
              <span style={{ fontSize: 18, fontFamily: "var(--mono)", fontWeight: 800, color: "var(--accent-red)", letterSpacing: "0.04em" }}>
                {regimeState}
              </span>
              <span style={{ fontSize: 11, fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>
                Confidence: <strong style={{ color: "var(--text-primary)" }}>{regimeConf}%</strong>
              </span>
            </div>

            <div style={{ fontSize: 10, color: "var(--text-muted)", fontFamily: "var(--mono)", marginTop: 6, lineHeight: 1.4, background: "#080a0f", padding: "6px 8px", borderRadius: 2, border: "1px solid var(--border-subtle)" }}>
              <span style={{ color: "var(--text-secondary)", fontWeight: 600 }}>Primary Driver:</span> Energy transit spike (Brent &gt; $85/bbl) combined with sustained foreign institutional net equity selling (-₹3,247 Cr). Defensive rotation into IT & FMCG.
            </div>
          </div>

          {/* INDIA SOVEREIGN RISK (6 COLS) */}
          <Link
            to="/exposure"
            style={{
              textDecoration: "none",
              background: "#0d1117",
              border: "1px solid var(--border-default)",
              borderRadius: 2,
              padding: "8px 10px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
            className="col-span-6 hover:border-[#38bdf8]"
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700, letterSpacing: "0.05em" }}>
                INDIA RISK INDEX (IMSI)
              </span>
              <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-red)", background: "#1a0f12", border: "1px solid #3b1820", padding: "1px 6px", borderRadius: 2, fontWeight: 700 }}>
                ↑ HIGH RISK
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 6 }}>
              <span style={{ fontSize: 18, fontFamily: "var(--mono)", fontWeight: 800, color: "var(--accent-red)" }}>
                {irsScore} <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 400 }}>/ 100</span>
              </span>
              <span style={{ fontSize: 10.5, fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>
                Sovereign LAF Liquidity: <strong style={{ color: "var(--accent-green)" }}>+₹1.62L Cr Surplus</strong>
              </span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4, marginTop: 6 }}>
              <div style={{ background: "#080a0f", padding: "3px 5px", borderRadius: 2, border: "1px solid var(--border-subtle)", fontSize: 8.5, fontFamily: "var(--mono)" }}>
                <span style={{ color: "var(--text-micro)" }}>10Y G-SEC: </span>
                <span style={{ color: "var(--text-primary)", fontWeight: 600 }}>7.042%</span>
              </div>
              <div style={{ background: "#080a0f", padding: "3px 5px", borderRadius: 2, border: "1px solid var(--border-subtle)", fontSize: 8.5, fontFamily: "var(--mono)" }}>
                <span style={{ color: "var(--text-micro)" }}>CPI YOY: </span>
                <span style={{ color: "var(--accent-amber)", fontWeight: 600 }}>5.10%</span>
              </div>
              <div style={{ background: "#080a0f", padding: "3px 5px", borderRadius: 2, border: "1px solid var(--border-subtle)", fontSize: 8.5, fontFamily: "var(--mono)" }}>
                <span style={{ color: "var(--text-micro)" }}>FX COVER: </span>
                <span style={{ color: "var(--accent-green)", fontWeight: 600 }}>11.2 Mo</span>
              </div>
            </div>
          </Link>

        </div>

        {/* ── ROW 3: GLOBAL → INDIA TRANSMISSION & ACTIVE ANOMALIES (6 COLS / 6 COLS) ── */}
        <div className="grid-12">
          
          {/* GLOBAL → INDIA TRANSMISSION SUMMARY (6 COLS) */}
          <div className="col-span-6" style={{ background: "#0d1117", border: "1px solid var(--border-default)", borderRadius: 2 }}>
            <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>GLOBAL → INDIA TRANSMISSION</span>
              <Link to="/transmission" style={{ fontSize: 8.5, color: "var(--accent-teal)", textDecoration: "none", fontFamily: "var(--mono)", fontWeight: 700 }}>
                FULL DEPENDENCY MAP →
              </Link>
            </div>

            {/* CAUSALITY TRANSMISSION STRIP */}
            <div style={{ padding: "6px 8px", background: "#080a0f", borderBottom: "1px solid var(--border-subtle)" }}>
              <div style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-teal)", fontWeight: 700, display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
                <span>WAR / HORMUZ</span>
                <span style={{ color: "var(--text-muted)" }}>→</span>
                <span style={{ color: "var(--accent-red)" }}>OIL ($85.12)</span>
                <span style={{ color: "var(--text-muted)" }}>→</span>
                <span style={{ color: "var(--accent-amber)" }}>INR (83.24)</span>
                <span style={{ color: "var(--text-muted)" }}>→</span>
                <span style={{ color: "var(--accent-green)" }}>RBI LIQUIDITY</span>
                <span style={{ color: "var(--text-muted)" }}>→</span>
                <span style={{ color: "var(--accent-red)" }}>EQUITIES & OMCS</span>
              </div>
            </div>

            <div style={{ padding: "6px 8px", display: "flex", flexDirection: "column", gap: 5 }}>
              {TRANSMISSION_CHANNELS.map((t, idx) => (
                <div
                  key={idx}
                  style={{
                    background: "#080a0f",
                    border: "1px solid var(--border-subtle)",
                    borderRadius: 2,
                    padding: "5px 7px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-teal)", fontWeight: 700 }}>
                      {t.tag}
                    </span>
                    <span style={{ fontSize: 8, fontFamily: "var(--mono)", fontWeight: 700, color: t.tone === "red" ? "var(--accent-red)" : t.tone === "amber" ? "var(--accent-amber)" : "var(--accent-green)" }}>
                      {t.severity}
                    </span>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 6, margin: "3px 0 2px 0" }}>
                    <span style={{ fontSize: 10, fontFamily: "var(--sans)", color: "var(--text-primary)", fontWeight: 600 }}>
                      {t.source}
                    </span>
                    <span style={{ color: "var(--text-muted)", fontSize: 9 }}>→</span>
                    <span style={{ fontSize: 10, fontFamily: "var(--sans)", color: "var(--text-secondary)" }}>
                      {t.target}
                    </span>
                  </div>

                  <div style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)", lineHeight: 1.35, background: "#0c1017", padding: "3px 5px", borderRadius: 2, marginTop: 2 }}>
                    {t.transmission}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ACTIVE ANOMALIES TABLE (6 COLS) */}
          <div className="col-span-6" style={{ background: "#0d1117", border: "1px solid var(--border-default)", borderRadius: 2 }}>
            <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>ACTIVE ANOMALIES SURVEILLANCE</span>
              <Link to="/anomalies" style={{ fontSize: 8.5, color: "var(--accent-teal)", textDecoration: "none", fontFamily: "var(--mono)", fontWeight: 700 }}>
                SURVEILLANCE DESK →
              </Link>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table className="terminal-table">
                <thead>
                  <tr>
                    <th>Asset</th>
                    <th style={{ textAlign: "right" }}>Price</th>
                    <th style={{ textAlign: "right" }}>1D %</th>
                    <th style={{ textAlign: "right" }}>Vol (σ)</th>
                    <th style={{ textAlign: "right" }}>OI %</th>
                    <th style={{ textAlign: "center" }}>Anomaly</th>
                  </tr>
                </thead>
                <tbody>
                  {ACTIVE_ANOMALIES_SUMMARY.map((a) => (
                    <tr key={a.symbol}>
                      <td>
                        <span style={{ fontWeight: 700, color: "var(--accent-teal)", fontFamily: "var(--mono)" }}>{a.symbol}</span>
                        <span style={{ fontSize: 8, color: "var(--text-micro)", marginLeft: 4 }}>{a.sector}</span>
                      </td>
                      <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-primary)" }}>{a.price}</td>
                      <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 700, color: a.change.startsWith("+") ? "var(--accent-green)" : "var(--accent-red)" }}>
                        {a.change}
                      </td>
                      <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-red)" }}>
                        {a.zScore}
                      </td>
                      <td style={{ textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>
                        {a.oi}
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", fontWeight: 700, color: a.tone === "red" ? "var(--accent-red)" : "var(--accent-amber)" }}>
                          {a.severity}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ padding: "6px 8px", borderTop: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-micro)" }}>
                SURVEILLANCE CRITERIA: Z-SCORE &gt; +2.5σ OR OI BUILDUP &gt; 15%
              </span>
              <Link to="/anomalies" style={{ fontSize: 8.5, color: "var(--accent-teal)", fontFamily: "var(--mono)", textDecoration: "none" }}>
                INSPECT 12 ANOMALIES →
              </Link>
            </div>
          </div>

        </div>

        {/* ── ROW 4: EVENT TIMELINE (12 COLS) ── */}
        <div style={{ background: "#0d1117", border: "1px solid var(--border-default)", borderRadius: 2 }}>
          <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>EVENT TIMELINE & RECENT SIGNALS</span>
            <Link to="/events" style={{ fontSize: 8.5, color: "var(--accent-teal)", textDecoration: "none", fontFamily: "var(--mono)", fontWeight: 700 }}>
              ALL EVENTS & TELEMETRY →
            </Link>
          </div>

          <div style={{ padding: "6px 8px", display: "flex", flexDirection: "column", gap: 5 }}>
            {CATALYST_TIMELINE.map((item, idx) => (
              <div
                key={`${idx}-${item.time}`}
                className={idx === 0 ? "row-arrive" : undefined}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 8,
                  padding: "6px 8px",
                  background: "#080a0f",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: 2,
                }}
              >
                <span
                  style={{
                    fontFamily: "var(--mono)",
                    fontSize: 10,
                    fontWeight: 700,
                    color: "var(--accent-teal)",
                    flexShrink: 0,
                    width: 42,
                  }}
                >
                  {item.time}
                </span>

                <span
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: "50%",
                    background: item.tone === "green" ? "var(--accent-green)" : item.tone === "red" ? "var(--accent-red)" : "var(--accent-amber)",
                    marginTop: 4,
                    flexShrink: 0,
                  }}
                />

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 10, fontFamily: "var(--sans)", color: "var(--text-primary)", fontWeight: 600 }}>
                    {item.event}
                  </div>
                  <div style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)", marginTop: 2, lineHeight: 1.3 }}>
                    {item.impact}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── ROW 5: GLOBAL → INDIA TRANSMISSION NETWORK MAP ── */}
        <TransmissionGraph />

      </div>
    </Layout>
  );
}
