import React, { useState, useEffect } from "react";
import Layout from "../components/layout/Layout";
import InstitutionalTable from "../components/ui/InstitutionalTable";
import { useTerminalStore } from "../store/useTerminalStore";
import { fetchApi } from "../services/api";

const TABS = [
  { id: "cross_asset", label: "CROSS-ASSET ANOMALY MATRIX", count: 12 },
  { id: "conglomerates", label: "COMPANY & CONGLOMERATE SURVEILLANCE (ADANI GROUP)", count: 7 },
  { id: "derivatives", label: "DERIVATIVES & OI VOLATILITY BURSTS", count: 5 },
];

const CROSS_ASSET_DATA = [
  { id: "1",  symbol: "ADANIPORTS", name: "Adani Ports & SEZ",      sector: "INFRA",   price: 1421.20, pctChange: 4.82,  volumeZ: 3.1, oiChange: 18.0, severity: "HIGH",     timestamp: "15:29:48", deliveryPct: 54.2, tradedQty: "1.2 Cr",  deliveryQty: "65.0 L", vwap: 1412.50, high: 1435.0, low: 1390.0, totalOi: "1.42 Cr", pcr: "1.18", diagnostic: "Unusual call accumulation and bulk block absorption at delivery support." },
  { id: "2",  symbol: "TATAMOTORS", name: "Tata Motors Limited",    sector: "AUTO",    price: 982.10,   pctChange: 2.15,  volumeZ: 3.4, oiChange: 22.0, severity: "HIGH",     timestamp: "15:29:40", deliveryPct: 68.2, tradedQty: "1.8 Cr",  deliveryQty: "1.22 Cr", vwap: 974.50,  high: 988.0,  low: 965.0,  totalOi: "3.20 Cr", pcr: "1.34", diagnostic: "Statistical volume burst (+3.4σ) driven by domestic CV telemetry." },
  { id: "3",  symbol: "ADANIPOWER", name: "Adani Power Limited",    sector: "UTILITY", price: 597.85,  pctChange: -1.60, volumeZ: 3.4, oiChange: 18.6, severity: "CRITICAL", timestamp: "15:29:58", deliveryPct: 31.4, tradedQty: "8.42 Cr", deliveryQty: "2.64 Cr", vwap: 602.10,  high: 618.0,  low: 594.0,  totalOi: "4.80 Cr", pcr: "0.62", diagnostic: "Statistical volume burst (+3.4σ) driven by FPI block exit and short additions." },
  { id: "4",  symbol: "BPCL",       name: "Bharat Petroleum",       sector: "ENERGY",  price: 612.30,   pctChange: -2.40, volumeZ: 3.2, oiChange: 19.0, severity: "HIGH",     timestamp: "15:29:50", deliveryPct: 28.5, tradedQty: "2.4 Cr",  deliveryQty: "68.4 L", vwap: 620.40,  high: 628.0,  low: 610.0,  totalOi: "2.10 Cr", pcr: "0.58", diagnostic: "Crack spread compression and Brent crude escalation impacting gross refining margins." },
  { id: "5",  symbol: "HDFCBANK",   name: "HDFC Bank Limited",      sector: "BANK",    price: 1004.30, pctChange: -2.11, volumeZ: 2.8, oiChange: 11.0, severity: "ELEVATED", timestamp: "15:29:55", deliveryPct: 62.8, tradedQty: "2.8 Cr",  deliveryQty: "1.75 Cr", vwap: 1012.00, high: 1024.0, low: 1001.0, totalOi: "6.12 Cr", pcr: "0.72", diagnostic: "FII basket selling pressure detected across large-cap banking constituents." },
  { id: "6",  symbol: "SBIN",       name: "State Bank of India",    sector: "BANK",    price: 812.40,   pctChange: 0.45,  volumeZ: 2.6, oiChange: 14.0, severity: "ELEVATED", timestamp: "15:29:36", deliveryPct: 51.2, tradedQty: "1.6 Cr",  deliveryQty: "82.0 L", vwap: 809.20,  high: 816.0,  low: 804.0,  totalOi: "4.15 Cr", pcr: "1.05", diagnostic: "PSU credit cycle expansion balanced by interbank systemic liquidity absorption." },
  { id: "7",  symbol: "LT",         name: "Larsen & Toubro",        sector: "CAPGOODS",price: 3540.20,  pctChange: 0.92,  volumeZ: 2.3, oiChange: 9.0,  severity: "WATCH",    timestamp: "15:29:28", deliveryPct: 61.0, tradedQty: "38.0 L", deliveryQty: "23.2 L", vwap: 3530.00, high: 3560.0, low: 3515.0, totalOi: "1.65 Cr", pcr: "1.25", diagnostic: "Domestic infrastructure order pipeline expansion offsetting Middle East execution delays." },
  { id: "8",  symbol: "ICICIBANK",  name: "ICICI Bank Limited",     sector: "BANK",    price: 1242.80,  pctChange: 1.15,  volumeZ: 2.1, oiChange: 8.5,  severity: "WATCH",    timestamp: "15:29:42", deliveryPct: 58.6, tradedQty: "1.4 Cr",  deliveryQty: "82.0 L", vwap: 1238.00, high: 1248.0, low: 1232.0, totalOi: "3.40 Cr", pcr: "1.12", diagnostic: "Private bank credit quality resilience with foreign retail broker inflows." },
  { id: "9",  symbol: "JSWSTEEL",   name: "JSW Steel Limited",      sector: "METALS",  price: 842.40,   pctChange: -0.96, volumeZ: 2.0, oiChange: 12.0, severity: "WATCH",    timestamp: "15:29:32", deliveryPct: 36.2, tradedQty: "92.0 L", deliveryQty: "33.3 L", vwap: 848.00,  high: 855.0,  low: 838.0,  totalOi: "2.40 Cr", pcr: "0.68", diagnostic: "Global coking coal cost headwinds and China export dumping margin contraction." },
  { id: "10", symbol: "INFY",       name: "Infosys Limited",        sector: "IT",      price: 1542.10,  pctChange: -1.12, volumeZ: 1.8, oiChange: -3.0, severity: "NORMAL",   timestamp: "15:29:44", deliveryPct: 44.5, tradedQty: "65.0 L", deliveryQty: "28.9 L", vwap: 1548.00, high: 1560.0, low: 1538.0, totalOi: "1.95 Cr", pcr: "0.92", diagnostic: "Routine index reweighting with long unwinding ahead of earnings preview." },
  { id: "11", symbol: "RELIANCE",   name: "Reliance Industries",    sector: "ENERGY",  price: 1532.10,  pctChange: -0.82, volumeZ: 1.2, oiChange: 4.0,  severity: "NORMAL",   timestamp: "15:29:52", deliveryPct: 48.0, tradedQty: "82.4 L", deliveryQty: "39.5 L", vwap: 1536.20, high: 1548.0, low: 1528.0, totalOi: "2.85 Cr", pcr: "0.85", diagnostic: "Trading within normal statistical volatility bands. Crude pass-through neutral." },
  { id: "12", symbol: "TCS",        name: "Tata Consultancy",       sector: "IT",      price: 3842.00,  pctChange: 1.10,  volumeZ: 1.4, oiChange: 2.5,  severity: "NORMAL",   timestamp: "15:29:30", deliveryPct: 52.4, tradedQty: "42.0 L", deliveryQty: "22.0 L", vwap: 3835.00, high: 3860.0, low: 3820.0, totalOi: "1.20 Cr", pcr: "1.08", diagnostic: "Steady BFSI deal ramp-ups providing earnings defense in defensive allocation." },
];

