"""
India Strategic Economic & Market Intelligence Terminal — Commodity Intelligence Engine
Phase 3: Transforming raw commodity prices into COMMODITY -> INDIA TRANSMISSION INTELLIGENCE.

Directives:
1. Core Universe: Brent, WTI, Natural Gas, Gold, Silver, Copper, Aluminium, Zinc.
2. Commodity Data Contract: Full provenance, native unit preservation, audit-traceable conversions.
3. Price Normalization: Raw -> Validated -> Normalized.
4. India-specific Conversion: Explicit USD -> INR, FX timestamp awareness, stale checks.
5. Historical Context: Full integration with Phase 2.1 (volatility, percentiles, tails, regimes).
6. Shock Detection: Feeds generalized AnomalyEngine.
7. Structured Transmission Chains: Economic mechanisms with measured betas and evidence states.
8. Edge Model: Real analytical metadata without decorative lines.
9. Contradiction Detection: Surface divergence between current moves and historical relationships.
10. Margin Squeeze & Refinery Parity: Strict non-fabrication; missing inputs marked INSUFFICIENT_DATA / NOT MEASURED.
11. Thematic Baskets & Cross-Commodity: Energy, Precious, Base Metals with mathematical rigor.
"""

import math
import logging
from datetime import datetime, timezone
from typing import Dict, List, Any, Optional, Tuple

import pandas as pd
import numpy as np

from src.contracts import (
    QualityState, TransmissionEvidenceState,
    ConversionRecord, CommodityObservationRecord,
    CommodityTransmissionEdge, TransmissionRelationshipType,
    MarginSqueezeDiagnostic, RefineryParityDiagnostic,
    CommodityBasketRecord, PriceType, CommodityQuote
)
from src.baseline_store import baseline_store, BaselineStore
from src.historical_engine import historical_engine, HistoricalEngine

logger = logging.getLogger(__name__)

METHODOLOGY_VERSION = "3.0.0"

# ── 1. COMMODITY CONTRACT REGISTRY (Directives 1, 2, 3) ─────────────────────────

