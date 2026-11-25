from datetime import datetime
from unittest.mock import patch

from src.server import IST, market_status


def _mock_now(year, month, day, hour, minute):
    return datetime(year, month, day, hour, minute, 0, tzinfo=IST)


def test_market_status_open_weekday():
    with patch("src.server.datetime") as mock_dt:
        mock_dt.now.return_value = _mock_now(2026, 11, 25, 10, 30)  # Wednesday 10:30 IST
        res = market_status()
        assert res["is_open"] is True
        assert res["status"].startswith("OPEN")
        assert res["color"] == "green"


def test_market_status_closed_before_and_after_hours():
    with patch("src.server.datetime") as mock_dt:
        mock_dt.now.return_value = _mock_now(2026, 11, 25, 9, 5)  # Pre-market
        res_pre = market_status()
        assert res_pre["is_open"] is False
        assert res_pre["status"] == "CLOSED"

        mock_dt.now.return_value = _mock_now(2026, 11, 25, 20, 3)  # Post-close
        res_post = market_status()
        assert res_post["is_open"] is False
        assert res_post["status"] == "CLOSED"


def test_market_status_weekend():
    with patch("src.server.datetime") as mock_dt:
        mock_dt.now.return_value = _mock_now(2026, 11, 28, 12, 0)  # Saturday
        res = market_status()
        assert res["is_open"] is False
        assert res["status"] == "WEEKEND"
        assert res["color"] == "grey"


def test_market_status_nse_holiday_2026():
    with patch("src.server.datetime") as mock_dt:
        mock_dt.now.return_value = _mock_now(2026, 12, 25, 11, 0)  # Christmas (Friday)
        res = market_status()
        assert res["is_open"] is False
        assert res["status"].startswith("HOLIDAY")
        assert "Christmas" in res["status"]
