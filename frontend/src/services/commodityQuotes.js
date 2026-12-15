// These are the instruments delivered by the existing Yahoo feed, not the
// desired IBJA/LME reference series. Never inherit official labels from the engine.
export const COMMODITY_MARKETS = [
  { id: "brent", name: "Brent Crude", category: "ENERGY", benchmark: "ICE Brent Crude", ticker: "BZ=F", unit: "$/bbl", note: "A global oil benchmark, not the price paid by Indian importers." },
  { id: "wti", name: "WTI Crude", category: "ENERGY", benchmark: "NYMEX WTI Crude", ticker: "CL=F", unit: "$/bbl", note: "A US crude benchmark. Compare with Brent for the same session." },
  { id: "natgas", name: "Natural Gas", category: "ENERGY", benchmark: "NYMEX Henry Hub", ticker: "NG=F", unit: "$/MMBtu", note: "A US gas benchmark, not the cost of imported LNG in India." },
  { id: "gold", name: "Gold Bullion", category: "PRECIOUS", benchmark: "COMEX Gold", ticker: "GC=F", unit: "$/troy oz", note: "The futures contract and India's domestic physical rate are different prices." },
  { id: "silver", name: "Silver", category: "PRECIOUS", benchmark: "COMEX Silver", ticker: "SI=F", unit: "$/troy oz", note: "Used in jewellery, electronics and solar equipment." },
  { id: "copper", name: "Copper", category: "BASE METALS", benchmark: "COMEX Copper", ticker: "HG=F", unit: "$/lb", reference: "LME Copper 3-month quote", note: "Copper is a cost input for cables, transformers and electric motors." },
  { id: "aluminium", name: "Aluminium", category: "BASE METALS", benchmark: "COMEX Aluminium", ticker: "ALI=F", unit: "$/metric tonne", reference: "LME Aluminium 3-month quote", note: "Used in construction, transport and packaging." },
  { id: "zinc", name: "Zinc", category: "BASE METALS", benchmark: "LME Zinc 3-month", reference: "LME Zinc 3-month quote", note: "The available vendor proxy has an unverified contract and unit." },
];

// Explicit mass conversions. These are currency equivalents, not landed costs
// or Indian physical prices; no duty or GST assumptions enter the calculation.
const INR_UNITS = {
  brent: [1, "₹/barrel"], wti: [1, "₹/barrel"], natgas: [1, "₹/MMBtu"],
  gold: [10 / 31.1034768, "₹/10g"], silver: [1000 / 31.1034768, "₹/kg"],
  copper: [1000 / 453.59237, "₹/kg"], aluminium: [1 / 1000, "₹/kg"],
};

export const INDIAN_REFERENCES = [
  { name: "Gold 999", market: "IBJA physical bullion · ₹/10g", timing: "AM and PM rates, before GST and making charges", link: "https://www.ibjarates.com/", provider: "Open IBJA gold rate" },
  { name: "Silver 999", market: "IBJA physical bullion · ₹/kg", timing: "AM and PM rates, before GST and making charges", link: "https://www.ibjarates.com/", provider: "Open IBJA silver rate" },
  { name: "Indian crude basket", market: "PPAC import benchmark · $/barrel", timing: "Published benchmark, not Brent or a fuel pump price", link: "https://ppac.gov.in/prices/international-prices-of-crude-oil", provider: "Open PPAC crude prices" },
  { name: "Domestic natural gas", market: "PPAC notified price · $/MMBtu", timing: "Monthly notification, separate from Henry Hub and imported LNG", link: "https://ppac.gov.in/natural-gas/gas-price", provider: "Open PPAC gas prices" },
  { name: "Copper, aluminium and zinc", market: "MCX Indian futures · INR", timing: "Daily exchange report; select the commodity and contract expiry", link: "https://www.mcxindia.com/market-data/bhavcopy?slinkpage=y", provider: "Open MCX daily prices" },
];

const isPrice = (value) => Number.isFinite(value) && value > 0;

function sessionDate(value) {
  const date = typeof value === "string" && /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value) ? value.slice(0, 10) : null;
  if (!date) return null;
  const parsed = new Date(date + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
}

export function commodityQuotes(data, today) {
  const rows = new Map((Array.isArray(data?.commodities) ? data.commodities : []).map((row) => [row?.id, row]));
  return COMMODITY_MARKETS.map((market) => {
    const row = rows.get(market.id);
    // The legacy prices are produced by src/commodities.py. Rich summaries
    // can have canonical labels even when their underlying series is Yahoo.
    const legacy = !data?.methodology_version;
    const isYahoo =
      (legacy && typeof row?.benchmark === "string" && row.benchmark.includes(market.ticker)) ||
      (!legacy && row?.data_health?.source === "SRC-YAHOO-SECONDARY" && row.ticker === market.ticker);
    const asOf = sessionDate(legacy ? row?.as_of : row?.source_timestamp);
    const quoteOk = market.ticker && isYahoo && isPrice(row?.usd_price) && asOf && asOf <= today &&
      row.status !== "UNAVAILABLE";
    if (!quoteOk) return { ...market, quote: null };

    const ageDays = (Date.parse(today) - Date.parse(asOf)) / 86400000;
    // fx_as_of describes the newest FX bar; accept an equivalent only
    // when it exactly matches this futures session. Do not backfill it.
    const fxAsOf = sessionDate(row.fx_as_of);
    const conversion = INR_UNITS[market.id];
    const estimate = legacy && conversion && fxAsOf === asOf &&
      Number.isFinite(row.fx_used) && row.fx_used > 60 && row.fx_used < 150
      ? { price: row.usd_price * row.fx_used * conversion[0],
          unit: conversion[1], fxRate: row.fx_used, fxAsOf }
      : null;

    return {
      ...market,
      quote: {
        price: row.usd_price,
        asOf,
        stale: row.status === "STALE" || row.freshness === "STALE" || row.data_health?.freshness === "STALE" || ageDays > 4,
        delayed: legacy ? row.freshness !== "EOD" : row.data_health?.freshness !== "EOD",
        change: Number.isFinite(row.usd_pct_change) ? row.usd_pct_change : null,
        sourceUrl: "https://finance.yahoo.com/quote/" + encodeURIComponent(market.ticker) + "/history/",
        estimate,
      },
    };
  });
}

export function comparableCommodityQuotes(quotes, ids) {
  const group = ids.map((id) => quotes.find((item) => item.id === id)?.quote);
  const date = group[0]?.asOf;
  return date && group.every((quote) => quote && !quote.stale && !quote.delayed && quote.asOf === date) ? group : null;
}
