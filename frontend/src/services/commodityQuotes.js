// These are the instruments delivered by the existing Yahoo feed, not the
// desired IBJA/LME reference series. Never inherit official labels from the engine.
export const COMMODITY_MARKETS = [
  { id: "brent", name: "Brent Crude", category: "ENERGY", benchmark: "ICE Brent Crude", ticker: "BZ=F", unit: "$/bbl", note: "A global oil benchmark, not the price paid by Indian importers." },
  { id: "wti", name: "WTI Crude", category: "ENERGY", benchmark: "NYMEX WTI Crude", ticker: "CL=F", unit: "$/bbl", note: "A US crude benchmark. Compare with Brent for the same session." },
  { id: "natgas", name: "Natural Gas", category: "ENERGY", benchmark: "NYMEX Henry Hub", ticker: "NG=F", unit: "$/MMBtu", note: "A US gas benchmark, not the cost of imported LNG in India." },
  { id: "gold", name: "Gold Bullion", category: "PRECIOUS", benchmark: "COMEX Gold", ticker: "GC=F", unit: "$/troy oz", reference: "IBJA Gold 999 PM rate", domesticUnit: "₹/10g", note: "The futures contract and India's domestic physical rate are different prices." },
  { id: "silver", name: "Silver", category: "PRECIOUS", benchmark: "COMEX Silver", ticker: "SI=F", unit: "$/troy oz", reference: "IBJA Silver 999 PM rate", domesticUnit: "₹/kg", note: "Used in jewellery, electronics and solar equipment." },
  { id: "copper", name: "Copper", category: "BASE METALS", benchmark: "COMEX Copper", ticker: "HG=F", unit: "$/lb", reference: "LME Copper 3-month quote", note: "Copper is a cost input for cables, transformers and electric motors." },
  { id: "aluminium", name: "Aluminium", category: "BASE METALS", benchmark: "COMEX Aluminium", ticker: "ALI=F", unit: "$/metric tonne", reference: "LME Aluminium 3-month quote", note: "Used in construction, transport and packaging." },
  { id: "zinc", name: "Zinc", category: "BASE METALS", benchmark: "LME Zinc 3-month", reference: "LME Zinc 3-month quote", note: "The available vendor proxy has an unverified contract and unit." },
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
    // Rich INR values may use a hardcoded FX fallback. Only the legacy
    // response exposes the FX input selected for the conversion.
    const estimate = legacy && isPrice(row.inr_price) && Number.isFinite(row.fx_used) &&
      row.fx_used > 60 && row.fx_used < 150 && typeof row.unit === "string" && row.unit.startsWith("₹/")
      ? {
          price: row.inr_price, unit: row.unit,
          change: Number.isFinite(row.pct_change) ? row.pct_change : null,
          history: Array.isArray(row.sparkline) && row.sparkline.length >= 2 && row.sparkline.every(isPrice) ? row.sparkline : [],
        }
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
