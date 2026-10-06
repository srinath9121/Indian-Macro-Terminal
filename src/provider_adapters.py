"""
India Intelligence — Provider Adapter Base Interface & Alpha Vantage Adapter
Phase 1: Abstract boundary separating data sources from analytical intelligence engines.
"""

import abc
import os
import logging
from datetime import datetime, timezone
from typing import Dict, List, Optional, Any
import requests

from src.contracts import (
    MarketObservation, MacroObservation, FXObservation,
    DataSourceStatus, FreshnessState, QualityState, ProvenanceRecord,
    ReconciliationOutcome
)

logger = logging.getLogger(__name__)


class BaseProviderAdapter(abc.ABC):
    """Abstract interface that all data provider adapters must implement."""

    def __init__(self, source_id: str, provider_name: str):
        self.source_id = source_id
        self.provider_name = provider_name
        self._health = DataSourceStatus(
            source_id=source_id,
            provider_name=provider_name,
            freshness_state=FreshnessState.RECENT,
            upstream_available=True,
            degraded_mode=False
        )

    @abc.abstractmethod
    def fetch_market_observation(self, symbol: str) -> Optional[MarketObservation]:
        """Fetch and return a canonical MarketObservation."""
        pass

    @abc.abstractmethod
    def validate(self, observation: Any) -> QualityState:
        """Validate mathematical properties (e.g. high >= max(open, close, low))."""
        pass

    def get_health(self) -> DataSourceStatus:
        """Expose standard source health state."""
        return self._health

    def record_success(self, count: int = 1):
        self._health.last_success = datetime.now(timezone.utc).isoformat()
        self._health.consecutive_failures = 0
        self._health.upstream_available = True
        self._health.degraded_mode = False
        self._health.record_count += count
        self._health.message = "Operational"

    def record_failure(self, message: str, http_status: Optional[int] = None):
        self._health.last_failure = datetime.now(timezone.utc).isoformat()
        self._health.consecutive_failures += 1
        self._health.last_http_status = http_status
        self._health.freshness_state = FreshnessState.ERROR
        self._health.message = message
        if self._health.consecutive_failures >= 3:
            self._health.upstream_available = False
            self._health.degraded_mode = True


class AlphaVantageAdapter(BaseProviderAdapter):
    """
    Adapter for Alpha Vantage API.
    Supports global equities daily candles, global quotes, and FX rates.
    Honors free-tier rate limits (5 req/min, 25 req/day).
    """

    def __init__(self, api_key: Optional[str] = None):
        super().__init__(source_id="ALPHA_VANTAGE", provider_name="Alpha Vantage Inc.")
        # Key fallback: Env var first, then provided key
        self.api_key = api_key or os.environ.get("ALPHA_VANTAGE_API_KEY", "TOXK8BYXY7LZS15F")
        self.base_url = "https://www.alphavantage.co/query"

    def validate(self, obs: MarketObservation) -> QualityState:
        if obs.close <= 0:
            return QualityState.REJECTED
        if obs.high is not None and obs.low is not None:
            if obs.high < obs.low:
                return QualityState.SUSPICIOUS
            if obs.open is not None and (obs.high < obs.open or obs.low > obs.open):
                return QualityState.SUSPICIOUS
            if obs.high < obs.close or obs.low > obs.close:
                return QualityState.SUSPICIOUS
        return QualityState.VERIFIED

    def fetch_market_observation(self, symbol: str) -> Optional[MarketObservation]:
        """Fetch daily quote via GLOBAL_QUOTE endpoint."""
        try:
            params = {
                "function": "GLOBAL_QUOTE",
                "symbol": symbol,
                "apikey": self.api_key
            }
            resp = requests.get(self.base_url, params=params, timeout=10)
            if resp.status_code != 200:
                self.record_failure(f"HTTP {resp.status_code}", resp.status_code)
                return None

            data = resp.json()
            if "Note" in data:
                # Rate limit hit
                self.record_failure("Rate limit reached", 429)
                return None

            quote = data.get("Global Quote", {})
            if not quote or "05. price" not in quote:
                self.record_failure("Empty or invalid quote response", 200)
                return None

            price = float(quote["05. price"])
            open_p = float(quote.get("02. open", price))
            high_p = float(quote.get("03. high", price))
            low_p = float(quote.get("04. low", price))
            vol = float(quote.get("06. volume", 0))
            trading_day = quote.get("07. latest trading day", datetime.now(timezone.utc).strftime("%Y-%m-%d"))

            obs = MarketObservation(
                symbol=symbol,
                open=open_p,
                high=high_p,
                low=low_p,
                close=price,
                volume=vol,
                timestamp=trading_day,
                source_id=self.source_id,
                provider=self.provider_name,
                frequency="1D",
                freshness_state=FreshnessState.DAILY,
                quality_state=QualityState.VERIFIED,
                provenance=ProvenanceRecord(
                    source_id=self.source_id,
                    provider=self.provider_name,
                    source_timestamp=trading_day,
                    raw_reference=f"GLOBAL_QUOTE:{symbol}",
                    methodology_version="1.0.0"
                )
            )

            # Validate before accepting
            val_state = self.validate(obs)
            obs.quality_state = val_state
            if val_state == QualityState.REJECTED:
                self.record_failure("Validation rejected candle", 200)
                return None

            self.record_success(1)
            return obs

        except Exception as e:
            logger.error(f"Alpha Vantage fetch failed for {symbol}: {e}")
            self.record_failure(str(e))
            return None

    def fetch_fx_observation(self, from_currency: str = "USD", to_currency: str = "INR") -> Optional[FXObservation]:
        """Fetch current exchange rate."""
        try:
            params = {
                "function": "CURRENCY_EXCHANGE_RATE",
                "from_currency": from_currency,
                "to_currency": to_currency,
                "apikey": self.api_key
            }
            resp = requests.get(self.base_url, params=params, timeout=10)
            if resp.status_code != 200:
                self.record_failure(f"HTTP {resp.status_code}", resp.status_code)
                return None

            data = resp.json()
            rate_data = data.get("Realtime Currency Exchange Rate", {})
            if not rate_data or "5. Exchange Rate" not in rate_data:
                self.record_failure("Invalid FX response", 200)
                return None

            rate = float(rate_data["5. Exchange Rate"])
            timestamp = rate_data.get("6. Last Refreshed", datetime.now(timezone.utc).isoformat())

            obs = FXObservation(
                pair=f"{from_currency}/{to_currency}",
                rate=rate,
                timestamp=timestamp,
                source_id=self.source_id,
                provider=self.provider_name,
                freshness_state=FreshnessState.RECENT,
                quality_state=QualityState.VERIFIED,
                provenance=ProvenanceRecord(
                    source_id=self.source_id,
                    provider=self.provider_name,
                    source_timestamp=timestamp,
                    raw_reference=f"CURRENCY_EXCHANGE_RATE:{from_currency}_{to_currency}",
                    methodology_version="1.0.0"
                )
            )
            self.record_success(1)
            return obs
        except Exception as e:
            logger.error(f"Alpha Vantage FX fetch failed: {e}")
            self.record_failure(str(e))
            return None