const CONGLOMERATE_DATA = [
  { id: "c1", symbol: "ADANIENT",   name: "Adani Enterprises",     sector: "INCUBATOR", price: 3120.40, pctChange: 3.12,  volumeZ: 2.9, oiChange: 14.5, severity: "HIGH",     timestamp: "15:29:59", deliveryPct: 42.1, tradedQty: "34.2 L", deliveryQty: "14.4 L", vwap: 3105.0, high: 3145.0, low: 3080.0, totalOi: "85.2 L", pcr: "1.02", diagnostic: "Airport traffic uptick and green hydrogen capex announcements driving block call buying." },
  { id: "c2", symbol: "ADANIPORTS", name: "Adani Ports & SEZ",     sector: "INFRA",     price: 1421.20, pctChange: 4.82,  volumeZ: 3.1, oiChange: 18.0, severity: "HIGH",     timestamp: "15:29:48", deliveryPct: 54.2, tradedQty: "1.2 Cr",  deliveryQty: "65.0 L", vwap: 1412.50, high: 1435.0, low: 1390.0, totalOi: "1.42 Cr", pcr: "1.18", diagnostic: "Monthly cargo volume record (38 MMT) triggering institutional accumulation." },
  { id: "c3", symbol: "ADANIPOWER", name: "Adani Power",           sector: "UTILITY",   price: 597.85,  pctChange: -1.60, volumeZ: 3.4, oiChange: 18.6, severity: "CRITICAL", timestamp: "15:29:58", deliveryPct: 31.4, tradedQty: "8.42 Cr", deliveryQty: "2.64 Cr", vwap: 602.10,  high: 618.0,  low: 594.0,  totalOi: "4.80 Cr", pcr: "0.62", diagnostic: "Imported coal price volatility and power purchase renegotiations causing volume dump." },
  { id: "c4", symbol: "ADANIGREEN", name: "Adani Green Energy",    sector: "RENEWABLE", price: 1780.50, pctChange: 0.85,  volumeZ: 1.9, oiChange: 6.2,  severity: "WATCH",    timestamp: "15:29:35", deliveryPct: 61.2, tradedQty: "18.5 L", deliveryQty: "11.3 L", vwap: 1775.0, high: 1795.0, low: 1765.0, totalOi: "42.0 L", pcr: "1.15", diagnostic: "Operational capacity additions in Khavda park on schedule; foreign debt refinancing stable." },
  { id: "c5", symbol: "ATGL",       name: "Adani Total Gas",       sector: "CITY GAS",  price: 785.40,  pctChange: -1.25, volumeZ: 2.4, oiChange: 9.8,  severity: "ELEVATED", timestamp: "15:29:22", deliveryPct: 38.5, tradedQty: "28.4 L", deliveryQty: "10.9 L", vwap: 792.0,  high: 804.0,  low: 781.0,  totalOi: "58.0 L", pcr: "0.78", diagnostic: "Domestic APM gas allocation cut impact on CNG operating margins." },
  { id: "c6", symbol: "AWL",        name: "Adani Wilmar",          sector: "FMCG",      price: 345.10,  pctChange: 0.40,  volumeZ: 1.2, oiChange: 2.1,  severity: "NORMAL",   timestamp: "15:29:10", deliveryPct: 48.0, tradedQty: "15.2 L", deliveryQty: "7.3 L",  vwap: 344.5,  high: 348.0,  low: 342.0,  totalOi: "35.0 L", pcr: "0.95", diagnostic: "Edible oil import tariff adjustments stabilizing gross margins." },
  { id: "c7", symbol: "ADANIENSOL", name: "Adani Energy Solutions",sector: "POWER T&D", price: 980.20,  pctChange: 1.45,  volumeZ: 2.2, oiChange: 8.4,  severity: "WATCH",    timestamp: "15:29:15", deliveryPct: 58.0, tradedQty: "22.0 L", deliveryQty: "12.8 L", vwap: 975.0,  high: 990.0,  low: 970.0,  totalOi: "62.0 L", pcr: "1.10", diagnostic: "HVDC transmission line completion into Mumbai grid underpinning cash flow predictability." },
];

