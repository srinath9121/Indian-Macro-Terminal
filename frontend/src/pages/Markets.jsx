import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import Layout from "../components/layout/Layout";
import Sparkline from "../components/charts/Sparkline";
import InstitutionalTable from "../components/ui/InstitutionalTable";
import { useTerminalStore } from "../store/useTerminalStore";
import { fetchApi } from "../services/api";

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
  { key: "symbol",    label: "ASSET",             type: "ticker" },
  { key: "sector",    label: "SECTOR",            align: "left" },
  { key: "price",     label: "PRICE",             type: "price",    align: "right" },
  { key: "pctChange", label: "1D CHANGE",         type: "change",   align: "right" },
  { key: "volumeZ",   label: "UNUSUAL VOLUME",    type: "zScore",   align: "right" },
  { key: "oiChange",  label: "OPEN INTEREST CHG", type: "oiChange", align: "right" },
  { key: "deliveryPct", label: "DELIVERY %",      align: "right" },
  { key: "severity",  label: "ANOMALY",           type: "severity", align: "center" },
  { key: "timestamp", label: "TIMESTAMP",         type: "source",   align: "right" },
];

const FO_TABLE_COLS = [
  { key: "symbol",          label: "DERIVATIVE",             type: "ticker" },
  { key: "underlying",      label: "SEGMENT",                align: "left" },
  { key: "spot",            label: "SPOT (₹)",               type: "price",  align: "right" },
  { key: "futures_price",   label: "FUTURES (₹)",            type: "price",  align: "right" },
  { key: "basis_pts",       label: "BASIS (PTS)",            align: "right" },
  { key: "basis_pct",       label: "BASIS (%)",              align: "right" },
  { key: "oi_change_pct",   label: "OPEN INTEREST CHG",      type: "oiChange", align: "right" },
  { key: "buildup",         label: "BUILDUP STATE",          align: "center" },
  { key: "pcr",             label: "PUT-CALL RATIO (PCR)",   align: "right" },
  { key: "iv",              label: "IMPLIED VOLATILITY (IV)",align: "right" },
  { key: "delivery_pct",    label: "DELIVERY %",             align: "right" },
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

const SEED_FO_POSITIONING = [
  { symbol: "NIFTY-FUT", name: "Nifty 50 Futures", underlying: "INDEX", spot: 24117.65, futures_price: 24135.00, basis_pts: 17.35, basis_pct: 0.07, oi_change_pct: 14.20, price_change_pct: 0.76, buildup: "LONG_BUILDUP", pcr: 1.22, iv: 13.8, delivery_pct: 0.0, hedging_context: "Institutional long additions; basis premium indicates positive sentiment." },
  { symbol: "BANKNIFTY-FUT", name: "Bank Nifty Futures", underlying: "INDEX", spot: 55403.60, futures_price: 55420.00, basis_pts: 16.40, basis_pct: 0.03, oi_change_pct: 24.50, price_change_pct: 0.01, buildup: "LONG_BUILDUP", pcr: 0.74, iv: 16.2, delivery_pct: 0.0, hedging_context: "Heavy call writing ceiling at 55,500 with surging OI; resistance active." },
  { symbol: "HDFCBANK", name: "HDFC Bank", underlying: "BANKING", spot: 1004.30, futures_price: 1002.80, basis_pts: -1.50, basis_pct: -0.15, oi_change_pct: 11.00, price_change_pct: -2.11, buildup: "SHORT_BUILDUP", pcr: 0.72, iv: 18.5, delivery_pct: 62.8, hedging_context: "Fresh short additions accompanied by high cash delivery selling (62.8%)." },
  { symbol: "TATAMOTORS", name: "Tata Motors", underlying: "AUTO", spot: 982.10, futures_price: 985.40, basis_pts: 3.30, basis_pct: 0.34, oi_change_pct: 22.00, price_change_pct: 2.15, buildup: "LONG_BUILDUP", pcr: 1.34, iv: 22.1, delivery_pct: 68.2, hedging_context: "Aggressive domestic delivery accumulation (68.2%) supported by long futures buildup." },
  { symbol: "ADANIPORTS", name: "Adani Ports & SEZ", underlying: "INFRA", spot: 1421.20, futures_price: 1426.50, basis_pts: 5.30, basis_pct: 0.37, oi_change_pct: 18.00, price_change_pct: 4.82, buildup: "LONG_BUILDUP", pcr: 1.18, iv: 29.4, delivery_pct: 54.2, hedging_context: "Unusual call accumulation and bulk block absorption at delivery support." },
  { symbol: "BPCL", name: "Bharat Petroleum", underlying: "ENERGY", spot: 612.30, futures_price: 609.80, basis_pts: -2.50, basis_pct: -0.41, oi_change_pct: 19.00, price_change_pct: -2.40, buildup: "SHORT_BUILDUP", pcr: 0.58, iv: 24.8, delivery_pct: 28.5, hedging_context: "Crack spread compression triggers short buildup; futures trading at discount." },
  { symbol: "RELIANCE", name: "Reliance Industries", underlying: "ENERGY", spot: 1532.10, futures_price: 1534.80, basis_pts: 2.70, basis_pct: 0.18, oi_change_pct: -4.20, price_change_pct: -0.82, buildup: "LONG_UNWINDING", pcr: 0.85, iv: 17.2, delivery_pct: 48.0, hedging_context: "Mild long unwinding on muted crude pass-through; positioning within historical mean." },
  { symbol: "TCS", name: "Tata Consultancy", underlying: "IT", spot: 3842.00, futures_price: 3848.50, basis_pts: 6.50, basis_pct: 0.17, oi_change_pct: -6.50, price_change_pct: 1.10, buildup: "SHORT_COVERING", pcr: 1.08, iv: 16.0, delivery_pct: 52.4, hedging_context: "Short covering rally driven by USD/INR weakness; previous derivative shorts covering." },
];

export default function Markets() {
  const { marketData, adaniStocks } = useTerminalStore();
  const [activeTab, setActiveTab] = useState("multi_asset"); // 'multi_asset' | 'fo_positioning' | 'delivery'
  const [foData, setFoData] = useState(SEED_FO_POSITIONING);
  const [buildupSummary, setBuildupSummary] = useState(null);
  const [participantData, setParticipantData] = useState(null);

  useEffect(() => {
    async function loadFOPositioning() {
      try {
        const res = await fetchApi("/fo/positioning");
        if (res?.positioning?.length > 0) {
          const mapped = res.positioning.map((item) => ({
            symbol: item.symbol,
            name: item.name,
            underlying: item.underlying,
            spot: item.spot,
            futures_price: item.futures_price,
            basis_pts: item.basis ?? 0,
            basis_pct: item.basis_pct ?? 0,
            oi_change_pct: item.oi_change_pct,
            price_change_pct: item.price_change_pct,
            buildup: item.positioning?.code ?? item.positioning_state ?? "NEUTRAL",
            confirmation_state: item.confirmation_state ?? "CONFIRMED",
            is_contradicted: item.is_contradicted ?? false,
            pcr: item.oi_pcr ?? item.pcr ?? 1.0,
            volume_pcr: item.volume_pcr ?? 1.0,
            iv: item.iv ?? 15.0,
            delivery_pct: item.delivery_pct,
            delivery_grade: item.delivery_grade,
            hedging_context: item.evidence_rationale || item.hedging_disclaimer || item.hedging_context,
            freshness: item.freshness || "EOD"
          }));
          setFoData(mapped);
          if (res.summary?.buildup_breakdown) {
            setBuildupSummary(res.summary.buildup_breakdown);
          }
        }

        const pRes = await fetchApi("/fo/participants");
        if (pRes?.participants?.length > 0) {
          setParticipantData(pRes);
        }
      } catch (e) {
        console.error("F&O fetch failed:", e);
      }
    }
    loadFOPositioning();
  }, []);

  const indices = MOCK_INDICES.map((seed) => {
    let live = null;
    if (seed.label === "NIFTY 50") live = marketData?.nifty;
    else if (seed.label === "SENSEX") live = marketData?.sensex;
    else if (seed.label === "BANK NIFTY") live = marketData?.bank_nifty;
    else if (seed.label === "INDIA VIX") live = marketData?.vix;
    return {
      ...seed,
      price: live?.price ?? seed.price,
      pct: live?.pct_change ?? seed.pct,
      chg: live?.change ?? seed.chg,
    };
  });

  const multiAssetTableData = MULTI_ASSET_DATA.map((row) => {
    const liveAdani = adaniStocks?.find(s => s.symbol === row.symbol);
    if (liveAdani) {
      return {
        ...row,
        price: liveAdani.price ?? row.price,
        pctChange: liveAdani.pct_change ?? row.pctChange,
      };
    }
    return row;
  });

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        
        {/* ── TOP BAR: 5 BENCHMARK INDICES ── */}
        <div className="markets-benchmarks-grid">
          {indices.map((idx) => {
            const isVix = idx.label === "INDIA VIX";
            const isUp = isVix ? idx.pct <= 0 : idx.pct >= 0;
            const badgeBg = isUp ? "var(--badge-green-bg)" : "var(--badge-red-bg)";
            const badgeText = isUp ? "var(--accent-green)" : "var(--accent-red)";
            const sparkColor = isUp ? "var(--accent-green)" : "var(--accent-red)";
            return (
              <div
                key={idx.label}
                className="bg-surface border border-border-subtle rounded-card p-3 shadow-card"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 9.5, fontFamily: "var(--mono)", color: "var(--text-secondary)", fontWeight: 700 }}>
                    {idx.label}
                  </span>
                  <span
                    style={{
                      fontSize: 8.5,
                      fontFamily: "var(--mono)",
                      color: badgeText,
                      backgroundColor: badgeBg,
                      fontWeight: 700,
                      padding: "1px 6px",
                      borderRadius: 3,
                    }}
                  >
                    {isUp ? "▲ +" : "▼ "}{idx.pct.toFixed(2)}%
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 4 }}>
                  <span className="tabular-price" style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>
                    {typeof idx.price === "number" ? (idx.price > 1000 ? idx.price.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : idx.price.toFixed(2)) : idx.price}
                  </span>
                  <span className="tabular-price" style={{ fontSize: 8.5, color: "var(--text-muted)" }}>
                    {idx.chg >= 0 ? "+" : ""}{Number(idx.chg).toFixed(2)} pts
                  </span>
                </div>

                <div style={{ width: "100%", height: 16, marginTop: 4, paddingTop: 2, borderTop: "1px solid var(--border-subtle)" }}>
                  <Sparkline points={idx.spark} color={sparkColor} height={16} width={180} />
                </div>
              </div>
            );
          })}
        </div>

        {/* ── WORKSPACE TAB CONTROL & DATA QUALITY BADGE ── */}
        <div
          className="bg-surface border border-border-subtle rounded-card p-3 shadow-card"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <span style={{ fontSize: 11.5, fontFamily: "var(--sans)", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.02em", marginRight: 8 }}>
              MARKET OVERVIEW
            </span>
            {[
              { id: "multi_asset", label: "Top Traded Stocks", desc: "Volume & price activity across leading companies" },
              { id: "fo_positioning", label: "Derivatives Sentiment", desc: "Futures & options open interest buildup" },
              { id: "delivery", label: "Institutional Delivery", desc: "Cash market delivery absorption" },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className="tactile-press"
                  title={tab.desc}
                  style={{
                    position: "relative",
                    background: "transparent",
                    border: "none",
                    padding: "5px 12px",
                    borderRadius: 3,
                    fontSize: 10,
                    fontFamily: "var(--sans)",
                    fontWeight: isActive ? 650 : 500,
                    cursor: "pointer",
                    color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
                  }}
                >
                  {/* Fluid sliding spring pill indicator */}
                  {isActive && (
                    <motion.div
                      layoutId="activeMarketTabPill"
                      transition={{ type: "spring", damping: 26, stiffness: 320 }}
                      style={{
                        position: "absolute",
                        inset: 0,
                        background: "var(--badge-green-bg)",
                        border: "1px solid var(--border-accent)",
                        borderRadius: 3,
                        zIndex: 0,
                      }}
                    />
                  )}
                  <span style={{ position: "relative", zIndex: 1 }}>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 8.5, fontFamily: "var(--mono)" }}>
            <span
              style={{
                color: "var(--accent-green)",
                backgroundColor: "var(--badge-green-bg)",
                border: "1px solid rgba(21, 128, 61, 0.2)",
                padding: "2px 8px",
                borderRadius: 3,
                fontWeight: 700,
              }}
            >
              ● {marketData?.data_quality === "LIVE" ? "Live NSE Feed" : "15m Delayed Feed"}
            </span>
            <span style={{ color: "var(--text-muted)" }}>Calm Editorial v1.0</span>
          </div>
        </div>

        {/* ── INSTITUTIONAL SAFEGUARD DISCLAIMER FOR F&O ── */}
        {activeTab === "fo_positioning" && (
          <div
            className="bg-surface border border-border-subtle rounded-card p-4 shadow-card"
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: 9.5,
              fontFamily: "var(--sans)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--accent-teal)" }}>
              <span style={{ fontWeight: 700, fontFamily: "var(--mono)", fontSize: 9 }}>[ANALYSIS NOTE]</span>
              <span style={{ color: "var(--text-secondary)", lineHeight: 1.4 }}>
                Open contracts indicate market participation, not one-sided directional bets. Institutional hedging and arbitrage represent a significant share of recorded positions.
              </span>
            </div>
            {buildupSummary && (
              <div style={{ display: "flex", gap: 6, flexShrink: 0, fontFamily: "var(--mono)", fontSize: 8.5 }}>
                <span style={{ color: "var(--accent-green)", backgroundColor: "var(--badge-green-bg)", padding: "2px 6px", borderRadius: 3, fontWeight: 700 }}>
                  BUYING: {buildupSummary.LONG_BUILDUP || 0}
                </span>
                <span style={{ color: "var(--accent-red)", backgroundColor: "var(--badge-red-bg)", padding: "2px 6px", borderRadius: 3, fontWeight: 700 }}>
                  SELLING: {buildupSummary.SHORT_BUILDUP || 0}
                </span>
                <span style={{ color: "var(--accent-teal)", backgroundColor: "rgba(15, 118, 110, 0.08)", padding: "2px 6px", borderRadius: 3, fontWeight: 700 }}>
                  COVERING: {buildupSummary.SHORT_COVERING || 0}
                </span>
              </div>
            )}
          </div>
        )}

        {/* ── CONDITIONAL SURFACE 1: CASH MULTI-ASSET MATRIX ── */}
        {activeTab === "multi_asset" && (
          <div className="bg-surface border border-border-subtle rounded-card shadow-card">
            <InstitutionalTable
              title="Top Traded Indian Equities"
              subtitle="Live pricing, institutional delivery volume, and statistical activity across benchmark constituents."
              data={multiAssetTableData}
              columns={MARKETS_TABLE_COLS}
              defaultSortKey="volumeZ"
              defaultSortDir="desc"
              searchable={true}
            />
          </div>
        )}

        {/* ── CONDITIONAL SURFACE 2: F&O POSITIONING & BUILDUP ── */}
        {activeTab === "fo_positioning" && (
          <div className="bg-surface border border-border-subtle rounded-card p-4 shadow-card">
            <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700 }}>Futures & Options Market Sentiment</span>
                <span style={{ fontSize: 9.5, color: "var(--text-muted)", fontWeight: 400 }}>Derivatives open interest analysis identifying institutional accumulation and short defense.</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                {foData.some(r => r.is_synthetic || r.freshness === "SYNTHETIC_TEST_ONLY") && (
                  <span style={{ fontSize: 8.5, background: "var(--badge-amber-bg)", border: "1px solid rgba(180, 83, 9, 0.25)", padding: "2px 8px", borderRadius: 3, color: "var(--accent-amber)", fontFamily: "var(--mono)", fontWeight: 600 }}>
                    Simulated Baseline (EOD Reference)
                  </span>
                )}
                <span style={{ fontSize: 8.5, background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", padding: "2px 8px", borderRadius: 3, color: "var(--accent-teal)", fontFamily: "var(--mono)", fontWeight: 600 }}>
                  {foData.length} Tracked Contracts
                </span>
              </div>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table className="terminal-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: "left" }}>CONTRACT</th>
                    <th style={{ textAlign: "left" }}>SEGMENT</th>
                    <th style={{ textAlign: "right" }}>SPOT (₹)</th>
                    <th style={{ textAlign: "right" }}>FUTURES (₹)</th>
                    <th style={{ textAlign: "right" }}>BASIS (PTS)</th>
                    <th style={{ textAlign: "right" }}>BASIS (%)</th>
                    <th style={{ textAlign: "right" }}>Δ OI (%)</th>
                    <th style={{ textAlign: "center" }}>BUILDUP STATE</th>
                    <th style={{ textAlign: "right" }}>PCR</th>
                    <th style={{ textAlign: "right" }}>IV (%)</th>
                    <th style={{ textAlign: "right" }}>DELIVERY %</th>
                  </tr>
                </thead>
                <tbody>
                  {foData.map((row) => {
                    const isPremium = row.basis_pts >= 0;
                    const buildupColors = {
                      LONG_BUILDUP: { bg: "var(--badge-green-bg)", text: "var(--accent-green)", border: "rgba(21, 128, 61, 0.25)" },
                      SHORT_BUILDUP: { bg: "var(--badge-red-bg)", text: "var(--accent-red)", border: "rgba(185, 28, 28, 0.25)" },
                      SHORT_COVERING: { bg: "rgba(15, 118, 110, 0.08)", text: "var(--accent-teal)", border: "rgba(15, 118, 110, 0.25)" },
                      LONG_UNWINDING: { bg: "var(--badge-amber-bg)", text: "var(--accent-amber)", border: "rgba(180, 83, 9, 0.25)" },
                      NEUTRAL: { bg: "var(--bg-inset)", text: "var(--text-muted)", border: "var(--border-subtle)" },
                    };
                    const bStyle = buildupColors[row.buildup] || buildupColors.NEUTRAL;

                    return (
                      <tr key={row.symbol}>
                        <td>
                          <div style={{ fontWeight: 700, color: "var(--accent-teal)", fontFamily: "var(--mono)" }}>{row.symbol}</div>
                          <div style={{ fontSize: 8.5, color: "var(--text-muted)" }}>{row.name}</div>
                        </td>
                        <td style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>{row.underlying}</td>
                        <td className="tabular-price" style={{ textAlign: "right", fontWeight: 600, color: "var(--text-primary)" }}>
                          ₹{Number(row.spot).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="tabular-price" style={{ textAlign: "right", fontWeight: 600, color: "var(--text-primary)" }}>
                          ₹{Number(row.futures_price).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="tabular-price" style={{ textAlign: "right", fontWeight: 700, color: isPremium ? "var(--accent-green)" : "var(--accent-red)" }}>
                          {isPremium ? "+" : ""}{Number(row.basis_pts).toFixed(2)}
                        </td>
                        <td className="tabular-price" style={{ textAlign: "right", color: isPremium ? "var(--accent-green)" : "var(--accent-red)" }}>
                          {isPremium ? "+" : ""}{Number(row.basis_pct).toFixed(2)}%
                        </td>
                        <td className="tabular-price" style={{ textAlign: "right", fontWeight: 700, color: row.oi_change_pct >= 0 ? "var(--accent-green)" : "var(--accent-red)" }}>
                          {row.oi_change_pct >= 0 ? "+" : ""}{Number(row.oi_change_pct).toFixed(1)}%
                        </td>
                        <td style={{ textAlign: "center" }}>
                          <span
                            style={{
                              fontSize: 8.5,
                              fontFamily: "var(--mono)",
                              fontWeight: 700,
                              background: bStyle.bg,
                              color: bStyle.text,
                              border: `1px solid ${bStyle.border}`,
                              padding: "2px 7px",
                              borderRadius: 3,
                            }}
                          >
                            {row.buildup.replace("_", " ")}
                          </span>
                        </td>
                        <td className="tabular-price" style={{ textAlign: "right", color: row.pcr >= 1 ? "var(--accent-green)" : "var(--accent-amber)" }}>
                          {row.pcr}
                        </td>
                        <td className="tabular-price" style={{ textAlign: "right", color: "var(--text-secondary)" }}>
                          {row.iv}%
                        </td>
                        <td className="tabular-price" style={{ textAlign: "right", fontWeight: row.delivery_pct >= 50 ? 700 : 500, color: row.delivery_pct >= 50 ? "var(--accent-green)" : "var(--text-secondary)" }}>
                          {row.delivery_pct}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{ padding: "8px 10px", borderTop: "1px solid var(--border-subtle)", background: "var(--bg-inset)" }}>
              {participantData && (
                <div style={{ marginBottom: 8, padding: "6px 8px", background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 2 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                    <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                      EXCHANGE PARTICIPANT OPEN INTEREST (OFFICIAL DISCLOSURES · {participantData.trading_date})
                    </span>
                    <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-micro)" }}>
                      FII · DII · PRO · CLIENT (SOURCE: {participantData.source_id})
                    </span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, fontSize: 8.5, fontFamily: "var(--mono)" }}>
                    {participantData.participants.map((p) => {
                      const netIdx = p.net_index_future_oi ?? (p.future_index_long - p.future_index_short);
                      const isBull = netIdx >= 0;
                      return (
                        <div key={p.participant_category} style={{ background: "var(--bg-card)", padding: "4px 6px", border: "1px solid var(--border-subtle)" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-muted)" }}>
                            <strong>{p.participant_category}</strong>
                            <span style={{ color: isBull ? "var(--accent-green)" : "var(--accent-red)", fontWeight: 700 }}>
                              {isBull ? "+" : ""}{Number(netIdx).toLocaleString("en-IN")}
                            </span>
                          </div>
                          <div style={{ fontSize: 7.5, color: "var(--text-micro)", marginTop: 2, display: "flex", justifyContent: "space-between" }}>
                            <span>L: {Number(p.future_index_long).toLocaleString("en-IN")}</span>
                            <span>S: {Number(p.future_index_short).toLocaleString("en-IN")}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-micro)", display: "flex", justifyContent: "space-between" }}>
                <span>CLASSIFICATION: PRICE ▲ + OI ▲ = LONG BUILDUP · PRICE ▼ + OI ▲ = SHORT BUILDUP · PRICE ▲ + OI ▼ = SHORT COVERING · PRICE ▼ + OI ▼ = LONG UNWINDING</span>
                <span>DATA HEALTH: EOD SETTLEMENT · STRICT NON-DIRECTIONAL INTERPRETATION</span>
              </div>
            </div>
          </div>
        )}

        {/* ── CONDITIONAL SURFACE 3: CASH DELIVERY CONVICTION ── */}
        {activeTab === "delivery" && (
          <div className="bg-surface border border-border-subtle rounded-card p-4 shadow-card">
            <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <span style={{ fontSize: 12, fontWeight: 700 }}>Institutional Delivery Insights</span>
                <span style={{ fontSize: 9.5, color: "var(--text-muted)", marginLeft: 8 }}>Tracking real equity ownership transfers vs. intraday speculative noise.</span>
              </div>
              <span style={{ fontSize: 8.5, color: "var(--accent-green)", backgroundColor: "var(--badge-green-bg)", fontFamily: "var(--mono)", fontWeight: 700, padding: "2px 8px", borderRadius: 3 }}>
                ● &gt;50% Delivery Filter
              </span>
            </div>

            <div className="markets-derivatives-grid" style={{ padding: "8px 0" }}>
              {MULTI_ASSET_DATA.filter((d) => d.deliveryPct >= 50).map((d) => (
                <div key={d.symbol} className="bg-surface-inset border border-border-subtle rounded-card p-3 shadow-card">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)", fontSize: 11 }}>{d.symbol}</span>
                    <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-green)", backgroundColor: "var(--badge-green-bg)", border: "1px solid rgba(21, 128, 61, 0.25)", padding: "1px 6px", borderRadius: 3, fontWeight: 700 }}>
                      Delivery: {d.deliveryPct}%
                    </span>
                  </div>
                  <div style={{ fontSize: 9.5, color: "var(--text-secondary)", marginTop: 2 }}>{d.name} · {d.sector}</div>
                  
                  <div style={{ marginTop: 6, display: "flex", justifyContent: "space-between", fontSize: 9.5, fontFamily: "var(--mono)" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Total Volume: <strong className="tabular-price" style={{ color: "var(--text-primary)" }}>{d.tradedQty}</strong></span>
                    <span style={{ color: "var(--text-secondary)" }}>Delivery: <strong className="tabular-price" style={{ color: "var(--accent-green)" }}>{d.deliveryQty}</strong></span>
                  </div>

                  <div style={{ height: 4, background: "var(--border-subtle)", marginTop: 6, borderRadius: 2, overflow: "hidden" }}>
                    <div style={{ width: `${d.deliveryPct}%`, height: "100%", background: "var(--accent-green)" }} />
                  </div>

                  <div style={{ fontSize: 9, fontFamily: "var(--sans)", color: "var(--text-secondary)", marginTop: 8, lineHeight: 1.4, background: "var(--bg-card)", border: "1px solid var(--border-subtle)", padding: "6px 8px", borderRadius: 3 }}>
                    {d.diagnostic}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ padding: "6px 10px", borderTop: "1px solid var(--border-subtle)", background: "var(--bg-inset)", fontSize: 8.5, fontFamily: "var(--sans)", color: "var(--text-muted)", borderRadius: 3 }}>
              Note: Delivery percentage above 50% on higher volume reflects genuine portfolio transfer rather than day-trading speculation.
            </div>
          </div>
        )}

        {/* ── LOWER ANALYTICAL GRIDS: FLOWS & SECTOR BREADTH ── */}
        <div className="grid-12" style={{ gap: 10 }}>
          
          {/* FII / DII INSTITUTIONAL CASH ABSORPTION (6 COLS) */}
          <div className="col-span-6 bg-surface border border-border-subtle rounded-card p-4 shadow-card">
            <div className="panel-header" style={{ marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700 }}>Institutional Cash Flows (FII vs DII)</span>
              <span style={{ fontSize: 9, color: "var(--text-muted)" }}>Session Net · NSE Cash</span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {/* FII Net */}
              <div className="bg-surface-inset border border-border-subtle rounded-card p-3">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span style={{ fontSize: 10, fontFamily: "var(--sans)", fontWeight: 600, color: "var(--text-secondary)" }}>Foreign Institutional Investors (FII)</span>
                  <span className="tabular-price" style={{ fontSize: 13, fontWeight: 700, color: "var(--accent-red)", backgroundColor: "var(--badge-red-bg)", padding: "1px 6px", borderRadius: 3 }}>-₹3,247.12 Cr</span>
                </div>
                <div style={{ height: 4, background: "var(--border-subtle)", marginTop: 6, borderRadius: 2, overflow: "hidden" }}>
                  <div style={{ width: "68%", height: "100%", background: "var(--accent-red)" }} />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, color: "var(--text-muted)", fontSize: 8.5, fontFamily: "var(--mono)" }}>
                  <span>Gross Buy: ₹8,142 Cr</span>
                  <span>Gross Sell: ₹11,389 Cr</span>
                </div>
              </div>

              {/* DII Net */}
              <div className="bg-surface-inset border border-border-subtle rounded-card p-3">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span style={{ fontSize: 10, fontFamily: "var(--sans)", fontWeight: 600, color: "var(--text-secondary)" }}>Domestic Mutual Funds & Institutions (DII)</span>
                  <span className="tabular-price" style={{ fontSize: 13, fontWeight: 700, color: "var(--accent-green)", backgroundColor: "var(--badge-green-bg)", padding: "1px 6px", borderRadius: 3 }}>+₹4,102.45 Cr</span>
                </div>
                <div style={{ height: 4, background: "var(--border-subtle)", marginTop: 6, borderRadius: 2, overflow: "hidden" }}>
                  <div style={{ width: "82%", height: "100%", background: "var(--accent-green)" }} />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, color: "var(--text-muted)", fontSize: 8.5, fontFamily: "var(--mono)" }}>
                  <span>Mutual Funds & Regular SIPs</span>
                  <span>Absorption Ratio: 1.26x</span>
                </div>
              </div>
            </div>
          </div>

          {/* NSE SECTOR RELATIVE STRENGTH MATRIX (6 COLS) */}
          <div className="col-span-6 bg-surface border border-border-subtle rounded-card p-4 shadow-card">
            <div className="panel-header" style={{ marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700 }}>Sector Performance & Flow Trends</span>
              <span style={{ fontSize: 9, color: "var(--accent-green)", fontWeight: 600 }}>● Live Market Breadth</span>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table className="terminal-table" style={{ width: "100%" }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: "left" }}>Sector Index</th>
                    <th style={{ textAlign: "right" }}>1-Day Return</th>
                    <th style={{ textAlign: "right" }}>Est. Net Flow</th>
                    <th style={{ textAlign: "right" }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {SECTORS_LIST.map((s) => (
                    <tr key={s.label} className="tactile-row">
                      <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>{s.label}</td>
                      <td className="tabular-price" style={{ textAlign: "right", fontWeight: 700, color: s.up ? "var(--accent-green)" : "var(--accent-red)" }}>
                        {s.val}
                      </td>
                      <td className="tabular-price" style={{ textAlign: "right", color: "var(--text-secondary)" }}>{s.flow}</td>
                      <td style={{ textAlign: "right" }}>
                        <span
                          style={{
                            fontSize: 8.5,
                            fontFamily: "var(--mono)",
                            color: s.up ? "var(--accent-green)" : "var(--accent-red)",
                            backgroundColor: s.up ? "var(--badge-green-bg)" : "var(--badge-red-bg)",
                            padding: "1px 6px",
                            borderRadius: 3,
                            fontWeight: 700,
                          }}
                        >
                          {s.up ? "ACCUMULATION" : "PROFIT TAKING"}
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
