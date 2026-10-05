import React, { useState } from "react";
import Layout from "../components/layout/Layout";
import Sparkline from "../components/charts/Sparkline";
import InstitutionalTable from "../components/ui/InstitutionalTable";
import { useTerminalStore } from "../store/useTerminalStore";

const MOCK_INDICES = [
  { label: "NIFTY 50",       price: 24117.65, chg: 181.95, pct: 0.76,  spark: [23800, 23920, 23890, 24050, 24117.65] },
  { label: "SENSEX",         price: 77496.36, chg: 609.45, pct: 0.79,  spark: [76500, 76900, 76800, 77200, 77496.36] },
  { label: "BANK NIFTY",     price: 55403.60, chg: 3.25,   pct: 0.01,  spark: [55200, 55350, 55100, 55390, 55403.60] },
  { label: "INDIA VIX",      price: 14.20,    chg: -0.40,  pct: -2.74, spark: [15.2, 14.9, 14.6, 14.4, 14.20] },
  { label: "NIFTY NEXT 50",  price: 31245.80, chg: 145.20, pct: 0.47,  spark: [30950, 31050, 31100, 31200, 31245.80] },
];

const MULTI_ASSET_DATA = [
  { id: "1",  symbol: "ADANIPORTS", name: "Adani Ports & SEZ",      sector: "INFRA",   price: 1421.20, pctChange: 4.82,  volumeZ: 3.1, oiChange: 18.0, severity: "HIGH",     timestamp: "15:29:48", deliveryPct: 54.2, tradedQty: "1.2 Cr",  deliveryQty: "65.0 L", vwap: 1412.50, high: 1435.0, low: 1390.0, totalOi: "1.42 Cr", pcr: "1.18", diagnostic: "Unusual call accumulation and bulk block absorption at delivery support." },
  { id: "2",  symbol: "RELIANCE",   name: "Reliance Industries",    sector: "ENERGY",  price: 1532.10, pctChange: -0.82, volumeZ: 1.2, oiChange: 4.0,  severity: "NORMAL",   timestamp: "15:29:52", deliveryPct: 48.0, tradedQty: "82.4 L", deliveryQty: "39.5 L", vwap: 1536.20, high: 1548.0, low: 1528.0, totalOi: "2.85 Cr", pcr: "0.85", diagnostic: "Trading within normal statistical volatility bands. Crude pass-through neutral." },
  { id: "3",  symbol: "HDFCBANK",   name: "HDFC Bank Limited",      sector: "BANK",    price: 1004.30, pctChange: -2.11, volumeZ: 2.8, oiChange: 11.0, severity: "ELEVATED", timestamp: "15:29:55", deliveryPct: 62.8, tradedQty: "2.8 Cr",  deliveryQty: "1.75 Cr", vwap: 1012.00, high: 1024.0, low: 1001.0, totalOi: "6.12 Cr", pcr: "0.72", diagnostic: "FII basket selling pressure detected across large-cap banking constituents." },
  { id: "4",  symbol: "ADANIPOWER", name: "Adani Power Limited",    sector: "UTILITY", price: 597.85,  pctChange: -1.60, volumeZ: 3.4, oiChange: 18.6, severity: "CRITICAL", timestamp: "15:29:58", deliveryPct: 31.4, tradedQty: "8.42 Cr", deliveryQty: "2.64 Cr", vwap: 602.10,  high: 618.0,  low: 594.0,  totalOi: "4.80 Cr", pcr: "0.62", diagnostic: "Statistical volume burst (+3.4σ) driven by FPI block exit and short additions." },
  { id: "5",  symbol: "TATAMOTORS", name: "Tata Motors Limited",    sector: "AUTO",    price: 982.10,   pctChange: 2.15,  volumeZ: 3.4, oiChange: 22.0, severity: "HIGH",     timestamp: "15:29:40", deliveryPct: 68.2, tradedQty: "1.8 Cr",  deliveryQty: "1.22 Cr", vwap: 974.50,  high: 988.0,  low: 965.0,  totalOi: "3.20 Cr", pcr: "1.34", diagnostic: "Aggressive domestic institutional delivery accumulation on commercial vehicle telemetry." },
  { id: "6",  symbol: "INFY",       name: "Infosys Limited",        sector: "IT",      price: 1542.10,  pctChange: -1.12, volumeZ: 1.8, oiChange: -3.0, severity: "NORMAL",   timestamp: "15:29:44", deliveryPct: 44.5, tradedQty: "65.0 L", deliveryQty: "28.9 L", vwap: 1548.00, high: 1560.0, low: 1538.0, totalOi: "1.95 Cr", pcr: "0.92", diagnostic: "Routine index reweighting with long unwinding ahead of earnings preview." },
  { id: "7",  symbol: "BPCL",       name: "Bharat Petroleum",       sector: "ENERGY",  price: 612.30,   pctChange: -2.40, volumeZ: 3.2, oiChange: 19.0, severity: "HIGH",     timestamp: "15:29:50", deliveryPct: 28.5, tradedQty: "2.4 Cr",  deliveryQty: "68.4 L", vwap: 620.40,  high: 628.0,  low: 610.0,  totalOi: "2.10 Cr", pcr: "0.58", diagnostic: "Crack spread compression and Brent crude escalation impacting gross refining margins." },
  { id: "8",  symbol: "SBIN",       name: "State Bank of India",    sector: "BANK",    price: 812.40,   pctChange: 0.45,  volumeZ: 2.6, oiChange: 14.0, severity: "ELEVATED", timestamp: "15:29:36", deliveryPct: 51.2, tradedQty: "1.6 Cr",  deliveryQty: "82.0 L", vwap: 809.20,  high: 816.0,  low: 804.0,  totalOi: "4.15 Cr", pcr: "1.05", diagnostic: "PSU credit cycle expansion balanced by interbank systemic liquidity absorption." },
  { id: "9",  symbol: "ICICIBANK",  name: "ICICI Bank Limited",     sector: "BANK",    price: 1242.80,  pctChange: 1.15,  volumeZ: 2.1, oiChange: 8.5,  severity: "WATCH",    timestamp: "15:29:42", deliveryPct: 58.6, tradedQty: "1.4 Cr",  deliveryQty: "82.0 L", vwap: 1238.00, high: 1248.0, low: 1232.0, totalOi: "3.40 Cr", pcr: "1.12", diagnostic: "Private bank credit quality resilience with foreign retail broker inflows." },
  { id: "10", symbol: "TCS",        name: "Tata Consultancy",       sector: "IT",      price: 3842.00,  pctChange: 1.10,  volumeZ: 1.4, oiChange: 2.5,  severity: "NORMAL",   timestamp: "15:29:30", deliveryPct: 52.4, tradedQty: "42.0 L", deliveryQty: "22.0 L", vwap: 3835.00, high: 3860.0, low: 3820.0, totalOi: "1.20 Cr", pcr: "1.08", diagnostic: "Steady BFSI deal ramp-ups providing earnings defense in defensive allocation." },
  { id: "11", symbol: "LT",         name: "Larsen & Toubro",        sector: "CAPGOODS",price: 3540.20,  pctChange: 0.92,  volumeZ: 2.3, oiChange: 9.0,  severity: "WATCH",    timestamp: "15:29:28", deliveryPct: 61.0, tradedQty: "38.0 L", deliveryQty: "23.2 L", vwap: 3530.00, high: 3560.0, low: 3515.0, totalOi: "1.65 Cr", pcr: "1.25", diagnostic: "Domestic infrastructure order pipeline expansion offsetting Middle East execution delays." },
  { id: "12", symbol: "JSWSTEEL",   name: "JSW Steel Limited",      sector: "METALS",  price: 842.40,   pctChange: -0.96, volumeZ: 2.0, oiChange: 12.0, severity: "WATCH",    timestamp: "15:29:32", deliveryPct: 36.2, tradedQty: "92.0 L", deliveryQty: "33.3 L", vwap: 848.00,  high: 855.0,  low: 838.0,  totalOi: "2.40 Cr", pcr: "0.68", diagnostic: "Global coking coal cost headwinds and China export dumping margin contraction." },
];