const DERIVATIVES_DATA = [
  { id: "d1", symbol: "BANKNIFTY-FUT", name: "Bank Nifty Current Mo", sector: "INDEX",  price: 55420.0, pctChange: 0.05,  volumeZ: 3.6, oiChange: 24.5, severity: "CRITICAL", timestamp: "15:29:59", deliveryPct: 0, tradedQty: "4.5 L", deliveryQty: "0", vwap: 55380.0, high: 55600.0, low: 55100.0, totalOi: "28.5 L", pcr: "0.74", diagnostic: "Aggressive call writing at 55,500 strike with 24.5% OI buildup indicating heavy ceiling resistance." },
  { id: "d2", symbol: "NIFTY-FUT",     name: "Nifty 50 Current Mo",    sector: "INDEX",  price: 24135.0, pctChange: 0.82,  volumeZ: 2.8, oiChange: 14.2, severity: "HIGH",     timestamp: "15:29:58", deliveryPct: 0, tradedQty: "8.2 L", deliveryQty: "0", vwap: 24080.0, high: 24180.0, low: 23980.0, totalOi: "1.42 Cr", pcr: "1.22", diagnostic: "Long additions with synthetic futures trading at +17.3 pt premium over spot." },
  { id: "d3", symbol: "USDINR-FUT",    name: "USD/INR NSE Currency",   sector: "FX",     price: 83.26,   pctChange: 0.12,  volumeZ: 3.2, oiChange: 31.0, severity: "CRITICAL", timestamp: "15:29:55", deliveryPct: 0, tradedQty: "18.4 L", deliveryQty: "0", vwap: 83.22, high: 83.30, low: 83.18, totalOi: "3.85 Cr", pcr: "1.45", diagnostic: "Spike in forward premium hedging by importers following crude breach." },
  { id: "d4", symbol: "CRUDEOIL-MCX",  name: "MCX Crude Oil",          sector: "ENERGY", price: 7120.0,  pctChange: 4.60,  volumeZ: 4.1, oiChange: 28.0, severity: "CRITICAL", timestamp: "15:29:50", deliveryPct: 0, tradedQty: "85.0 K", deliveryQty: "0", vwap: 7080.0, high: 7180.0, low: 6920.0, totalOi: "18.2 K", pcr: "1.65", diagnostic: "Extreme volume dislocation (+4.1σ) driven by geopolitical transit threat." },
  { id: "d5", symbol: "GOLD-MCX",      name: "MCX Gold 10g",           sector: "BULLION",price: 76240.0, pctChange: 1.15,  volumeZ: 2.4, oiChange: 8.5,  severity: "WATCH",    timestamp: "15:29:45", deliveryPct: 0, tradedQty: "24.0 K", deliveryQty: "0", vwap: 76100.0, high: 76400.0, low: 75900.0, totalOi: "12.4 K", pcr: "1.10", diagnostic: "Flight-to-safety sovereign allocation on elevated geopolitical risk scores." },
];

