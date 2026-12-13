import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import Layout from "../components/layout/Layout";
import Badge from "../components/ui/Badge";
import { fetchApi } from "../services/api";
import { commodityQuotes, comparableCommodityQuotes } from "../services/commodityQuotes";
import { ResponsiveContainer, Area, AreaChart, YAxis, Tooltip } from "recharts";

const CATEGORIES = ["ALL", "ENERGY", "PRECIOUS", "BASE METALS"];
const BASKETS = [
  { name: "Energy", ids: ["brent", "wti", "natgas"] },
  { name: "Precious metals", ids: ["gold", "silver"] },
  { name: "Base metals", ids: ["copper", "aluminium", "zinc"] },
];
const dateInIndia = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 3 });
const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const pct = (value) => (value > 0 ? "+" : "") + value.toFixed(2) + "%";
const movementColor = (value) => value > 0 ? "var(--accent-teal)" : value < 0 ? "var(--accent-red)" : "var(--text-muted)";
const mono = { fontFamily: "var(--mono)" };
const muted = { ...mono, fontSize: 9, color: "var(--text-muted)" };
const row = { display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 5 };
const panel = { background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 };
const inlinePanel = { ...row, ...muted, background: "var(--bg-inset)", border: "1px dashed var(--border-subtle)", padding: "3px 6px" };

