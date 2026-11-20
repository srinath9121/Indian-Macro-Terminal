"""Landed-cost conversion for the Commodities & Spreads engine.

Landed INR price = USD quote * unit factor * USDINR * (1 + BCD + AIDC)
GST is NOT in `inr_price` (IBJA/MCX-style benchmarks are ex-GST and GST is
recoverable for businesses); it is exposed separately as `inr_price_incl_gst`.

Rules:
- No hardcoded FX. If USDINR can't be fetched/validated, nothing is emitted.
- Duties live in a dated schedule; every entry carries `duty_verified`.
- Every item carries `as_of`, `fx_used`, and `status` ("STALE" if old).
"""
from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import date, datetime
from zoneinfo import ZoneInfo

import pandas as pd

log = logging.getLogger(__name__)

OZ_G = 31.1034768          # grams per troy ounce
LB_KG = 0.45359237         # kg per pound (exact)
FX_TICKER = "USDINR=X"     # Yahoo interbank spot (NOT the FBIL/RBI reference rate)
FX_BOUNDS = (60.0, 150.0)  # sanity band; outside = treat as bad data
MAX_AGE_DAYS = 4           # > this many calendar days old => STALE
EPOCH = date(1970, 1, 1)
IST = ZoneInfo("Asia/Kolkata")

_G10 = 10 / OZ_G           # USD/oz  -> USD/10g
_KG = 1000 / OZ_G          # USD/oz  -> USD/kg
_PER_LB = 1 / LB_KG        # USD/lb  -> USD/kg
_PER_T = 1 / 1000          # USD/t   -> USD/kg


@dataclass(frozen=True)
class Commodity:
    id: str
    ticker: str
    name: str
    unit: str
    category: str
    unit_factor: float
    duties: tuple           # ((effective_from, bcd, aidc), ...) ascending
    gst: float
    duty_verified: bool
    benchmark: str
    india_note: str


# Gold/silver: 6% (5+1) until 2026-05-13, then 15% (10+5).
# Platinum: 6.4% -> 15.4% on 2026-05-13 (total verified; BCD/AIDC split assumed).
_PREC = ((date(2024, 7, 24), 0.05, 0.01), (date(2026, 5, 13), 0.10, 0.05))
_PLAT = ((date(2024, 7, 24), 0.05, 0.014), (date(2026, 5, 13), 0.10, 0.054))
_NIL = ((EPOCH, 0.0, 0.0),)

COMMODITIES: tuple[Commodity, ...] = (
    Commodity("gold", "GC=F", "GOLD", "₹/10g", "precious", _G10, _PREC, 0.03, True,
              "COMEX GC=F front-month futures (includes carry vs spot)", "India imports 800–900T/year."),
    Commodity("silver", "SI=F", "SILVER", "₹/kg", "precious", _KG, _PREC, 0.03, True,
              "COMEX SI=F front-month futures", "Solar, EV, jewellery demand."),
    Commodity("platinum", "PL=F", "PLATINUM", "₹/10g", "precious", _G10, _PLAT, 0.03, True,
              "NYMEX PL=F front-month futures", "Auto catalytic converters."),
    Commodity("palladium", "PA=F", "PALLADIUM", "₹/10g", "precious", _G10, _PLAT, 0.03, False,
              "NYMEX PA=F front-month futures", "Emission control systems."),
    Commodity("brent", "BZ=F", "BRENT", "₹/barrel", "energy", 1.0, _NIL, 0.0, False,
              "ICE BZ=F front-month; USD→INR parity, not India's actual crude cost", "India imports ~85% of crude."),
    Commodity("wti", "CL=F", "WTI", "₹/barrel", "energy", 1.0, _NIL, 0.0, False,
              "NYMEX CL=F front-month; USD→INR parity", "Global crude benchmark."),
    Commodity("natgas", "NG=F", "NAT GAS", "₹/MMBtu (HH parity)", "energy", 1.0, _NIL, 0.0, False,
              "Henry Hub NG=F; NOT India's LNG cost (oil-linked/JKM)", "Power and fertilizer sectors."),
    Commodity("copper", "HG=F", "COPPER", "₹/kg", "base_metals", _PER_LB, ((EPOCH, 0.05, 0.0),), 0.18, False,
              "COMEX HG=F front-month", "Infra, EVs, power cables."),
    Commodity("aluminium", "ALI=F", "ALUMINIUM", "₹/kg", "base_metals", _PER_T, ((EPOCH, 0.075, 0.0),), 0.18, True,
              "COMEX ALI=F front-month (not LME official)", "Construction and packaging."),
    Commodity("zinc", "ZNC=F", "ZINC", "₹/kg", "base_metals", _PER_T, _NIL, 0.18, False,
              "Yahoo ZNC=F proxy (exchange unverified, not LME official)", "Galvanising for infra."),
    Commodity("nickel", "NI=F", "NICKEL", "₹/kg", "base_metals", _PER_T, ((EPOCH, 0.025, 0.0),), 0.18, False,
              "Yahoo NI=F proxy (exchange unverified, not LME official)", "Stainless steel production."),
    Commodity("lead", "LED=F", "LEAD", "₹/kg", "base_metals", _PER_T, _NIL, 0.18, False,
              "Yahoo LED=F proxy (exchange unverified, not LME official)", "Battery manufacturing."),
)


