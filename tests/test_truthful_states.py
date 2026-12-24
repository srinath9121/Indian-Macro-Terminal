import asyncio
import pytest
from src.baseline_store import baseline_store
from src.contracts import ResearchVerdict, RobustnessState, FactualVerificationStatus
from src.research_engine import research_engine

@pytest.mark.parametrize("count", [0, 80])
def test_event_record_count_is_not_measured_intensity(monkeypatch, count):
    from src.server import get_events_diagnostics
    monkeypatch.setattr(baseline_store, "get_event_diagnostics", lambda: {"total_events": count})
    result = asyncio.run(get_events_diagnostics())
    assert result["total_events"] == count
    assert result["intensity_status"] == "NOT_MEASURED"
    assert result["intensity_z_score"] is None

def test_missing_history_does_not_produce_robust_or_verified_research(monkeypatch):
    monkeypatch.setattr(baseline_store, "get_market_observations", lambda *args, **kwargs: [])
    for result in [research_engine.evaluate_anomaly_intelligence("NIFTY 50"),
                   research_engine.evaluate_transmission_relationship("BRENT", "BPCL")]:
        assert result.research_verdict == ResearchVerdict.INSUFFICIENT_DATA
        assert result.robustness_result == RobustnessState.INSUFFICIENT_DATA
        assert result.factual_verification_status == FactualVerificationStatus.NOT_MEASURED
        assert result.measured_empirical_finding is None
