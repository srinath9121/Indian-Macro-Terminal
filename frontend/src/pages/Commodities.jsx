import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { CalendarDays } from "lucide-react";
import Layout from "../components/layout/Layout";
import Badge from "../components/ui/Badge";
import { fetchApi } from "../services/api";
import { commodityQuotes, comparableCommodityQuotes } from "../services/commodityQuotes";
import CommodityExpiryCalendar from "./CommodityExpiryCalendar";
import "./Commodities.css";

const CATEGORIES = ["ALL", "ENERGY", "PRECIOUS", "BASE METALS"];
const BASKETS = [
  { name: "Energy", ids: ["brent", "wti", "natgas"] },
  { name: "Precious metals", ids: ["gold", "silver"] },
  { name: "Base metals", ids: ["copper", "aluminium", "zinc"] },
];
const dateInIndia = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 3 });
const displayDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const pct = (value) => (value > 0 ? "+" : "") + value.toFixed(2) + "%";
const movementColor = (value) => value > 0 ? "var(--accent-teal)" : value < 0 ? "var(--accent-red)" : "var(--text-muted)";
const mono = { fontFamily: "var(--mono)" };
const muted = { ...mono, fontSize: 9, color: "var(--text-muted)" };
const row = { display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 5 };
const panel = { background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 };
const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const OROPOCKET_DOC = "https://blog.oropocket.com/free-gold-silver-price-api-india/";
const quoteTimeIndia = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
});
function validatedDigitalMetals(data) {
  const stamp = typeof data?.quoted_at === "string" && /(?:Z|[+-]\d{2}:\d{2})$/.test(data.quoted_at) ? Date.parse(data.quoted_at) : NaN;
  const now = Date.now();
  if (data?.source !== "OroPocket" || !["ready", "stale"].includes(data.status) ||
      !Number.isFinite(stamp) || stamp > now) return null;
  for (const id of ["gold", "silver"]) {
    const q = data.quotes?.[id];
    if (q?.currency !== "INR" || q?.unit !== "gram" ||
        !Number.isFinite(q.buy) || q.buy <= 0 || !Number.isFinite(q.sell) || q.sell <= 0) return null;
  }
  return { ...data, status: data.status === "stale" || now - stamp > 2 * 3600000 ? "stale" : "ready" };
}
const MCX = "https://www.mcxindia.com/market-data/bhavcopy";
const IBJA = "https://www.ibjarates.com/";
const PPAC = "https://ppac.gov.in/prices/international-prices-of-crude-oil";
const INDIAN_COMMODITIES = [
  { id: "crude", name: "Crude Oil", detail: "MCX futures", unit: "per barrel", source: "MCX", href: MCX },
  { id: "gas", name: "Natural Gas", detail: "MCX futures", unit: "per MMBtu", source: "MCX", href: MCX },
  { id: "gold", name: "Gold", detail: "24K gold", unit: "per 10 grams", source: "IBJA", href: IBJA },
  { id: "silver", name: "Silver", detail: "999 purity", unit: "per kilogram", source: "IBJA", href: IBJA },
  { id: "copper", name: "Copper", detail: "MCX futures", unit: "per kilogram", source: "MCX", href: MCX },
  { id: "aluminium", name: "Aluminium", detail: "MCX futures", unit: "per kilogram", source: "MCX", href: MCX },
  { id: "zinc", name: "Zinc", detail: "MCX futures", unit: "per kilogram", source: "MCX", href: MCX },
  { id: "electricity", name: "Electricity", detail: "MCX futures", source: "MCX", href: "https://www.mcxindia.com/products/energy/electricity", contractOnly: true },
];

