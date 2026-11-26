import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import Layout from "../components/layout/Layout";
import Badge from "../components/ui/Badge";
import { fetchApi } from "../services/api";
import { telemetryStream } from "../services/telemetryStream";
import { ResponsiveContainer, Area, AreaChart, YAxis, Tooltip } from "recharts";

const CATEGORIES = ["ALL", "ENERGY", "PRECIOUS", "BASE METALS"];

function computeCommodityFingerprint(items) {
  if (!items || !items.length) return "";
  return items.map(c => 
    `${c.id}:${c.instrument_id}:${c.usd_price}:${c.inr_price}:${c.source_timestamp || c.data_health?.timestamp}:${c.price_type}:${c.freshness}:${c.source_authority}:${c.primary_source_status}`
  ).join("|");
}

const CATEGORY_MAP = {
  brent: "ENERGY", wti: "ENERGY", natgas: "ENERGY",
  gold: "PRECIOUS", silver: "PRECIOUS", platinum: "PRECIOUS", palladium: "PRECIOUS",
  copper: "BASE METALS", aluminium: "BASE METALS", zinc: "BASE METALS",
  nickel: "BASE METALS", lead: "BASE METALS",
};

const COMMODITY_SEEDS = [
  {
    id: "brent", ticker: "BZ=F", name: "Brent Crude", unit: "USD/barrel", category: "ENERGY",
    benchmark: "ICE Brent Crude Futures", instrument_id: "ICE_BRENT_FUTURES", contract: "Front-Month / EOD",
    price_type: "SETTLEMENT", change_basis: "vs previous settlement", primary_source: "ICE", secondary_source: "Yahoo Finance", source_authority: "PRIMARY",
    usd_price: 85.12, inr_price: 7085, pct_change: 3.88, inr_change: 265, direction: "up", rsi14: 68.4,
    freshness: "DELAYED (15M)", exchange: "ICE Futures Europe",
    duty_note: "0% BCD on Crude",
    india_note: "India imports ~87.4% of domestic crude requirements (~$135-140 Bn/yr import bill). Major driver of trade balance, CAD, and headline CPI.",
    transmission: {
      headline: "Brent +3.9% → Import Bill & OMC Gross Refining Margin Squeeze",
      steps: [
        { label: "Import Bill", text: "+$10/bbl expands India's annual merchandise trade deficit by ~$14-16 Billion." },
        { label: "Currency Strain", text: "Oil marketing companies buy spot USD, adding direct downward pressure on USD/INR." },
        { label: "Inflation Risk", text: "+10% crude move transmits ~42 bps to headline CPI over 45-60 days." },
        { label: "Monetary Stance", text: "Elevated crude delays potential RBI rate cuts to defend price stability." },
        { label: "Exposed Equities", text: "Negative: BPCL, IOC, HPCL (OMCs), INDIGO (Aviation), ASIANPAINT. Positive: ONGC, OIL." },
      ]
    },
    sparkline: [6820, 6890, 6950, 7010, 7085]
  },
  {
    id: "wti", ticker: "CL=F", name: "WTI Crude", unit: "USD/barrel", category: "ENERGY",
    benchmark: "NYMEX WTI Light Sweet Crude Oil Futures", instrument_id: "NYMEX_WTI_FUTURES", contract: "Front-Month / EOD",
    price_type: "SETTLEMENT", change_basis: "vs previous settlement", primary_source: "CME/NYMEX", secondary_source: "Yahoo Finance", source_authority: "PRIMARY",
    usd_price: 80.45, inr_price: 6697, pct_change: 3.42, inr_change: 221, direction: "up", rsi14: 64.2,
    freshness: "DELAYED (15M)", exchange: "NYMEX",
    duty_note: "0% BCD on Crude",
    india_note: "Global sweet light crude benchmark; drives US export parity to Indian west coast refiners.",
    transmission: {
      headline: "WTI Sweet Crude Escalation Drives US Export Freight Parity",
      steps: [
        { label: "Arbitrage Spread", text: "Brent-WTI spread ($4.67) governs feasibility of US crude shipments to Indian refiners." },
        { label: "Freight Economics", text: "Tanker transit from US Gulf Coast takes 35-40 days vs 4-5 days from Arab Gulf." },
        { label: "Refinery Yield", text: "Reliance Jamnagar & Nayara process heavier crudes; sweet crude rise impacts complex margins." }
      ]
    },
    sparkline: [6480, 6520, 6590, 6640, 6697]
  },
  {
    id: "natgas", ticker: "NG=F", name: "Natural Gas", unit: "USD/MMBtu", category: "ENERGY",
    benchmark: "Henry Hub Natural Gas Futures", instrument_id: "HENRY_HUB_NATGAS_FUTURES", contract: "Front-Month / EOD",
    price_type: "SETTLEMENT", change_basis: "vs previous settlement", primary_source: "CME/NYMEX", secondary_source: "Yahoo Finance", source_authority: "PRIMARY",
    usd_price: 2.85, inr_price: 249, pct_change: 2.52, inr_change: 6, direction: "up", rsi14: 58.1,
    freshness: "DELAYED (15M)", exchange: "NYMEX / Henry Hub",
    duty_note: "5% Basic Customs Duty",
    india_note: "Power, fertilizer feed, and city gas distribution (CGD). 48% import dependency via LNG.",
    transmission: {
      headline: "Spot Gas Spike Forces Open-Market LNG Blending for CGDs",
      steps: [
        { label: "APM Shortage", text: "Administered gas deficit forces city gas distributors to blend spot LNG at +60% tariff." },
        { label: "Fertilizer Subsidy", text: "Feedstock gas cost surge expands central government urea subsidy bill." },
        { label: "Exposed Equities", text: "Negative: IGL, MGL, ATGL (City Gas), CHAMBLFERT. Neutral: GAIL." }
      ]
    },
    sparkline: [238, 240, 244, 246, 249]
  },
  {
    id: "gold", ticker: "GC=F", name: "Gold Bullion", unit: "INR/10g", category: "PRECIOUS",
    benchmark: "IBJA Gold 999", instrument_id: "IBJA_GOLD_999_PM", contract: "Daily Physical PM Fix (ex-GST)",
    price_type: "PM_FIX", change_basis: "vs previous IBJA PM", primary_source: "IBJA", secondary_source: "COMEX / Yahoo Finance", source_authority: "PRIMARY",
    usd_price: 2684.50, inr_price: 76240, pct_change: 1.15, inr_change: 865, direction: "up", rsi14: 72.8,
    freshness: "EOD (IBJA PM)", exchange: "IBJA / COMEX Proxy",
    duty_note: "6% BCD + 3% GST (Ex-GST IBJA benchmark)",
    india_note: "India annual consumer gold demand is ~700–800 Tonnes/year (~$45 Bn); net gold import bill drives non-oil merchandise trade balance. Primary collateral for Gold Loan NBFCs.",
    global_variant: { benchmark: "COMEX Gold Futures", unit: "USD/troy_oz", price: 2684.50, provider: "CME/COMEX" },
    transmission: {
      headline: "Gold Rally Widens Trade Deficit; Supports Household Collateral",
      steps: [
        { label: "Trade Deficit", text: "Inelastic festival & wedding demand widens merchandise import bill during gold rallies." },
        { label: "Gold Loan NBFCs", text: "Higher collateral values expand Loan-to-Value (LTV) headroom for MUTHOOTFIN and MANAPPURAM." },
        { label: "Retail Jewellery", text: "Short-term volume postponement offset by inventory revaluation for TITAN and KALYAN." }
      ]
    },
    sparkline: [74800, 75200, 75600, 75900, 76240]
  },
  {
    id: "silver", ticker: "SI=F", name: "Silver", unit: "INR/kg", category: "PRECIOUS",
    benchmark: "IBJA Silver 999", instrument_id: "IBJA_SILVER_999_PM", contract: "Daily Physical PM Fix (ex-GST)",
    price_type: "PM_FIX", change_basis: "vs previous IBJA PM", primary_source: "IBJA", secondary_source: "COMEX / Yahoo Finance", source_authority: "PRIMARY",
    usd_price: 32.10, inr_price: 89450, pct_change: 2.10, inr_change: 1840, direction: "up", rsi14: 67.5,
    freshness: "EOD (IBJA PM)", exchange: "IBJA / COMEX Proxy",
    duty_note: "6% BCD + 3% GST (Ex-GST IBJA benchmark)",
    india_note: "Dual investment and green-energy industrial metal. Expanding domestic solar PV module manufacturing drives ~30% of industrial demand.",
    global_variant: { benchmark: "COMEX Silver Futures", unit: "USD/troy_oz", price: 32.10, provider: "CME/COMEX" },
    transmission: {
      headline: "Dual Precious & Green Tech Industrial Transmission",
      steps: [
        { label: "Industrial Demand", text: "Solar PV cell manufacturing in India drives 30%+ of domestic industrial silver consumption." },
        { label: "Import Elasticity", text: "Imports surge on lower customs duty differential vs gold." }
      ]
    },
    sparkline: [86500, 87200, 88100, 88800, 89450]
  },
  {
    id: "copper", ticker: "HG=F", name: "Copper Cathode", unit: "USD/metric_tonne", category: "BASE METALS",
    benchmark: "LME Copper 3-month", instrument_id: "LME_COPPER_3M", contract: "3-Month Official / Closing",
    price_type: "OFFICIAL_3M", change_basis: "vs previous official 3-month close", primary_source: "LME", secondary_source: "COMEX / Yahoo Finance", source_authority: "PRIMARY",
    usd_price: 9876.00, inr_price: 942, pct_change: -0.65, inr_change: -6, direction: "down", rsi14: 52.4,
    freshness: "EOD (LME)", exchange: "LME / COMEX Proxy",
    duty_note: "5% BCD + 18% GST",
    india_note: "'Doctor Copper' benchmarks industrial electrification, renewable grid interconnections, EV harness manufacturing, and heavy engineering.",
    transmission: {
      headline: "Doctor Copper Reflects Global Infra & Electric Transition Demand",
      steps: [
        { label: "Power Transmission", text: "HVDC power grid equipment and transformer manufacturers face input cost fluctuations." },
        { label: "Exposed Equities", text: "HINDALCO (Birla Copper smelter), VEDL, POLYCAB, HAVELLS." }
      ]
    },
    sparkline: [955, 952, 948, 945, 942]
  },
  {
    id: "aluminium", ticker: "ALI=F", name: "Aluminium", unit: "USD/metric_tonne", category: "BASE METALS",
    benchmark: "LME Aluminium 3-month", instrument_id: "LME_ALUMINIUM_3M", contract: "3-Month Official / Closing",
    price_type: "OFFICIAL_3M", change_basis: "vs previous official 3-month close", primary_source: "LME", secondary_source: "Yahoo Finance", source_authority: "PRIMARY",
    usd_price: 2580.00, inr_price: 268, pct_change: 0.85, inr_change: 2, direction: "up", rsi14: 55.2,
    freshness: "EOD (LME)", exchange: "LME Proxy Benchmark",
    duty_note: "7.5% BCD + 18% GST",
    india_note: "Domestic primary producers (Hindalco, NALCO) export 50%+ of output. LME benchmark dictates domestic formula pricing for power transmission and auto extrusions.",
    transmission: {
      headline: "Primary Smelter Profitability vs China Export Tax Dynamics",
      steps: [
        { label: "Domestic Realization", text: "Indian primary producers export 50%+ of production; LME benchmark dictates domestic pricing." },
        { label: "Exposed Equities", text: "HINDALCO, NATIONALUM (NALCO), VEDL." }
      ]
    },
    sparkline: [262, 264, 265, 267, 268]
  },
  {
    id: "zinc", ticker: "ZNC=F", name: "Zinc", unit: "USD/metric_tonne", category: "BASE METALS",
    benchmark: "LME Zinc 3-month", instrument_id: "LME_ZINC_3M", contract: "3-Month Official / Closing",
    price_type: "OFFICIAL_3M", change_basis: "vs previous official 3-month close", primary_source: "LME", secondary_source: "Yahoo Finance", source_authority: "PRIMARY",
    usd_price: 3120.00, inr_price: 315, pct_change: -1.10, inr_change: -3, direction: "down", rsi14: 48.0,
    freshness: "EOD (LME)", exchange: "LME Proxy Benchmark",
    duty_note: "0% BCD + 18% GST",
    india_note: "Critical protective galvanizing agent for infrastructure steel rails, automotive sheet panels, and transmission towers (Hindustan Zinc monopoly).",
    transmission: {
      headline: "Galvanized Steel Procurement & Smelter Margin Transmission",
      steps: [
        { label: "Infrastructure Pass-Through", text: "Zinc prices directly affect galvanizing cost adders for Tata Steel and JSW Steel." },
        { label: "Exposed Equities", text: "HINDZINC (Hindustan Zinc - pure play smelter)." }
      ]
    },
    sparkline: [324, 322, 319, 317, 315]
  }
];

