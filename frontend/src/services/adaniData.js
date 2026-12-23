import { fetchApi } from "./api";
import { isSession } from "../research/savedMarket.mjs";

export async function getAdaniStocks() {
  const data = await fetchApi("/adani");
  if (!Array.isArray(data?.stocks)) return [];
  return data.stocks.filter(s => s && typeof s.symbol === "string"
      && s.kind === "daily_bar" && s.source === "Yahoo Finance"
      && isSession(s.observed_on) && Number.isFinite(s.price) && s.price > 0)
    .map(s => ({
      symbol: s.symbol, price: s.price, source: s.source, observed_on: s.observed_on,
      pct_change: Number.isFinite(s.pct_change) ? s.pct_change : null,
      olderSession: isSession(data.expected_close_session) && s.observed_on < data.expected_close_session,
    }));
}
