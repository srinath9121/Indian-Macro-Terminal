"""
India Strategic Economic & Market Intelligence Terminal — F&O Positioning Engine
Microstructure intelligence for Indian Futures & Options (F&O) and Cash Delivery.

Implements Phase 6 requirements:
  - Open Interest (OI) & OI Change analysis
  - Futures basis (Spot vs Futures premium / discount)
  - Implied Volatility (IV) & Put/Call Ratio (PCR)
  - Positioning classification:
      • Long Buildup   (Price ↑, OI ↑)
      • Short Buildup  (Price ↓, OI ↑)
      • Short Covering (Price ↑, OI ↓)
      • Long Unwinding (Price ↓, OI ↓)
  - Delivery percentage vs total traded volume
  - Critical guardrail: Never equate OI ↑ to simple bullish/bearish;
    separates raw market evidence from institutional interpretation.
"""

import logging
from datetime import datetime, timezone
from typing import Dict, List, Any, Optional

logger = logging.getLogger(__name__)

# Representative baseline positioning universe (NSE Nifty 50 leaders + high-beta F&O heavyweights)
FO_BENCHMARK_UNIVERSE = [
    {
        "symbol": "NIFTY-FUT",
        "name": "Nifty 50 Index Futures",
        "underlying": "INDEX",
        "spot": 24117.65,
        "futures_price": 24135.00,
        "price_change_pct": 0.76,
        "total_oi": 14200000,
        "oi_change_pct": 14.20,
        "delivery_pct": 0.0,
        "pcr": 1.22,
        "iv": 13.8,
        "max_pain": 24000,
        "volume": 820000,
        "hedging_context": "Institutional long additions; basis premium +17.35 pts indicates healthy roll-over."
    },
    {
        "symbol": "BANKNIFTY-FUT",
        "name": "Bank Nifty Futures",
        "underlying": "INDEX",
        "spot": 55403.60,
        "futures_price": 55420.00,
        "price_change_pct": 0.01,
        "total_oi": 2850000,
        "oi_change_pct": 24.50,
        "delivery_pct": 0.0,
        "pcr": 0.74,
        "iv": 16.2,
        "max_pain": 55500,
        "volume": 450000,
        "hedging_context": "Heavy call writing ceiling at 55,500 strike with surging OI; resistance active."
    },
    {
        "symbol": "HDFCBANK",
        "name": "HDFC Bank Limited",
        "underlying": "BANKING",
        "spot": 1004.30,
        "futures_price": 1002.80,
        "price_change_pct": -2.11,
        "total_oi": 61200000,
        "oi_change_pct": 11.00,
        "delivery_pct": 62.8,
        "pcr": 0.72,
        "iv": 18.5,
        "max_pain": 1020,
        "volume": 28000000,
        "hedging_context": "Fresh short additions accompanied by high cash delivery selling (62.8%), indicating structural FII de-allocation."
    },
    {
        "symbol": "TATAMOTORS",
        "name": "Tata Motors Limited",
        "underlying": "AUTO",
        "spot": 982.10,
        "futures_price": 985.40,
        "price_change_pct": 2.15,
        "total_oi": 32000000,
        "oi_change_pct": 22.00,
        "delivery_pct": 68.2,
        "pcr": 1.34,
        "iv": 22.1,
        "max_pain": 960,
        "volume": 18000000,
        "hedging_context": "Aggressive domestic institutional delivery accumulation (68.2%) supported by long futures buildup."
    },
    {
        "symbol": "ADANIPORTS",
        "name": "Adani Ports & SEZ",
        "underlying": "INFRA",
        "spot": 1421.20,
        "futures_price": 1426.50,
        "price_change_pct": 4.82,
        "total_oi": 14200000,
        "oi_change_pct": 18.00,
        "delivery_pct": 54.2,
        "pcr": 1.18,
        "iv": 29.4,
        "max_pain": 1400,
        "volume": 12000000,
        "hedging_context": "Unusual call accumulation and bulk block absorption at delivery support; basis premium +5.30 pts."
    },
    {
        "symbol": "BPCL",
        "name": "Bharat Petroleum",
        "underlying": "ENERGY",
        "spot": 612.30,
        "futures_price": 609.80,
        "price_change_pct": -2.40,
        "total_oi": 21000000,
        "oi_change_pct": 19.00,
        "delivery_pct": 28.5,
        "pcr": 0.58,
        "iv": 24.8,
        "max_pain": 630,
        "volume": 24000000,
        "hedging_context": "Crack spread compression triggers short buildup; futures trading at discount (-2.50 pts)."
    },
    {
        "symbol": "RELIANCE",
        "name": "Reliance Industries",
        "underlying": "ENERGY_CONGL",
        "spot": 1532.10,
        "futures_price": 1534.80,
        "price_change_pct": -0.82,
        "total_oi": 28500000,
        "oi_change_pct": -4.20,
        "delivery_pct": 48.0,
        "pcr": 0.85,
        "iv": 17.2,
        "max_pain": 1540,
        "volume": 8240000,
        "hedging_context": "Mild long unwinding on muted crude pass-through; positioning remains within historical mean."
    },
    {
        "symbol": "TCS",
        "name": "Tata Consultancy Services",
        "underlying": "IT",
        "spot": 3842.00,
        "futures_price": 3848.50,
        "price_change_pct": 1.10,
        "total_oi": 12000000,
        "oi_change_pct": -6.50,
        "delivery_pct": 52.4,
        "pcr": 1.08,
        "iv": 16.0,
        "max_pain": 3800,
        "volume": 4200000,
        "hedging_context": "Short covering rally driven by USD/INR weakness; bears covering previous month derivative shorts."
    }
]


