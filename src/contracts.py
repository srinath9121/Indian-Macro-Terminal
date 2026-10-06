"""
India Intelligence — Canonical Data Contracts & Foundation Models
Phase 1: Canonical schemas, freshness states, provenance, health states, and reconciliation.
"""

from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from typing import Dict, List, Optional, Any, Union


class FreshnessState(str, Enum):
    LIVE = "LIVE"                  # Genuinely streaming or verified sub-minute tick
    DELAYED = "DELAYED"            # Provider explicitly supplies delayed feed (e.g. 15m)
    DAILY = "DAILY"                # Official end-of-day or periodic macro publication
    RECENT = "RECENT"              # Usable cached observation within acceptable tolerance
    STALE = "STALE"                # Tolerance expired; past update deadline
    ERROR = "ERROR"                # Fetch attempt actively failed
    UNAVAILABLE = "UNAVAILABLE"    # No observation exists or not entitled


class QualityState(str, Enum):
    VERIFIED = "VERIFIED"          # Mathematical checks & schema pass
    PROVISIONAL = "PROVISIONAL"    # Ingested, awaiting cross-check or secondary corroboration
    SUSPICIOUS = "SUSPICIOUS"      # Fails internal consistency (e.g. high < low)
    REJECTED = "REJECTED"          # Hard failure, omitted from analytical feeds
    UNKNOWN = "UNKNOWN"            # Uninspected raw payload


class SourceAuthority(str, Enum):
    PRIMARY = "PRIMARY"            # Sovereign, official exchange, central bank
    SECONDARY = "SECONDARY"        # Aggregator, institutional broker, licensed distributor
    ENRICHMENT = "ENRICHMENT"      # Analytical derivation, foreign regulatory data
    REFERENCE = "REFERENCE"        # Static screening, non-guaranteed lookup
    EXPERIMENTAL = "EXPERIMENTAL"  # Unvalidated scraper or experimental feed


class ReconciliationOutcome(str, Enum):
    CONFIRMED = "CONFIRMED"                      # Multiple sources match within tolerance
    MINOR_DISCREPANCY = "MINOR_DISCREPANCY"      # Small divergence (e.g. < 0.25%)
    MATERIAL_DISCREPANCY = "MATERIAL_DISCREPANCY"# Divergence >= threshold; flagged for inspection
    SINGLE_SOURCE = "SINGLE_SOURCE"              # Only one source available
    UNAVAILABLE = "UNAVAILABLE"                  # No sources responded


@dataclass
class ProvenanceRecord:
    source_id: str
    provider: str
    retrieved_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    source_timestamp: Optional[str] = None
    raw_reference: Optional[str] = None
    methodology_version: str = "1.0.0"
    validation_status: QualityState = QualityState.VERIFIED
    notes: Optional[str] = None


@dataclass
class MarketObservation:
    symbol: str
    open: Optional[float]
    high: Optional[float]
    low: Optional[float]
    close: float
    volume: Optional[float]
    timestamp: str
    source_id: str
    provider: str
    observation_time: Optional[str] = None
    adjusted_close: Optional[float] = None
    open_interest: Optional[float] = None
    vwap: Optional[float] = None
    frequency: str = "1D"
    freshness_state: FreshnessState = FreshnessState.RECENT
    quality_state: QualityState = QualityState.VERIFIED
    provenance: Optional[ProvenanceRecord] = None


@dataclass
class MacroObservation:
    indicator_code: str
    indicator_name: str
    value: float
    unit: str
    period: str
    timestamp: str
    source_id: str
    provider: str
    freshness_state: FreshnessState = FreshnessState.DAILY
    quality_state: QualityState = QualityState.VERIFIED
    notes: Optional[str] = None
    provenance: Optional[ProvenanceRecord] = None


@dataclass
class CommodityObservation:
    commodity_id: str
    name: str
    usd_price: float
    inr_landed_price: float
    unit: str
    pct_change: float
    timestamp: str
    source_id: str
    provider: str
    freshness_state: FreshnessState = FreshnessState.DELAYED
    quality_state: QualityState = QualityState.VERIFIED
    provenance: Optional[ProvenanceRecord] = None


