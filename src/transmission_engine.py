"""
India Strategic Economic & Market Intelligence Terminal — Transmission Engine
Reusable Graph Data Model for Global Event → India Market Transmission.

Core Chain Structure:
  GLOBAL EVENT
      ↓
  TRANSMISSION CHANNEL
      ↓
  INDIA EXPOSURE
      ↓
  SECTOR
      ↓
  COMPANY / ASSET
      ↓
  MARKET REACTION
      ↓
  RISK
"""

import logging
from datetime import datetime, timezone
from typing import Dict, List, Any, Optional

logger = logging.getLogger(__name__)

# ── TRANSMISSION CHAINS REPOSITORY ───────────────────────────────────────────

TRANSMISSION_CHAINS: List[Dict[str, Any]] = [
    {
        "id": "chain_mideast_crude",
        "name": "Middle East Escalation → Crude Shock → India Macro & Sectors",
        "category": "GEOPOLITICAL_ENERGY",
        "event": {
            "title": "Middle East Escalation / Hormuz Transit Threat",
            "source": "GDELT / Maritime AIS Telemetry",
            "trigger_condition": "Brent crude > $82/bbl OR Brent 1D > +3.0%",
            "severity": "CRITICAL"
        },
        "channels": [
            {
                "name": "Strait of Hormuz Tanker Chokepoint",
                "mechanism": "20% of global petroleum transit threatened; war risk insurance premiums jump 40-70%.",
                "indicator": "BZ=F (Brent Crude)",
                "weight": 0.35
            },
            {
                "name": "Freight & Logistics Surcharge",
                "mechanism": "VLCC tanker day rates surge; extended transit times via Cape of Good Hope if chokepoint constrained.",
                "indicator": "Baltic Dirty Tanker Index",
                "weight": 0.25
            }
        ],
        "india_exposure": {
            "headline": "87.4% Crude Oil Import Dependency ($138 Bn+ Annual Bill)",
            "metrics": [
                {"label": "Net Import Bill Drag", "value": "+$10/bbl adds ~$14-16 Bn to annual trade deficit"},
                {"label": "Inflation Pass-Through", "value": "+10% Brent adds ~35-45 bps to CPI within 45 days"},
                {"label": "Fiscal Impact", "value": "Excise duty cuts or LPG/fertilizer subsidy increase"},
                {"label": "Currency Headwind", "value": "Heavy oil importer USD demand depreciates INR against DXY"}
            ]
        },
        "sectors": [
            {
                "sector": "Oil Marketing Companies (OMCs)",
                "impact": "HIGH NEGATIVE",
                "beta": -0.85,
                "mechanism": "Auto fuel retail prices semi-regulated; crude escalation compresses gross refining margins (GRMs) & marketing margins.",
                "assets": [
                    {"ticker": "BPCL.NS", "name": "Bharat Petroleum", "sensitivity": "High (-0.88)", "channel": "Marketing Margin Squeeze"},
                    {"ticker": "IOC.NS", "name": "Indian Oil Corp", "sensitivity": "High (-0.82)", "channel": "Refinery Feedstock Cost"},
                    {"ticker": "HPCL.NS", "name": "Hindustan Petroleum", "sensitivity": "Extreme (-0.94)", "channel": "Pure Refining & Marketing Exposure"}
                ]
            },
            {
                "sector": "Aviation & Airlines",
                "impact": "HIGH NEGATIVE",
                "beta": -0.78,
                "mechanism": "Aviation Turbine Fuel (ATF) represents 38-42% of airline operating costs; dollar leases exacerbate pain.",
                "assets": [
                    {"ticker": "INDIGO.NS", "name": "InterGlobe Aviation", "sensitivity": "High (-0.78)", "channel": "ATF Fuel Surcharge & USD Lease Rent"}
                ]
            },
            {
                "sector": "Paints & Adhesives",
                "impact": "HIGH NEGATIVE",
                "beta": -0.65,
                "mechanism": "Crude derivatives (phthalic anhydride, solvents, titanium dioxide) form 50%+ of raw materials.",
                "assets": [
                    {"ticker": "ASIANPAINT.NS", "name": "Asian Paints", "sensitivity": "Moderate (-0.62)", "channel": "Crude Derivative Input Margin"},
                    {"ticker": "BERGEPAINT.NS", "name": "Berger Paints", "sensitivity": "Moderate (-0.68)", "channel": "Input Cost Inflation"}
                ]
            },
            {
                "sector": "Domestic Upstream Exploration",
                "impact": "POSITIVE BENEFICIARY",
                "beta": +0.72,
                "mechanism": "Higher net crude realization per barrel expands upstream EBITDA, subject to windfall tax (SAED).",
                "assets": [
                    {"ticker": "ONGC.NS", "name": "ONGC", "sensitivity": "Positive (+0.75)", "channel": "Realized Oil & Gas Prices"},
                    {"ticker": "OIL.NS", "name": "Oil India Ltd", "sensitivity": "Positive (+0.69)", "channel": "Upstream Realizations"}
                ]
            }
        ],
        "expected_reaction": {
            "nifty": "Negative (-0.5% to -1.5%)",
            "usd_inr": "Depreciation (+0.2% to +0.8%)",
            "vix": "Spike (+10% to +25%)",
            "bonds": "10Y Yield Up (+5 to +15 bps)"
        },
        "risk_level": "CRITICAL"
    },
    {
        "id": "chain_red_sea_shipping",
        "name": "Red Sea Shipping Disruption → Freight Cost → Export Margin Drag",
        "category": "MARITIME_SUPPLY_CHAIN",
        "event": {
            "title": "Bab-el-Mandeb & Red Sea Transit Interruption",
            "source": "UKMTO / Global Logistics Indices",
            "trigger_condition": "Container freight rates > +50% OR Route diversions confirmed",
            "severity": "HIGH"
        },
        "channels": [
            {
                "name": "Cape of Good Hope Route Diversion",
                "mechanism": "Vessels detour around Africa, adding 12-16 days sailing time each way.",
                "indicator": "Shanghai-Rotterdam Container Index",
                "weight": 0.40
            },
            {
                "name": "Container Shortage & War Surcharge",
                "mechanism": "Equipment turnaround cycles double; carriers impose emergency bunker and war risk surcharges.",
                "indicator": "Drewry WCI",
                "weight": 0.30
            }
        ],
        "india_exposure": {
            "headline": "Europe-Bound Export Corridor Dislocation ($75 Bn Annual Merchandise)",
            "metrics": [
                {"label": "Transit Delay", "value": "+14 days added to dispatch and bill of lading cycles"},
                {"label": "Freight Surcharge", "value": "Container rates to Europe/US East Coast increase 100-150%"},
                {"label": "Working Capital", "value": "Inventory lockup requires 20-30 days extra working capital financing"},
                {"label": "Margin Compression", "value": "Exporters with CIF contracts bear freight escalation"}
            ]
        },
        "sectors": [
            {
                "sector": "Auto Components & Engineering Exports",
                "impact": "HIGH NEGATIVE",
                "beta": -0.58,
                "mechanism": "Tier-1 OEMs face delivery penalty risks and steep expedited air-freight costs.",
                "assets": [
                    {"ticker": "BHARATFORG.NS", "name": "Bharat Forge", "sensitivity": "High (-0.64)", "channel": "European CV Forging Delivery"},
                    {"ticker": "MOTHERSON.NS", "name": "Samvardhana Motherson", "sensitivity": "Moderate (-0.52)", "channel": "European Assembly Plants"}
                ]
            },
            {
                "sector": "Textiles & Ready-Made Garments",
                "impact": "MODERATE NEGATIVE",
                "beta": -0.45,
                "mechanism": "Thin gross margins cannot absorb 2x container shipping charges.",
                "assets": [
                    {"ticker": "GOKEX.NS", "name": "Gokaldas Exports", "sensitivity": "High (-0.55)", "channel": "Retail Seasonal Delivery Schedule"}
                ]
            },
            {
                "sector": "Port Operators & Maritime Logistics",
                "impact": "MIXED TO POSITIVE",
                "beta": +0.35,
                "mechanism": "Congestion increases storage dwell revenue and tariff flexibility at transshipment ports.",
                "assets": [
                    {"ticker": "ADANIPORTS.NS", "name": "Adani Ports & SEZ", "sensitivity": "Mixed (+0.30)", "channel": "Coastal Hub Dwell Time & Tariffs"}
                ]
            }
        ],
        "expected_reaction": {
            "nifty": "Defensive Sector Rotation",
            "usd_inr": "Neutral to Mild Pressure",
            "vix": "Moderate Rise (+5% to +10%)",
            "bonds": "Neutral"
        },
        "risk_level": "ELEVATED"
    },
    {
        "id": "chain_fed_dollar",
        "name": "US Yield Resurgence & Strong Dollar → FII Liquidity Drain",
        "category": "MACRO_FINANCIAL",
        "event": {
            "title": "US Higher-for-Longer Re-pricing & DXY Breakout",
            "source": "US Federal Reserve / Treasury Spreads",
            "trigger_condition": "US 10Y Yield > 4.40% OR DXY > 105.0",
            "severity": "HIGH"
        },
        "channels": [
            {
                "name": "Sovereign Yield Spread Compression",
                "mechanism": "Spread between Indian 10Y G-Sec (~7.05%) and US 10Y (~4.45%) compresses below historical 300 bps safety buffer.",
                "indicator": "US 10Y Yield vs IN 10Y G-Sec",
                "weight": 0.40
            },
            {
                "name": "FII Equity & Debt Portfolio Rebalancing",
                "mechanism": "Global risk-off prompts international fund redemptions and reallocation to risk-free US treasuries.",
                "indicator": "FII Net Flows (NSDL/NSE)",
                "weight": 0.40
            }
        ],
        "india_exposure": {
            "headline": "Capital Flight Pressure & Currency Defense Strain",
            "metrics": [
                {"label": "Portfolio Outflows", "value": "Sustained FII net daily outflows exceeding ₹2,500 Cr"},
                {"label": "RBI FX Intervention", "value": "RBI sells dollars via spot/NDF to anchor USD/INR volatility"},
                {"label": "Domestic Liquidity", "value": "FX interventions absorb domestic rupee banking system liquidity"},
                {"label": "Valuation Compression", "value": "High PE Indian equities de-rate as global discount rates rise"}
            ]
        },
        "sectors": [
            {
                "sector": "Large-Cap Banking & Financials",
                "impact": "HIGH NEGATIVE",
                "beta": -0.80,
                "mechanism": "FIIs own 25-35% of top private banks; liquidity exit triggers concentrated basket selling.",
                "assets": [
                    {"ticker": "HDFCBANK.NS", "name": "HDFC Bank", "sensitivity": "High (-0.85)", "channel": "Foreign Institutional Outflow Weight"},
                    {"ticker": "ICICIBANK.NS", "name": "ICICI Bank", "sensitivity": "High (-0.80)", "channel": "FII Portfolio Liquidations"},
                    {"ticker": "KOTAKBANK.NS", "name": "Kotak Mahindra Bank", "sensitivity": "Moderate (-0.70)", "channel": "FII De-allocation"}
                ]
            },
            {
                "sector": "Information Technology (IT)",
                "impact": "NET BENEFICIARY / DEFENSIVE",
                "beta": +0.55,
                "mechanism": "Revenues are 85%+ in USD/EUR; rupee depreciation expands operating margins (1% INR drop adds ~25-30 bps EBIT).",
                "assets": [
                    {"ticker": "TCS.NS", "name": "Tata Consultancy Services", "sensitivity": "Positive (+0.55)", "channel": "USD Revenue Realization"},
                    {"ticker": "INFY.NS", "name": "Infosys Ltd", "sensitivity": "Positive (+0.60)", "channel": "Forex Translation Gain"}
                ]
            }
        ],
        "expected_reaction": {
            "nifty": "Negative (-1.0% to -2.0%)",
            "usd_inr": "Depreciation towards 83.5-84.5",
            "vix": "Moderate Spike (+8% to +18%)",
            "bonds": "10Y G-Sec Yield Softening or Flattish"
        },
        "risk_level": "ELEVATED"
    },
    {
        "id": "chain_china_dumping",
        "name": "China Deflation & Capacity Dumping → Primary Metal Margins",
        "category": "COMMODITY_TRADE",
        "event": {
            "title": "China Industrial Overcapacity & Export Dumping",
            "source": "Customs Data / Global Steel Telemetry",
            "trigger_condition": "China steel exports > 9 MT/month OR FOB export discount > 15%",
            "severity": "MODERATE"
        },
        "channels": [
            {
                "name": "Global Export Price Under-cutting",
                "mechanism": "Depressed domestic Chinese real estate forces steel and chemical mills to dump excess volume into Asia.",
                "indicator": "HRC Steel FOB Tianjin",
                "weight": 0.50
            }
        ],
        "india_exposure": {
            "headline": "Domestic Pricing Power Erosion for Basic Materials",
            "metrics": [
                {"label": "Import Penetration", "value": "Surge in finished flat steel and polymer arrivals at Indian ports"},
                {"label": "Realization Gap", "value": "Indian domestic mills forced to cut prices to parity with landed imports"},
                {"label": "Tariff Defense", "value": "Calls for safeguard duties or anti-dumping investigations (DGTR)"}
            ]
        },
        "sectors": [
            {
                "sector": "Primary Steel & Metals",
                "impact": "HIGH NEGATIVE",
                "beta": -0.70,
                "mechanism": "Landed price of imported Chinese Hot Rolled Coil puts hard cap on Indian domestic prices.",
                "assets": [
                    {"ticker": "TATASTEEL.NS", "name": "Tata Steel", "sensitivity": "High (-0.72)", "channel": "Domestic HRC Realization"},
                    {"ticker": "JSWSTEEL.NS", "name": "JSW Steel", "sensitivity": "High (-0.68)", "channel": "Pricing Power Cap"},
                    {"ticker": "HINDALCO.NS", "name": "Hindalco Industries", "sensitivity": "Moderate (-0.45)", "channel": "Aluminium Benchmark Drag"}
                ]
            },
            {
                "sector": "Infrastructure & Capital Goods",
                "impact": "POSITIVE MARGIN EXPANSION",
                "beta": +0.40,
                "mechanism": "Lower raw steel and aluminium prices reduce procurement costs on EPC contracts.",
                "assets": [
                    {"ticker": "LT.NS", "name": "Larsen & Toubro", "sensitivity": "Positive (+0.35)", "channel": "Raw Material Bill Relief"}
                ]
            }
        ],
        "expected_reaction": {
            "nifty": "Sector Divergence (Metals down, Infra steady)",
            "usd_inr": "Neutral",
            "vix": "Low impact",
            "bonds": "Neutral"
        },
        "risk_level": "MODERATE"
    },
    {
        "id": "chain_lng_gas_choke",
        "name": "LNG Dislocation & Spot Gas Spike → City Gas & Fertilizer Subsidies",
        "category": "ENERGY_NATGAS",
        "event": {
            "title": "Global LNG Spot Price Escalation",
            "source": "Platts JKM / European TTF Futures",
            "trigger_condition": "JKM LNG Spot > $14/MMBtu OR Domestic APM allocation cut",
            "severity": "ELEVATED"
        },
        "channels": [
            {
                "name": "Global Spot LNG Price Transmission",
                "mechanism": "Europe / Asia bidding war drives up spot cargo prices for Indian regas terminals.",
                "indicator": "NG=F / JKM Spot",
                "weight": 0.50
            }
        ],
        "india_exposure": {
            "headline": "48% Natural Gas Import Dependency (Spot Blending Cost Shock)",
            "metrics": [
                {"label": "APM Shortfall", "value": "Domestic administered gas allocations cut to priority sectors"},
                {"label": "Import Blending", "value": "City gas distributors forced to blend expensive spot LNG at +60% cost premium"},
                {"label": "Fiscal Subsidy", "value": "Urea plants gas feed cost surge widens government fertilizer subsidy budget"}
            ]
        },
        "sectors": [
            {
                "sector": "City Gas Distribution (CGD)",
                "impact": "HIGH NEGATIVE",
                "beta": -0.75,
                "mechanism": "Cannot fully pass on spot gas price hikes to retail CNG users without triggering fuel substitution.",
                "assets": [
                    {"ticker": "ATGL.NS", "name": "Adani Total Gas", "sensitivity": "High (-0.75)", "channel": "CNG Input Blending Cost"},
                    {"ticker": "IGL.NS", "name": "Indraprastha Gas", "sensitivity": "High (-0.78)", "channel": "APM Gas Deficit Margin Squeeze"},
                    {"ticker": "MGL.NS", "name": "Mahanagar Gas", "sensitivity": "Moderate (-0.70)", "channel": "Mumbai Gas Sourcing Cost"}
                ]
            },
            {
                "sector": "Fertilizer Manufacturers",
                "impact": "MODERATE NEGATIVE",
                "beta": -0.45,
                "mechanism": "Feedstock gas cost rises; delays in government subsidy disbursement strain working capital.",
                "assets": [
                    {"ticker": "CHAMBLFERT.NS", "name": "Chambal Fertilisers", "sensitivity": "Moderate (-0.50)", "channel": "Feedstock Gas Bill"}
                ]
            }
        ],
        "expected_reaction": {
            "nifty": "Mild Drag",
            "usd_inr": "Mild Headwind",
            "vix": "Low impact",
            "bonds": "Fiscal deficit watch"
        },
        "risk_level": "ELEVATED"
    }
]