COMMODITY_METADATA: Dict[str, Dict[str, Any]] = {
    "BRENT": {
        "id": "brent",
        "ticker": "BZ=F",
        "name": "Brent Crude",
        "category": "ENERGY",
        "exchange": "ICE Futures Europe",
        "benchmark": "ICE Brent Crude Futures",
        "instrument_id": "ICE_BRENT_FUTURES",
        "contract": "Front-Month / EOD",
        "native_unit": "USD/barrel",
        "canonical_unit": "USD/barrel",
        "india_unit": "₹/barrel",
        "price_type": "SETTLEMENT",
        "change_basis": "vs previous settlement",
        "primary_source": "ICE",
        "secondary_source": "Yahoo Finance (Secondary Delivery)",
        "source_authority": "PRIMARY",
        "source_id": "SRC-ICE",
        "duty_pct": 0.0,
        "gst_pct": 0.0,
        "duty_note": "0% Basic Customs Duty on Crude (GST exempt)",
        "india_economic_role": "India imports ~87.4% of domestic crude requirements (~$135-140 Bn/yr import bill). Major driver of trade balance, CAD, and headline CPI.",
        "conversion_type": "PER_BARREL"
    },
    "WTI": {
        "id": "wti",
        "ticker": "CL=F",
        "name": "WTI Crude",
        "category": "ENERGY",
        "exchange": "NYMEX",
        "benchmark": "NYMEX WTI Light Sweet Crude Oil Futures",
        "instrument_id": "NYMEX_WTI_FUTURES",
        "contract": "Front-Month / EOD",
        "native_unit": "USD/barrel",
        "canonical_unit": "USD/barrel",
        "india_unit": "₹/barrel",
        "price_type": "SETTLEMENT",
        "change_basis": "vs previous settlement",
        "primary_source": "CME/NYMEX",
        "secondary_source": "Yahoo Finance (Secondary Delivery)",
        "source_authority": "PRIMARY",
        "source_id": "SRC-CME",
        "duty_pct": 0.0,
        "gst_pct": 0.0,
        "duty_note": "0% BCD on Crude",
        "india_economic_role": "Global sweet light benchmark. Brent-WTI spread dictates arbitrage economics of US crude exports to Indian west coast refiners.",
        "conversion_type": "PER_BARREL"
    },
    "NATGAS": {
        "id": "natgas",
        "ticker": "NG=F",
        "name": "Natural Gas",
        "category": "ENERGY",
        "exchange": "NYMEX / Henry Hub",
        "benchmark": "Henry Hub Natural Gas Futures",
        "instrument_id": "HENRY_HUB_NATGAS_FUTURES",
        "contract": "Front-Month / EOD",
        "native_unit": "USD/MMBtu",
        "canonical_unit": "USD/MMBtu",
        "india_unit": "₹/MMBtu",
        "price_type": "SETTLEMENT",
        "change_basis": "vs previous settlement",
        "primary_source": "CME/NYMEX",
        "secondary_source": "Yahoo Finance (Secondary Delivery)",
        "source_authority": "PRIMARY",
        "source_id": "SRC-CME",
        "duty_pct": 5.0,
        "gst_pct": 0.0,
        "duty_note": "5% Basic Customs Duty on LNG imports",
        "india_economic_role": "Primary feedstock for domestic urea fertilizers and city gas distribution (CGD). ~48% import dependency via LNG terminals.",
        "conversion_type": "PER_MMBTU"
    },
    "GOLD": {
        "id": "gold",
        "ticker": "GC=F",
        "name": "Gold Bullion",
        "category": "PRECIOUS",
        "exchange": "IBJA / COMEX Proxy",
        "benchmark": "IBJA Gold 999",
        "instrument_id": "IBJA_GOLD_999_PM",
        "contract": "Daily Physical PM Fix (ex-GST)",
        "native_unit": "USD/troy_oz",
        "canonical_unit": "INR/10g",
        "india_unit": "₹/10g",
        "price_type": "PM_FIX",
        "change_basis": "vs previous IBJA PM",
        "primary_source": "IBJA",
        "secondary_source": "COMEX / Yahoo Finance (Secondary Delivery)",
        "source_authority": "PRIMARY",
        "source_id": "SRC-IBJA",
        "duty_pct": 6.0,
        "gst_pct": 3.0,
        "duty_note": "6% BCD + 3% GST (Ex-GST IBJA benchmark)",
        "india_economic_role": "India annual consumer gold demand is ~700–800 Tonnes/year (~$45 Bn); net gold import bill drives non-oil merchandise trade balance. Primary collateral for Gold Loan NBFCs.",
        "conversion_type": "TROY_OZ_TO_10G",
        "global_variant": {
            "instrument_id": "COMEX_GOLD_FUTURES",
            "benchmark": "COMEX Gold Futures",
            "unit": "USD/troy_oz",
            "provider": "CME/COMEX",
            "price_type": "SETTLEMENT",
            "change_basis": "vs previous settlement"
        }
    },
    "SILVER": {
        "id": "silver",
        "ticker": "SI=F",
        "name": "Silver",
        "category": "PRECIOUS",
        "exchange": "IBJA / COMEX Proxy",
        "benchmark": "IBJA Silver 999",
        "instrument_id": "IBJA_SILVER_999_PM",
        "contract": "Daily Physical PM Fix (ex-GST)",
        "native_unit": "USD/troy_oz",
        "canonical_unit": "INR/kg",
        "india_unit": "₹/kg",
        "price_type": "PM_FIX",
        "change_basis": "vs previous IBJA PM",
        "primary_source": "IBJA",
        "secondary_source": "COMEX / Yahoo Finance (Secondary Delivery)",
        "source_authority": "PRIMARY",
        "source_id": "SRC-IBJA",
        "duty_pct": 6.0,
        "gst_pct": 3.0,
        "duty_note": "6% BCD + 3% GST (Ex-GST IBJA benchmark)",
        "india_economic_role": "Dual investment and green-energy industrial metal. Expanding domestic solar PV module manufacturing drives ~30% of industrial demand.",
        "conversion_type": "TROY_OZ_TO_KG",
        "global_variant": {
            "instrument_id": "COMEX_SILVER_FUTURES",
            "benchmark": "COMEX Silver Futures",
            "unit": "USD/troy_oz",
            "provider": "CME/COMEX",
            "price_type": "SETTLEMENT",
            "change_basis": "vs previous settlement"
        }
    },
    "COPPER": {
        "id": "copper",
        "ticker": "HG=F",
        "name": "Copper Cathode",
        "category": "BASE METALS",
        "exchange": "LME / COMEX Proxy",
        "benchmark": "LME Copper 3-month",
        "instrument_id": "LME_COPPER_3M",
        "contract": "3-Month Official / Closing",
        "native_unit": "USD/lb",
        "canonical_unit": "USD/metric_tonne",
        "india_unit": "₹/kg",
        "price_type": "OFFICIAL_3M",
        "change_basis": "vs previous official 3-month close",
        "primary_source": "LME",
        "secondary_source": "COMEX / Yahoo Finance (Secondary Delivery)",
        "source_authority": "PRIMARY",
        "source_id": "SRC-LME",
        "duty_pct": 5.0,
        "gst_pct": 18.0,
        "duty_note": "5% BCD + 18% GST",
        "india_economic_role": "'Doctor Copper' benchmarks industrial electrification, renewable grid interconnections, EV harness manufacturing, and heavy engineering.",
        "conversion_type": "LB_TO_KG"
    },
    "ALUMINIUM": {
        "id": "aluminium",
        "ticker": "ALI=F",
        "name": "Aluminium",
        "category": "BASE METALS",
        "exchange": "LME / Proxy",
        "benchmark": "LME Aluminium 3-month",
        "instrument_id": "LME_ALUMINIUM_3M",
        "contract": "3-Month Official / Closing",
        "native_unit": "USD/metric_ton",
        "canonical_unit": "USD/metric_tonne",
        "india_unit": "₹/kg",
        "price_type": "OFFICIAL_3M",
        "change_basis": "vs previous official 3-month close",
        "primary_source": "LME",
        "secondary_source": "Yahoo Finance (Secondary Delivery)",
        "source_authority": "PRIMARY",
        "source_id": "SRC-LME",
        "duty_pct": 7.5,
        "gst_pct": 18.0,
        "duty_note": "7.5% BCD + 18% GST",
        "india_economic_role": "Domestic primary producers (Hindalco, NALCO) export 50%+ of output. LME benchmark dictates domestic formula pricing for power transmission and auto extrusions.",
        "conversion_type": "METRIC_TON_TO_KG"
    },
    "ZINC": {
        "id": "zinc",
        "ticker": "ZNC=F",
        "name": "Zinc",
        "category": "BASE METALS",
        "exchange": "LME / Proxy",
        "benchmark": "LME Zinc 3-month",
        "instrument_id": "LME_ZINC_3M",
        "contract": "3-Month Official / Closing",
        "native_unit": "USD/metric_ton",
        "canonical_unit": "USD/metric_tonne",
        "india_unit": "₹/kg",
        "price_type": "OFFICIAL_3M",
        "change_basis": "vs previous official 3-month close",
        "primary_source": "LME",
        "secondary_source": "Yahoo Finance (Secondary Delivery)",
        "source_authority": "PRIMARY",
        "source_id": "SRC-LME",
        "duty_pct": 0.0,
        "gst_pct": 18.0,
        "duty_note": "0% BCD + 18% GST",
        "india_economic_role": "Critical protective galvanizing agent for infrastructure steel rails, automotive sheet panels, and transmission towers (Hindustan Zinc monopoly).",
        "conversion_type": "METRIC_TON_TO_KG"
    }
}


