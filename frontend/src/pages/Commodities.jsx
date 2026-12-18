import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import Layout from "../components/layout/Layout";
import Badge from "../components/ui/Badge";
import { fetchApi } from "../services/api";
import { commodityQuotes, comparableCommodityQuotes } from "../services/commodityQuotes";
import "./Commodities.css";

const CATEGORIES = ["ALL", "ENERGY", "PRECIOUS", "BASE METALS"];
const BASKETS = [
  { name: "Energy", ids: ["brent", "wti", "natgas"] },
  { name: "Precious metals", ids: ["gold", "silver"] },
  { name: "Base metals", ids: ["copper", "aluminium", "zinc"] },
];
const dateInIndia = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 3 });
const formatIndianPrice = {
  INR: new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 }),
  USD: dollars,
};
const displayDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const pct = (value) => (value > 0 ? "+" : "") + value.toFixed(2) + "%";
const movementColor = (value) => value > 0 ? "var(--accent-teal)" : value < 0 ? "var(--accent-red)" : "var(--text-muted)";
const mono = { fontFamily: "var(--mono)" };
const muted = { ...mono, fontSize: 9, color: "var(--text-muted)" };
const row = { display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 5 };
const panel = { background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 };
const MCX = "https://www.mcxindia.com/market-data/bhavcopy";
const IBJA = "https://www.ibjarates.com/";
const PPAC = "https://ppac.gov.in/prices/international-prices-of-crude-oil";
const INDIAN_GROUPS = [
  { label: "Gold and Silver", tone: "bullion", items: [
    { id: "gold", name: "Gold", detail: "24K gold", unit: "per 10 grams", source: "IBJA", href: IBJA },
    { id: "silver", name: "Silver", detail: "999 purity", unit: "per kilogram", source: "IBJA", href: IBJA },
  ] },
  { label: "Energy", tone: "energy", items: [
    { id: "crude", name: "Crude oil", unit: "per barrel", source: "MCX", href: MCX },
    { id: "basket", name: "Indian crude basket", unit: "per barrel", source: "PPAC", href: PPAC, currency: "USD" },
    { id: "gas", name: "Natural gas", unit: "per MMBtu", source: "MCX", href: MCX },
  ] },
  { label: "Industrial metals", tone: "metals", items: [
    { id: "copper", name: "Copper", unit: "per kilogram", source: "MCX", href: MCX },
    { id: "aluminium", name: "Aluminium", unit: "per kilogram", source: "MCX", href: MCX },
    { id: "zinc", name: "Zinc", unit: "per kilogram", source: "MCX", href: MCX },
  ] },
];

function localIndianSample() {
  // Dated design samples are never included in a production build.
  if (!import.meta.env.DEV || !import.meta.env.VITE_INDIAN_COMMODITY_SAMPLE) return null;
  try {
    return JSON.parse(import.meta.env.VITE_INDIAN_COMMODITY_SAMPLE);
  } catch {
    return null;
  }
}