const COLUMNS = [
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

export default function Anomalies() {
  const [activeTab, setActiveTab] = useState("cross_asset");
  const [liveScan, setLiveScan] = useState([]);
  const [baselinesMap, setBaselinesMap] = useState({});

  useEffect(() => {
    async function loadData() {
      try {
        const [anomRes, baseRes] = await Promise.all([
          fetchApi("/anomalies/scan"),
          fetchApi("/baselines/all"),
        ]);
        if (anomRes?.anomalies?.length > 0) {
          setLiveScan(anomRes.anomalies);
        }
        if (baseRes?.baselines) {
          const map = {};
          baseRes.baselines.forEach((b) => {
            map[b.symbol] = b;
          });
          setBaselinesMap(map);
        }
      } catch (e) {
        console.error("Anomaly scan / baseline load error:", e);
      }
    }
    loadData();
    const id = setInterval(loadData, 60000);
    return () => clearInterval(id);
  }, []);

  const mergedCrossAsset = React.useMemo(() => {
    return CROSS_ASSET_DATA.map((seed) => {
      const live = liveScan.find((a) => a.symbol === seed.symbol);
      const base = baselinesMap[seed.symbol];
      const fundamentals = base ? {
        pe: base.pe_ratio,
        pb: base.pb_ratio,
        debt_equity: base.debt_to_equity,
        roe: base.roe_pct,
        roce: base.roce_pct,
      } : null;

      if (!live) return { ...seed, fundamentals };
      return {
        ...seed,
        price: live.price ?? seed.price,
        pctChange: live.pct_change ?? seed.pctChange,
        volumeZ: live.deviations?.volume_z ?? seed.volumeZ,
        severity: live.severity ?? seed.severity,
        diagnostic: `${live.action === "INVESTIGATE" ? "[INVESTIGATE] " : ""}${live.triggers?.join(" · ") || seed.diagnostic}`,
        fundamentals,
      };
    });
  }, [liveScan, baselinesMap]);

  const tableData =
    activeTab === "cross_asset"
      ? mergedCrossAsset
      : activeTab === "conglomerates"
      ? CONGLOMERATE_DATA
      : DERIVATIVES_DATA;

  const currentTabObj = TABS.find((t) => t.id === activeTab);

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        
        {/* TOP WORKSPACE HEADER & TAB BAR */}
        <div
          style={{
            background: "#0d1117",
            border: "1px solid var(--border-default)",
            borderRadius: 2,
            padding: "8px 12px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.04em" }}>
              ANOMALY SURVEILLANCE DESK
            </span>
            <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-red)", background: "#1a0f12", border: "1px solid #3b1820", padding: "2px 6px", borderRadius: 2, fontWeight: 700 }}>
              4 ACTIVE SHOCKS
            </span>
          </div>

          <div style={{ display: "flex", gap: 4 }}>
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  background: activeTab === tab.id ? "#131b28" : "#080a0f",
                  border: activeTab === tab.id ? "1px solid var(--accent-teal)" : "1px solid var(--border-default)",
                  color: activeTab === tab.id ? "var(--text-primary)" : "var(--text-muted)",
                  padding: "4px 8px",
                  borderRadius: 2,
                  fontSize: 9.5,
                  fontFamily: "var(--mono)",
                  fontWeight: activeTab === tab.id ? 700 : 500,
                  cursor: "pointer",
                  letterSpacing: "0.03em",
                }}
              >
                {tab.label} <span style={{ color: activeTab === tab.id ? "var(--accent-teal)" : "var(--text-micro)" }}>({tab.count})</span>
              </button>
            ))}
          </div>
        </div>

        {/* STATISTICAL METRICS SUMMARY STRIP */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: 6,
          }}
        >
          <div style={{ background: "#0d1117", border: "1px solid var(--border-default)", borderRadius: 2, padding: "6px 8px" }}>
            <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>STATISTICAL CRITICAL THRESHOLD</div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-red)", marginTop: 2 }}>
              &gt; 3.0σ Burst <span style={{ fontSize: 9, color: "var(--text-muted)", fontWeight: 400 }}>| 4 Assets</span>
            </div>
          </div>
          <div style={{ background: "#0d1117", border: "1px solid var(--border-default)", borderRadius: 2, padding: "6px 8px" }}>
            <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>CONGLOMERATE CROSS-HOLDING BIAS</div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-amber)", marginTop: 2 }}>
              ELEVATED SPREAD <span style={{ fontSize: 9, color: "var(--text-muted)", fontWeight: 400 }}>| Adani Power/Ports</span>
            </div>
          </div>
          <div style={{ background: "#0d1117", border: "1px solid var(--border-default)", borderRadius: 2, padding: "6px 8px" }}>
            <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>SYSTEMIC DERIVATIVE CEILING</div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)", marginTop: 2 }}>
              55,500 Strike <span style={{ fontSize: 9, color: "var(--text-muted)", fontWeight: 400 }}>| 28.5L OI</span>
            </div>
          </div>
          <div style={{ background: "#0d1117", border: "1px solid var(--border-default)", borderRadius: 2, padding: "6px 8px" }}>
            <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>SURVEILLANCE ENGINE FREQUENCY</div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-green)", marginTop: 2 }}>
              LIVE TICK STREAM <span style={{ fontSize: 9, color: "var(--accent-green)", fontWeight: 400 }}>● 5s Push</span>
            </div>
          </div>
        </div>

        {/* PRIMARY ANOMALY TABLE */}
        <InstitutionalTable
          title={currentTabObj.label}
          subtitle="STATISTICAL Z-SCORE & VOLATILITY CONVERGENCE"
          data={tableData}
          columns={COLUMNS}
          defaultSortKey="volumeZ"
          defaultSortDir="desc"
        />

      </div>
    </Layout>
  );
}
