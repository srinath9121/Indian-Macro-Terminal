from datetime import date
import pandas as pd
import pytest
from src.commodities import COMMODITIES, duty_rate, landed_inr, process_series, LB_KG

C = {c.id: c for c in COMMODITIES}
NOV20 = date(2026, 11, 20)


def test_gold_matches_ibja_within_2pct():
    # Fixture: COMEX ~3790, USDINR ~93.5, IBJA 999 AM fix Rs 1,31,505/10g (2026-11-18, ex-GST)
    got = landed_inr(C["gold"], 3790, 93.5, NOV20)
    assert abs(got / 131_505 - 1) < 0.02, got


def test_duty_schedule_changes_on_2026_05_13():
    assert duty_rate(C["gold"], date(2026, 5, 12)) == pytest.approx(0.06)
    assert duty_rate(C["gold"], date(2026, 5, 13)) == pytest.approx(0.15)
    assert duty_rate(C["silver"], NOV20) == pytest.approx(0.15)
    assert duty_rate(C["platinum"], NOV20) == pytest.approx(0.154)


def test_units():
    assert landed_inr(C["copper"], 1.0, 1.0, NOV20) == pytest.approx(1 / LB_KG * 1.05)
    assert landed_inr(C["brent"], 90, 94, NOV20) == pytest.approx(8460)
    # regression vs old terminal: aluminium 3236.5 @ 96.8 was Rs397 incl 18% GST
    ex = landed_inr(C["aluminium"], 3236.5, 96.8, NOV20)
    assert ex * 1.18 == pytest.approx(397, abs=1)


def _series(vals, start="2026-11-13"):
    return pd.Series(vals, index=pd.date_range(start, periods=len(vals), freq="D"))


def test_fx_move_flows_into_inr_change_and_gst_is_separate():
    close = _series([100.0, 100.0])
    fx = _series([90.0, 99.0])
    it = process_series(C["brent"], close, fx, date(2026, 11, 14), True)
    assert it["usd_pct_change"] == 0.0 and it["pct_change"] == pytest.approx(10.0)
    g = process_series(C["gold"], _series([3800.0, 3800.0]), _series([93.0, 93.0]), date(2026, 11, 14), False)
    assert g["inr_price_incl_gst"] == pytest.approx(g["inr_price"] * 1.03, rel=1e-4)
    assert g["freshness"] == "EOD"


def test_stale_flag_and_tz_aware_input():
    close = _series([3800.0, 3790.0], "2026-10-06")
    close.index = close.index.tz_localize("America/New_York")
    fx = _series([93.0] * 40, "2026-09-20")
    it = process_series(C["gold"], close, fx, NOV20, False)
    assert it["status"] == "STALE" and it["as_of"] == "2026-10-07"

def test_usd_quote_does_not_backfill_fx_from_future():
    close = _series([80.0, 81.0], "2026-11-13")
    fx = _series([95.0, 96.0], "2026-11-15")
    item = process_series(C["brent"], close, fx, NOV20, False)
    assert item["usd_price"] == 81.0
    assert item["inr_price"] is None
    assert item["fx_used"] is None
    assert item["fx_as_of"] is None
    assert item["inr_change"] is None


def test_fx_provenance_is_the_actual_rate_used_not_later_bar():
    close = _series([80.0, 81.0], "2026-11-13")
    fx = _series([94.0, 95.0, 96.0], "2026-11-13")
    item = process_series(C["brent"], close, fx, NOV20, False)
    assert item["fx_used"] == 95
    assert item["fx_as_of"] == "2026-11-14"
