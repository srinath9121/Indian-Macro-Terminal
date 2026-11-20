"""Unit tests for src/commodities.py — landed-cost engine."""
from datetime import date, datetime, timezone

import pandas as pd
import pytest

from src.commodities import COMMODITIES, LB_KG, duty_rate, landed_inr, process_series

C = {c.id: c for c in COMMODITIES}
NOV20 = date(2026, 11, 20)


def test_gold_matches_ibja_within_2pct():
    # Fixture: COMEX ~3790, USDINR ~93.5, IBJA 999 AM fix Rs 1,31,505/10g (2026-11-18, ex-GST)
    got = landed_inr(C["gold"], 3790, 93.5, NOV20)
    assert abs(got / 131_505 - 1) < 0.02, got


def test_duty_schedule_changes_on_2026_05_13():
    assert duty_rate(C["gold"], date(2026, 5, 12)) == pytest.approx(0.06)
    assert duty_rate(C["gold"], date(2026, 5, 13)) == pytest.approx(0.15)
    assert duty_rate(C["silver"], date(2026, 5, 12)) == pytest.approx(0.06)
    assert duty_rate(C["silver"], date(2026, 5, 13)) == pytest.approx(0.15)


def test_units():
    # Copper: USD/lb -> INR/kg; 1 lb = LB_KG kg, so USD 10/lb * (1/LB_KG) = USD/kg
    copper_usd_per_kg = 10 / LB_KG
    got = landed_inr(C["copper"], 10.0, 85.0, NOV20)
    expected = copper_usd_per_kg * 85.0 * 1.05   # 5% BCD, no AIDC
    assert abs(got - expected) < 0.01, f"got {got}, expected {expected}"

    # Gold: USD/oz -> INR/10g
    gold = C["gold"]
    got_gold = landed_inr(gold, 1000.0, 85.0, date(2024, 8, 1))  # after 2024-07-24 schedule
    expected_gold = (10 / 31.1034768) * 1000.0 * 85.0 * 1.06
    assert abs(got_gold - expected_gold) < 0.1, f"got {got_gold}, expected {expected_gold}"


def test_fx_move_flows_into_inr_change_and_gst_is_separate():
    """10% FX move should change landed price ~10%; GST must be excluded from inr_price."""
    idx = pd.date_range("2026-11-01", periods=5, freq="B")
    close = pd.Series([3700.0] * 5, index=idx)
    fx1 = pd.Series([85.0] * 5, index=idx)
    fx2 = pd.Series([93.5] * 5, index=idx)

    r1 = process_series(C["gold"], close.copy(), fx1, NOV20, False)
    r2 = process_series(C["gold"], close.copy(), fx2, NOV20, False)

    ratio = r2["inr_price"] / r1["inr_price"]
    assert abs(ratio - 93.5 / 85.0) < 0.001, f"FX pass-through broken: ratio={ratio}"

    # GST check: inr_price_incl_gst = inr_price * 1.03 for gold
    assert abs(r2["inr_price_incl_gst"] / r2["inr_price"] - 1.03) < 0.001


def test_stale_flag_and_tz_aware_input():
    """Data older than MAX_AGE_DAYS should be flagged STALE; tz-aware index must work."""
    old_idx = pd.date_range("2026-10-01", periods=5, freq="B", tz="UTC")
    close = pd.Series([3700.0] * 5, index=old_idx)
    fx = pd.Series([85.0] * 5, index=pd.date_range("2026-10-01", periods=5, freq="B"))

    result = process_series(C["gold"], close, fx, NOV20, False)
    assert result["status"] == "STALE", f"Expected STALE, got {result['status']}"
