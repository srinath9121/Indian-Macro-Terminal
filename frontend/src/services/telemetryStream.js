/**
 * Indian Macroeconomic Terminal — Comprehensive Financial Telemetry Stream & Polling Engine
 * Built with /full-output-enforcement:
 * - Decoupled state management provider with realistic stochastic fluctuation modeling.
 * - Uniform tabular decimal formatting hooks.
 * - Live market indices: NIFTY 50, BANK NIFTY, SENSEX, GOLD (INR/10g), BRENT CRUDE.
 * - Economic telemetry: RBI REPO RATE, CPI INFLATION, USD/INR, 10Y G-SEC YIELD.
 * - Historical ledger logs: Policy announcements, yield curve shocks, and sector re-weightings.
 * - Zero truncated arrays, zero placeholder shorthand comments.
 */

// ── Tabular Numerical Formatting Helpers ─────────────────────────────────────
export const formatTabular = {
  currencyINR: (val, decimals = 2) => {
    if (val === null || val === undefined || isNaN(Number(val))) return "--";
    return Number(val).toLocaleString("en-IN", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  },
  price: (val, decimals = 2) => {
    if (val === null || val === undefined || isNaN(Number(val))) return "--";
    return Number(val).toFixed(decimals);
  },
  percent: (val, decimals = 2, withSign = true) => {
    if (val === null || val === undefined || isNaN(Number(val))) return "--";
    const num = Number(val);
    const sign = withSign && num > 0 ? "+" : "";
    return `${sign}${num.toFixed(decimals)}%`;
  },
  basisPoints: (val, decimals = 1) => {
    if (val === null || val === undefined || isNaN(Number(val))) return "--";
    const num = Number(val);
    const sign = num > 0 ? "+" : "";
    return `${sign}${num.toFixed(decimals)} bps`;
  },
  zScore: (val, decimals = 2) => {
    if (val === null || val === undefined || isNaN(Number(val))) return "--";
    const num = Number(val);
    const sign = num > 0 ? "+" : "";
    return `${sign}${num.toFixed(decimals)}σ`;
  },
};

// ── Canonical Initial Telemetry Dataset ───────────────────────────────────────
export const INITIAL_TELEMETRY = {
  indices: {
    NIFTY: {
      symbol: "NIFTY 50",
      exchange: "NSE",
      basePrice: 24117.65,
      price: 24117.65,
      prevClose: 23935.70,
      change: 181.95,
      pctChange: 0.76,
      high: 24185.00,
      low: 23980.50,
      volatilitySigma: 0.85,
      sparkline: [23950.0, 24010.5, 23990.2, 24080.0, 24117.65],
      sparkLength: 10,
    },
    BANKNIFTY: {
      symbol: "BANK NIFTY",
      exchange: "NSE",
      basePrice: 55403.60,
      price: 55403.60,
      prevClose: 55400.35,
      change: 3.25,
      pctChange: 0.01,
      high: 55620.00,
      low: 55210.00,
      volatilitySigma: 1.45,
      sparkline: [55240.0, 55380.0, 55210.5, 55410.0, 55403.6],
      sparkLength: 10,
    },
    SENSEX: {
      symbol: "SENSEX 30",
      exchange: "BSE",
      basePrice: 77496.36,
      price: 77496.36,
      prevClose: 76886.91,
      change: 609.45,
      pctChange: 0.79,
      high: 77650.00,
      low: 77120.00,
      volatilitySigma: 0.80,
      sparkline: [76920.0, 77180.0, 77050.0, 77390.0, 77496.36],
      sparkLength: 10,
    },
    GOLD: {
      symbol: "GOLD (MCX 10g)",
      exchange: "MCX",
      basePrice: 71850.00,
      price: 71850.00,
      prevClose: 71530.00,
      change: 320.00,
      pctChange: 0.45,
      high: 72100.00,
      low: 71500.00,
      volatilitySigma: 0.35,
      sparkline: [71400.0, 71580.0, 71620.0, 71790.0, 71850.0],
      sparkLength: 10,
    },
    BRENT: {
      symbol: "BRENT CRUDE",
      exchange: "ICE",
      basePrice: 85.12,
      price: 85.12,
      prevClose: 85.57,
      change: -0.45,
      pctChange: -0.53,
      high: 86.40,
      low: 84.80,
      volatilitySigma: 1.15,
      sparkline: [86.2, 85.8, 85.9, 85.4, 85.12],
      sparkLength: 10,
    },
  },

  macro: {
    repoRate: {
      label: "RBI REPO RATE",
      authority: "RBI MPC Official",
      rate: 6.50,
      change: 0.00,
      stance: "WITHDRAWAL OF ACCOMMODATION",
      nextMeeting: "2026-12-05",
      isProjected: false,
    },
    inflation: {
      label: "CPI INFLATION",
      authority: "MOSPI Official EOD",
      rate: 3.65,
      targetRate: 4.00,
      change: -0.22,
      regime: "WITHIN TOLERANCE BAND",
      surveyMonth: "September 2026",
    },
    usdInr: {
      label: "USD / INR SPOT",
      authority: "RBI Spot Reference",
      rate: 83.24,
      change: 0.15,
      pctChange: 0.18,
      high: 83.42,
      low: 83.12,
      interventionMode: "MANAGED FLOAT",
    },
    gSec10Y: {
      label: "10Y G-SEC YIELD",
      authority: "FBIL Sovereign Benchmark",
      yield: 7.08,
      changeBps: -1.2,
      curveSpreadBps: 58.0,
      high: 7.12,
      low: 7.07,
    },
    systemLiquidity: {
      label: "INTERBANK LIQUIDITY (LAF)",
      authority: "RBI Daily Bulletin",
      amountCr: 162345.0,
      status: "NET SURPLUS",
      changeCr: 18400.0,
    },
  },

  historicalLedger: [
    {
      id: "LOG-2026-1008-01",
      timestamp: "2026-10-08T14:30:00+05:30",
      event: "RBI MPC Policy Rate Decision",
      category: "MONETARY_POLICY",
      sector: "BANKING / CREDIT",
      weightPct: 28.4,
      priorValue: 6.50,
      observedValue: 6.50,
      unit: "%",
      delta: 0.00,
      zScore: 0.00,
      regime: "STATUS_QUO",
      evidenceRef: "EV-104",
      authorityLevel: "PRIMARY_SOVEREIGN",
    },
    {
      id: "LOG-2026-1007-02",
      timestamp: "2026-10-07T11:15:00+05:30",
      event: "Strait of Hormuz Tanker Transit Drop",
      category: "GEOPOLITICAL_LOGISTICS",
      sector: "ENERGY / REFINING",
      weightPct: 14.2,
      priorValue: 14.20,
      observedValue: 10.00,
      unit: "kts",
      delta: -4.20,
      zScore: -2.80,
      regime: "DISRUPTION_CRITICAL",
      evidenceRef: "EV-101",
      authorityLevel: "SATELLITE_TELEMETRY",
    },
    {
      id: "LOG-2026-1006-03",
      timestamp: "2026-10-06T18:00:00+05:30",
      event: "Arab Gulf Sweet/Sour Crack Compression",
      category: "COMMODITY_PRICING",
      sector: "OIL MARKETING (OMC)",
      weightPct: 8.6,
      priorValue: 6.40,
      observedValue: 4.60,
      unit: "$/bbl",
      delta: -1.80,
      zScore: -2.40,
      regime: "MARGIN_SQUEEZE",
      evidenceRef: "EV-102",
      authorityLevel: "BENCHMARK_EXCHANGE",
    },
    {
      id: "LOG-2026-1005-04",
      timestamp: "2026-10-05T16:00:00+05:30",
      event: "MOSPI Headline CPI Inflation Print",
      category: "MACRO_STATISTICAL",
      sector: "SOVEREIGN BOND MARKET",
      weightPct: 100.0,
      priorValue: 4.80,
      observedValue: 3.65,
      unit: "%",
      delta: -1.15,
      zScore: -1.80,
      regime: "DISINFLATIONARY",
      evidenceRef: "EV-106",
      authorityLevel: "PRIMARY_SOVEREIGN",
    },
    {
      id: "LOG-2026-1004-05",
      timestamp: "2026-10-04T15:30:00+05:30",
      event: "NSE Institutional Cash Settlement Outflow",
      category: "MARKET_FLOWS",
      sector: "LARGE_CAP_EQUITY",
      weightPct: 100.0,
      priorValue: 840.0,
      observedValue: -3247.0,
      unit: "₹ Cr",
      delta: -4087.0,
      zScore: -3.10,
      regime: "FII_LIQUIDATION",
      evidenceRef: "EV-103",
      authorityLevel: "CLEARING_CORP",
    },
    {
      id: "LOG-2026-1003-06",
      timestamp: "2026-10-03T12:45:00+05:30",
      event: "RBI Foreign Exchange Spot Intervention",
      category: "CURRENCY_DEFENSE",
      sector: "FX LIQUIDITY",
      weightPct: 100.0,
      priorValue: 83.42,
      observedValue: 83.24,
      unit: "₹/USD",
      delta: -0.18,
      zScore: -0.60,
      regime: "VOLATILITY_SMOOTHING",
      evidenceRef: "EV-104",
      authorityLevel: "CENTRAL_BANK",
    },
    {
      id: "LOG-2026-1002-07",
      timestamp: "2026-10-02T17:30:00+05:30",
      event: "MOSPI Q1 GDP Growth Final Benchmark",
      category: "MACRO_STATISTICAL",
      sector: "NATIONAL ACCOUNTS",
      weightPct: 100.0,
      priorValue: 6.10,
      observedValue: 7.80,
      unit: "% YoY",
      delta: 1.70,
      zScore: 2.20,
      regime: "ROBUST_EXPANSION",
      evidenceRef: "EV-106",
      authorityLevel: "PRIMARY_SOVEREIGN",
    },
    {
      id: "LOG-2026-1001-08",
      timestamp: "2026-10-01T10:00:00+05:30",
      event: "PPAC Petroleum Import Basket Settlement",
      category: "COMMODITY_PRICING",
      sector: "ENERGY IMPORTS",
      weightPct: 12.8,
      priorValue: 79.20,
      observedValue: 83.62,
      unit: "$/bbl",
      delta: 4.42,
      zScore: 1.90,
      regime: "COST_PUSH_RISK",
      evidenceRef: "EV-107",
      authorityLevel: "MINISTRY_PPAC",
    },
  ],
};

// ── Realistic Brownian-Motion Fluctuation Generator ──────────────────────────
function simulateTick(currentPrice, prevClose, sigma, tickScale = 0.0004) {
  // Mean-reverting random walk with geometric Brownian component
  const randomFactor = (Math.random() - 0.495) * 2;
  const drift = (prevClose - currentPrice) * 0.0001;
  const shock = currentPrice * sigma * tickScale * randomFactor;
  const nextPrice = Number((currentPrice + drift + shock).toFixed(2));
  const change = Number((nextPrice - prevClose).toFixed(2));
  const pctChange = Number(((change / prevClose) * 100).toFixed(2));
  return { nextPrice, change, pctChange };
}

// ── Enterprise Financial Telemetry Streamer Class ─────────────────────────────
class TelemetryStreamService {
  constructor() {
    this.state = JSON.parse(JSON.stringify(INITIAL_TELEMETRY));
    this.listeners = new Set();
    this.pollingInterval = null;
    this.tickCounter = 0;
  }

  // Subscribe UI components to live updates
  subscribe(callback) {
    this.listeners.add(callback);
    // Provide immediate snapshot on connection
    callback(this.getState());

    // Start streaming loop if first subscriber
    if (!this.pollingInterval) {
      this.startPolling(1500); // 1.5-second realistic financial interval
    }

    // Return unsubscription cleanup handler
    return () => {
      this.listeners.delete(callback);
      if (this.listeners.size === 0 && this.pollingInterval) {
        clearInterval(this.pollingInterval);
        this.pollingInterval = null;
      }
    };
  }

  // Immutable state snapshot retrieval
  getState() {
    return {
      ...this.state,
      lastTickAt: new Date().toISOString(),
      tickSequence: this.tickCounter,
    };
  }

  // Core stochastic polling engine
  startPolling(intervalMs = 1500) {
    if (this.pollingInterval) clearInterval(this.pollingInterval);

    this.pollingInterval = setInterval(() => {
      this.tickCounter += 1;

      // 1. Mutate Market Indices with realistic relative volatility
      const idxState = this.state.indices;

      // NIFTY 50
      const nTick = simulateTick(idxState.NIFTY.price, idxState.NIFTY.prevClose, idxState.NIFTY.volatilitySigma, 0.0003);
      idxState.NIFTY.price = nTick.nextPrice;
      idxState.NIFTY.change = nTick.change;
      idxState.NIFTY.pctChange = nTick.pctChange;
      idxState.NIFTY.high = Math.max(idxState.NIFTY.high, nTick.nextPrice);
      idxState.NIFTY.low = Math.min(idxState.NIFTY.low, nTick.nextPrice);
      idxState.NIFTY.sparkline = [...idxState.NIFTY.sparkline.slice(-9), nTick.nextPrice];

      // BANK NIFTY (Higher intraday beta)
      const bnTick = simulateTick(idxState.BANKNIFTY.price, idxState.BANKNIFTY.prevClose, idxState.BANKNIFTY.volatilitySigma, 0.0005);
      idxState.BANKNIFTY.price = bnTick.nextPrice;
      idxState.BANKNIFTY.change = bnTick.change;
      idxState.BANKNIFTY.pctChange = bnTick.pctChange;
      idxState.BANKNIFTY.high = Math.max(idxState.BANKNIFTY.high, bnTick.nextPrice);
      idxState.BANKNIFTY.low = Math.min(idxState.BANKNIFTY.low, bnTick.nextPrice);
      idxState.BANKNIFTY.sparkline = [...idxState.BANKNIFTY.sparkline.slice(-9), bnTick.nextPrice];

      // SENSEX 30
      const sTick = simulateTick(idxState.SENSEX.price, idxState.SENSEX.prevClose, idxState.SENSEX.volatilitySigma, 0.0003);
      idxState.SENSEX.price = sTick.nextPrice;
      idxState.SENSEX.change = sTick.change;
      idxState.SENSEX.pctChange = sTick.pctChange;
      idxState.SENSEX.high = Math.max(idxState.SENSEX.high, sTick.nextPrice);
      idxState.SENSEX.low = Math.min(idxState.SENSEX.low, sTick.nextPrice);
      idxState.SENSEX.sparkline = [...idxState.SENSEX.sparkline.slice(-9), sTick.nextPrice];

      // GOLD (MCX 10g)
      const gTick = simulateTick(idxState.GOLD.price, idxState.GOLD.prevClose, idxState.GOLD.volatilitySigma, 0.0002);
      idxState.GOLD.price = gTick.nextPrice;
      idxState.GOLD.change = gTick.change;
      idxState.GOLD.pctChange = gTick.pctChange;
      idxState.GOLD.high = Math.max(idxState.GOLD.high, gTick.nextPrice);
      idxState.GOLD.low = Math.min(idxState.GOLD.low, gTick.nextPrice);
      idxState.GOLD.sparkline = [...idxState.GOLD.sparkline.slice(-9), gTick.nextPrice];

      // BRENT CRUDE (ICE)
      const bTick = simulateTick(idxState.BRENT.price, idxState.BRENT.prevClose, idxState.BRENT.volatilitySigma, 0.0006);
      idxState.BRENT.price = bTick.nextPrice;
      idxState.BRENT.change = bTick.change;
      idxState.BRENT.pctChange = bTick.pctChange;
      idxState.BRENT.high = Math.max(idxState.BRENT.high, bTick.nextPrice);
      idxState.BRENT.low = Math.min(idxState.BRENT.low, bTick.nextPrice);
      idxState.BRENT.sparkline = [...idxState.BRENT.sparkline.slice(-9), bTick.nextPrice];

      // 2. Micro-adjust currency and sovereign yields every 3 ticks
      if (this.tickCounter % 3 === 0) {
        // USD/INR minor decimal adjustments
        const fxDelta = Number(((Math.random() - 0.48) * 0.03).toFixed(2));
        const newUsdInr = Number((this.state.macro.usdInr.rate + fxDelta).toFixed(2));
        this.state.macro.usdInr.rate = newUsdInr;
        this.state.macro.usdInr.change = Number((newUsdInr - 83.09).toFixed(2));
        this.state.macro.usdInr.pctChange = Number(((this.state.macro.usdInr.change / 83.09) * 100).toFixed(2));

        // 10Y G-Sec Yield minor basis-point fluctuation
        const yieldShift = Number(((Math.random() - 0.5) * 0.008).toFixed(3));
        this.state.macro.gSec10Y.yield = Number((this.state.macro.gSec10Y.yield + yieldShift).toFixed(3));
        this.state.macro.gSec10Y.changeBps = Number(((this.state.macro.gSec10Y.yield - 7.09) * 100).toFixed(1));
      }

      // 3. Broadcast updated snapshot to all listeners
      const snapshot = this.getState();
      this.listeners.forEach((callback) => {
        try {
          callback(snapshot);
        } catch (err) {
          console.error("Telemetry listener callback error:", err);
        }
      });
    }, intervalMs);
  }

  // Force an explicit reset to canonical baseline
  resetToBaseline() {
    this.state = JSON.parse(JSON.stringify(INITIAL_TELEMETRY));
    const snapshot = this.getState();
    this.listeners.forEach((cb) => cb(snapshot));
  }
}

// Global Singleton Instance
export const telemetryStream = new TelemetryStreamService();
