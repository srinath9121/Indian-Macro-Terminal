import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/layout/Layout";
import InstitutionalTable from "../components/ui/InstitutionalTable";
import { fetchApi } from "../services/api";

const TABS = [
  { id: "cross_asset", label: "GENERALIZED ANOMALY MATRIX", count: 12 },
  { id: "clusters", label: "MACRO TRANSMISSION CLUSTERS", count: 4 },
  { id: "conglomerates", label: "CONGLOMERATE SURVEILLANCE (ADANI GROUP)", count: 7 },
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
  { key: "category",  label: "CATEGORY",    align: "left" },
  { key: "severity",  label: "SEVERITY",    type: "severity", align: "center" },
  { key: "timestamp", label: "TIMESTAMP",   type: "source",   align: "right" },
];

export default function Anomalies() {
  const [activeTab, setActiveTab] = useState("cross_asset");
  const [filterMode, setFilterMode] = useState("ALL"); // A2: "ALL" | "FDR" | "BONFERRONI" | "CRITICAL"
  const [liveScan, setLiveScan] = useState([]);
  const [clusters, setClusters] = useState([]);
  const [diagnostics, setDiagnostics] = useState(null);
  const [baselinesMap, setBaselinesMap] = useState({});
  const [selectedInspector, setSelectedInspector] = useState(null);
  const [inspectorLoading, setInspectorLoading] = useState(false);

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
        if (anomRes?.clusters) {
          setClusters(anomRes.clusters);
        }
        if (anomRes?.diagnostics) {
          setDiagnostics(anomRes.diagnostics);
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

  const handleInspect = async (symbol) => {
    setInspectorLoading(true);
    try {
      const data = await fetchApi(`/anomalies/inspector/${encodeURIComponent(symbol)}`);
      setSelectedInspector(data);
    } catch (e) {
      console.error("Inspector fetch error:", e);
    } finally {
      setInspectorLoading(false);
    }
  };

  const mergedCrossAsset = useMemo(() => {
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

      if (!live) return { ...seed, category: "STANDARD_BOUNDS", fundamentals };
      return {
        ...seed,
        price: live.price ?? seed.price,
        pctChange: live.pct_change ?? seed.pctChange,
        volumeZ: live.deviations?.volume_z ?? seed.volumeZ,
        severity: live.severity ?? seed.severity,
        category: live.anomaly_category || "MULTI_DIMENSIONAL",
        diagnostic: `${live.action === "INVESTIGATE" ? "[INVESTIGATE] " : ""}${live.triggers?.join(" · ") || seed.diagnostic}`,
        confirming: live.confirming_signals || [],
        contradicting: live.contradicting_signals || [],
        unavailable: live.unavailable_signals || [],
        lifecycle: live.lifecycle || null,
        clusterId: live.cluster_id || null,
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

  const filteredTableData = useMemo(() => {
    if (filterMode === "BONFERRONI") {
      return tableData.filter((d) => Math.abs(d.volumeZ || 0) >= 3.0 || d.severity === "CRITICAL");
    }
    if (filterMode === "FDR") {
      return tableData.filter((d) => Math.abs(d.volumeZ || 0) >= 2.5 || d.severity === "HIGH" || d.severity === "CRITICAL");
    }
    if (filterMode === "CRITICAL") {
      return tableData.filter((d) => d.severity === "CRITICAL");
    }
    return tableData;
  }, [tableData, filterMode]);

  const currentTabObj = TABS.find((t) => t.id === activeTab) || TABS[0];

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        
        {/* TOP WORKSPACE HEADER & TAB BAR */}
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
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.04em" }}>
              GENERALIZED ANOMALY SURVEILLANCE DESK
            </span>
            <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-red)", background: "var(--badge-red-bg)", border: "1px solid #3b1820", padding: "2px 6px", borderRadius: 2, fontWeight: 700 }}>
              PHASE 6 MULTI-DIMENSIONAL ACTIVE
            </span>
          </div>

          <div style={{ display: "flex", gap: 4, position: "relative" }}>
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  className="tactile-press"
                  onClick={() => setActiveTab(tab.id)}
                  style={{
                    position: "relative",
                    background: "transparent",
                    border: `1px solid ${isActive ? "var(--accent-teal)" : "var(--border-default)"}`,
                    color: isActive ? "var(--bg-base)" : "var(--text-muted)",
                    padding: "4px 10px",
                    borderRadius: 2,
                    fontSize: 9.5,
                    fontFamily: "var(--mono)",
                    fontWeight: isActive ? 700 : 500,
                    cursor: "pointer",
                    letterSpacing: "0.03em",
                    zIndex: 1,
                    transition: "color 0.15s ease",
                  }}
                >
                  {isActive && (
                    <motion.div
                      layoutId="activeAnomalyTabPill"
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
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* ALERT DENSITY & MULTIPLE-TESTING SURVEILLANCE STRIP (Directive 22 & 23) */}
        <div className="anomalies-strip-grid">
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "6px 8px" }}>
            <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>ANOMALY BASE RATE (SURVEILLANCE DENSITY)</div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: diagnostics?.alert_density_status === "DILUTED" ? "var(--accent-red)" : "var(--accent-teal)", marginTop: 2 }}>
              {diagnostics?.base_rate_pct ?? "25.0"}% Base Rate <span style={{ fontSize: 9, color: "var(--text-muted)", fontWeight: 400 }}>| {diagnostics?.alert_density_status || "HEALTHY"}</span>
            </div>
          </div>
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "6px 8px" }}>
            <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>MULTIPLE-TESTING CORRECTION (FDR / BONFERRONI)</div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-amber)", marginTop: 2 }}>
              α_eff = {diagnostics?.effective_alpha ?? "0.004167"} <span style={{ fontSize: 9, color: "var(--text-muted)", fontWeight: 400 }}>| Guard Active</span>
            </div>
          </div>
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "6px 8px" }}>
            <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>CROSS-ASSET CANDIDATE CLUSTERS</div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-green)", marginTop: 2 }}>
              {clusters.length} Active <span style={{ fontSize: 9, color: "var(--text-muted)", fontWeight: 400 }}>| Non-Causal</span>
            </div>
          </div>
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "6px 8px" }}>
            <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>RESEARCH WORKSTATION POLICY</div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", marginTop: 2 }}>
              INVESTIGATE LEADS <span style={{ fontSize: 9, color: "var(--accent-red)", fontWeight: 700 }}>● NO BUY/SELL</span>
            </div>
          </div>
        </div>

        {/* TAB 2: MACRO TRANSMISSION CLUSTERS VIEW */}
        {activeTab === "clusters" ? (
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, borderBottom: "1px solid var(--border-subtle)", paddingBottom: 6 }}>
              <span style={{ fontSize: 11, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                ACTIVE MACRO TRANSMISSION ANOMALY CLUSTERS (DIRECTIVE 20)
              </span>
              <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                Grouped candidate dislocations for research · Non-causal empirical co-occurrence
              </span>
            </div>
            <div className="anomalies-clusters-grid">
              {clusters.map((c) => (
                <div key={c.cluster_id} style={{ background: "var(--bg-inset)", border: "1px solid var(--border-default)", borderRadius: 2, padding: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 11, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                      {c.cluster_name}
                    </span>
                    <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: c.severity === "CRITICAL" ? "var(--accent-red)" : "var(--accent-amber)", border: `1px solid ${c.severity === "CRITICAL" ? "#541924" : "#4a3512"}`, padding: "1px 5px" }}>
                      {c.severity}
                    </span>
                  </div>
                  <div style={{ fontSize: 9.5, color: "var(--text-secondary)", marginTop: 4, lineHeight: 1.4 }}>
                    {c.cluster_rationale}
                  </div>
                  <div style={{ marginTop: 8, display: "flex", gap: 6, alignItems: "center" }}>
                    <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>CONSTITUENTS:</span>
                    {c.member_symbols?.map((s) => (
                      <span key={s} onClick={() => handleInspect(s)} style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-teal)", background: "var(--bg-inset)", padding: "1px 6px", borderRadius: 1, cursor: "pointer", border: "1px solid #1a293d" }}>
                        {s} ↗
                      </span>
                    ))}
                  </div>
                  <div style={{ marginTop: 6, display: "flex", justifyContent: "space-between", fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-micro)" }}>
                    <span>DRIVER: {c.primary_driver}</span>
                    <span>STATE: {c.evidence_state}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* PRIMARY ANOMALY TABLE WITH MULTIPLE TESTING FILTER */
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {/* A2: MULTIPLE-TESTING CORRECTION TOGGLE STRIP */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--bg-card)", border: "1px solid var(--border-default)", padding: "5px 10px", borderRadius: 2, flexWrap: "wrap", gap: 6 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 8.5, fontFamily: "var(--mono)" }}>
                <span style={{ fontWeight: 700, color: "var(--accent-amber)" }}>STATISTICAL DISCOVERY GUARD:</span>
                <span style={{ color: "var(--text-muted)" }}>Control false discovery rate across {tableData.length} parallel asset tests</span>
              </div>
              <div style={{ display: "flex", gap: 4 }}>
                {[
                  { id: "ALL", label: `ALL RAW (${tableData.length})` },
                  { id: "FDR", label: "FDR q < 0.05 (|z| ≥ 2.5σ)" },
                  { id: "BONFERRONI", label: "BONFERRONI (|z| ≥ 3.0σ)" },
                  { id: "CRITICAL", label: "CRITICAL ONLY" }
                ].map((mode) => {
                  const isSel = filterMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      className="tactile-press"
                      onClick={() => setFilterMode(mode.id)}
                      style={{
                        background: isSel ? "var(--accent-amber)" : "var(--bg-inset)",
                        color: isSel ? "var(--bg-base)" : "var(--text-secondary)",
                        border: `1px solid ${isSel ? "var(--accent-amber)" : "var(--border-default)"}`,
                        padding: "2px 8px",
                        fontSize: 8.5,
                        fontFamily: "var(--mono)",
                        fontWeight: 700,
                        borderRadius: 2,
                        cursor: "pointer",
                      }}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ position: "relative" }}>
              <InstitutionalTable
                title={currentTabObj.label}
                subtitle={`MULTI-DIMENSIONAL SURVEILLANCE · SHOWING ${filteredTableData.length} CANDIDATES`}
                data={filteredTableData}
                columns={COLUMNS}
                defaultSortKey="volumeZ"
                defaultSortDir="desc"
                onRowSelect={(row) => handleInspect(row.symbol)}
              />
            </div>
          </div>
        )}

        {/* A1: TRUST / 'WHY?' INSPECTOR DRAWER / MODAL WITH SPRING TRANSITION */}
        <AnimatePresence>
          {selectedInspector && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ type: "spring", damping: 30, stiffness: 400 }}
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--accent-teal)",
                borderRadius: 2,
                padding: 12,
                marginTop: 4,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-subtle)", paddingBottom: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                    TRUST / "WHY?" PROVENANCE INSPECTOR: {selectedInspector.symbol}
                  </span>
                  <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", background: "var(--bg-inset)", padding: "2px 6px", border: "1px solid var(--border-subtle)" }}>
                    SECTOR: {selectedInspector.sector}
                  </span>
                  <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: selectedInspector.severity === "CRITICAL" ? "var(--accent-red)" : "var(--accent-amber)", background: "var(--badge-red-bg)", padding: "2px 6px", border: "1px solid #4a1c22", fontWeight: 700 }}>
                    {selectedInspector.severity} · {selectedInspector.action}
                  </span>
                </div>
                <button
                  className="tactile-press"
                  onClick={() => setSelectedInspector(null)}
                  style={{
                    background: "var(--bg-panel-alt)",
                    border: "1px solid #4a1c22",
                    color: "var(--accent-red)",
                    fontSize: 10,
                    fontFamily: "var(--mono)",
                    padding: "2px 8px",
                    cursor: "pointer",
                  }}
                >
                  ✕ CLOSE
                </button>
              </div>

              {/* SYNTHESIS DIAGNOSTIC */}
              <div style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", padding: "6px 10px", margin: "8px 0", fontSize: 10, fontFamily: "var(--mono)", color: "var(--text-primary)" }}>
                <span style={{ color: "var(--accent-teal)", fontWeight: 700 }}>SURVEILLANCE SYNTHESIS: </span>
                {selectedInspector.diagnostic_summary}
              </div>

              {/* CONFIRMING / CONTRADICTING / UNAVAILABLE SIGNAL CHIPS */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, marginBottom: 8 }}>
                <div style={{ background: "var(--bg-inset)", border: "1px solid #1a2a1f", padding: 6, borderRadius: 2 }}>
                  <div style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--accent-green)", fontWeight: 700 }}>CONFIRMING SIGNALS ({selectedInspector.confirming_signals?.length || 0})</div>
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 4 }}>
                    {selectedInspector.confirming_signals?.length ? (
                      selectedInspector.confirming_signals.map((s) => (
                        <span key={s} style={{ fontSize: 8, fontFamily: "var(--mono)", background: "var(--badge-green-bg)", color: "var(--accent-green)", border: "1px solid #1c472a", padding: "1px 5px" }}>
                          ✓ {s}
                        </span>
                      ))
                    ) : (
                      <span style={{ fontSize: 8, color: "var(--text-muted)" }}>None</span>
                    )}
                  </div>
                </div>
                <div style={{ background: "var(--bg-inset)", border: "1px solid rgba(180, 83, 9, 0.25)", padding: 6, borderRadius: 2 }}>
                  <div style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--accent-amber)", fontWeight: 700 }}>CONTRADICTING SIGNALS ({selectedInspector.contradicting_signals?.length || 0})</div>
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 4 }}>
                    {selectedInspector.contradicting_signals?.length ? (
                      selectedInspector.contradicting_signals.map((s) => (
                        <span key={s} style={{ fontSize: 8, fontFamily: "var(--mono)", background: "var(--badge-amber-bg)", color: "var(--accent-amber)", border: "1px solid rgba(180, 83, 9, 0.25)", padding: "1px 5px" }}>
                          ⚡ {s}
                        </span>
                      ))
                    ) : (
                      <span style={{ fontSize: 8, color: "var(--text-muted)" }}>None</span>
                    )}
                  </div>
                </div>
                <div style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", padding: 6, borderRadius: 2 }}>
                  <div style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700 }}>UNAVAILABLE DIMENSIONS ({selectedInspector.unavailable_signals?.length || 0})</div>
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 4 }}>
                    {selectedInspector.unavailable_signals?.length ? (
                      selectedInspector.unavailable_signals.map((s) => (
                        <span key={s} style={{ fontSize: 8, fontFamily: "var(--mono)", background: "var(--bg-inset)", color: "var(--text-muted)", border: "1px solid var(--border-subtle)", padding: "1px 5px" }}>
                          ? {s}
                        </span>
                      ))
                    ) : (
                      <span style={{ fontSize: 8, color: "var(--text-muted)" }}>All Available</span>
                    )}
                  </div>
                </div>
              </div>

              {/* COMPONENT DIMENSIONS GRID */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                {selectedInspector.evidence_dimensions && Object.entries(selectedInspector.evidence_dimensions).map(([k, d]) => (
                  <div key={k} style={{ background: "var(--bg-inset)", border: "1px solid var(--border-default)", padding: 6, borderRadius: 2 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-secondary)" }}>
                        {d.dimension_name}
                      </span>
                      <span style={{ fontSize: 7.5, fontFamily: "var(--mono)", color: d.status === "TRIGGERED" ? "var(--accent-red)" : (d.status === "CONTRADICTING" ? "var(--accent-amber)" : "var(--text-muted)"), background: "var(--bg-inset)", padding: "1px 4px", border: "1px solid var(--border-subtle)" }}>
                        {d.status}
                      </span>
                    </div>
                    <div style={{ fontSize: 9, color: "var(--text-primary)", marginTop: 3 }}>
                      {d.details}
                    </div>
                    <div style={{ fontSize: 7.5, fontFamily: "var(--mono)", color: "var(--text-micro)", marginTop: 3 }}>
                      METHOD: {d.methodology}
                    </div>
                    <div style={{ fontSize: 7.5, fontFamily: "var(--mono)", color: "var(--accent-teal)", marginTop: 2 }}>
                      STATE: {d.evidence_state}
                    </div>
                  </div>
                ))}
              </div>

              {/* LIFECYCLE & PERSISTENCE FOOTER */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, paddingTop: 6, borderTop: "1px solid var(--border-subtle)", fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                <span>LIFECYCLE: {selectedInspector.lifecycle?.is_persistent ? "PERSISTENT DISLOCATION" : "EPISODIC"} ({selectedInspector.lifecycle?.duration_sessions || 1} sessions · {selectedInspector.lifecycle?.occurrence_count || 1} events)</span>
                <span style={{ color: "var(--accent-amber)" }}>{selectedInspector.non_causal_disclaimer}</span>
              </div>

            </motion.div>
          )}
        </AnimatePresence>

      </div>
    </Layout>
  );
}