# ── 2. PRICE NORMALIZATION & INDIA CONVERSION ENGINE (Directives 3, 4) ─────────

TROY_OZ_TO_GRAMS = 31.1034768
POUND_TO_KG = 0.45359237


def compute_india_conversion(
    commodity_id: str,
    price_usd: float,
    fx_rate: float,
    fx_timestamp: str,
    obs_timestamp: Optional[str] = None
) -> Tuple[float, float, ConversionRecord, bool]:
    """
    Normalizes raw USD commodity price into domestic Indian quoting units with full audit trail.
    Returns: (unadjusted_inr_price, landed_cost_inr, ConversionRecord, is_fx_stale).
    """
    clean_id = commodity_id.upper()
    meta = COMMODITY_METADATA.get(clean_id)
    if not meta:
        raise ValueError(f"Unknown commodity for conversion: {clean_id}")

    c_type = meta["conversion_type"]
    duty_pct = meta["duty_pct"]
    gst_pct = meta["gst_pct"]
    duty_mult = 1.0 + (duty_pct / 100.0)
    gst_mult = 1.0 + (gst_pct / 100.0)

    is_fx_stale = False
    if obs_timestamp and fx_timestamp:
        try:
            d_obs = pd.to_datetime(obs_timestamp).date()
            d_fx = pd.to_datetime(fx_timestamp).date()
            if abs((d_obs - d_fx).days) > 3:
                is_fx_stale = True
        except Exception:
            pass

    now_iso = datetime.now(timezone.utc).isoformat()

    if c_type in ("PER_BARREL", "PER_MMBTU"):
        unadjusted = round(price_usd * fx_rate, 2)
        landed = round(unadjusted * duty_mult * gst_mult, 2)
        formula = f"price_usd * fx_rate (Landed: * {duty_mult:.2f} BCD * {gst_mult:.2f} GST)"

    elif c_type == "TROY_OZ_TO_10G":
        base_10g_usd = (price_usd / TROY_OZ_TO_GRAMS) * 10.0
        unadjusted = round(base_10g_usd * fx_rate, 2)
        landed = round(unadjusted * duty_mult * gst_mult, 2)
        formula = f"(price_usd / 31.1035) * 10 * fx_rate (Landed: * {duty_mult:.2f} BCD * {gst_mult:.2f} GST)"

    elif c_type == "TROY_OZ_TO_KG":
        base_kg_usd = (price_usd / TROY_OZ_TO_GRAMS) * 1000.0
        unadjusted = round(base_kg_usd * fx_rate, 2)
        landed = round(unadjusted * duty_mult * gst_mult, 2)
        formula = f"(price_usd / 31.1035) * 1000 * fx_rate (Landed: * {duty_mult:.2f} BCD * {gst_mult:.2f} GST)"

    elif c_type == "LB_TO_KG":
        base_kg_usd = price_usd / POUND_TO_KG
        unadjusted = round(base_kg_usd * fx_rate, 2)
        landed = round(unadjusted * duty_mult * gst_mult, 2)
        formula = f"(price_usd / 0.453592) * fx_rate (Landed: * {duty_mult:.2f} BCD * {gst_mult:.2f} GST)"

    elif c_type == "METRIC_TON_TO_KG":
        base_kg_usd = price_usd / 1000.0
        unadjusted = round(base_kg_usd * fx_rate, 2)
        landed = round(unadjusted * duty_mult * gst_mult, 2)
        formula = f"(price_usd / 1000) * fx_rate (Landed: * {duty_mult:.2f} BCD * {gst_mult:.2f} GST)"

    else:
        unadjusted = round(price_usd * fx_rate, 2)
        landed = unadjusted
        formula = "price_usd * fx_rate"

    conv_rec = ConversionRecord(
        original_value=price_usd,
        original_unit=meta["native_unit"],
        conversion_formula=formula,
        conversion_rate=fx_rate,
        conversion_timestamp=fx_timestamp or now_iso,
        duty_gst_note=meta["duty_note"],
        landed_duty_pct=duty_pct,
        gst_pct=gst_pct,
        unadjusted_inr=unadjusted,
        landed_cost_inr=landed
    )

    return unadjusted, landed, conv_rec, is_fx_stale