function CommoditySymbol({ id }) {
  // Small, original material illustrations. Decorative; each card has a text label.
  const shapes = {
    crude: <><ellipse cx="24" cy="13" rx="13" ry="6" fill="#54606a"/><path d="M11 13v25c0 8 26 8 26 0V13" fill="#343e47"/><path d="M11 21q13 8 26 0M11 32q13 8 26 0" fill="none" stroke="#74818b" strokeWidth="2.5"/><ellipse cx="24" cy="13" rx="13" ry="6" fill="#67747d"/><ellipse cx="24" cy="13" rx="9" ry="3" fill="#424f57"/></>,
    gas: <><path d="M26 4c2 10 14 15 14 27a16 16 0 0 1-32 0c0-8 7-14 11-18 0 6 2 9 4 10 4-7 4-12 3-19Z" fill="#2783b8"/><path d="M25 24c1 6 9 9 9 15a10 10 0 0 1-18-5c1-4 5-7 9-10Z" fill="#9bdbf3"/></>,
    gold: <><path d="m5 29 8-15h24l7 15-8 8H12Z" fill="#ba852b"/><path d="m5 29 8-15h24l7 15H5Z" fill="#f1c35c"/><path d="m12 37 4-8h20v8Z" fill="#c99436"/><path d="M14 17h20l4 9H10Z" fill="#ffdf8a"/></>,
    silver: <><path d="m6 26 8-12h25l5 12-9 11H12Z" fill="#7f93a4"/><path d="m6 26 8-12h25l5 12Z" fill="#dce7ed"/><path d="m12 37 5-11h18v11Z" fill="#a6bac5"/><path d="M15 17h22l3 6H11Z" fill="#f4f7f8"/></>,
    copper: <><circle cx="24" cy="24" r="18" fill="#985031"/><circle cx="24" cy="24" r="13" fill="none" stroke="#df9a66" strokeWidth="4"/><circle cx="24" cy="24" r="7" fill="none" stroke="#f2bc8a" strokeWidth="3"/><path d="M38 15c8 0 8-6 8-8" fill="none" stroke="#c77d4b" strokeWidth="3" strokeLinecap="round"/></>,
    aluminium: <><path d="m7 13 25-6 10 8-25 7Z" fill="#e2e6e7"/><path d="M7 13v19l10 9V22Z" fill="#86969e"/><path d="m17 22 25-7v18l-25 8Z" fill="#b2c2c9"/><path d="m22 26 14-4" stroke="#e9f1f3" strokeWidth="2" strokeLinecap="round"/></>,
    zinc: <><path d="M36 12 22 5 7 14v20l14 9 16-9 5-15Z" fill="#8195a8"/><path d="M22 5 36 12l6 7-15 8-20-13Z" fill="#c6d5e0"/><path d="M27 27 42 19l-5 15-16 9Z" fill="#556f86"/><path d="m10 18 17 9-6 16-14-9Z" fill="#a1b4c5"/></>,
    electricity: <path d="M30 3 9 27h14L18 45 41 19H27Z" fill="#2587ca" stroke="#186ea6" strokeWidth="1.5" strokeLinejoin="round"/>,
    nickel: <><path d="m24 5 13 6 5 16-13 14-18-6-6-17Z" fill="#82918c"/><path d="m24 5-10 16-9-3Z" fill="#b9c7bf"/><path d="m24 5 13 6-9 17-14-7Z" fill="#d2d9d4"/><path d="m37 11 5 16-13 14-1-13Z" fill="#536760"/></>,
    basket: <><path d="M11 12v25c0 9 26 9 26 0V12" fill="#64717b"/><ellipse cx="24" cy="12" rx="13" ry="6" fill="#8fa0ad"/><path d="M11 22q13 7 26 0M11 33q13 7 26 0" fill="none" stroke="#bfccd4" strokeWidth="2"/></>,
  };
  return <svg className="commodity-material-symbol" viewBox="0 0 48 48" width="44" height="44" aria-hidden="true" focusable="false">{shapes[id]}</svg>;
}