@dataclass
class FXObservation:
    pair: str  # e.g. "USD/INR"
    rate: float
    timestamp: str
    source_id: str
    provider: str
    freshness_state: FreshnessState = FreshnessState.RECENT
    quality_state: QualityState = QualityState.VERIFIED
    provenance: Optional[ProvenanceRecord] = None


@dataclass
class FNOObservation:
    symbol: str
    underlying: str
    spot_price: float
    futures_price: float
    basis_points: float
    open_interest: float
    oi_change_pct: float
    pcr: Optional[float]
    iv: Optional[float]
    delivery_pct: Optional[float]
    timestamp: str
    source_id: str
    provider: str
    freshness_state: FreshnessState = FreshnessState.DELAYED
    quality_state: QualityState = QualityState.VERIFIED
    provenance: Optional[ProvenanceRecord] = None


@dataclass
class CompanyObservation:
    symbol: str
    name: str
    sector: str
    pe_ratio: Optional[float] = None
    pb_ratio: Optional[float] = None
    debt_to_equity: Optional[float] = None
    roe_pct: Optional[float] = None
    roce_pct: Optional[float] = None
    timestamp: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    source_id: str = "LOCAL_BASELINE"
    provider: str = "LOCAL_STORE"
    freshness_state: FreshnessState = FreshnessState.DAILY
    quality_state: QualityState = QualityState.VERIFIED
    provenance: Optional[ProvenanceRecord] = None


@dataclass
class NewsEvent:
    event_id: str
    title: str
    url: str
    domain: str
    published_date: str
    country: str
    tone: float
    goldstein: Optional[float] = None
    source_id: str = "GDELT_2_0"
    freshness_state: FreshnessState = FreshnessState.RECENT
    quality_state: QualityState = QualityState.VERIFIED
    provenance: Optional[ProvenanceRecord] = None


@dataclass
class DataSourceStatus:
    source_id: str
    provider_name: str
    last_success: Optional[str] = None
    last_failure: Optional[str] = None
    consecutive_failures: int = 0
    last_http_status: Optional[int] = None
    freshness_state: FreshnessState = FreshnessState.RECENT
    record_count: int = 0
    cache_available: bool = False
    upstream_available: bool = True
    degraded_mode: bool = False
    message: str = "Operational"


@dataclass
class HistoricalFeatureRecord:
    asset: str
    timestamp: str
    feature_name: str
    window: Optional[int] = None
    parameter: Optional[str] = None
    value: Optional[float] = None
    valid_observations: int = 0
    source_data_version: str = "1.0.0"
    calculation_timestamp: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    methodology_version: str = "2.0.0"
    quality_state: QualityState = QualityState.VERIFIED
    benchmark: Optional[str] = None


@dataclass
class PairwiseRelationshipRecord:
    asset_a: str
    asset_b: str
    timestamp: str
    metric: str  # "CORRELATION", "BETA", "EWMA_CORRELATION"
    window: int
    value: Optional[float] = None
    overlap_count: int = 0
    calculation_timestamp: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    methodology_version: str = "2.0.0"
    quality_state: QualityState = QualityState.VERIFIED
    notes: Optional[str] = None


@dataclass
class HistoricalContextSnapshot:
    asset: str
    timestamp: str
    one_day_return: Optional[float] = None
    return_percentile: Optional[float] = None
    sigma_20: Optional[float] = None
    sigma_60: Optional[float] = None
    sigma_252: Optional[float] = None
    beta_20: Optional[float] = None
    beta_60: Optional[float] = None
    beta_252: Optional[float] = None
    benchmark: str = "NIFTY 50"
    correlation_20: Optional[float] = None
    correlation_60: Optional[float] = None
    correlation_252: Optional[float] = None
    ewma_return: Optional[float] = None
    ewma_volatility: Optional[float] = None
    historical_context: str = ""
    valid_observations: int = 0
    methodology_version: str = "2.0.0"