const MARKETS_TABLE_COLS = [
  { key: "symbol",    label: "ASSET",       type: "ticker" },
  { key: "sector",    label: "SECTOR",      align: "left" },
  { key: "price",     label: "PRICE",       type: "price",    align: "right" },
  { key: "pctChange", label: "1D",          type: "change",   align: "right" },
  { key: "volumeZ",   label: "VOL (σ)",     type: "zScore",   align: "right" },
  { key: "oiChange",  label: "OI (%)",      type: "oiChange", align: "right" },
  { key: "deliveryPct", label: "DELIV %",   align: "right" },
  { key: "severity",  label: "ANOMALY",     type: "severity", align: "center" },
  { key: "timestamp", label: "TIMESTAMP",   type: "source",   align: "right" },
];

const SECTORS_LIST = [
  { label: "NIFTY IT",     val: "+1.42%", up: true,  flow: "+₹480 Cr" },
  { label: "NIFTY FMCG",   val: "+1.18%", up: true,  flow: "+₹210 Cr" },
  { label: "NIFTY BANK",   val: "+0.83%", up: true,  flow: "-₹180 Cr" },
  { label: "NIFTY AUTO",   val: "+0.55%", up: true,  flow: "+₹95 Cr" },
  { label: "NIFTY PHARMA", val: "+0.12%", up: true,  flow: "+₹40 Cr" },
  { label: "NIFTY METAL",  val: "-0.24%", up: false, flow: "-₹310 Cr" },
  { label: "NIFTY ENERGY", val: "-1.05%", up: false, flow: "-₹540 Cr" },
];