function IndianPrices() {
  // Only the local Vite preview configuration supplies this research reference.
  // Production builds never contain the private quote data.
  const preview = import.meta.env.DEV && import.meta.env.VITE_PRIVATE_MCX_CLOSE
    ? JSON.parse(import.meta.env.VITE_PRIVATE_MCX_CLOSE) : null;
  const privatePreview = Boolean(preview);
  const [metals, setMetals] = useState({ quote: null, loading: true });
  useEffect(() => {
    if (privatePreview) return;
    let active = true;
    async function refresh() {
      let data = null;
      try { data = validatedDigitalMetals(await fetchApi("/commodities/digital-metals", { timeout: 12000 })); } catch { /* retain the last dated quote */ }
      if (!active) return;
      setMetals(previous => ({ quote: data || (previous.quote ? { ...previous.quote, status: "stale" } : null), loading: false }));
    }
    refresh();
    const interval = setInterval(refresh, 60 * 60 * 1000);
    return () => { active = false; clearInterval(interval); };
  }, [privatePreview]);
  const metalQuote = metals.quote;
  return (
    <section aria-labelledby="indian-prices-heading" className="commodity-india">
      <div className="commodity-india-notice">
        <h2 id="indian-prices-heading">Indian prices</h2>
        {preview ? <>
          <p className="commodity-close-reference"><strong>Dated closing reference · Private preview</strong></p>
          <p>Reported closing prices for the <strong>{preview.sessionLabel}</strong>, not tonight's live prices. Exact report publication time is unverified.</p>
        </> : <>
          <p>Gold and silver: OroPocket digital-metal rates, not MCX, IBJA or spot prices. Other Indian benchmarks remain source links.</p>
          <p role="status">{metalQuote ? <>
            {metalQuote.status === "stale" ? "Saved quote · stale · " : ""}
            OroPocket quote time: <time dateTime={metalQuote.quoted_at}>{quoteTimeIndia.format(new Date(metalQuote.quoted_at))} IST</time>. Buy rates exclude GST.
          </> : metals.loading ? "Checking digital-metal quotes…" : "Digital-metal quote unavailable. Original source links remain available."}</p>
        </>}
      </div>
      <div className="commodity-india-content">
        <div className="commodity-india-main">
          <div className="commodity-explore-grid">
            {INDIAN_COMMODITIES.map(({ id, name, detail, unit, source, href, contractOnly }) => {
              const close = preview?.quotes[id];
              const digital = !preview && (id === "gold" || id === "silver");
              const digitalQuote = digital ? metalQuote?.quotes[id] : null;
              return (
              <article key={id} aria-label={name} className="commodity-explore-card">
                <CommoditySymbol id={id} />
                <h3>{name}</h3>
                {close ? <>
                  <div className="commodity-indian-price">{rupees.format(close.price)}</div>
                  <div className="commodity-indian-change" style={{ color: movementColor(close.change) }}>{pct(close.change)}</div>
                </> : <>
                  {digital ? digitalQuote ? <>
                    <p>Buy · per gram</p>
                    <div className="commodity-indian-price">{rupees.format(digitalQuote.buy)}</div>
                    <p>Sell: {rupees.format(digitalQuote.sell)}/g</p>
                    <a href={OROPOCKET_DOC} target="_blank" rel="noopener noreferrer" aria-label={"OroPocket quote for " + name}>OroPocket ↗</a>
                  </> : <p>{metals.loading ? "Checking OroPocket quote…" : "OroPocket quote unavailable"}</p> : <p>{detail}{unit && " · " + unit}</p>}
                  <a href={href} target="_blank" rel="noopener noreferrer" aria-label={"Open " + source + " for " + name}>
                    {contractOnly ? "View MCX contract" : "View " + source + " rate"} <span aria-hidden="true">↗</span>
                  </a>
                </>}
              </article>
              );
            })}
          </div>
          {preview && <details className="commodity-reference-details">
            <summary>Sources &amp; contract details</summary>
            <ul>{INDIAN_COMMODITIES.map(({ id, name }) => {
              const close = preview.quotes[id];
              if (!close) return null;
              return <li key={id}><strong>{name}</strong> · {close.unit} · expiry <time dateTime={close.expiry}>{displayDate.format(new Date(close.expiry + "T00:00:00Z"))}</time> · <a href={close.href} target="_blank" rel="noopener noreferrer">{close.source}</a></li>;
            })}</ul>
          </details>}
          <p className="commodity-india-note">{preview ? "Futures prices are not retail shop rates. Reported changes are relative to the preceding session; not an intraday feed." : "IBJA rates exclude GST and making charges. MCX references are futures, not shop rates."}</p>
          <article aria-label="Indian crude basket" className="commodity-explore-basket">
            <CommoditySymbol id="basket" />
            <div><h3>Indian crude basket</h3><p>PPAC · per barrel · USD as published</p></div>
            <a href={PPAC} target="_blank" rel="noopener noreferrer" aria-label="Open PPAC for Indian crude basket">View PPAC rate <span aria-hidden="true">↗</span></a>
          </article>
        </div>
        <aside className="commodity-price-method" aria-labelledby="commodity-method-title">
          <h3 id="commodity-method-title">How Indian prices will work</h3>
          <p>For crude oil, we want a verified Indian futures price, daily change, contract expiry and source.</p>
          <ol>
            <li>Connect an authorised MCX data provider.</li>
            <li>Validate price, contract and timestamp in Python.</li>
            <li>Serve the validated quote through FastAPI.</li>
            <li>Display it in the card.</li>
          </ol>
          <h4>Why crude oil matters to India</h4>
          <p>Oil price changes can influence import costs, fuel prices, inflation and the rupee.</p>
          <p className="commodity-method-status">{preview ? "Private reference only. The official Bhavcopy and public reuse rights remain unconfirmed. No automatic Indian price feed is connected." : "OroPocket gold and silver are connected. MCX and IBJA numeric feeds still require separately authorised access."}</p>
        </aside>
      </div>
    </section>
  );
}

