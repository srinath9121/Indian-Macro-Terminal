"""Local, synthetic fixtures for isolated historical calculation tests.

No real market observations are bundled or downloaded. All fixture rows live in
temporary test-only SQLite databases and represent inputs for algorithm tests,
not measured returns or verified market facts.
"""
import json
import math
import os
from datetime import date, timedelta
from tempfile import TemporaryDirectory

import pytest


def pytest_configure(config):
    # Set before test collection imports src modules (which create singletons).
    # Never let pytest discover or modify a developer's populated database.
    config._baseline_test_dir = TemporaryDirectory(prefix="macro-pytest-")
    config._prior_baseline_db = os.environ.get("BASELINE_DB_PATH")
    os.environ["BASELINE_DB_PATH"] = os.path.join(
        config._baseline_test_dir.name, "baselines.db"
    )


def pytest_unconfigure(config):
    directory = getattr(config, "_baseline_test_dir", None)
    if directory is None:
        return
    if config._prior_baseline_db is None:
        os.environ.pop("BASELINE_DB_PATH", None)
    else:
        os.environ["BASELINE_DB_PATH"] = config._prior_baseline_db
    directory.cleanup()


def synthetic_observations():
    # Fixed weekday schedule spanning the tested pre/post-cutoff windows.
    # It is synthetic, not an assertion about any real exchange calendar.
    day = date(2025, 5, 1)
    days = []
    while day <= date(2026, 10, 2):
        if day.weekday() < 5:
            days.append(day.isoformat())
        day += timedelta(days=1)

    # Deliberately varied trajectories and volatility let the statistical
    # tests exercise non-degenerate regressions, percentile and tail logic.
    symbols = {
        "NIFTY 50": 100, "BPCL": 50, "RELIANCE": 75, "INFY": 60,
        "MARUTI": 70, "JSWSTEEL": 55, "USDINR": 80,
        "BRENT": 40, "WTI": 35, "NATGAS": 3, "GOLD": 700,
        "SILVER": 30, "COPPER": 4, "ALUMINIUM": 120, "ZINC": 90,
    }
    records = []
    for index, (symbol, price) in enumerate(symbols.items()):
        for i, trading_date in enumerate(days):
            previous = price
            wave = math.sin(i * 0.39) + 0.37 * math.cos(i * 0.17)
            phase = math.sin(i * 0.71 + index)
            shock = (0.055 if i % 43 == 0 else -0.045 if i % 34 == 0 else 0)
            scale = 0.005 + (index % 4) * 0.002
            direction = -1 if index % 3 == 1 else 1
            price *= 1 + direction * (scale * wave + shock) + 0.004 * phase
            records.append({
                "symbol": symbol,
                "trading_date": trading_date,
                "open": previous,
                "close": price,
                "high": max(previous, price) * 1.005,
                "low": min(previous, price) * 0.995,
                "volume": 1000 + i * 13 + index * 17,
                "source_id": "TEST_FIXTURE",
                # Simulates a validated input contract in unit tests.
                "quality_state": "VERIFIED",
                "provenance_json": json.dumps({"synthetic_test_fixture": True}),
            })
    return records


@pytest.fixture(scope="module")
def historical_market_fixture(tmp_path_factory):
    """Redirect the existing store singleton for opted-in historical tests."""
    from src.baseline_store import BaselineStore, baseline_store

    db = tmp_path_factory.mktemp("synthetic-history") / "fixture.db"
    store = BaselineStore(str(db))
    records = synthetic_observations()
    assert store.save_market_observations(records) == len(records)
    stamp = "2026-08-20T05:30:00Z"
    assert store.save_structured_event({
        "event_id": "test_fixture_event",
        "title": "Synthetic test-only event",
        "description": "Fictional event for testing reaction calculations",
        "event_type": "COMMODITY_SUPPLY",
        "event_timestamp": stamp,
        "first_seen_timestamp": stamp,
        "last_seen_timestamp": stamp,
        "methodology_version": "8.0.0",
        "freshness": "HISTORICAL",
        "sources": [{
            "source_id": "TEST_FIXTURE",
            "source_name": "Synthetic unit-test event",
            "published_at": stamp,
        }],
    })
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(baseline_store, "db_path", str(db))
        yield store