# ── pure math (unit-tested) ────────────────────────────────────────────────
def duty_rate(c: Commodity, on: date) -> float:
    """BCD + AIDC in force on `on`."""
    rate = None
    for eff, bcd, aidc in c.duties:
        if eff <= on:
            rate = bcd + aidc
    if rate is None:
        raise ValueError(f"{c.id}: no duty entry effective on {on}")
    return rate


def landed_inr(c: Commodity, usd: float, fx: float, on: date) -> float:
    return usd * c.unit_factor * fx * (1 + duty_rate(c, on))


# ── data plumbing ──────────────────────────────────────────────────────────
def _by_day(s: pd.Series) -> pd.Series:
    s = s.copy()
    s.index = pd.DatetimeIndex(s.index).tz_localize(None).normalize()
    return s[~s.index.duplicated(keep="last")].sort_index()


def fetch_fx() -> pd.Series:
    """Daily USDINR closes (~45d). Raises if empty or outside FX_BOUNDS."""
    import yfinance as yf
    h = yf.Ticker(FX_TICKER).history(period="45d")
    s = _by_day(h["Close"].dropna().astype(float)) if not h.empty else pd.Series(dtype=float)
    if s.empty or not (FX_BOUNDS[0] < s.iloc[-1] < FX_BOUNDS[1]):
        raise ValueError(f"USDINR unavailable or outside {FX_BOUNDS}: {s.tail(1).to_dict()}")
    return s


def _close_from_batch(df, ticker: str):
    try:
        if ticker in df.columns.get_level_values(0):
            s = df[ticker]["Close"].dropna()
            if len(s) >= 2:
                return s
    except (KeyError, AttributeError):
        pass
    return None


def _close_single(ticker: str):
    import yfinance as yf
    h = yf.Ticker(ticker).history(period="30d")
    s = h["Close"].dropna() if not h.empty else None
    return s if s is not None and len(s) >= 2 else None


def process_series(c: Commodity, close: pd.Series, fx_hist: pd.Series,
                   today: date, market_open: bool) -> dict:
    """Convert one USD close series to a landed-INR item. Duty as of `today`
    is applied to the whole series so day-over-day change reflects price and
    FX only, not a policy step."""
    close = _by_day(close.dropna().astype(float))
    if len(close) < 2:
        raise ValueError("need >= 2 closes")
    fx = fx_hist.reindex(close.index, method="ffill").bfill()   # FX on each bar's own date
    duty = duty_rate(c, today)
    landed = close * c.unit_factor * fx * (1 + duty)
    curr, prev = float(landed.iloc[-1]), float(landed.iloc[-2])
    as_of = close.index[-1].date()
    age = (today - as_of).days
    return {
        "id": c.id, "name": c.name, "category": c.category, "unit": c.unit,
        "inr_price": round(curr, 2),
        "inr_price_incl_gst": round(curr * (1 + c.gst), 2),
        "inr_change": round(curr - prev, 2),
        "pct_change": round((curr / prev - 1) * 100, 2),                     # INR landed (price + FX)
        "usd_pct_change": round((close.iloc[-1] / close.iloc[-2] - 1) * 100, 2),
        "direction": "up" if curr >= prev else "down",
        "sparkline": [round(float(v), 2) for v in landed.tail(7).values],
        "usd_price": round(float(close.iloc[-1]), 2),
        "fx_used": round(float(fx.iloc[-1]), 4),
        "fx_as_of": fx_hist.index[-1].date().isoformat(),
        "as_of": as_of.isoformat(),
        "duty_pct": round(duty * 100, 2),
        "gst_pct": round(c.gst * 100, 2),
        "duty_verified": c.duty_verified,
        "benchmark": c.benchmark,
        "duty_note": f"{duty * 100:g}% BCD+AIDC, ex-GST" + ("" if c.duty_verified else " (UNVERIFIED)"),
        "india_note": c.india_note,
        "status": "STALE" if age > MAX_AGE_DAYS else "LIVE",
        "freshness": "DELAYED" if market_open else "EOD",
    }


def build_commodity_items(df, market_open: bool, today: date | None = None) -> list[dict]:
    """df = the batch yf.download frame already used by unified_sync_service."""
    today = today or datetime.now(IST).date()
    try:
        fx_hist = fetch_fx()
    except Exception as e:
        log.error("Commodities skipped: %s", e)      # never fabricate an FX rate
        return []
    items = []
    for c in COMMODITIES:
        try:
            close = _close_from_batch(df, c.ticker)
            if close is None:
                close = _close_single(c.ticker)
            if close is None:
                log.warning("No data for %s (%s)", c.id, c.ticker)
                continue
            items.append(process_series(c, close, fx_hist, today, market_open))
        except Exception as e:
            log.warning("Commodity %s failed: %s", c.id, e)
    return items