# ── ENGINE CLASS ─────────────────────────────────────────────────────────────

class TransmissionEngine:
    """
    Evaluates global events against market state to trace transmission
    into Indian macro indicators, exposed sectors, and individual assets.
    """

    def __init__(self):
        self.chains = TRANSMISSION_CHAINS

    def get_all_chains(self) -> List[Dict[str, Any]]:
        return self.chains

    def get_chain(self, chain_id: str) -> Optional[Dict[str, Any]]:
        for c in self.chains:
            if c["id"] == chain_id:
                return c
        return None

    def evaluate_live_transmission(self, market_state: Dict[str, Any], global_risk_score: float = 50.0) -> Dict[str, Any]:
        """
        Dynamically analyzes the active state across all transmission chains.
        Calculates active activation score, bottleneck severity, and affected stocks.
        """
        brent_data = market_state.get("BRENT", {})
        brent_price = brent_data.get("price", 80.0) if isinstance(brent_data, dict) else 80.0
        brent_pct = brent_data.get("pChange", 0.0) if isinstance(brent_data, dict) else 0.0

        vix_data = market_state.get("INDIAVIX", {})
        vix_price = vix_data.get("price", 14.5) if isinstance(vix_data, dict) else 14.5

        fx_data = market_state.get("USD/INR", {})
        fx_pct = fx_data.get("pChange", 0.0) if isinstance(fx_data, dict) else 0.0
        fx_price = fx_data.get("price", 83.5) if isinstance(fx_data, dict) else 83.5

        active_chains = []
        overall_transmission_risk = 0.0
        critical_sectors = []
        exposed_assets_summary = []

        for chain in self.chains:
            activation_score = 30.0  # baseline monitoring
            triggers = []

            if chain["id"] == "chain_mideast_crude":
                if brent_price > 82.0 or brent_pct > 2.0:
                    activation_score += 40.0
                    triggers.append(f"Brent Crude escalated to ${brent_price:.2f} ({brent_pct:+.2f}%)")
                if fx_pct > 0.2:
                    activation_score += 15.0
                    triggers.append(f"USD/INR under pressure at ₹{fx_price:.2f}")
                if global_risk_score > 60:
                    activation_score += 15.0
                    triggers.append(f"Geopolitical tension index elevated ({global_risk_score:.0f}/100)")

            elif chain["id"] == "chain_red_sea_shipping":
                if global_risk_score > 65:
                    activation_score += 35.0
                    triggers.append("Maritime chokepoint telemetry flagged active transit risk")
                if brent_pct > 2.5:
                    activation_score += 25.0
                    triggers.append("Fuel surcharge multiplier activated")

            elif chain["id"] == "chain_fed_dollar":
                if vix_price > 17.0:
                    activation_score += 30.0
                    triggers.append(f"India VIX elevated at {vix_price:.1f}")
                if fx_price > 83.6:
                    activation_score += 25.0
                    triggers.append("USD strength testing RBI historical intervention bands")

            elif chain["id"] == "chain_lng_gas_choke":
                ng_data = market_state.get("NATGAS", {})
                ng_pct = ng_data.get("pChange", 0.0) if isinstance(ng_data, dict) else 0.0
                if ng_pct > 3.0:
                    activation_score += 45.0
                    triggers.append(f"Natural gas spot prices surged {ng_pct:+.2f}%")

            activation_score = min(100.0, max(10.0, activation_score))
            status = "CRITICAL" if activation_score >= 75 else "ELEVATED" if activation_score >= 50 else "MODERATE" if activation_score >= 30 else "MONITORING"

            evaluated_chain = {
                "id": chain["id"],
                "name": chain["name"],
                "category": chain["category"],
                "activation_score": round(activation_score, 1),
                "status": status,
                "triggers": triggers if triggers else ["Normal statistical baseline"],
                "event": chain["event"],
                "channels": chain["channels"],
                "india_exposure": chain["india_exposure"],
                "sectors_count": len(chain["sectors"]),
                "expected_reaction": chain["expected_reaction"]
            }

            if activation_score >= 50:
                for sec in chain["sectors"]:
                    if sec["impact"].startswith("HIGH"):
                        critical_sectors.append(sec["sector"])
                        for a in sec["assets"]:
                            exposed_assets_summary.append({
                                "ticker": a["ticker"],
                                "name": a["name"],
                                "sector": sec["sector"],
                                "sensitivity": a["sensitivity"],
                                "chain": chain["name"],
                                "status": status
                            })

            active_chains.append(evaluated_chain)
            overall_transmission_risk = max(overall_transmission_risk, activation_score)

        return {
            "overall_transmission_risk": round(overall_transmission_risk, 1),
            "status": "CRITICAL" if overall_transmission_risk >= 75 else "ELEVATED" if overall_transmission_risk >= 50 else "MODERATE",
            "active_chains_count": len([c for c in active_chains if c["activation_score"] >= 50]),
            "total_chains": len(active_chains),
            "critical_sectors": list(dict.fromkeys(critical_sectors)),
            "exposed_assets": exposed_assets_summary[:10],
            "chains": active_chains,
            "timestamp": datetime.now(timezone.utc).isoformat()
        }

    # ── PHASE 2: HISTORICAL RELATIONSHIP INTELLIGENCE ────────────────────────

    def get_market_observed_relationship(
        self,
        asset_a: str,
        asset_b: str
    ) -> Dict[str, Any]:
        """
        Retrieves measured historical correlation and beta between two assets.
        Preserves strict statistical interpretation:
          Status: 'MARKET-OBSERVED RELATIONSHIP'
          Never claims causality without econometric/event validation.
        """
        clean_a = asset_a.upper().replace(".NS", "").replace("-FUT", "").strip()
        clean_b = asset_b.upper().replace(".NS", "").replace("-FUT", "").strip()

        try:
            from src.baseline_store import baseline_store
            # Query stored pairwise relationships
            corr_rows = baseline_store.get_pairwise_relationships(clean_a, clean_b, metric="CORRELATION")
            beta_rows = baseline_store.get_pairwise_relationships(clean_a, clean_b, metric="BETA")

            # Extract by window
            corrs = {r["window"]: r["value"] for r in corr_rows}
            betas = {r["window"]: r["value"] for r in beta_rows}

            # If not in store, attempt dynamic computation via historical_engine
            if not corrs and not betas:
                from src.historical_engine import historical_engine
                pair_df = historical_engine.compute_pairwise_metrics(clean_a, clean_b)
                if not pair_df.empty:
                    last_r = pair_df.iloc[-1]
                    for w in [20, 60, 252]:
                        c_val = last_r.get(f"corr_{w}")
                        b_val = last_r.get(f"beta_{w}")
                        if c_val is not None and not (isinstance(c_val, float) and math.isnan(c_val)):
                            corrs[w] = float(c_val)
                        if b_val is not None and not (isinstance(b_val, float) and math.isnan(b_val)):
                            betas[w] = float(b_val)

            c20 = corrs.get(20)
            c60 = corrs.get(60)
            c252 = corrs.get(252)
            b20 = betas.get(20)
            b60 = betas.get(60)
            b252 = betas.get(252)

            has_data = any(v is not None for v in [c20, c60, c252, b20, b60, b252])

            return {
                "asset_a": clean_a,
                "asset_b": clean_b,
                "relationship_status": "MARKET-OBSERVED RELATIONSHIP" if has_data else "INSUFFICIENT_HISTORICAL_DATA",
                "correlations": {
                    "corr_20": c20,
                    "corr_60": c60,
                    "corr_252": c252
                },
                "betas": {
                    "beta_20": b20,
                    "beta_60": b60,
                    "beta_252": b252
                },
                "statistical_nature": "Linear statistical association. Does not independently establish economic transmission causality.",
                "timestamp": datetime.now(timezone.utc).isoformat()
            }
        except Exception as e:
            logger.warning(f"Failed to fetch market observed relationship {clean_a} <-> {clean_b}: {e}")
            return {
                "asset_a": clean_a,
                "asset_b": clean_b,
                "relationship_status": "UNAVAILABLE",
                "correlations": {},
                "betas": {},
                "reason": str(e)
            }


# Global singleton
transmission_engine = TransmissionEngine()