function CommodityCard({ item, selected, loading, onSelect }) {
  const { quote } = item;
  const symbol = ({ brent: "crude", wti: "crude", natgas: "gas" })[item.id] ?? item.id;
  return (
    <article aria-label={item.name} className="commodity-explore-card commodity-global-card" data-selected={selected}>
      <button type="button" className="commodity-global-select" aria-pressed={selected} onClick={onSelect}>
        <CommoditySymbol id={symbol} />
        <span>{item.name}</span>
      </button>
      <p>{item.benchmark}</p>
      {quote ? (
        <>
          <div className="commodity-global-price">
            <strong>{dollars.format(quote.price)}</strong>
            <span>{item.unit}</span>
          </div>
          {quote.change != null && <div className="commodity-global-change" style={{ color: movementColor(quote.change) }}>{pct(quote.change)} USD vs prior bar</div>}
          <Badge color={quote.stale || quote.delayed ? "amber" : "teal"}>{quote.stale ? "STALE" : quote.delayed ? "DELAYED" : "DAILY BAR"}</Badge>
          <div className="commodity-global-source">
            <p>Rolling futures ({item.ticker})</p>
            <p>Session <time dateTime={quote.asOf}>{quote.asOf}</time></p>
            <a href={quote.sourceUrl} target="_blank" rel="noopener noreferrer">Yahoo Finance <span aria-hidden="true">↗</span></a>
          </div>
        </>
      ) : <strong className="commodity-global-missing">{loading ? "Loading quote." : "Quote unavailable"}</strong>}
      {item.id === "zinc" && !quote && <p>Contract and unit not verified.</p>}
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
          {view !== "global" && <button type="button" className="commodity-calendar-link" aria-pressed={view === "calendar"} onClick={() => setView("calendar")}><CalendarDays size={18} strokeWidth={1.7} aria-hidden="true" />Commodities expiry calendar</button>}
        </div>

        {view === "calendar" ? <CommodityExpiryCalendar Symbol={CommoditySymbol} /> : view === "india" ? <IndianPrices /> : <>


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


        <div className="commodity-india-content">
          <div className="commodity-explore-grid" aria-label="Global commodity benchmarks">
            {filtered.map((item) => (
              <CommodityCard key={item.id} item={item} selected={selectedCommodity.id === item.id}
                loading={feed.state === "loading"} onSelect={() => setSelectedId(item.id)} />
            ))}
          </div>

          <aside className="commodity-price-method" aria-labelledby="commodity-transmission-title">
            <h3 id="commodity-transmission-title">Transmission channel · {selectedCommodity.name}</h3>
            <p>{selectedCommodity.note}</p>
            {selectedCommodity.reference && selectedCommodity.id !== "zinc" && <p>{selectedCommodity.reference} not shown.</p>}
            <div className="commodity-global-research-links">
              <Link to="/transmission">View transmission chain ↗</Link>
              <Link to={"/investigate?q=" + encodeURIComponent("How might " + selectedCommodity.name + " affect Indian economic sectors?")}>Open AI Investigator ↗</Link>
            </div>
          </aside>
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
