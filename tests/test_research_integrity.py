"""Regression tests for public research contracts with no network requests."""
from datetime import date
from types import SimpleNamespace
from unittest.mock import patch

import pandas as pd
import pytest

from src.backtest_integrity import completed_history, session_return
from src.investigator_engine import investigator_engine, evidence_retrieval_engine


def test_unanswerable_query_never_emits_the_seeded_macro_case():
    result = SimpleNamespace(results=[], timestamp="2026-12-23T10:00:00Z", known_at_cutoff="2026-12-23")
    with patch.object(evidence_retrieval_engine, "retrieve", return_value=result):
        report = investigator_engine.investigate("unrelated unsupported question")
    assert report["status"] == "INSUFFICIENT_EVIDENCE"
    assert report["evidence"] == []
    assert report["observations"] == report["hypotheses"] == report["timeline"] == []
    assert report["risk"] is None and report["confidence"] is None
    assert "no relevant indexed references" in report["answer"]
    assert "674.2" not in str(report)


def test_investigator_returns_only_actual_query_matches_and_no_factual_grade():
    match = SimpleNamespace(document_id="test-record", citation_id="CIT-test-record-01",
                            known_at="2026-01-01", source_name="Attributed provider",
                            text="Stored text, not independently verified.", relevance_score=0.3)
    result = SimpleNamespace(results=[match], timestamp="2026-12-23T10:00:00Z", known_at_cutoff="2026-12-23")
    with patch.object(evidence_retrieval_engine, "retrieve", return_value=result):
        report = investigator_engine.investigate("another question")
    assert [r["id"] for r in report["evidence"]] == [match.citation_id]
    assert report["evidence"][0]["grade"] == "UNVERIFIED"
    assert report["retrieval"] == {"retrieved": 1, "cited": 0, "discarded": None}
    assert report["assessment"]["confidence"] is None


def test_replay_has_exact_return_horizons_and_no_clamped_zero():
    prices = pd.Series([100.0, 90.0, 110.0])
    assert session_return(prices, 0, 1) == pytest.approx(-10)
    assert session_return(prices, 0, 2) == pytest.approx(10)
    assert session_return(prices, 0, 5) is None
    assert session_return(prices, 2, 1) is None


def test_replay_excludes_current_day_and_refuses_duplicate_or_invalid_bars():
    frame = pd.DataFrame({"Close": [110, 100, 120], "Volume": [30, 20, 40]},
                         index=pd.to_datetime(["2026-12-22", "2026-12-21", "2026-12-23"]))
    history = completed_history(frame, date(2026, 12, 23))
    assert list(history.Close) == [100, 110]
    with pytest.raises(ValueError, match="Duplicate"):
        completed_history(pd.concat([frame, frame.iloc[:1]]), date(2026, 12, 23))
    bad = frame.copy()
    bad.iloc[0, 0] = 0
    with pytest.raises(ValueError, match="Invalid historical Close"):
        completed_history(bad, date(2026, 12, 23))


def test_retrieval_cutoff_filters_future_same_day_references():
    from src.contracts import RetrievalQuery
    from src.retrieval_engine import reference_time
    assert reference_time("2026-10-05T14:00:00+05:30") < reference_time("2026-10-05T09:00:00Z")
    assert reference_time("not a date") is None
    early = evidence_retrieval_engine.retrieve(RetrievalQuery(
        query="VLCC tanker Hormuz transit speed", known_at_cutoff="2026-10-05T09:00:00Z"))
    late = evidence_retrieval_engine.retrieve(RetrievalQuery(
        query="VLCC tanker Hormuz transit speed", known_at_cutoff="2026-10-05T22:00:00Z"))
    assert not any(r.document_id == "DOC_EVD_EV101" for r in early.results)
    assert any(r.document_id == "DOC_EVD_EV101" for r in late.results)
    assert all(r.evidence_state == "UNKNOWN" for r in late.results)


def test_replay_endpoint_provides_assumptions_date_and_exact_horizons():
    import asyncio
    from src import server
    dates = pd.bdate_range("2022-12-01", "2023-01-25")
    prices = [100.0 + i for i in range(len(dates))]
    frame = pd.DataFrame({"Close": prices, "Volume": [50] * len(dates)}, index=dates)
    model = {"score": 12, "decision": "HOLD", "layers": {}}
    ticker = SimpleNamespace(history=lambda **kwargs: frame)
    with patch.object(server, "get_cached", return_value=None), \
         patch.object(server, "set_cached"), \
         patch.object(server.yf, "Ticker", return_value=ticker), \
         patch("src.model_engine.run_model_pipeline", return_value=model):
        report = asyncio.run(server.api_hindenburg_backtest())
    assert report["as_of"] == "2023-01-25"
    assert "fixed macro" in report["methodology"]
    assert "Yahoo Finance" in report["source"]
    assert report["data"][-1]["raw_date"] == report["as_of"]
    event = report["events"][0]
    assert event["drawdown_1d"] != "Unavailable"
    assert event["drawdown_5d"] == event["drawdown_10d"] == "Unavailable"
    assert report["events"][1]["error"] == "No provider observation on this event date"