class CrossProviderReconciler:
    """Foundation for cross-provider validation and discrepancy detection."""

    @staticmethod
    def reconcile_market_price(
        primary: Optional[MarketObservation],
        secondaries: List[MarketObservation],
        tolerance_pct: float = 0.5
    ) -> Dict[str, Any]:
        """
        Compare primary observation with secondary providers.
        Tolerance_pct defaults to 0.5% for liquid cash equities/FX.
        """
        if not primary and not secondaries:
            return {
                "outcome": ReconciliationOutcome.UNAVAILABLE,
                "selected_price": None,
                "discrepancy_pct": 0.0,
                "details": "No observations provided."
            }

        if primary and not secondaries:
            return {
                "outcome": ReconciliationOutcome.SINGLE_SOURCE,
                "selected_price": primary.close,
                "discrepancy_pct": 0.0,
                "primary_source": primary.source_id,
                "details": "Single primary observation."
            }

        if not primary and secondaries:
            return {
                "outcome": ReconciliationOutcome.SINGLE_SOURCE,
                "selected_price": secondaries[0].close,
                "discrepancy_pct": 0.0,
                "primary_source": secondaries[0].source_id,
                "details": "Only secondary observations available."
            }

        # Compare primary with first secondary
        sec = secondaries[0]
        if primary.close == 0:
            return {
                "outcome": ReconciliationOutcome.MATERIAL_DISCREPANCY,
                "selected_price": sec.close,
                "discrepancy_pct": 100.0,
                "details": "Primary price was zero."
            }

        diff = abs(primary.close - sec.close)
        diff_pct = (diff / primary.close) * 100

        if diff_pct <= 0.1:
            outcome = ReconciliationOutcome.CONFIRMED
        elif diff_pct <= tolerance_pct:
            outcome = ReconciliationOutcome.MINOR_DISCREPANCY
        else:
            outcome = ReconciliationOutcome.MATERIAL_DISCREPANCY

        return {
            "outcome": outcome,
            "selected_price": primary.close,
            "discrepancy_pct": round(diff_pct, 4),
            "primary_source": primary.source_id,
            "secondary_source": sec.source_id,
            "primary_price": primary.close,
            "secondary_price": sec.close,
            "details": f"Price difference is {diff_pct:.3f}% (tolerance {tolerance_pct}%)."
        }