export default function Markets() {
  const { marketData } = useTerminalStore();

  const indices = MOCK_INDICES.map((seed) => {
    const live = marketData?.indices?.[seed.label.toLowerCase().replace(" ", "_")] || marketData?.[seed.label.toLowerCase()];
    return {
      ...seed,
      price: live?.price ?? seed.price,
      pct: live?.pct_change ?? seed.pct,
      chg: live?.change ?? seed.chg,
    };
  });

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        
        {/* ── TOP BAR: 5 BENCHMARK INDICES ── */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6 }}>
          {indices.map((idx) => {
            const isVix = idx.label === "INDIA VIX";
            const isUp = isVix ? idx.pct <= 0 : idx.pct >= 0;
            const color = isUp ? "var(--accent-green)" : "var(--accent-red)";
            return (
              <div
                key={idx.label}
                style={{
                  background: "#0d1117",
                  border: "1px solid var(--border-default)",
                  borderRadius: 2,
                  padding: "6px 8px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700 }}>
                    {idx.label}
                  </span>
                  <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: isUp ? "var(--accent-green)" : "var(--accent-red)", fontWeight: 600 }}>
                    {isUp ? "▲" : "▼"} {idx.pct >= 0 ? "+" : ""}{idx.pct.toFixed(2)}%
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 4 }}>
                  <span style={{ fontSize: 13.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                    {typeof idx.price === "number" ? (idx.price > 1000 ? idx.price.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : idx.price.toFixed(2)) : idx.price}
                  </span>
                  <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-micro)" }}>
                    Δ {idx.chg >= 0 ? "+" : ""}{Number(idx.chg).toFixed(2)}
                  </span>
                </div>

                <div style={{ width: "100%", height: 16, marginTop: 4, paddingTop: 2, borderTop: "1px solid var(--border-subtle)" }}>
                  <Sparkline points={idx.spark} color={color} height={16} width={180} />
                </div>
              </div>
            );
          })}
        </div>

        {/* ── CORE OPERATIONAL SURFACE: INSTITUTIONAL MULTI-ASSET TABLE ── */}
        <InstitutionalTable
          title="NSE MULTI-ASSET CAPITAL MARKETS & DERIVATIVES MATRIX"
          subtitle="TICK-BY-TICK EXECUTION & STATISTICAL VOLATILITY DISPERSION"
          data={MULTI_ASSET_DATA}
          columns={MARKETS_TABLE_COLS}
          defaultSortKey="volumeZ"
          defaultSortDir="desc"
          searchable={true}
        />

        {/* ── LOWER ANALYTICAL GRIDS: FLOWS & SECTOR BREADTH ── */}
        <div className="grid-12">
          
          {/* FII / DII INSTITUTIONAL CASH ABSORPTION (6 COLS) */}
          <div className="col-span-6" style={{ background: "#0d1117", border: "1px solid var(--border-default)", borderRadius: 2 }}>
            <div className="panel-header">
              <span>Institutional Flow Delta (FII vs DII)</span>
              <span style={{ fontSize: 8.5, color: "var(--text-micro)" }}>SESSION NET · NSE CASH</span>
            </div>

            <div style={{ padding: "8px 10px", display: "flex", flexDirection: "column", gap: 8 }}>
              {/* FII Net */}
              <div style={{ background: "#080a0f", border: "1px solid var(--border-subtle)", borderRadius: 2, padding: "6px 8px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span style={{ fontSize: 10, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>FOREIGN INSTITUTIONAL (FII)</span>
                  <span style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-red)" }}>-₹3,247.12 Cr</span>
                </div>
                <div style={{ height: 3, background: "#1c1417", marginTop: 5, borderRadius: 1, overflow: "hidden" }}>
                  <div style={{ width: "68%", height: "100%", background: "var(--accent-red)" }} />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, color: "var(--text-micro)", fontSize: 8.5, fontFamily: "var(--mono)" }}>
                  <span>GROSS BUY: ₹8,142 Cr</span>
                  <span>GROSS SELL: ₹11,389 Cr</span>
                </div>
              </div>

              {/* DII Net */}
              <div style={{ background: "#080a0f", border: "1px solid var(--border-subtle)", borderRadius: 2, padding: "6px 8px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span style={{ fontSize: 10, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>DOMESTIC INSTITUTIONAL (DII)</span>
                  <span style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-green)" }}>+₹4,102.45 Cr</span>
                </div>
                <div style={{ height: 3, background: "#0c1a17", marginTop: 5, borderRadius: 1, overflow: "hidden" }}>
                  <div style={{ width: "82%", height: "100%", background: "var(--accent-green)" }} />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, color: "var(--text-micro)", fontSize: 8.5, fontFamily: "var(--mono)" }}>
                  <span>MUTUAL FUNDS + SIP RUN-RATE</span>
                  <span>ABSORPTION RATIO: 1.26x</span>
                </div>
              </div>
            </div>
          </div>

          {/* NSE SECTOR RELATIVE STRENGTH MATRIX (6 COLS) */}
          <div className="col-span-6" style={{ background: "#0d1117", border: "1px solid var(--border-default)", borderRadius: 2 }}>
            <div className="panel-header">
              <span>NSE Sectoral Relative Strength & Flow Tracing</span>
              <span style={{ fontSize: 8.5, color: "var(--accent-green)" }}>● LIVE BREADTH</span>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table className="terminal-table">
                <thead>
                  <tr>
                    <th>Index</th>
                    <th style={{ textAlign: "right" }}>Day Return</th>
                    <th style={{ textAlign: "right" }}>Est Net Flow</th>
                    <th style={{ textAlign: "right" }}>Breadth</th>
                  </tr>
                </thead>
                <tbody>
                  {SECTORS_LIST.map((s) => (
                    <tr key={s.label}>
                      <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>{s.label}</td>
                      <td style={{ textAlign: "right", fontWeight: 700, color: s.up ? "var(--accent-green)" : "var(--accent-red)" }}>
                        {s.val}
                      </td>
                      <td style={{ textAlign: "right", color: "var(--text-secondary)" }}>{s.flow}</td>
                      <td style={{ textAlign: "right" }}>
                        <span style={{ fontSize: 8.5, color: s.up ? "var(--accent-green)" : "var(--accent-red)", fontWeight: 600 }}>
                          {s.up ? "ACCUMULATION" : "DISTRIBUTION"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>

      </div>
    </Layout>
  );
}