class FOPositioningEngine:
    """
    Engine for quantitative analysis of NSE Derivatives & Cash Delivery.
    Strictly separates raw observable positioning from behavioral interpretations.
    """

    def __init__(self):
        self.universe = FO_BENCHMARK_UNIVERSE

    def classify_positioning(self, price_change: float, oi_change: float) -> Dict[str, str]:
        """
        Calculates four-quadrant derivative positioning:
          - Price ↑ and OI ↑ => Long Buildup
          - Price ↓ and OI ↑ => Short Buildup
          - Price ↑ and OI ↓ => Short Covering
          - Price ↓ and OI ↓ => Long Unwinding
        """
        if price_change >= 0.05 and oi_change >= 1.5:
            code = "LONG_BUILDUP"
            label = "Long Buildup"
            tone = "green"
            raw_evidence = f"Price expanded (+{price_change:.2f}%) with net open interest accumulation (+{oi_change:.2f}%)."
            nuance = "Indicates fresh speculative or directional buying interest entering contracts."
        elif price_change <= -0.05 and oi_change >= 1.5:
            code = "SHORT_BUILDUP"
            label = "Short Buildup"
            tone = "red"
            raw_evidence = f"Price declined ({price_change:.2f}%) alongside rising open interest (+{oi_change:.2f}%)."
            nuance = "Indicates aggressive short positioning or downside portfolio hedging."
        elif price_change >= 0.05 and oi_change <= -1.5:
            code = "SHORT_COVERING"
            label = "Short Covering"
            tone = "amber"
            raw_evidence = f"Price advanced (+{price_change:.2f}%) while open interest contracted ({oi_change:.2f}%)."
            nuance = "Short positions being bought back/closed out; often signals temporary relief rally rather than fresh longs."
        elif price_change <= -0.05 and oi_change <= -1.5:
            code = "LONG_UNWINDING"
            label = "Long Unwinding"
            tone = "red"
            raw_evidence = f"Price fell ({price_change:.2f}%) with open interest contraction ({oi_change:.2f}%)."
            nuance = "Long holders closing or liquidating existing exposures to cut risk."
        else:
            code = "NEUTRAL_CONSOLIDATION"
            label = "Neutral Consolidation"
            tone = "neutral"
            raw_evidence = f"Price ({price_change:+.2f}%) and OI ({oi_change:+.2f}%) within standard consolidation bands."
            nuance = "No significant directional buildup or liquidation detected."

        return {
            "code": code,
            "label": label,
            "tone": tone,
            "raw_evidence": raw_evidence,
            "hedging_disclaimer": (
                "NOTE: Rising Open Interest does not strictly prove bullish/bearish conviction; "
                "institutional participants frequently use futures/options for cash portfolio hedging or arbitrage."
            ),
            "institutional_nuance": nuance
        }

    def evaluate_item(self, item: Dict[str, Any]) -> Dict[str, Any]:
        spot = float(item.get("spot", 100.0))
        fut = float(item.get("futures_price", spot))
        basis = round(fut - spot, 2)
        basis_pct = round((basis / spot) * 100, 2) if spot > 0 else 0.0

        p_chg = float(item.get("price_change_pct", 0.0))
        oi_chg = float(item.get("oi_change_pct", 0.0))
        pos_class = self.classify_positioning(p_chg, oi_chg)

        delivery_pct = float(item.get("delivery_pct", 0.0))
        # Cash delivery significance evaluation
        if delivery_pct >= 60.0:
            delivery_grade = "HIGH INSTITUTIONAL CONVICTION"
            delivery_note = "Over 60% of traded volume taken for actual delivery, indicating long-term custodial transfer."
        elif delivery_pct >= 40.0:
            delivery_grade = "NORMAL DELIVERY RATIO"
            delivery_note = "Balanced mix of day-trading liquidity and cash delivery settlement."
        elif delivery_pct > 0.0:
            delivery_grade = "SPECULATIVE / INTRADAY HEAVY"
            delivery_note = "Low delivery proportion (<40%); high intraday churn or scalping activity."
        else:
            delivery_grade = "INDEX DERIVATIVE (CASH SETTLED)"
            delivery_note = "Index contracts settle purely in cash difference without equity transfer."

        return {
            "symbol": item["symbol"],
            "name": item["name"],
            "underlying": item.get("underlying", "EQUITY"),
            "spot": spot,
            "futures_price": fut,
            "basis": basis,
            "basis_pct": basis_pct,
            "basis_status": "PREMIUM" if basis > 0 else "DISCOUNT" if basis < 0 else "PARITY",
            "price_change_pct": p_chg,
            "total_oi": item.get("total_oi", 0),
            "oi_change_pct": oi_chg,
            "pcr": float(item.get("pcr", 1.0)),
            "iv": float(item.get("iv", 15.0)),
            "max_pain": float(item.get("max_pain", spot)),
            "volume": item.get("volume", 0),
            "positioning": pos_class,
            "delivery_pct": delivery_pct,
            "delivery_grade": delivery_grade,
            "delivery_note": delivery_note,
            "hedging_context": item.get("hedging_context", ""),
            "timestamp": datetime.now(timezone.utc).isoformat()
        }

    def get_positioning_overview(self) -> Dict[str, Any]:
        evaluated = [self.evaluate_item(item) for item in self.universe]
        
        long_buildup_count = sum(1 for e in evaluated if e["positioning"]["code"] == "LONG_BUILDUP")
        short_buildup_count = sum(1 for e in evaluated if e["positioning"]["code"] == "SHORT_BUILDUP")
        short_covering_count = sum(1 for e in evaluated if e["positioning"]["code"] == "SHORT_COVERING")
        long_unwinding_count = sum(1 for e in evaluated if e["positioning"]["code"] == "LONG_UNWINDING")

        avg_pcr = round(sum(e["pcr"] for e in evaluated) / max(1, len(evaluated)), 2)

        return {
            "contracts": evaluated,
            "summary": {
                "total_monitored": len(evaluated),
                "long_buildup": long_buildup_count,
                "short_buildup": short_buildup_count,
                "short_covering": short_covering_count,
                "long_unwinding": long_unwinding_count,
                "avg_pcr": avg_pcr,
                "pcr_regime": "BEARISH OVERHANG" if avg_pcr < 0.8 else "BULLISH EXUBERANCE" if avg_pcr > 1.3 else "BALANCED NEUTRAL"
            },
            "timestamp": datetime.now(timezone.utc).isoformat()
        }


# Global singleton
fo_engine = FOPositioningEngine()
