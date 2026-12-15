import { create } from "zustand";
import { getMarketOverview } from "../services/marketData";
import { getMacroIndicators } from "../services/macroData";
import { getAdaniStocks }     from "../services/adaniData";
import { fetchApi }           from "../services/api";

export const useTerminalStore = create((set, get) => ({
  // ── Data ──────────────────────────────────────────────────────────────────
  marketData:   null,
  macroData:    null,
  adaniStocks:  [],
  globalSignal: null,
  alertsData:   null,

  // ── Meta ──────────────────────────────────────────────────────────────────
  httpRefreshInProgress: false,
  isLoading:       true,
  lastUpdated:     null,
  wsConnected:     false,   // set true by useWebSocketFeed when socket is OPEN
  isBackendWaking: false,   // set true when Render backend is waking up from cold start

  // ── HTTP fetch (fallback / initial load) ──────────────────────────────────
  fetchData: async () => {
    if (!get().marketData) set({ isLoading: true });

    const [market, macro, adani, signal, alerts] = await Promise.all([
      getMarketOverview(),
      getMacroIndicators(),
      getAdaniStocks(),
      fetchApi("/signals"),
      fetchApi("/alerts"),
    ]);

    set(state => {
      const existingTime = Date.parse(state.marketData?.timestamp ?? "");
      const fetchedTime = Date.parse(market?.timestamp ?? "");
      const keepMarket = Number.isFinite(existingTime) && !(fetchedTime >= existingTime);
      return {
        marketData: keepMarket ? {
          ...state.marketData,
          fii_flows: market?.fii_flows ?? state.marketData.fii_flows,
          dii_flows: market?.dii_flows ?? state.marketData.dii_flows,
        } : market,
        macroData: macro,
        adaniStocks: adani ?? [],
        globalSignal: signal ? {
          ...signal, irsZone: signal.zone, irsMode: signal.mode,
        } : state.wsConnected ? state.globalSignal : null,
        alertsData: alerts,
        isLoading: false,
        lastUpdated: keepMarket ? state.lastUpdated : market?.timestamp ?? null,
      };
    });
  },

  startPolling: (intervalMs = 15_000) => {
    const refresh = async () => {
      if (get().httpRefreshInProgress) return;
      set({ httpRefreshInProgress: true });
      try {
        await get().fetchData();
      } finally {
        set({ httpRefreshInProgress: false });
      }
    };
    refresh();
    const id = setInterval(refresh, intervalMs);
    return id;
  },
}));