function IndianPrices() {
  const sample = localIndianSample();
  return (
    <section aria-labelledby="indian-prices-heading" className="commodity-india">
      <div className="commodity-india-notice">
        <h2 id="indian-prices-heading">Indian prices</h2>
        <p>{sample ? "Local preview · dated reference prices, not live quotes." : "Open the original source for rates. This site does not republish Indian quotes."}</p>
      </div>
      {INDIAN_GROUPS.map(({ label, tone, items }) => (
        <section key={tone} className={"commodity-group commodity-group--" + tone} aria-labelledby={"commodity-group-" + tone}>
          <h3 id={"commodity-group-" + tone} className={tone === "bullion" ? "sr-only" : "commodity-group-band"}>{label}</h3>
          <div className="commodity-group-grid">
            {items.map(({ id, name, detail, unit, source, href, currency = "INR" }) => {
              const quote = sample?.[id];
              const dateValue = typeof quote?.asOf === "string" && /^\d{4}-\d{2}-\d{2}$/.test(quote.asOf)
                ? new Date(quote.asOf + "T00:00:00Z") : null;
              const valid = Number.isFinite(quote?.price) && quote.price > 0 && dateValue && Number.isFinite(dateValue.getTime());
              return (
                <article key={id} aria-label={name} className={"commodity-indian-card commodity-indian-card--" + id}>
                  <header><h4>{name}</h4>{detail && <span>{detail}</span>}</header>
                  <div className="commodity-indian-card-body">
                    {valid ? (
                      <>
                        <div className="commodity-indian-price-row">
                          <strong>{formatIndianPrice[currency].format(quote.price)}</strong>
                          <span>{unit}{currency === "USD" && " · USD as published"}</span>
                        </div>
                        <p><time dateTime={quote.asOf}>{displayDate.format(dateValue)}</time>{quote.note && " · " + quote.note}</p>
                      </>
                    ) : <p>{unit}{currency === "USD" && " · USD as published"}</p>}
                    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={"Open " + source + " for " + name}>View {source} rate →</a>
                  </div>
                </article>
              );
            })}
          </div>
          {tone === "bullion" && <p className="commodity-india-note">IBJA rates exclude GST and making charges. MCX prices below are futures, not shop rates.</p>}
        </section>
      ))}
    </section>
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
        {quote && <Badge color={quote.stale || quote.delayed ? "amber" : "teal"}>{quote.stale ? "STALE" : quote.delayed ? "DELAYED" : "DAILY BAR"}</Badge>}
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
          <div style={{ ...row, ...muted, borderTop: "1px solid var(--border-default)", paddingTop: 4 }}>
            <a href={quote.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-teal)" }}>Yahoo Finance</a>
            <span>Session <time dateTime={quote.asOf}>{quote.asOf}</time></span>
          </div>
        </>
      ) : <strong style={{ ...mono, color: "var(--text-muted)", fontSize: 13 }}>{loading ? "Loading quote…" : "Quote unavailable"}</strong>}
      {item.reference && item.id !== "zinc" && !loading && <div style={muted}>{item.reference} not shown</div>}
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
  const [volume, setVolume] = useState("");
  const [view, setView] = useState("india");
  const [retry, setRetry] = useState(0);
  const [feed, setFeed] = useState({ data: null, state: "loading" });

  useEffect(() => {
    if (view !== "global") return;
    let active = true;
    async function refresh() {
      const data = await fetchApi("/commodities").catch(() => null);
      if (!active) return;
      if (commodityQuotes(data, dateInIndia.format(new Date())).some((item) => item.quote)) {
        setFeed({ data, state: "ready" });
      }
      else setFeed((previous) => ({ data: previous.data, state: "unavailable" }));
    }
    refresh();
    const interval = setInterval(refresh, 5 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [retry, view]);

  const commodities = commodityQuotes(feed.data, dateInIndia.format(new Date()));
  const filtered = commodities.filter((item) => activeCategory === "ALL" || item.category === activeCategory);
  const selectedCommodity = filtered.find((item) => item.id === selectedId) || filtered[0];
  const brent = commodities.find((item) => item.id === "brent").quote;
  const scenarioBase = feed.state === "ready" && brent && !brent.stale && !brent.delayed ? brent : null;
  const scenarioPrice = scenarioBase ? scenarioBase.price + oilShockDelta : null;
  const barrels = Number(volume);
  const costDifference = scenarioPrice > 0 && Number.isFinite(barrels) && barrels > 0
    ? barrels * oilShockDelta : null;
  const coverage = commodities.filter((item) => item.quote).length;

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="commodity-price-switch" role="group" aria-label="Commodity markets">
          <button type="button" data-terminal-control="tab" aria-pressed={view === "india"} onClick={() => setView("india")}>Indian prices</button>
          <button type="button" data-terminal-control="tab" aria-pressed={view === "global"} onClick={() => setView("global")}>Global benchmarks</button>
        </div>

        {view === "india" ? <IndianPrices /> : <>


        <div className="terminal-toolbar">
          <div>
            <h2 style={{ margin: 0, fontSize: 14 }}>Global futures</h2>
            <div style={{ fontSize: 11, lineHeight: 1.4, marginTop: 2, color: "var(--text-secondary)" }}>
              Dated Yahoo Finance bars, not live quotes or Indian spot prices.
            </div>
          </div>
          <span role="status" style={muted}>
            {feed.state === "loading" ? "Loading quotes…" : feed.state === "unavailable"
              ? (coverage ? "Refresh failed · showing last received quotes" : "Quote feed unavailable")
              : coverage + " of " + commodities.length + " quotes available"}
          </span>
          {feed.state === "unavailable" &&
            <button type="button" data-terminal-control="secondary" onClick={() => setRetry((value) => value + 1)}>Retry quotes</button>}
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
        <details style={{ ...panel, padding: "10px 14px" }}>
          <summary style={{ cursor: "pointer", fontWeight: 700 }}>Brent cost scenario</summary>
          <p style={{ color: "var(--text-secondary)", fontSize: 12 }}>
            {scenarioBase ? `Base: ${dollars.format(scenarioBase.price)}/bbl from ${scenarioBase.asOf}.` : "A recent Brent benchmark is unavailable."}
            {" "}An illustration for a volume you enter, not an estimate of India’s national import bill.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: 12, fontSize: 12 }}>
            <label>Price change ($/barrel)
              <input type="range" aria-label="Brent scenario change in dollars per barrel"
                min="-20" max="40" step="1" value={oilShockDelta}
                onChange={(event) => setOilShockDelta(Number(event.target.value))}
                style={{ display: "block", width: "100%" }} disabled={!scenarioBase} />
              <output>{dollars.format(oilShockDelta)}/bbl</output>
            </label>
            <label>Volume (barrels)
              <input type="number" min="1" step="1" inputMode="numeric" value={volume}
                onChange={(event) => setVolume(event.target.value)} style={{ display: "block" }} />
            </label>
            <div>
              <div>Scenario price: <strong>{scenarioPrice > 0 ? dollars.format(scenarioPrice) + "/bbl" : "Unavailable"}</strong></div>
              <div>Cost difference: <strong>{costDifference === null ? "Unavailable" : dollars.format(costDifference)}</strong></div>
              <div style={{ color: "var(--text-muted)" }}>Price change × volume. Excludes other costs.</div>
            </div>
          </div>
        </details>
        </>}
      </div>
    </Layout>
  );
}