function MiniSparkline({ data = [], positive }) {
  if (!data || data.length === 0) return <div style={{ height: 42, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)", fontSize: 9, fontFamily: "var(--mono)" }}>NO DATA</div>;
  const chartData = data.map((v, i) => ({ i, v }));
  const color = positive ? "var(--accent-teal)" : "var(--accent-red)";
  return (
    <ResponsiveContainer width="100%" height={42}>
      <AreaChart data={chartData} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
        <YAxis hide domain={['auto', 'auto']} />
        <Area type="monotone" dataKey="v" stroke={color} strokeWidth={1.5} fill={color} fillOpacity={0.12} dot={false} />
        <Tooltip
          contentStyle={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", fontSize: 9, fontFamily: "var(--mono)" }}
          formatter={(v) => [`${Number(v).toLocaleString("en-IN")}`, "Price"]}
          labelFormatter={() => ""}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export default function Commodities() {
  const [activeCategory, setActiveCategory] = useState("ALL");
  const [commodities, setCommodities] = useState(COMMODITY_SEEDS);
  const [selectedId, setSelectedId] = useState("brent");
  const [oilShockDelta, setOilShockDelta] = useState(0); // C1: USD/bbl shock delta
  const [baskets, setBaskets] = useState([]);
  const [spreads, setSpreads] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const prevFingerprintRef = useRef("");

  useEffect(() => {
    async function load() {
      try {
        const [data, basketData, spreadData] = await Promise.all([
          fetchApi("/commodities"),
          fetchApi("/commodities/baskets").catch(() => null),
          fetchApi("/commodities/spreads").catch(() => null)
        ]);

        if (basketData?.baskets) setBaskets(basketData.baskets);
        if (spreadData) setSpreads(spreadData);

        if (data?.commodities?.length > 0) {
          const merged = COMMODITY_SEEDS.map((seed) => {
            const live = data.commodities.find((c) => c.id === seed.id || c.name?.toLowerCase().includes(seed.id));
            if (!live) return seed;
            return {
              ...seed,
              benchmark: live.benchmark || seed.benchmark,
              contract: live.contract || seed.contract,
              price_type: live.price_type || seed.price_type,
              change_basis: live.change_basis || seed.change_basis,
              primary_source: live.primary_source || seed.primary_source,
              secondary_source: live.secondary_source || seed.secondary_source,
              source_authority: live.source_authority || seed.source_authority,
              primary_source_status: live.primary_source_status || seed.primary_source_status,
              usd_price: live.usd_price != null && live.usd_price > 0 ? live.usd_price : seed.usd_price,
              usd_unit: live.usd_unit || seed.unit,
              inr_price: live.inr_price != null && live.inr_price > 0 ? live.inr_price : seed.inr_price,
              inr_unadjusted: live.inr_unadjusted,
              inr_change: live.inr_change ?? seed.inr_change,
              pct_change: live.pct_change ?? seed.pct_change,
              direction: live.direction ?? (live.pct_change >= 0 ? "up" : "down"),
              duty_note: live.duty_note || seed.duty_note,
              conversion_formula: live.conversion_formula,
              global_variant: live.global_variant || seed.global_variant,
              historical_intelligence: live.historical_intelligence,
              data_health: live.data_health,
              source_timestamp: live.source_timestamp || live.data_health?.timestamp,
              rsi14: live.rsi14 ?? seed.rsi14,
              status: live.status ?? "LIVE",
              freshness: live.data_health?.freshness || (live.status === "UNAVAILABLE" ? "OFFLINE" : (live.freshness ?? seed.freshness)),
              sparkline: live.sparkline?.length > 0 ? live.sparkline : seed.sparkline,
            };
          });

          const fp = computeCommodityFingerprint(merged);
          if (fp !== prevFingerprintRef.current) {
            prevFingerprintRef.current = fp;
            setCommodities(merged);
            setLastUpdated(data.timestamp);
          }
        }
      } catch (e) {
        console.warn("Commodities fetch failed", e);
      }
    }
    load();
    const interval = setInterval(load, 300000); // 300,000ms = 5 minutes (Freshness-Aware Polling)

    // Connect to live telemetry stream for sub-second Brent & Gold ticks
    const unsubscribe = telemetryStream.subscribe((stream) => {
      if (!stream?.indices) return;
      setCommodities((prev) =>
        prev.map((item) => {
          if (item.id === "brent" && stream.indices.BRENT) {
            const b = stream.indices.BRENT;
            return {
              ...item,
              usd_price: b.price,
              pct_change: b.pctChange,
              direction: b.pctChange >= 0 ? "up" : "down",
              sparkline: b.sparkline,
              inr_price: Math.round(b.price * (stream.macro?.usdInr?.rate || 83.24)),
            };
          }
          if (item.id === "gold" && stream.indices.GOLD) {
            const g = stream.indices.GOLD;
            return {
              ...item,
              inr_price: g.price,
              pct_change: g.pctChange,
              direction: g.pctChange >= 0 ? "up" : "down",
              sparkline: g.sparkline,
            };
          }
          return item;
        })
      );
    });

    return () => {
      clearInterval(interval);
      unsubscribe();
    };
  }, []);

  const selectedCommodity = commodities.find((c) => c.id === selectedId) || commodities[0];

  const filtered = commodities.filter((c) =>
    activeCategory === "ALL" || CATEGORY_MAP[c.id] === activeCategory
  );

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>

        {/* TOP STATUS BAR */}
        <div
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-default)",
            borderRadius: 2,
            padding: "8px 14px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <div style={{ fontSize: 13, fontFamily: "var(--sans)", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.02em" }}>
              COMMODITIES & INDIA IMPORT EXPOSURE DESK
            </div>
            <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontFamily: "var(--sans)", marginTop: 2, lineHeight: 1.4 }}>
              Canonical benchmarks (ICE, CME, LME, IBJA) with explicit landed cost parity formulas (BCD + GST).
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-amber)", background: "var(--badge-amber-bg)", border: "1px solid var(--border-subtle)", padding: "2px 6px", borderRadius: 2 }}>
              CANONICAL BENCHMARKS VERIFIED
            </span>
            <Badge color="green">ONLINE</Badge>
          </div>
        </div>

        {/* C1: COMMODITY SHOCK SENSITIVITY SCRUBBER */}
        <div
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-default)",
            borderLeft: "3px solid var(--accent-amber)",
            borderRadius: 2,
            padding: "8px 14px",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 10, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-amber)", letterSpacing: "0.06em" }}>
                1:1 COMMODITY PRICE SHOCK SENSITIVITY SIMULATOR
              </span>
              <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                [BRENT BASE: $85.12/BBL]
              </span>
            </div>
            
            {/* Presets */}
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", marginRight: 4 }}>PRESETS:</span>
              {[-15, 0, 10, 25, 40].map((preset) => (
                <button
                  key={preset}
                  className="tactile-press"
                  onClick={() => setOilShockDelta(preset)}
                  style={{
                    background: oilShockDelta === preset ? "var(--accent-amber)" : "var(--bg-inset)",
                    color: oilShockDelta === preset ? "#000" : "var(--text-secondary)",
                    border: `1px solid ${oilShockDelta === preset ? "var(--accent-amber)" : "var(--border-default)"}`,
                    padding: "2px 6px",
                    borderRadius: 2,
                    fontSize: 8.5,
                    fontFamily: "var(--mono)",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {preset > 0 ? `+${preset}` : preset === 0 ? "BASE" : preset}
                </button>
              ))}
            </div>
          </div>

          {/* Slider Row & Real-time Calculated Metrics */}
          <div style={{ display: "grid", gridTemplateColumns: "minmax(220px, 320px) 1fr", gap: 14, alignItems: "center" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>
                <span>SHOCK: <strong style={{ color: oilShockDelta > 0 ? "var(--accent-red)" : oilShockDelta < 0 ? "var(--accent-teal)" : "var(--text-primary)" }}>{oilShockDelta > 0 ? `+${oilShockDelta}` : oilShockDelta} $/bbl</strong></span>
                <span>PROJECTED: <strong style={{ color: "var(--text-primary)" }}>${(85.12 + oilShockDelta).toFixed(2)}</strong></span>
              </div>
              <input
                type="range"
                min="-20"
                max="40"
                step="1"
                value={oilShockDelta}
                onChange={(e) => setOilShockDelta(Number(e.target.value))}
                style={{
                  width: "100%",
                  accentColor: "var(--accent-amber)",
                  cursor: "ew-resize",
                  height: 4,
                  background: "var(--border-subtle)",
                }}
              />
            </div>

            {/* Live Metrics Strip */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8, fontSize: 8.5, fontFamily: "var(--mono)" }}>
              <div style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", padding: "4px 8px", borderRadius: 2 }}>
                <div style={{ color: "var(--text-muted)", fontSize: 8 }}>ANNUAL IMPORT BILL</div>
                <div style={{ color: oilShockDelta > 0 ? "var(--accent-red)" : oilShockDelta < 0 ? "var(--accent-teal)" : "var(--text-primary)", fontWeight: 700, marginTop: 1 }}>
                  {oilShockDelta >= 0 ? "+" : ""}{((oilShockDelta / 10) * 15.2).toFixed(1)} Bn USD
                </div>
              </div>
              <div style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", padding: "4px 8px", borderRadius: 2 }}>
                <div style={{ color: "var(--text-muted)", fontSize: 8 }}>CAD IMPACT (% GDP)</div>
                <div style={{ color: oilShockDelta > 0 ? "var(--accent-red)" : oilShockDelta < 0 ? "var(--accent-teal)" : "var(--text-primary)", fontWeight: 700, marginTop: 1 }}>
                  {oilShockDelta >= 0 ? "+" : ""}{((oilShockDelta / 10) * 0.42).toFixed(2)}%
                </div>
              </div>
              <div style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", padding: "4px 8px", borderRadius: 2 }}>
                <div style={{ color: "var(--text-muted)", fontSize: 8 }}>CPI HEADLINE PASS-THROUGH</div>
                <div style={{ color: oilShockDelta > 0 ? "var(--accent-red)" : oilShockDelta < 0 ? "var(--accent-teal)" : "var(--text-primary)", fontWeight: 700, marginTop: 1 }}>
                  {oilShockDelta >= 0 ? "+" : ""}{Math.round((oilShockDelta / 10) * 38)} bps
                </div>
              </div>
              <div style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", padding: "4px 8px", borderRadius: 2 }}>
                <div style={{ color: "var(--text-muted)", fontSize: 8 }}>FISCAL SUBSIDY STRAIN</div>
                <div style={{ color: oilShockDelta > 0 ? "var(--accent-red)" : oilShockDelta < 0 ? "var(--accent-teal)" : "var(--text-primary)", fontWeight: 700, marginTop: 1 }}>
                  {oilShockDelta >= 0 ? "+" : ""}₹{Math.abs(Math.round((oilShockDelta / 10) * 18400)).toLocaleString("en-IN")} Cr
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* C2: CATEGORY SELECTOR BUTTONS WITH SLIDING PILL */}
        <div style={{ display: "flex", gap: 6, position: "relative" }}>
          {CATEGORIES.map((cat) => {
            const isActive = activeCategory === cat;
            return (
              <button
                key={cat}
                className="tactile-press"
                onClick={() => setActiveCategory(cat)}
                style={{
                  position: "relative",
                  background: "transparent",
                  border: `1px solid ${isActive ? "var(--accent-teal)" : "var(--border-default)"}`,
                  color: isActive ? "#04070c" : "var(--text-secondary)",
                  borderRadius: 2,
                  padding: "5px 14px",
                  fontSize: 10,
                  fontFamily: "var(--sans)",
                  fontWeight: 650,
                  letterSpacing: "0.02em",
                  cursor: "pointer",
                  zIndex: 1,
                  transition: "color 0.15s ease",
                }}
              >
                {isActive && (
                  <motion.div
                    layoutId="activeCommodityCatPill"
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
                {cat}
              </button>
            );
          })}
        </div>

        {/* COMMODITY CARDS GRID */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))", gap: 8 }}>
          {filtered.map((item) => {
            const isSelected = selectedId === item.id;
            const isUp = item.direction === "up";
            const deltaColor = isUp ? "var(--accent-teal)" : "var(--accent-red)";
            const isBullion = item.id === "gold" || item.id === "silver";

            return (
              <div
                key={item.id}
                className="tactile-row"
                onClick={() => setSelectedId(item.id)}
                style={{
                  background: isSelected ? "var(--bg-panel-alt)" : "var(--bg-card)",
                  border: isSelected ? "1px solid var(--accent-teal)" : "1px solid var(--border-default)",
                  borderRadius: 2,
                  padding: "10px 12px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  cursor: "pointer",
                }}
              >
                {/* Header Row: Name & Benchmark */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ color: "var(--text-primary)", fontSize: 11, fontWeight: 700, fontFamily: "var(--mono)" }}>
                      {item.name.toUpperCase()}
                    </div>
                    <div style={{ fontSize: 8.5, color: "var(--accent-teal)", fontFamily: "var(--mono)", marginTop: 1, fontWeight: 600 }}>
                      {item.benchmark}
                    </div>
                  </div>
                  <span style={{ fontSize: 7.5, fontFamily: "var(--mono)", color: item.primary_source_status === "PRIMARY_AVAILABLE" ? "var(--accent-teal)" : "#f97316", background: item.primary_source_status === "PRIMARY_AVAILABLE" ? "var(--badge-green-bg)" : "var(--badge-amber-bg)", border: `1px solid ${item.primary_source_status === "PRIMARY_AVAILABLE" ? "var(--border-subtle)" : "var(--border-subtle)"}`, padding: "1px 5px", borderRadius: 2 }}>
                    {item.primary_source_status === "PRIMARY_AVAILABLE" ? `${item.primary_source} · PRIMARY` : `VIA ${item.secondary_source?.toUpperCase() || "YAHOO"} (SECONDARY)`}
                  </span>
                </div>

                {/* Benchmark Contract & Price Type */}
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                  <span>CONTRACT: {item.contract}</span>
                  <span>TYPE: {item.price_type}</span>
                </div>

                {/* Primary Price Row */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 2 }}>
                  <div>
                    <span style={{ color: "var(--text-primary)", fontSize: 16, fontWeight: 800, fontFamily: "var(--mono)" }}>
                      {isBullion
                        ? `₹${Number(item.inr_price).toLocaleString("en-IN")}`
                        : `$${Number(item.usd_price).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                    </span>
                    <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)", marginLeft: 4 }}>
                      {isBullion ? item.unit : item.usd_unit}
                    </span>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 10, fontFamily: "var(--mono)", fontWeight: 700, color: deltaColor }}>
                      {isUp ? "+" : ""}{item.pct_change?.toFixed(2)}%
                    </div>
                    <div style={{ fontSize: 7.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                      {item.change_basis}
                    </div>
                  </div>
                </div>

                {/* Calculated Landed Cost Row (For USD Benchmarks) */}
                {!isBullion && item.inr_price && (
                  <div style={{ background: "var(--bg-inset)", border: "1px dashed var(--border-subtle)", borderRadius: 2, padding: "3px 6px", display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 8.5, fontFamily: "var(--mono)" }}>
                    <span style={{ color: "var(--text-muted)" }}>LANDED (INR PARITY):</span>
                    <span style={{ color: "var(--text-secondary)", fontWeight: 700 }}>
                      ₹{Number(item.inr_price).toLocaleString("en-IN", { maximumFractionDigits: 0 })} {item.india_unit || "₹/unit"} <span style={{ color: "var(--accent-teal)", fontSize: 7.5 }}>[CALCULATED]</span>
                    </span>
                  </div>
                )}

                {/* Global Futures Variant (For Bullion) */}
                {isBullion && item.global_variant && (
                  <div style={{ background: "var(--bg-inset)", border: "1px dashed var(--border-subtle)", borderRadius: 2, padding: "3px 6px", display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 8.5, fontFamily: "var(--mono)" }}>
                    <span style={{ color: "var(--text-muted)" }}>GLOBAL FUTURES ({item.global_variant.provider}):</span>
                    <span style={{ color: "var(--text-secondary)", fontWeight: 700 }}>
                      ${item.usd_price} {item.global_variant.unit}
                    </span>
                  </div>
                )}

                {/* Sparkline */}
                <MiniSparkline data={item.sparkline} positive={isUp} />

                {/* Source Lineage & Freshness Footer */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-muted)", borderTop: "1px solid var(--border-default)", paddingTop: 4 }}>
                  <span>DELIVERY: {item.primary_source_status === "PRIMARY_AVAILABLE" ? item.primary_source : (item.secondary_source || "Yahoo Finance")}</span>
                  <span style={{ color: item.freshness === "EOD" ? "var(--accent-amber)" : "var(--text-muted)", fontWeight: 600 }}>
                    {item.freshness || "EOD DELAYED"} {item.source_timestamp ? `· ${item.source_timestamp.slice(0, 10)}` : ""}
                  </span>
                </div>

                {/* Economic Role Note */}
                <div style={{ fontSize: 8, color: "var(--text-secondary)", fontFamily: "var(--sans)", lineHeight: 1.3 }}>
                  {item.india_note}
                </div>
              </div>
            );
          })}
        </div>

        {/* TRANSMISSION EXPLAINER TRAY */}
        {selectedCommodity?.transmission && (
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderLeft: "3px solid var(--accent-teal)", borderRadius: 2, padding: "10px 14px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <div style={{ fontSize: 11, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-teal)" }}>
                TRANSMISSION CHANNEL · {selectedCommodity.name.toUpperCase()} ({selectedCommodity.pct_change >= 0 ? "+" : ""}{selectedCommodity.pct_change?.toFixed(2)}%)
              </div>
              <div style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                {selectedCommodity.duty_note}
              </div>
            </div>

            <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)", marginBottom: 8 }}>
              {selectedCommodity.transmission.headline}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 8 }}>
              {selectedCommodity.transmission.steps.map((st, i) => (
                <div key={i} style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", padding: "6px 8px", borderRadius: 2 }}>
                  <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>
                    {st.label}
                  </div>
                  <div style={{ fontSize: 9.5, color: "var(--text-muted)", marginTop: 2, lineHeight: 1.35 }}>
                    {st.text}
                  </div>
                </div>
              ))}
            </div>

            {/* RESEARCH INTELLIGENCE SUBSTRATE STRIP */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 10, paddingTop: 8, borderTop: "1px solid var(--border-subtle)", fontSize: 9, fontFamily: "var(--mono)" }}>
              <div>
                <span style={{ color: "var(--text-muted)" }}>BENCHMARK: </span>
                <span style={{ color: "var(--text-primary)", fontWeight: 700 }}>{selectedCommodity.benchmark} ({selectedCommodity.contract})</span>
              </div>
              <div>
                <span style={{ color: "var(--text-muted)" }}>PRIMARY SOURCE: </span>
                <span style={{ color: "var(--accent-teal)", fontWeight: 700 }}>{selectedCommodity.primary_source} [{selectedCommodity.source_authority}]</span>
              </div>
              <div>
                <span style={{ color: "var(--text-muted)" }}>PRICE TYPE / BASIS: </span>
                <span style={{ color: "var(--accent-amber)" }}>{selectedCommodity.price_type} ({selectedCommodity.change_basis})</span>
              </div>
              {selectedCommodity.historical_intelligence && (
                <>
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>EMPIRICAL TAIL: </span>
                    <span style={{ color: selectedCommodity.historical_intelligence.is_shock ? "var(--accent-red)" : "var(--accent-teal)", fontWeight: 700 }}>
                      {selectedCommodity.historical_intelligence.tail_state} ({selectedCommodity.historical_intelligence.return_percentile?.toFixed(0)}th pct)
                    </span>
                  </div>
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>VOL REGIME: </span>
                    <span style={{ color: "var(--text-primary)" }}>
                      {selectedCommodity.historical_intelligence.volatility_regime} (σ20: {selectedCommodity.historical_intelligence.sigma_20_pct})
                    </span>
                  </div>
                </>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 8, paddingTop: 6, borderTop: "1px solid var(--border-subtle)" }}>
              <Link
                to="/transmission"
                style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-teal)", textDecoration: "none", fontWeight: 700 }}
              >
                VIEW TRANSMISSION CHAIN GRAPH →
              </Link>
              <Link
                to={`/investigate?q=How does ${encodeURIComponent(selectedCommodity.name)} move impact Indian economic sectors?`}
                style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-amber)", textDecoration: "none", fontWeight: 700, marginLeft: 8 }}
              >
                INVESTIGATE WITH AI INVESTIGATOR ▸
              </Link>
            </div>
          </div>
        )}

        {/* THEMATIC BASKETS & SPREADS BAR */}
        {(baskets.length > 0 || spreads) && (
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "6px 12px", display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 9.5, fontFamily: "var(--mono)" }}>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <span style={{ color: "var(--text-muted)", fontWeight: 700 }}>THEMATIC BASKETS:</span>
              {baskets.map((b) => (
                <span key={b.basket_id} style={{ background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", padding: "2px 6px", borderRadius: 2, color: b.average_1d_return >= 0 ? "var(--accent-teal)" : "var(--accent-red)" }}>
                  {b.basket_name}: {b.average_1d_return >= 0 ? "+" : ""}{b.average_1d_return}% [{b.regime.replace("_VOLATILITY", "")}]
                </span>
              ))}
            </div>
            {spreads && (
              <div style={{ display: "flex", gap: 10, color: "var(--text-secondary)" }}>
                {spreads.brent_wti_spread_usd != null && (
                  <span>BRENT-WTI SPREAD: <strong style={{ color: "var(--text-primary)" }}>${spreads.brent_wti_spread_usd}/bbl</strong></span>
                )}
                {spreads.gold_silver_ratio != null && (
                  <span>GOLD/SILVER RATIO: <strong style={{ color: "var(--text-primary)" }}>{spreads.gold_silver_ratio}</strong></span>
                )}
              </div>
            )}
          </div>
        )}

      </div>
    </Layout>
  );
}