function MiniSparkline({ estimate }) {
  if (!estimate?.history.length) return null;
  const chartData = estimate.history.map((v, i) => ({ i, v }));
  const color = movementColor(estimate.change);
  return (
    <div>
      <div style={muted}>INR estimate history</div>
      <ResponsiveContainer width="100%" height={42}>
        <AreaChart data={chartData} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
          <YAxis hide domain={["auto", "auto"]} />
          <Area type="monotone" dataKey="v" stroke={color} fill={color} fillOpacity={0.12} dot={false} isAnimationActive={false} />
          <Tooltip
            contentStyle={{ ...mono, background: "var(--bg-card)", border: "1px solid var(--border-default)", fontSize: 9 }}
            formatter={(v) => [rupees.format(v), "INR estimate"]}
            labelFormatter={() => ""}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function CommodityCard({ item, selected, loading, onSelect }) {
  const { quote } = item;
  return (
    <article aria-label={item.name} style={{ ...panel, background: selected ? "var(--bg-panel-alt)" : "var(--bg-card)", borderColor: selected ? "var(--accent-teal)" : "var(--border-default)", padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={row}>
        <button type="button" data-terminal-control="tab" className="tactile-press" aria-pressed={selected} onClick={onSelect} style={{ ...mono, fontWeight: 700 }}>
          {item.name.toUpperCase()}
        </button>
        {quote && <Badge color={quote.stale || quote.delayed ? "amber" : "teal"}>{quote.stale ? "STALE" : quote.delayed ? "DELAYED" : "DAILY CLOSE"}</Badge>}
      </div>
      <div style={{ ...muted, color: "var(--accent-teal)", fontWeight: 600 }}>{item.benchmark}</div>
      {quote ? (
        <>
          <div style={muted}>Rolling futures ({item.ticker})</div>
          <div style={row}>
            <div>
              <strong style={{ ...mono, color: "var(--text-primary)", fontSize: 16 }}>{dollars.format(quote.price)}</strong>{" "}
              <span style={muted}>{item.unit}</span>
            </div>
            {quote.change != null && <span style={{ ...muted, color: movementColor(quote.change) }}>{pct(quote.change)} USD vs prior bar</span>}
          </div>
          {quote.estimate && (
            <div style={inlinePanel} title="Converted from the futures price using the app's exchange-rate and duty inputs. Not a domestic quote or an import invoice.">
              <span>INR estimate · ex-GST</span>
              <strong style={{ color: "var(--text-secondary)" }}>
                {rupees.format(quote.estimate.price)} {quote.estimate.unit}
                {quote.estimate.change != null && <span style={{ color: movementColor(quote.estimate.change) }}> · {pct(quote.estimate.change)} INR</span>}
              </strong>
            </div>
          )}
          <MiniSparkline estimate={quote.estimate} />
          <div style={{ ...row, ...muted, borderTop: "1px solid var(--border-default)", paddingTop: 4 }}>
            <a href={quote.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-teal)" }}>Yahoo Finance</a>
            <span>Session <time dateTime={quote.asOf}>{quote.asOf}</time></span>
          </div>
        </>
      ) : <strong style={{ ...mono, color: "var(--text-muted)", fontSize: 13 }}>{loading ? "Loading quote…" : "Quote unavailable"}</strong>}
      {item.domesticUnit ? (
        <div style={inlinePanel}>
          <div>
            <div>Indian benchmark</div>
            <a href="https://www.ibjarates.com/" target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-teal)", textDecoration: "underline" }}>
              {item.reference}
            </a>
          </div>
          <span>{item.domesticUnit} · before GST and making charges</span>
        </div>
      ) : item.reference && !loading && <div style={muted}>{item.reference} unavailable</div>}
      <div style={{ fontSize: 9, color: "var(--text-secondary)", lineHeight: 1.4 }}>{item.note}</div>
    </article>
  );
}

function CrossCommoditySummary({ commodities }) {
  const oil = comparableCommodityQuotes(commodities, ["brent", "wti"]);
  const bullion = comparableCommodityQuotes(commodities, ["gold", "silver"]);
  return (
    <div style={{ ...panel, ...row, ...muted, padding: "6px 12px" }}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <strong>Thematic baskets</strong>
        {BASKETS.map(({ name, ids }) => {
          const group = comparableCommodityQuotes(commodities, ids);
          const change = group?.every((quote) => quote.change != null)
            ? group.reduce((sum, quote) => sum + quote.change, 0) / group.length
            : null;
          return <span key={name}>{name}: {change == null ? "unavailable" : pct(change) + " USD · " + group[0].asOf}</span>;
        })}
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {oil && <span>Brent − WTI: <strong>{dollars.format(oil[0].price - oil[1].price)}/bbl</strong> · {oil[0].asOf}</span>}
        {bullion && <span>Gold/silver futures: <strong>{(bullion[0].price / bullion[1].price).toFixed(2)}×</strong> · {bullion[0].asOf}</span>}
      </div>
    </div>
  );
}

export default function Commodities() {
  const [activeCategory, setActiveCategory] = useState("ALL");
  const [selectedId, setSelectedId] = useState("brent");
  const [oilShockDelta, setOilShockDelta] = useState(0);
  const [feed, setFeed] = useState({ data: null, state: "loading" });

  useEffect(() => {
    let active = true;
    async function refresh() {
      const data = await fetchApi("/commodities").catch(() => null);
      if (!active) return;
      if (Array.isArray(data?.commodities)) setFeed({ data, state: "ready" });
      else setFeed((previous) => ({ data: previous.data, state: "unavailable" }));
    }
    refresh();
    const interval = setInterval(refresh, 5 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const commodities = commodityQuotes(feed.data, dateInIndia.format(new Date()));
  const filtered = commodities.filter((item) => activeCategory === "ALL" || item.category === activeCategory);
  const selectedCommodity = filtered.find((item) => item.id === selectedId) || filtered[0];
  const brent = commodities.find((item) => item.id === "brent").quote;
  const scenarioBase = brent && !brent.stale && !brent.delayed ? brent : null;
  const coverage = commodities.filter((item) => item.quote).length;

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="terminal-toolbar">
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>Benchmark coverage</div>
            <div style={{ fontSize: 10, lineHeight: 1.4, marginTop: 2, color: "var(--text-muted)" }}>
              Futures quotes from Yahoo Finance. INR estimates are not domestic spot prices or import invoices.
            </div>
          </div>
          <span role="status" style={muted}>
            {feed.state === "loading" ? "Loading quotes…" : feed.state === "unavailable"
              ? (coverage ? "Refresh failed · showing last received quotes" : "Quote feed unavailable")
              : coverage + " of " + commodities.length + " quotes available"}
          </span>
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
                Brent shock scenario
              </span>
              <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>
                {scenarioBase ? "Base: " + dollars.format(scenarioBase.price) + "/bbl · " + scenarioBase.asOf : "Brent close unavailable"}
              </span>
            </div>
            
            {/* Presets */}
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4 }}>
              <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", marginRight: 4 }}>PRESETS:</span>
              {[-15, 0, 10, 25, 40].map((preset) => (
                <button data-terminal-control="tab" type="button" aria-pressed={oilShockDelta === preset}
                  key={preset}
                  className="tactile-press"
                  onClick={() => setOilShockDelta(preset)}
                >
                  {preset > 0 ? `+${preset}` : preset === 0 ? "BASE" : preset}
                </button>
              ))}
            </div>
          </div>

          <div style={muted}>Illustrative sensitivities, not forecasts. Changing the scenario does not change quotes.</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 14, alignItems: "center" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-secondary)" }}>
                <span>SHOCK: <strong style={{ color: oilShockDelta > 0 ? "var(--accent-red)" : oilShockDelta < 0 ? "var(--accent-teal)" : "var(--text-primary)" }}>{oilShockDelta > 0 ? `+${oilShockDelta}` : oilShockDelta} $/bbl</strong></span>
                <span>SCENARIO PRICE: <strong style={{ color: "var(--text-primary)" }}>{scenarioBase ? dollars.format(scenarioBase.price + oilShockDelta) : "Unavailable"}</strong></span>
              </div>
              <input
                type="range"
                aria-label="Brent scenario change in dollars per barrel"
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

            {/* Illustrative scenario assumptions */}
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
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", position: "relative" }}>
          {CATEGORIES.map((cat) => {
            const isActive = activeCategory === cat;
            return (
              <button data-terminal-control="tab" type="button" aria-pressed={isActive}
                key={cat}
                className="tactile-press"
                onClick={() => setActiveCategory(cat)}
                style={{ position: "relative", zIndex: 1 }}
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
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 290px), 1fr))", gap: 8 }}>
          {filtered.map((item) => (
            <CommodityCard key={item.id} item={item} selected={selectedCommodity.id === item.id}
              loading={feed.state === "loading"} onSelect={() => setSelectedId(item.id)} />
          ))}
        </div>

        <div style={{ ...panel, borderLeft: "3px solid var(--accent-teal)", padding: "10px 14px" }}>
          <div style={{ ...mono, fontSize: 11, fontWeight: 700, color: "var(--accent-teal)" }}>
            Transmission channel · {selectedCommodity.name}
          </div>
          <p style={{ fontSize: 11, lineHeight: 1.4, color: "var(--text-secondary)", margin: "6px 0" }}>{selectedCommodity.note}</p>
          <div style={{ ...row, ...muted }}>
            <Link to="/transmission" style={{ color: "var(--accent-teal)" }}>View transmission chain →</Link>
            <Link to={"/investigate?q=" + encodeURIComponent("How might " + selectedCommodity.name + " affect Indian economic sectors?")}
              style={{ color: "var(--accent-amber)" }}>Open AI Investigator →</Link>
          </div>
        </div>
        <CrossCommoditySummary commodities={commodities} />
      </div>
    </Layout>
  );
}
