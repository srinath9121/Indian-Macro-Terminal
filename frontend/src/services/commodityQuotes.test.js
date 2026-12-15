import { describe, it, expect } from "vitest";
import { commodityQuotes, comparableCommodityQuotes } from "./commodityQuotes";

const TODAY = "2026-12-12";
const brent = { id: "brent", benchmark: "ICE BZ=F front-month", as_of: "2026-12-11", fx_as_of: "2026-12-11", usd_price: 84.77,
  inr_price: 7862.08, fx_used: 92.746, unit: "₹/barrel", usd_pct_change: -6, pct_change: -5.75,
  sparkline: [8200, 7862.08], freshness: "EOD" };
const pick = (rows, id, extra = {}) => commodityQuotes({ commodities: rows, ...extra }, TODAY).find((item) => item.id === id);

describe("commodity quotes", () => {
  it("uses the observed USD close, its session and USD change, not INR change or refresh time", () => {
    const { quote } = pick([brent], "brent", { timestamp: TODAY });
    expect(quote).toMatchObject({ price: 84.77, change: -6, asOf: "2026-12-11", stale: false, delayed: false,
      estimate: { unit: "₹/barrel", fxRate: 92.746, fxAsOf: "2026-12-11" } });
    expect(quote.estimate.price).toBeCloseTo(84.77 * 92.746);
  });

  it("uses the vendor's actual COMEX unit instead of the official LME label", () => {
    const copper = { ...brent, id: "copper", benchmark: "COMEX HG=F front-month", usd_price: 5.39, usd_unit: "USD/metric_tonne" };
    expect(pick([copper], "copper")).toMatchObject({ benchmark: "COMEX Copper", unit: "$/lb", quote: { price: 5.39 } });
  });

  it("never promotes the richer engine's converted bullion estimate to an IBJA fix", () => {
    const gold = { id: "gold", ticker: "GC=F", benchmark: "IBJA Gold 999", price_type: "PM_FIX",
      usd_price: 3743.7, inr_price: 71850, pct_change: 0, fx_rate_used: 83.50, source_timestamp: "2026-12-11",
      data_health: { source: "SRC-YAHOO-SECONDARY", freshness: "EOD" } };
    expect(pick([gold], "gold", { methodology_version: "3.0.0" })).toMatchObject({
      benchmark: "COMEX Gold", unit: "$/troy oz",
      quote: { price: 3743.7, estimate: null, change: null },
    });
  });

  it("suppresses zinc's unverified proxy and never fills missing values or dates", () => {
    const zinc = { ...brent, id: "zinc", benchmark: "Yahoo ZNC=F proxy", usd_price: 4193.5 };
    expect(pick([zinc], "zinc").quote).toBeNull();
    for (const override of [{ usd_price: 0 }, { usd_price: null }, { as_of: undefined }, { as_of: "2026-02-30" },
      { as_of: "2026-12-13" }, { status: "UNAVAILABLE" }, { benchmark: "Different source" }]) {
      expect(pick([{ ...brent, ...override }], "brent").quote).toBeNull();
    }
    expect(commodityQuotes(null, TODAY).every((item) => item.quote === null)).toBe(true);
  });

  it("retains the dated quote with a stale label and omits unverifiable estimates", () => {
    const { quote } = pick([{ ...brent, as_of: "2026-12-03", fx_used: null }], "brent");
    expect(quote).toMatchObject({ stale: true, asOf: "2026-12-03", estimate: null });
  });

  it("omits an INR conversion when the FX date is missing or different", () => {
    for (const fx_as_of of [undefined, "2026-12-10", "2026-12-12"]) {
      const { quote } = pick([{ ...brent, fx_as_of }], "brent");
      expect(quote.price).toBe(84.77);
      expect(quote.estimate).toBeNull();
    }
  });

  it("converts troy ounces to ten grams without copying marked-up landed costs", () => {
    const gold = { ...brent, id: "gold", benchmark: "COMEX GC=F", usd_price: 3743.7, inr_price: 999999 };
    expect(pick([gold], "gold").quote.estimate).toMatchObject({ unit: "₹/10g" });
    expect(pick([gold], "gold").quote.estimate.price).toBeCloseTo(3743.7 * 92.746 * 10 / 31.1034768);
  });

  it("does not compute spreads or basket returns with mismatched, stale or delayed sessions", () => {
    const wti = { ...brent, id: "wti", benchmark: "NYMEX CL=F front-month", usd_price: 77.20 };
    const compare = (overrides) => comparableCommodityQuotes(commodityQuotes({ commodities: [brent, { ...wti, ...overrides }] }, TODAY), ["brent", "wti"]);
    expect(compare({})?.map((quote) => quote.price)).toEqual([84.77, 77.2]);
    expect(compare({ as_of: "2026-12-10" })).toBeNull();
    expect(compare({ status: "STALE" })).toBeNull();
    expect(compare({ freshness: "DELAYED" })).toBeNull();
  });
});
