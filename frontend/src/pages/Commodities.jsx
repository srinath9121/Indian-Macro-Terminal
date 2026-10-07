import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Layout from "../components/layout/Layout";
import Badge from "../components/ui/Badge";
import { fetchApi } from "../services/api";
import { ResponsiveContainer, Area, AreaChart, YAxis, Tooltip } from "recharts";

const CATEGORIES = ["ALL", "ENERGY", "PRECIOUS", "BASE METALS"];

const CATEGORY_MAP = {
  brent: "ENERGY", wti: "ENERGY", natgas: "ENERGY",
  gold: "PRECIOUS", silver: "PRECIOUS", platinum: "PRECIOUS", palladium: "PRECIOUS",
  copper: "BASE METALS", aluminium: "BASE METALS", zinc: "BASE METALS",
  nickel: "BASE METALS", lead: "BASE METALS",
};

const COMMODITY_SEEDS = [
  {
    id: "brent", ticker: "BZ=F", name: "Brent Crude", unit: "₹/barrel", category: "ENERGY",
    usd_price: 85.12, inr_price: 7085, pct_change: 3.88, inr_change: 265, direction: "up", rsi14: 68.4,
    freshness: "DELAYED (15M)", exchange: "ICE Futures Europe",
    duty_note: "0% BCD on Crude",
    india_note: "India imports 87.4% of total domestic crude requirement (~$138 Bn/yr).",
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
    id: "wti", ticker: "CL=F", name: "WTI Crude", unit: "₹/barrel", category: "ENERGY",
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
    id: "natgas", ticker: "NG=F", name: "Natural Gas", unit: "₹/mmBtu", category: "ENERGY",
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
    id: "gold", ticker: "GC=F", name: "Gold Bullion", unit: "₹/10g", category: "PRECIOUS",
    usd_price: 2684.50, inr_price: 76240, pct_change: 1.15, inr_change: 865, direction: "up", rsi14: 72.8,
    freshness: "DELAYED (15M)", exchange: "COMEX Bullion",
    duty_note: "6% BCD + 3% GST (Landed Cost Formula applied)",
    india_note: "India imports 800–900 Tonnes/year ($45 Bn); 2nd largest global consumer.",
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
    id: "silver", ticker: "SI=F", name: "Silver", unit: "₹/kg", category: "PRECIOUS",
    usd_price: 32.10, inr_price: 89450, pct_change: 2.10, inr_change: 1840, direction: "up", rsi14: 67.5,
    freshness: "DELAYED (15M)", exchange: "COMEX",
    duty_note: "6% BCD + 3% GST",
    india_note: "Solar photovoltaic panels, EV manufacturing, and jewellery demand.",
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
    id: "copper", ticker: "HG=F", name: "Copper Cathode", unit: "₹/kg", category: "BASE METALS",
    usd_price: 4.48, inr_price: 942, pct_change: -0.65, inr_change: -6, direction: "down", rsi14: 52.4,
    freshness: "DELAYED (15M)", exchange: "COMEX / LME Proxy",
    duty_note: "5% BCD + 18% GST",
    india_note: "Power grid, EV infrastructure, renewable capacity, building wire cabling.",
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
    id: "aluminium", ticker: "ALI=F", name: "Aluminium", unit: "₹/kg", category: "BASE METALS",
    usd_price: 2580.00, inr_price: 268, pct_change: 0.85, inr_change: 2, direction: "up", rsi14: 55.2,
    freshness: "DAILY", exchange: "LME Proxy Benchmark",
    duty_note: "7.5% BCD + 18% GST",
    india_note: "Automotive light-weighting, transmission lines, packaging, construction extrusions.",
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
    id: "zinc", ticker: "ZNC=F", name: "Zinc", unit: "₹/kg", category: "BASE METALS",
    usd_price: 3120.00, inr_price: 315, pct_change: -1.10, inr_change: -3, direction: "down", rsi14: 48.0,
    freshness: "DAILY", exchange: "LME Proxy Benchmark",
    duty_note: "0% BCD + 18% GST",
    india_note: "Steel galvanizing for infrastructure, auto sheet panels, railway rails.",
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
          contentStyle={{ background: "#0a0e14", border: "1px solid var(--border-default)", fontSize: 9, fontFamily: "var(--mono)" }}
          formatter={(v) => [`₹${Number(v).toLocaleString("en-IN")}`, "Price"]}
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
  const [baskets, setBaskets] = useState([]);
  const [spreads, setSpreads] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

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
          // Merge backend live data with rich seed metadata
          const merged = COMMODITY_SEEDS.map((seed) => {
            const live = data.commodities.find((c) => c.id === seed.id || c.name?.toLowerCase().includes(seed.id));
            if (!live) return seed;
            return {
              ...seed,
              usd_price: live.usd_price != null && live.usd_price > 0 ? live.usd_price : seed.usd_price,
              usd_unit: live.usd_unit || "USD",
              inr_price: live.inr_price != null && live.inr_price > 0 ? live.inr_price : seed.inr_price,
              inr_unadjusted: live.inr_unadjusted,
              inr_change: live.inr_change ?? seed.inr_change,
              pct_change: live.pct_change ?? seed.pct_change,
              direction: live.direction ?? (live.pct_change >= 0 ? "up" : "down"),
              duty_note: live.duty_note || seed.duty_note,
              conversion_formula: live.conversion_formula,
              historical_intelligence: live.historical_intelligence,
              data_health: live.data_health,
              rsi14: live.rsi14 ?? seed.rsi14,
              status: live.status ?? "LIVE",
              freshness: live.data_health?.freshness || (live.status === "UNAVAILABLE" ? "OFFLINE" : (live.freshness ?? seed.freshness)),
              sparkline: live.sparkline?.length > 0 ? live.sparkline : seed.sparkline,
            };
          });
          setCommodities(merged);
          setLastUpdated(data.timestamp);
        }
      } catch (e) {
        console.warn("Commodities fetch failed", e);
      }
    }
    load();
    const interval = setInterval(load, 120000);
    return () => clearInterval(interval);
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
            background: "#0d1117",
            border: "1px solid var(--border-default)",
            borderRadius: 2,
            padding: "8px 14px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.04em" }}>
              COMMODITIES & INDIA IMPORT EXPOSURE DESK
            </div>
            <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontFamily: "var(--sans)", marginTop: 2 }}>
              Institutional pricing with Indian landed parity (BCD customs duty + GST) · Free Data Policy: Delayed 15m or Daily official benchmark.
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--accent-amber)", background: "#1c1408", border: "1px solid #3d2a08", padding: "2px 6px", borderRadius: 2 }}>
              DELAYED (15M) · FREE TIER FIRST
            </span>
            <Badge color="green">ONLINE</Badge>
          </div>
        </div>

        {/* TRANSMISSION EXPLAINER TRAY: "WHAT DOES THIS COMMODITY MOVEMENT MEAN FOR INDIA?" */}
        {selectedCommodity?.transmission && (
          <div style={{ background: "#0a0e14", border: "1px solid var(--border-default)", borderLeft: "3px solid var(--accent-teal)", borderRadius: 2, padding: "10px 14px" }}>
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
                <div key={i} style={{ background: "#06090e", border: "1px solid #1a2230", padding: "6px 8px", borderRadius: 2 }}>
                  <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>
                    {st.label}
                  </div>
                  <div style={{ fontSize: 9.5, color: "var(--text-muted)", marginTop: 2, lineHeight: 1.35 }}>
                    {st.text}
                  </div>
                </div>
              ))}
            </div>

            {/* PHASE 3: RESEARCH INTELLIGENCE SUBSTRATE STRIP */}
            {selectedCommodity.historical_intelligence && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 10, paddingTop: 8, borderTop: "1px solid #141c28", fontSize: 9, fontFamily: "var(--mono)" }}>
                <div>
                  <span style={{ color: "var(--text-muted)" }}>NATIVE BENCHMARK: </span>
                  <span style={{ color: "var(--text-primary)", fontWeight: 700 }}>${selectedCommodity.usd_price} {selectedCommodity.usd_unit}</span>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)" }}>DUTY / GST: </span>
                  <span style={{ color: "var(--accent-amber)" }}>{selectedCommodity.duty_note}</span>
                </div>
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
                <div>
                  <span style={{ color: "var(--text-muted)" }}>PROVENANCE: </span>
                  <span style={{ color: "var(--text-secondary)" }}>
                    {selectedCommodity.data_health?.source || "YAHOO_FINANCE_EOD"} · {selectedCommodity.data_health?.quality || "VERIFIED"}
                  </span>
                </div>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 8, paddingTop: 6, borderTop: "1px solid #141c28" }}>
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

        {/* PHASE 3: THEMATIC BASKETS & SPREADS BAR */}
        {(baskets.length > 0 || spreads) && (
          <div style={{ background: "#0a0e14", border: "1px solid var(--border-default)", borderRadius: 2, padding: "6px 12px", display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 9.5, fontFamily: "var(--mono)" }}>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <span style={{ color: "var(--text-muted)", fontWeight: 700 }}>THEMATIC BASKETS:</span>
              {baskets.map((b) => (
                <span key={b.basket_id} style={{ background: "#06090e", border: "1px solid #1a2230", padding: "2px 6px", borderRadius: 2, color: b.average_1d_return >= 0 ? "var(--accent-teal)" : "var(--accent-red)" }}>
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

        {/* CATEGORY SELECTOR BUTTONS */}
        <div style={{ display: "flex", gap: 6 }}>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              style={{
                background: activeCategory === cat ? "var(--accent-teal)" : "#0d1117",
                border: `1px solid ${activeCategory === cat ? "var(--accent-teal)" : "var(--border-default)"}`,
                color: activeCategory === cat ? "#04070c" : "var(--text-secondary)",
                borderRadius: 2,
                padding: "5px 12px",
                fontSize: 10,
                fontFamily: "var(--mono)",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* COMMODITY CARDS GRID */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 8 }}>
          {filtered.map((item) => {
            const isSelected = selectedId === item.id;
            const isUp = item.direction === "up";
            const deltaColor = isUp ? "var(--accent-teal)" : "var(--accent-red)";

            return (
              <div
                key={item.id}
                onClick={() => setSelectedId(item.id)}
                style={{
                  background: isSelected ? "#111827" : "#0d1117",
                  border: isSelected ? "1px solid var(--accent-teal)" : "1px solid var(--border-default)",
                  borderRadius: 2,
                  padding: "10px 12px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  cursor: "pointer",
                }}
              >
                {/* Header */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ color: "var(--text-primary)", fontSize: 11, fontWeight: 700, fontFamily: "var(--mono)" }}>
                      {item.name.toUpperCase()}
                    </div>
                    <div style={{ fontSize: 9, color: "var(--text-muted)", fontFamily: "var(--mono)" }}>
                      {item.unit} · {item.exchange}
                    </div>
                  </div>
                  <span style={{ fontSize: 8, fontFamily: "var(--mono)", color: "var(--accent-amber)", background: "#1c1408", border: "1px solid #3d2a08", padding: "1px 5px", borderRadius: 2 }}>
                    {item.freshness}
                  </span>
                </div>

                {/* Price */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 2 }}>
                  <div style={{ color: "var(--text-primary)", fontSize: 18, fontWeight: 800, fontFamily: "var(--mono)" }}>
                    ₹{Number(item.inr_price).toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                  </div>
                  <div style={{ fontSize: 10, fontFamily: "var(--mono)", fontWeight: 700, color: deltaColor }}>
                    {isUp ? "+" : ""}{item.pct_change?.toFixed(2)}%
                  </div>
                </div>

                {/* Sparkline */}
                <MiniSparkline data={item.sparkline} positive={isUp} />

                {/* India Import Note */}
                <div style={{ fontSize: 8.5, color: "var(--text-secondary)", fontFamily: "var(--sans)", borderTop: "1px solid var(--border-default)", paddingTop: 4 }}>
                  {item.india_note}
                </div>
              </div>
            );
          })}
        </div>

      </div>
    </Layout>
  );
}