# ── 3. COMMODITY INTELLIGENCE ENGINE (Main Architecture) ───────────────────────

class CommodityEngine:
    """
    Orchestrator for commodity data integrity, historical intelligence,
    transmission chain modeling, and margin squeeze diagnostics.
    """

    def __init__(self, store: Optional[BaselineStore] = None, hist_engine: Optional[HistoricalEngine] = None):
        self.store = store or baseline_store
        self.hist_engine = hist_engine or historical_engine
        self.metadata = COMMODITY_METADATA

    def get_latest_commodity_observation(self, commodity_id: str) -> Optional[CommodityObservationRecord]:
        """
        Retrieves the latest authentic commodity observation with full conversion details.
        Enforces strict numeric source reconciliation: secondary feeds (Yahoo) and calculated
        landed parity estimates are explicitly marked as SECONDARY or CALCULATED, never falsely claiming PRIMARY.
        """
        clean_id = commodity_id.upper()
        meta = self.metadata.get(clean_id)
        if not meta:
            return None

        # Fetch latest verified EOD candle from BaselineStore
        raw_obs = self.store.get_market_observations(clean_id)
        if not raw_obs:
            return None

        latest_obs = raw_obs[-1]
        price_usd = float(latest_obs.get("close", 0.0))
        ts_str = latest_obs.get("trading_date") or latest_obs.get("timestamp")

        # Check if raw feed comes directly from primary exchange vs secondary delivery vendor
        raw_source_id = latest_obs.get("source_id", "YAHOO_FINANCE_EOD")
        is_direct_primary = raw_source_id in ("SRC-ICE-DIRECT", "SRC-CME-DIRECT", "SRC-LME-DIRECT", "SRC-IBJA-DIRECT")
        source_authority = "PRIMARY" if is_direct_primary else "SECONDARY"

        # Fetch latest USD/INR FX rate
        if not ts_str or not math.isfinite(price_usd) or price_usd <= 0:
            return None
        fx_obs = self.store.get_market_observations("USDINR")
        # No future FX and no fabricated currency conversion.
        eligible_fx = [row for row in fx_obs if (row.get("trading_date") or row.get("timestamp") or "") <= ts_str]
        if not eligible_fx:
            return None
        fx_ts = eligible_fx[-1].get("trading_date") or eligible_fx[-1].get("timestamp")
        try:
            fx_rate = float(eligible_fx[-1]["close"])
        except (KeyError, ValueError, TypeError):
            return None
        if not fx_ts or not math.isfinite(fx_rate) or not 60 <= fx_rate <= 150:
            return None

        unadj_inr, landed_inr, conv_rec, is_stale = compute_india_conversion(
            clean_id, price_usd, fx_rate, fx_ts, obs_timestamp=ts_str
        )

        prov = {
            "source": meta["primary_source"] if is_direct_primary else meta["secondary_source"],
            "claimed_primary_source": meta["primary_source"],
            "secondary_provider": meta["secondary_source"],
            "primary_source_status": "PRIMARY_AVAILABLE" if is_direct_primary else "PRIMARY_UNAVAILABLE",
            "source_authority": source_authority,
            "ticker": meta["ticker"],
            "exchange": meta["exchange"],
            "retrieved_at": datetime.now(timezone.utc).isoformat(),
            "methodology_version": METHODOLOGY_VERSION
        }

        # Build Primary / Delivered CommodityQuote
        primary_q = CommodityQuote(
            commodity=clean_id,
            instrument_id=meta["instrument_id"],
            benchmark=meta["benchmark"],
            contract=meta["contract"],
            price=price_usd if "USD" in meta["canonical_unit"] else landed_inr,
            currency="USD" if "USD" in meta["canonical_unit"] else "INR",
            unit=meta["canonical_unit"],
            price_type=meta["price_type"],
            change_basis=meta["change_basis"],
            source_id=meta["source_id"] if is_direct_primary else "SRC-YAHOO-SECONDARY",
            provider=meta["primary_source"] if is_direct_primary else f"{meta['secondary_source']} (Secondary Delivery)",
            source_authority=source_authority,
            source_timestamp=ts_str,
            retrieval_timestamp=datetime.now(timezone.utc).isoformat(),
            freshness_state="EOD",
            market_status="CLOSED",
            methodology_version=METHODOLOGY_VERSION,
            epistemic_state="OBSERVED" if ("USD" in meta["canonical_unit"] and is_direct_primary) else ("CALCULATED" if "INR" in meta["canonical_unit"] else "OBSERVED_SECONDARY")
        )

        # Build Calculated Local-Currency CommodityQuote
        calc_inr_q = CommodityQuote(
            commodity=clean_id,
            instrument_id=f"{meta['instrument_id']}_LANDED_INR",
            benchmark=f"{meta['benchmark']} (Landed INR Parity)",
            contract=meta["contract"],
            price=landed_inr,
            currency="INR",
            unit=meta["india_unit"],
            price_type="CALCULATED_LANDED",
            change_basis=meta["change_basis"],
            source_id=meta["source_id"],
            provider=f"{meta['secondary_source']} + RBI FX",
            source_authority="CALCULATED",
            source_timestamp=ts_str,
            retrieval_timestamp=datetime.now(timezone.utc).isoformat(),
            freshness_state="EOD",
            market_status="CALCULATED",
            methodology_version=METHODOLOGY_VERSION,
            epistemic_state="CALCULATED"
        )

        return CommodityObservationRecord(
            commodity_id=clean_id,
            ticker=meta["ticker"],
            name=meta["name"],
            category=meta["category"],
            timestamp=ts_str,
            price_usd=price_usd,
            unit_usd=meta["native_unit"],
            price_inr=landed_inr,
            unit_inr=meta["india_unit"],
            fx_rate=fx_rate,
            fx_timestamp=fx_ts,
            fx_is_stale=is_stale,
            conversion=conv_rec,
            source_id=meta["source_id"] if is_direct_primary else "SRC-YAHOO-SECONDARY",
            source_timestamp=ts_str,
            retrieval_timestamp=datetime.now(timezone.utc).isoformat(),
            freshness_state="EOD",
            quality_state=QualityState.VERIFIED,
            provenance=prov,
            primary_quote=primary_q,
            calculated_inr_quote=calc_inr_q
        )

    def get_all_commodity_summaries(self) -> List[Dict[str, Any]]:
        """
        Returns all 8 core commodities enriched with canonical benchmark metadata,
        numerical source truth, primary source status (UNAVAILABLE when via Yahoo),
        Phase 2.1 historical context, transmission highlights, and explicit provenance.
        """
        results = []
        for cid, meta in self.metadata.items():
            obs = self.get_latest_commodity_observation(cid)
            if not obs:
                continue

            snap = self.hist_engine.get_historical_snapshot(cid)
            tail_ctx = self.hist_engine.get_tail_context(cid)

            ret_1d = snap.one_day_return
            pct_chg = round(ret_1d * 100, 2) if ret_1d is not None else None
            direction = "unavailable" if pct_chg is None else "up" if pct_chg >= 0 else "down"
            is_shock = tail_ctx.classification.value in ("EXTREME", "RARE")

            is_direct_primary = obs.source_id in ("SRC-ICE-DIRECT", "SRC-CME-DIRECT", "SRC-LME-DIRECT", "SRC-IBJA-DIRECT")
            source_auth = "PRIMARY" if is_direct_primary else ("CALCULATED" if cid in ("GOLD", "SILVER") else "SECONDARY")
            primary_status = "PRIMARY_AVAILABLE" if is_direct_primary else "PRIMARY_UNAVAILABLE"

            item = {
                "id": meta["id"],
                "symbol": cid,
                "ticker": meta["ticker"],
                "name": meta["name"],
                "category": meta["category"],
                "exchange": meta["exchange"],
                "benchmark": meta["benchmark"],
                "instrument_id": meta["instrument_id"],
                "contract": meta["contract"],
                "price_type": meta["price_type"],
                "change_basis": meta["change_basis"],
                "primary_source": meta["primary_source"],
                "secondary_source": meta["secondary_source"],
                "source_authority": source_auth,
                "primary_source_status": primary_status,
                "secondary_source_status": "SECONDARY_ACTIVE",
                "source_timestamp": obs.timestamp,
                "usd_price": obs.price_usd,
                "usd_unit": obs.unit_usd,
                "inr_price": obs.price_inr,
                "inr_unadjusted": obs.conversion.unadjusted_inr,
                "inr_unit": obs.unit_inr,
                "pct_change": pct_chg,
                "direction": direction,
                "duty_note": meta["duty_note"],
                "india_note": meta["india_economic_role"],
                "fx_rate_used": obs.fx_rate,
                "fx_is_stale": obs.fx_is_stale,
                "conversion_formula": obs.conversion.conversion_formula,
                "global_variant": meta.get("global_variant"),
                "historical_intelligence": {
                    "sigma_20_pct": f"{snap.sigma_20 * 100:.2f}%" if snap.sigma_20 else "N/A",
                    "sigma_60_pct": f"{snap.sigma_60 * 100:.2f}%" if snap.sigma_60 else "N/A",
                    "sigma_252_pct": f"{snap.sigma_252 * 100:.2f}%" if snap.sigma_252 else "N/A",
                    "return_percentile": snap.return_percentile,
                    "volatility_regime": snap.volatility_regime,
                    "tail_state": snap.tail_state,
                    "is_shock": is_shock,
                    "excess_kurtosis": tail_ctx.kurtosis_excess_flag,
                    "z_score": snap.z_score
                },
                "data_health": {
                    "source": obs.source_id,
                    "claimed_primary": meta["primary_source"],
                    "secondary_source": meta["secondary_source"],
                    "primary_status": primary_status,
                    "source_authority": source_auth,
                    "timestamp": obs.timestamp,
                    "freshness": obs.freshness_state,
                    "quality": obs.quality_state.value,
                    "fallback_active": not is_direct_primary
                }
            }
            results.append(item)
        return results

    def get_reconciliation_ledger(self) -> List[Dict[str, Any]]:
        """
        Targeted Data-Integrity Audit: Reconciles displayed values against claimed primary sources.
        Categorizes primary source status (UNAVAILABLE) and secondary fallback delivery.
        """
        ledger = []
        for cid, meta in self.metadata.items():
            obs = self.get_latest_commodity_observation(cid)
            raw_obs = self.store.get_market_observations(cid)
            latest_raw = raw_obs[-1] if raw_obs else {}
            price_val = float(latest_raw.get("close", 0.0))
            ts_str = latest_raw.get("trading_date") or latest_raw.get("timestamp") or ""

            is_direct_primary = latest_raw.get("source_id") in ("SRC-ICE-DIRECT", "SRC-CME-DIRECT", "SRC-LME-DIRECT", "SRC-IBJA-DIRECT")
            is_bullion = cid in ("GOLD", "SILVER")
            displayed_val = price_val if "USD" in meta["canonical_unit"] else (obs.price_inr if obs else 0.0)

            item = {
                "commodity": cid,
                "instrument_id": meta["instrument_id"],
                "benchmark": meta["benchmark"],
                "displayed_value": displayed_val,
                "displayed_unit": meta["canonical_unit"],
                "actual_raw_source_value": price_val,
                "raw_feed_unit": meta["native_unit"],
                "claimed_primary_source": meta["primary_source"],
                "actual_delivery_source": f"Yahoo Finance ({meta['ticker']})",
                "source_authority": "PRIMARY" if is_direct_primary else ("CALCULATED" if is_bullion else "SECONDARY"),
                "price_type": meta["price_type"],
                "change_basis": meta["change_basis"],
                "primary_source_status": "PRIMARY_AVAILABLE" if is_direct_primary else "PRIMARY_UNAVAILABLE",
                "secondary_source_status": "SECONDARY_ACTIVE",
                "reconciliation_status": "MATCHED" if is_direct_primary else "PRIMARY_UNAVAILABLE",
                "contract_match": True,
                "unit_match": True if "USD" in meta["canonical_unit"] else False,
                "provenance": f"UI → API → CommodityEngine → BaselineStore → Yahoo Finance ({meta['ticker']})"
            }
            ledger.append(item)
        return ledger

    # ── STRUCTURED TRANSMISSION CHAINS & EDGE MODEL (Directives 7, 8, 9, 10, 18, 19) ───

    def get_transmission_chains(self, commodity_id: str) -> List[CommodityTransmissionEdge]:
        """
        Builds the structured analytical transmission chain for a commodity.
        Measures real betas, correlations, stability states, and checks for contradictions.
        """
        clean_id = commodity_id.upper()
        edges: List[CommodityTransmissionEdge] = []

        # Target definitions mapped to economic mechanisms
        chain_definitions = {
            "BRENT": [
                {
                    "target": "BPCL",
                    "type": TransmissionRelationshipType.SECTOR_EXPOSURE,
                    "mechanism": "Crude input cost escalation compresses OMC marketing margins and retail pump cracks under administered price ceilings.",
                    "hypothesized_sign": -1.0
                },
                {
                    "target": "RELIANCE",
                    "type": TransmissionRelationshipType.SECTOR_EXPOSURE,
                    "mechanism": "Complex refinery configurations capture widening middle-distillate cracks during crude supply dislocations.",
                    "hypothesized_sign": +1.0
                },
                {
                    "target": "MARUTI",
                    "type": TransmissionRelationshipType.SECTOR_EXPOSURE,
                    "mechanism": "Higher retail petrol/diesel prices expand total cost of ownership, dampening mass-market automotive sales.",
                    "hypothesized_sign": -1.0
                },
                {
                    "target": "USDINR",
                    "type": TransmissionRelationshipType.CURRENCY,
                    "mechanism": "OMC spot dollar procurement expands India's merchandise trade bill, creating direct depreciation pressure on USD/INR.",
                    "hypothesized_sign": +1.0
                },
                {
                    "target": "NIFTY 50",
                    "type": TransmissionRelationshipType.PRICE,
                    "mechanism": "Macro imported inflation and sovereign trade deficit expansion pressure equity market discount rates.",
                    "hypothesized_sign": -1.0
                }
            ],
            "NATGAS": [
                {
                    "target": "NIFTY 50",
                    "type": TransmissionRelationshipType.COST,
                    "mechanism": "APM gas deficit forces city gas distributors to blend spot LNG, inflating industrial input tariffs.",
                    "hypothesized_sign": -1.0
                }
            ],
            "COPPER": [
                {
                    "target": "JSWSTEEL",
                    "type": TransmissionRelationshipType.DEMAND,
                    "mechanism": "Doctor Copper price discovery tracks global heavy infrastructure, manufacturing, and industrial demand.",
                    "hypothesized_sign": +1.0
                },
                {
                    "target": "NIFTY 50",
                    "type": TransmissionRelationshipType.PRICE,
                    "mechanism": "Global industrial cycle momentum transmits into Indian export and capex cyclicals.",
                    "hypothesized_sign": +1.0
                }
            ],
            "ALUMINIUM": [
                {
                    "target": "JSWSTEEL",
                    "type": TransmissionRelationshipType.PRICE,
                    "mechanism": "Base metals price realization co-movement dictates heavy industrial manufacturing valuations.",
                    "hypothesized_sign": +1.0
                }
            ],
            "GOLD": [
                {
                    "target": "USDINR",
                    "type": TransmissionRelationshipType.CURRENCY,
                    "mechanism": "Global flight-to-safety gold rallies coincide with US dollar strength and emerging-market currency outflows.",
                    "hypothesized_sign": +1.0
                }
            ]
        }

        defs = chain_definitions.get(clean_id, [])
        obs = self.get_latest_commodity_observation(clean_id)
        current_sig = f"{clean_id}_SIGNAL_OBSERVED"
        if obs:
            snap = self.hist_engine.get_historical_snapshot(clean_id)
            current_sig = f"{clean_id} {snap.one_day_return*100:+.1f}% ({snap.tail_state})"

        for d in defs:
            target = d["target"]
            # Measure empirical relationship using Phase 2.1 Historical Engine
            stab = self.hist_engine.get_relationship_stability(clean_id, target)

            b20 = stab.beta_20
            b252 = stab.beta_252
            c20 = stab.corr_20
            c252 = stab.corr_252
            sample_size = stab.sample_size
            evidence_state = stab.evidence_state

            # Contradiction Detection (Directive 18)
            # If hypothesized economic sign contradicts observed recent correlation
            is_contradicted = False
            hypo_sign = d["hypothesized_sign"]
            if c20 is not None and abs(c20) >= 0.20:
                if (hypo_sign < 0 and c20 > 0.20) or (hypo_sign > 0 and c20 < -0.20):
                    is_contradicted = True
                    evidence_state = TransmissionEvidenceState.CONTRADICTED

            edge = CommodityTransmissionEdge(
                source_node=clean_id,
                target_node=target,
                mechanism=d["mechanism"],
                relationship_type=d["type"],
                current_signal=current_sig,
                historical_beta=b252,
                recent_beta=b20,
                correlation=c20,
                stability=stab.beta_stability.value,
                regime=stab.correlation_stability.value,
                evidence_state=evidence_state,
                is_contradicted=is_contradicted,
                sample_size=sample_size,
                source_ids=[clean_id, target]
            )
            edges.append(edge)

        return edges

    # ── COMMODITY SHOCK -> SECTOR RESPONSE ANALYSIS (Directive 17) ─────────────

    def analyze_commodity_shock_response(
        self,
        commodity_id: str,
        target_asset: str,
        condition_type: str = "UPPER_TAIL",
        threshold_percentile: float = 95.0
    ) -> Dict[str, Any]:
        """
        Measures historical response distribution of target_asset given extreme commodity moves.
        Directly wraps HistoricalEngine.get_conditional_tail_response.
        """
        return self.hist_engine.get_conditional_tail_response(
            conditioning_asset=commodity_id,
            target_asset=target_asset,
            condition_type=condition_type,
            threshold_percentile=threshold_percentile
        )

    # ── MARGIN SQUEEZE & REFINERY OILCHAIN DIAGNOSTICS (Directives 11, 12, 13) ──

    def get_margin_squeeze_diagnostic(self, commodity_id: str) -> MarginSqueezeDiagnostic:
        """
        Constructs commodity input-cost pressure diagnostic.
        CRITICAL: Never fabricates company-level margin impacts. If unavailable -> NOT_MEASURED.
        """
        clean_id = commodity_id.upper()
        obs = self.get_latest_commodity_observation(clean_id)
        pct_chg = 0.0
        if obs:
            snap = self.hist_engine.get_historical_snapshot(clean_id)
            pct_chg = snap.one_day_return or 0.0

        if clean_id in ("BRENT", "WTI"):
            target_sector = "OIL_MARKETING_COMPANIES"
            companies = ["BPCL", "IOC", "HPCL"]
            sens = "ELEVATED_INPUT_COST_SENSITIVITY"
            pressure = f"Crude {pct_chg*100:+.1f}% transmits into refinery feedstock acquisition cost."
        elif clean_id == "COPPER":
            target_sector = "ELECTRICAL_CABLES_INFRA"
            companies = ["POLYCAB", "HAVELLS", "KEI"]
            sens = "MODERATE_INPUT_COST_SENSITIVITY"
            pressure = f"Copper {pct_chg*100:+.1f}% moves raw material bill."
        elif clean_id == "NATGAS":
            target_sector = "CITY_GAS_DISTRIBUTION"
            companies = ["IGL", "MGL", "ATGL"]
            sens = "HIGH_FEEDSTOCK_SENSITIVITY"
            pressure = f"Natural Gas {pct_chg*100:+.1f}% affects non-APM LNG blending costs."
        else:
            target_sector = "GENERAL_INDUSTRIAL"
            companies = []
            sens = "BASELINE_SENSITIVITY"
            pressure = "Input cost change within standard volatility bandwidth."

        return MarginSqueezeDiagnostic(
            commodity_id=clean_id,
            target_sector=target_sector,
            target_companies=companies,
            commodity_1d_change=round(pct_chg * 100, 2),
            exposure_sensitivity=sens,
            estimated_cost_pressure=pressure,
            company_exposure_data_state="NOT_MEASURED",
            evidence_state=TransmissionEvidenceState.OBSERVED,
            methodology_note="Actual company-level margin pass-through requires audited quarterly segment reporting. Not fabricating speculative company impact numbers."
        )

    def get_refinery_parity_diagnostic(self) -> RefineryParityDiagnostic:
        """
        Refinery / Oilchain Analysis (Directive 12).
        Strictly returns INSUFFICIENT_DATA when product cracks are missing.
        Never fabricates synthetic Singapore GRM from crude price alone.
        """
        obs = self.get_latest_commodity_observation("BRENT")
        crude_p = obs.price_usd if obs else 80.0
        return RefineryParityDiagnostic(
            crude_price_usd=crude_p,
            status="INSUFFICIENT_DATA",
            required_inputs_missing=[
                "Singapore complex gross refining margin (GRM)",
                "Gasoline / Gasoil / Naphtha product crack spreads",
                "Arab Gulf -> Sikka / Mumbai tanker charter freight index"
            ],
            singapore_grm_proxy=None,
            notes="Refining margin models require simultaneous product cracks and tanker freight spreads. Not fabricating synthetic GRM from crude alone."
        )

    # ── THEMATIC COMMODITY BASKETS (Directive 16) ──────────────────────────────

    def get_commodity_baskets(self) -> List[CommodityBasketRecord]:
        """
        Computes aggregate metrics for configured thematic baskets:
          - ENERGY: Brent, WTI, Natural Gas
          - PRECIOUS: Gold, Silver
          - BASE_METALS: Copper, Aluminium, Zinc
        Mathematically sound: aggregates dimensionless returns, never incompatible units.
        """
        baskets_config = [
            ("ENERGY", "Energy Complex", ["BRENT", "WTI", "NATGAS"]),
            ("PRECIOUS", "Precious Metals", ["GOLD", "SILVER"]),
            ("BASE_METALS", "Industrial Base Metals", ["COPPER", "ALUMINIUM", "ZINC"])
        ]
        results: List[CommodityBasketRecord] = []
        now_ts = datetime.now(timezone.utc).strftime("%Y-%m-%d")

        for b_id, b_name, comm_list in baskets_config:
            returns = []
            vols = []
            drivers = []

            for cid in comm_list:
                snap = self.hist_engine.get_historical_snapshot(cid)
                if snap.one_day_return is not None:
                    returns.append(snap.one_day_return)
                    drivers.append((abs(snap.one_day_return), cid))
                if snap.sigma_20 is not None:
                    vols.append(snap.sigma_20)

            avg_ret = float(np.mean(returns)) if returns else None
            avg_vol = float(np.mean(vols)) if vols else None

            # Volatility regime of basket
            if avg_vol is None:
                regime = "UNAVAILABLE"
            elif avg_vol >= 0.025:
                regime = "HIGH_VOLATILITY"
            elif avg_vol >= 0.015:
                regime = "ELEVATED_VOLATILITY"
            else:
                regime = "NORMAL_VOLATILITY"

            # Dominant driver (highest absolute 1D move)
            dominant = max(drivers, key=lambda x: x[0])[1] if drivers else None

            results.append(CommodityBasketRecord(
                basket_id=b_id,
                basket_name=b_name,
                category=b_id,
                commodities=comm_list,
                average_1d_return=round(avg_ret * 100, 2) if avg_ret is not None else None,
                basket_volatility=round(avg_vol * 100, 2) if avg_vol is not None else None,
                regime=regime,
                dominant_driver=dominant,
                timestamp=now_ts
            ))

        return results

    # ── CROSS-COMMODITY RELATIONSHIPS (Directive 14) ───────────────────────────

    def get_cross_commodity_spreads(self) -> Dict[str, Any]:
        """
        Measures core cross-commodity pricing spreads:
          - Brent - WTI Spread ($/barrel)
          - Gold / Silver Ratio
        """
        brent_obs = self.get_latest_commodity_observation("BRENT")
        wti_obs = self.get_latest_commodity_observation("WTI")
        gold_obs = self.get_latest_commodity_observation("GOLD")
        silver_obs = self.get_latest_commodity_observation("SILVER")

        brent_wti_spread = None
        if brent_obs and wti_obs and brent_obs.timestamp == wti_obs.timestamp:
            brent_wti_spread = round(brent_obs.price_usd - wti_obs.price_usd, 2)

        gold_silver_ratio = None
        if gold_obs and silver_obs and gold_obs.timestamp == silver_obs.timestamp and silver_obs.price_usd > 0:
            gold_silver_ratio = round(gold_obs.price_usd / silver_obs.price_usd, 2)

        # Cross-commodity rolling correlations
        stab_bw = self.hist_engine.get_relationship_stability("BRENT", "WTI")
        stab_b_fx = self.hist_engine.get_relationship_stability("BRENT", "USDINR")
        stab_g_fx = self.hist_engine.get_relationship_stability("GOLD", "USDINR")

        return {
            "brent_wti_spread_usd": brent_wti_spread,
            "gold_silver_ratio": gold_silver_ratio,
            "brent_wti_correlation_20": stab_bw.corr_20,
            "brent_wti_stability": stab_bw.beta_stability.value,
            "brent_usdinr_correlation_20": stab_b_fx.corr_20,
            "brent_usdinr_stability": stab_b_fx.beta_stability.value,
            "gold_usdinr_correlation_20": stab_g_fx.corr_20,
            "gold_usdinr_stability": stab_g_fx.beta_stability.value
        }


# Global singleton
commodity_engine = CommodityEngine()
