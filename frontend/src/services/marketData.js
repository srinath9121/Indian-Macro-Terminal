import { fetchApi } from "./api";

export function getMarketOverview() {
  return fetchApi("/market");
}
