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
    EOD = "EOD"                    # Official exchange End-of-Day settlement
    CACHED = "CACHED"              # Cached observation
    RECENT = "RECENT"              # Usable cached observation within acceptable tolerance
    STALE = "STALE"                # Tolerance expired; past update deadline
    ERROR = "ERROR"                # Fetch attempt actively failed
    UNAVAILABLE = "UNAVAILABLE"    # No observation exists or not entitled
    SYNTHETIC_TEST_ONLY = "SYNTHETIC_TEST_ONLY"  # Test fixture / offline mock


class QualityState(str, Enum):
    VERIFIED = "VERIFIED"          # Mathematical checks & schema pass
    PROVISIONAL = "PROVISIONAL"    # Ingested, awaiting cross-check or secondary corroboration
    SUSPICIOUS = "SUSPICIOUS"      # Fails internal consistency (e.g. high < low)
    REJECTED = "REJECTED"          # Hard failure, omitted from analytical feeds
    UNKNOWN = "UNKNOWN"            # Uninspected raw payload
    SYNTHETIC = "SYNTHETIC"        # Fixture / model-generated; never usable as research evidence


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
    z_score: Optional[float] = None
    tail_state: str = "NORMAL"
    tail_percentile: Optional[float] = None
    extreme_move_frequency: Optional[float] = None
    sigma_20: Optional[float] = None
    sigma_60: Optional[float] = None
    sigma_252: Optional[float] = None
    volatility_regime: str = "NORMAL"
    volatility_percentile: Optional[float] = None
    volatility_ratio: Optional[float] = None
    beta_20: Optional[float] = None
    beta_60: Optional[float] = None
    beta_252: Optional[float] = None
    beta_stability: str = "STABLE"
    benchmark: str = "NIFTY 50"
    correlation_20: Optional[float] = None
    correlation_60: Optional[float] = None
    correlation_252: Optional[float] = None
    correlation_stability: str = "NORMAL"
    relationship_regime: str = "NORMAL"
    ewma_return: Optional[float] = None
    ewma_volatility: Optional[float] = None
    historical_context: str = ""
    valid_observations: int = 0
    methodology_version: str = "2.1.0"


# ── PHASE 2.1: RESEARCH-GRADE HISTORICAL INTELLIGENCE CONTRACTS ───────────────

class TailClassification(str, Enum):
    NORMAL = "NORMAL"                      # Between 5th and 95th percentile
    ELEVATED = "ELEVATED"                  # 2.5% to 5% or 95% to 97.5%
    EXTREME = "EXTREME"                    # 1% to 2.5% or 97.5% to 99%
    RARE = "RARE"                          # < 1% or > 99%
    INSUFFICIENT_HISTORY = "INSUFFICIENT_HISTORY"


class VolatilityRegime(str, Enum):
    LOW = "LOW"                            # < 20th percentile
    NORMAL = "NORMAL"                      # 20th to 70th percentile
    ELEVATED = "ELEVATED"                  # 70th to 85th percentile
    HIGH = "HIGH"                          # 85th to 95th percentile
    EXTREME = "EXTREME"                    # > 95th percentile
    INSUFFICIENT_HISTORY = "INSUFFICIENT_HISTORY"


class BetaStabilityState(str, Enum):
    STABLE = "STABLE"                      # Short vs long within normal volatility bounds
    RISING = "RISING"                      # Short-term sensitivity materially above long-term
    FALLING = "FALLING"                    # Short-term sensitivity collapsing below long-term
    UNSTABLE = "UNSTABLE"                  # High dispersion or erratic swings
    INSUFFICIENT_HISTORY = "INSUFFICIENT_HISTORY"


class RelationshipRegimeState(str, Enum):
    NORMAL = "NORMAL"                      # Stable correlation aligned with baseline
    STRENGTHENING = "STRENGTHENING"        # Correlation magnitude significantly expanding
    WEAKENING = "WEAKENING"                # Correlation magnitude significantly degrading
    INVERTED = "INVERTED"                  # Correlation sign reversed with non-trivial magnitude
    UNSTABLE = "UNSTABLE"                  # Volatile rolling correlation
    INSUFFICIENT_HISTORY = "INSUFFICIENT_HISTORY"


class TransmissionEvidenceState(str, Enum):
    OBSERVED = "OBSERVED"                  # Statistically verified contemporaneous co-movement / audited disclosure
    CALCULATED = "CALCULATED"              # Explicitly calculated from disclosed components
    HISTORICALLY_SUPPORTED = "HISTORICALLY_SUPPORTED"  # Significant empirical conditional response
    MODELLED = "MODELLED"                  # Conceptual/structural transmission channel active
    HYPOTHESIS = "HYPOTHESIS"              # Unconfirmed transmission hypothesis
    EXPOSURE_HYPOTHESIS = "EXPOSURE_HYPOTHESIS"
    NOT_MEASURED = "NOT_MEASURED"          # No direct disclosure or empirical measurement available
    WEAK_EVIDENCE = "WEAK_EVIDENCE"        # Relationship statistically noisy or unstable
    CONTRADICTED = "CONTRADICTED"          # Observed move actively diverges from historical transmission
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"
    UNKNOWN = "UNKNOWN"


@dataclass
class TailContextRecord:
    asset: str
    timestamp: str
    return_val: float
    empirical_cdf: float                   # 0.0 to 100.0 rank-based percentile
    z_score: Optional[float] = None        # Gaussian z-score for distribution comparison
    theoretical_normal_cdf: Optional[float] = None
    lower_tail_percentile: float = 5.0
    upper_tail_percentile: float = 95.0
    classification: TailClassification = TailClassification.NORMAL
    extreme_move_frequency: float = 0.0     # % of historical days where |r| >= |r_t|
    sample_size: int = 0
    kurtosis_excess_flag: bool = False
    methodology_version: str = "2.1.0"


@dataclass
class RelationshipStabilityRecord:
    asset_a: str
    asset_b: str
    timestamp: str
    beta_20: Optional[float] = None
    beta_60: Optional[float] = None
    beta_252: Optional[float] = None
    beta_difference_short_long: Optional[float] = None
    beta_ratio_where_valid: Optional[float] = None
    beta_volatility: Optional[float] = None
    beta_percentile: Optional[float] = None
    beta_stability: BetaStabilityState = BetaStabilityState.STABLE
    corr_20: Optional[float] = None
    corr_60: Optional[float] = None
    corr_252: Optional[float] = None
    correlation_change: Optional[float] = None
    correlation_dispersion: Optional[float] = None
    correlation_stability: RelationshipRegimeState = RelationshipRegimeState.NORMAL
    evidence_state: TransmissionEvidenceState = TransmissionEvidenceState.OBSERVED
    sample_size: int = 0
    calculation_timestamp: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    methodology_version: str = "2.1.0"


@dataclass
class RegimeShiftRecord:
    asset: str
    timestamp: str
    feature_affected: str                  # "VOLATILITY", "BETA", "CORRELATION", "RETURN_MEAN"
    previous_regime: str
    current_regime: str
    shift_magnitude: float
    p_value_or_confidence: float
    evidence_window: int
    method: str                            # e.g., "VARIANCE_RATIO_F_TEST", "WELCH_T_TEST", "CUSUM"
    detection_timestamp: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    notes: Optional[str] = None


@dataclass
class HistoricalAnalogueRecord:
    query_asset: str
    target_date: str
    analogue_date: str
    similarity_score: float
    matched_return: float
    matched_volatility_regime: str
    subsequent_1d_return: Optional[float] = None
    subsequent_5d_return: Optional[float] = None
    benchmark_move: Optional[float] = None


# ── PHASE 3: COMMODITY INTELLIGENCE CONTRACTS ──────────────────────────────────

class CommodityCategory(str, Enum):
    ENERGY = "ENERGY"
    PRECIOUS = "PRECIOUS"
    BASE_METALS = "BASE METALS"


class PriceType(str, Enum):
    LAST = "LAST"
    CLOSE = "CLOSE"
    SETTLEMENT = "SETTLEMENT"
    PM_FIX = "PM_FIX"
    AM_FIX = "AM_FIX"
    OFFICIAL_3M = "OFFICIAL_3M"
    CASH = "CASH"
    INDICATIVE_RETAIL = "INDICATIVE_RETAIL"


@dataclass
class CommodityQuote:
    commodity: str
    instrument_id: str
    benchmark: str
    contract: str
    price: float
    currency: str
    unit: str
    price_type: PriceType
    change: float = 0.0
    change_percent: float = 0.0
    change_basis: str = ""
    source_id: str = ""
    provider: str = ""
    source_authority: str = "PRIMARY"
    source_timestamp: str = ""
    retrieval_timestamp: str = ""
    freshness_state: str = "DELAYED"
    market_status: str = "EOD"
    methodology_version: str = "3.0.0"
    epistemic_state: str = "OBSERVED"
    provenance_id: str = ""


class TransmissionRelationshipType(str, Enum):
    PRICE = "PRICE"
    COST = "COST"
    DEMAND = "DEMAND"
    IMPORT = "IMPORT"
    CURRENCY = "CURRENCY"
    INFLATION = "INFLATION"
    MONETARY = "MONETARY"
    SECTOR_EXPOSURE = "SECTOR_EXPOSURE"


@dataclass
class ConversionRecord:
    original_value: float
    original_unit: str
    conversion_formula: str
    conversion_rate: float
    conversion_timestamp: str
    duty_gst_note: str
    landed_duty_pct: float
    gst_pct: float
    unadjusted_inr: float
    landed_cost_inr: float


@dataclass
class CommodityObservationRecord:
    commodity_id: str
    ticker: str
    name: str
    category: str
    timestamp: str
    price_usd: float
    unit_usd: str
    price_inr: float
    unit_inr: str
    fx_rate: float
    fx_timestamp: str
    fx_is_stale: bool
    conversion: ConversionRecord
    source_id: str
    source_timestamp: str
    retrieval_timestamp: str
    freshness_state: str
    quality_state: QualityState = QualityState.VERIFIED
    provenance: Dict[str, Any] = field(default_factory=dict)
    primary_quote: Optional[CommodityQuote] = None
    calculated_inr_quote: Optional[CommodityQuote] = None


@dataclass
class CommodityTransmissionEdge:
    source_node: str
    target_node: str
    mechanism: str
    relationship_type: TransmissionRelationshipType
    current_signal: str
    historical_beta: Optional[float] = None
    recent_beta: Optional[float] = None
    correlation: Optional[float] = None
    stability: str = "STABLE"
    regime: str = "NORMAL"
    evidence_state: TransmissionEvidenceState = TransmissionEvidenceState.OBSERVED
    is_contradicted: bool = False
    sample_size: int = 0
    source_ids: List[str] = field(default_factory=list)
    timestamp: str = field(default_factory=lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d"))


@dataclass
class MarginSqueezeDiagnostic:
    commodity_id: str
    target_sector: str
    target_companies: List[str]
    commodity_1d_change: float
    exposure_sensitivity: str
    estimated_cost_pressure: str
    company_exposure_data_state: str = "NOT_MEASURED"
    evidence_state: TransmissionEvidenceState = TransmissionEvidenceState.OBSERVED
    methodology_note: str = "Actual company-level input-cost exposure unavailable without audited financial disclosures; NOT MEASURED."


@dataclass
class RefineryParityDiagnostic:
    crude_price_usd: float
    status: str = "INSUFFICIENT_DATA"
    required_inputs_missing: List[str] = field(default_factory=lambda: [
        "Singapore complex gross refining margin (GRM)",
        "Naphtha / Petrol / Diesel product crack spreads",
        "Freight and demurrage charter rates"
    ])
    singapore_grm_proxy: Optional[float] = None
    notes: str = "Refining margin proxies require product cracks and shipping freights. Not fabricating synthetic GRM from crude alone."


@dataclass
class CommodityBasketRecord:
    basket_id: str
    basket_name: str
    category: str
    commodities: List[str]
    average_1d_return: Optional[float]
    basket_volatility: Optional[float]
    regime: str
    dominant_driver: Optional[str]
    timestamp: str


# ====================================================================
# PHASE 4: F&O / DERIVATIVE POSITIONING INTELLIGENCE CONTRACTS
# ====================================================================

class OptionType(str, Enum):
    CE = "CE"
    PE = "PE"


class DerivativePositioningState(str, Enum):
    LONG_BUILDUP = "LONG_BUILDUP"
    SHORT_BUILDUP = "SHORT_BUILDUP"
    SHORT_COVERING = "SHORT_COVERING"
    LONG_UNWINDING = "LONG_UNWINDING"
    NEUTRAL_CONSOLIDATION = "NEUTRAL_CONSOLIDATION"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"


class PositioningConfirmationState(str, Enum):
    CONFIRMED = "CONFIRMED"
    PARTIALLY_CONFIRMED = "PARTIALLY_CONFIRMED"
    CONTRADICTED = "CONTRADICTED"
    MIXED = "MIXED"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"


class FOPositioningRegime(str, Enum):
    LOW_ACTIVITY = "LOW_ACTIVITY"
    NORMAL = "NORMAL"
    ELEVATED_POSITIONING = "ELEVATED_POSITIONING"
    HIGH_POSITIONING = "HIGH_POSITIONING"
    EXTREME_POSITIONING = "EXTREME_POSITIONING"
    MIXED = "MIXED"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"


@dataclass
class FuturesContractRecord:
    underlying: str
    contract_id: str
    expiry: str
    days_to_expiry: int
    timestamp: str
    futures_price: float
    spot_price: float
    basis: float
    basis_pct: float
    volume: float
    open_interest: float
    oi_change: float
    oi_change_pct: float
    source_id: str
    freshness: FreshnessState
    quality_state: QualityState = QualityState.VERIFIED
    provenance: Dict[str, Any] = field(default_factory=dict)


@dataclass
class OptionStrikeRecord:
    strike: float
    call_price: Optional[float] = None
    call_oi: float = 0.0
    call_oi_change: float = 0.0
    call_volume: float = 0.0
    call_iv: Optional[float] = None
    put_price: Optional[float] = None
    put_oi: float = 0.0
    put_oi_change: float = 0.0
    put_volume: float = 0.0
    put_iv: Optional[float] = None


@dataclass
class NormalizedOptionChain:
    underlying: str
    spot_price: float
    expiry: str
    days_to_expiry: int
    timestamp: str
    atm_strike: float
    strikes: List[OptionStrikeRecord] = field(default_factory=list)
    total_call_oi: float = 0.0
    total_put_oi: float = 0.0
    total_call_volume: float = 0.0
    total_put_volume: float = 0.0
    oi_pcr: float = 0.0
    volume_pcr: float = 0.0
    pcr_regime: str = "NORMAL"
    max_pain: Optional[float] = None
    top_call_oi_strikes: List[Dict[str, Any]] = field(default_factory=list)
    top_put_oi_strikes: List[Dict[str, Any]] = field(default_factory=list)
    source_id: str = "NSE_OPTIONS_EOD"
    freshness: FreshnessState = FreshnessState.EOD
    quality_state: QualityState = QualityState.VERIFIED
    provenance: Dict[str, Any] = field(default_factory=dict)


@dataclass
class VolatilitySurfaceDiagnostic:
    underlying: str
    expiry: str
    spot_price: float
    atm_strike: float
    atm_call_iv: Optional[float]
    atm_put_iv: Optional[float]
    otm_put_iv_25d: Optional[float]
    otm_call_iv_25d: Optional[float]
    iv_skew: Optional[float]  # OTM Put IV - OTM Call IV (25-delta proxy)
    skew_interpretation: str
    sample_strikes: int
    status: str  # OBSERVED, DERIVED, UNAVAILABLE


@dataclass
class ParticipantPositioningRecord:
    trading_date: str
    participant_category: str  # FII, DII, PRO, CLIENT
    future_index_long: float
    future_index_short: float
    future_stock_long: float
    future_stock_short: float
    option_index_call_long: float
    option_index_call_short: float
    option_index_put_long: float
    option_index_put_short: float
    net_index_future_oi: float
    source_id: str
    freshness: FreshnessState = FreshnessState.EOD
    status: str = "OFFICIALLY_DEFINED_CATEGORY"


@dataclass
class FOPositioningRecord:
    symbol: str
    name: str
    underlying: str
    timestamp: str
    expiry: str
    days_to_expiry: int
    spot: float
    futures_price: float
    price_change_pct: float
    basis: float
    basis_pct: float
    basis_percentile_252: Optional[float]
    total_oi: float
    oi_change_pct: float
    oi_percentile_252: Optional[float]
    oi_change_percentile_252: Optional[float]
    volume: float
    volume_percentile_252: Optional[float]
    oi_pcr: float
    volume_pcr: float
    pcr_percentile_252: Optional[float]
    iv: Optional[float]
    iv_percentile_252: Optional[float]
    iv_skew: Optional[float]
    max_pain: Optional[float]
    delivery_pct: Optional[float]
    delivery_percentile_252: Optional[float]
    delivery_grade: str
    positioning_state: DerivativePositioningState
    confirmation_state: PositioningConfirmationState
    positioning_regime: FOPositioningRegime
    evidence_state: TransmissionEvidenceState
    is_contradicted: bool
    evidence_rationale: str
    hedging_disclaimer: str
    source_id: str
    freshness: FreshnessState
    quality_state: QualityState = QualityState.VERIFIED
    provenance: Dict[str, Any] = field(default_factory=dict)


# ====================================================================
# PHASE 5: CORPORATE FUNDAMENTALS & BALANCE-SHEET TRANSMISSION
# ====================================================================

class FinancialStatementType(str, Enum):
    INCOME_STATEMENT = "INCOME_STATEMENT"
    BALANCE_SHEET = "BALANCE_SHEET"
    CASH_FLOW = "CASH_FLOW"


class AccountingBasis(str, Enum):
    CONSOLIDATED = "CONSOLIDATED"
    STANDALONE = "STANDALONE"


class AuditStatus(str, Enum):
    AUDITED = "AUDITED"
    UNAUDITED_LIMITED_REVIEW = "UNAUDITED_LIMITED_REVIEW"
    UNAUDITED = "UNAUDITED"
    PROVISIONAL = "PROVISIONAL"


class ExposureType(str, Enum):
    FX_DEBT = "FX_DEBT"
    FX_REVENUE = "FX_REVENUE"
    FX_EXPENSE = "FX_EXPENSE"
    COMMODITY_INPUT = "COMMODITY_INPUT"
    COMMODITY_RAW_MATERIAL = "COMMODITY_RAW_MATERIAL"
    COMMODITY_OUTPUT = "COMMODITY_OUTPUT"
    RATE_FLOATING_DEBT = "RATE_FLOATING_DEBT"
    INTEREST_RATE_SENSITIVITY = "INTEREST_RATE_SENSITIVITY"


class FinancialChannelType(str, Enum):
    INPUT_COST = "INPUT_COST"
    REVENUE = "REVENUE"
    REVENUE_REALISATION = "REVENUE_REALISATION"
    FX_TRANSLATION = "FX_TRANSLATION"
    FX_DEBT_SERVICE = "FX_DEBT_SERVICE"
    FX_DEBT_OR_COST = "FX_DEBT_OR_COST"
    INTEREST_COST = "INTEREST_COST"
    FINANCING_BURDEN = "FINANCING_BURDEN"
    WORKING_CAPITAL = "WORKING_CAPITAL"


@dataclass
class CompanyProfileRecord:
    company_id: str
    symbol: str
    name: str
    sector: str
    industry: str
    currency: str = "INR"
    exchange: str = "NSE"
    fiscal_year_end: str = "03-31"
    is_financial: bool = False
    source_id: str = "YAHOO_FINANCE_EOD"
    provenance: Dict[str, Any] = field(default_factory=dict)


@dataclass
class FilingRecord:
    filing_id: str
    company_id: str
    symbol: str
    period_end: str
    publication_date: str
    filing_type: str  # Q1, Q2, Q3, Q4, FY
    accounting_basis: AccountingBasis = AccountingBasis.CONSOLIDATED
    audit_status: AuditStatus = AuditStatus.AUDITED
    source_id: str = "YAHOO_FINANCE_EOD"
    source_url: str = ""
    retrieval_timestamp: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


@dataclass
class FundamentalFactRecord:
    company_id: str
    symbol: str
    period_end: str
    publication_date: str
    statement_type: FinancialStatementType
    accounting_basis: AccountingBasis
    metric_code: str
    value: float
    currency: str = "INR"
    unit: str = "INR_CRORE"
    source_id: str = "YAHOO_FINANCE_EOD"
    known_at: str = ""  # publication_date timestamp enforcing point-in-time guard
    superseded_by: Optional[str] = None


@dataclass
class DerivedFundamentalMetric:
    symbol: str
    metric_code: str
    value: Optional[float]
    period_end: str
    publication_date: str
    formula: str
    evidence_state: TransmissionEvidenceState
    unit: str = ""
    notes: str = ""


@dataclass
class CompanyExposureRecord:
    company_id: str
    symbol: str
    exposure_type: ExposureType
    factor: str  # BRENT, USDINR, REPO_RATE, ALUMINIUM, COPPER
    magnitude: Optional[float]
    unit: str
    direction: str  # POSITIVE, NEGATIVE, NEUTRAL
    hedged_fraction: Optional[float]
    period_end: str
    publication_date: str
    evidence_state: TransmissionEvidenceState
    source_note: str


@dataclass
class CompanyTransmissionEdgeRecord:
    shock_factor: str
    company_id: str
    symbol: str
    financial_channel: FinancialChannelType
    fundamental_target: str
    exposure_evidence: TransmissionEvidenceState
    historical_beta: Optional[float]
    correlation: Optional[float]
    beta_stability: str
    formula_note: str
    as_of: str


@dataclass
class CompanyFundamentalSnapshot:
    symbol: str
    company_id: str
    name: str
    sector: str
    industry: str
    as_of_date: str
    latest_period_end: str
    latest_publication_date: str
    staleness_days: int
    is_financial: bool
    # P&L metrics
    revenue_ttm_cr: Optional[float] = None
    ebitda_ttm_cr: Optional[float] = None
    ebit_ttm_cr: Optional[float] = None
    pat_ttm_cr: Optional[float] = None
    ebitda_margin_pct: Optional[float] = None
    pat_margin_pct: Optional[float] = None
    revenue_growth_yoy_pct: Optional[float] = None
    # Balance sheet
    total_debt_cr: Optional[float] = None
    net_debt_cr: Optional[float] = None
    total_equity_cr: Optional[float] = None
    cash_and_investments_cr: Optional[float] = None
    debt_to_equity: Optional[float] = None
    debt_to_assets: Optional[float] = None
    # Cash flow
    operating_cf_cr: Optional[float] = None
    capex_cr: Optional[float] = None
    free_cash_flow_cr: Optional[float] = None
    # Coverage & Efficiency
    interest_coverage: Optional[float] = None
    roe_pct: Optional[float] = None
    roce_pct: Optional[float] = None
    # Working capital days
    dso_days: Optional[float] = None
    dio_days: Optional[float] = None
    dpo_days: Optional[float] = None
    cash_conversion_cycle_days: Optional[float] = None
    # Valuation context
    pe_ratio: Optional[float] = None
    pb_ratio: Optional[float] = None
    ev_to_ebitda: Optional[float] = None
    # Regimes
    revenue_growth_regime: str = "NORMAL"
    operating_margin_regime: str = "STABLE"
    leverage_regime: str = "STABLE"
    # Disclosed exposures
    exposures: List[CompanyExposureRecord] = field(default_factory=list)
    transmission_edges: List[CompanyTransmissionEdgeRecord] = field(default_factory=list)
    quality_state: QualityState = QualityState.VERIFIED
    source_id: str = "YAHOO_FINANCE_EOD"
    provenance: Dict[str, Any] = field(default_factory=dict)


# ─────────────────────────────────────────────────────
# PHASE 6 — GENERALIZED ANOMALY INTELLIGENCE CONTRACTS
# ─────────────────────────────────────────────────────

class AnomalyCategory(str, Enum):
    PRICE_ANOMALY = "PRICE_ANOMALY"
    VOLUME_ANOMALY = "VOLUME_ANOMALY"
    VOLATILITY_ANOMALY = "VOLATILITY_ANOMALY"
    RELATIVE_PERFORMANCE_ANOMALY = "RELATIVE_PERFORMANCE_ANOMALY"
    FNO_POSITIONING_ANOMALY = "FNO_POSITIONING_ANOMALY"
    FUNDAMENTAL_MARKET_DIVERGENCE = "FUNDAMENTAL_MARKET_DIVERGENCE"
    CROSS_ASSET_DIVERGENCE = "CROSS_ASSET_DIVERGENCE"
    NEWS_MARKET_DIVERGENCE = "NEWS_MARKET_DIVERGENCE"
    REGIME_SHIFT_ANOMALY = "REGIME_SHIFT_ANOMALY"
    MULTI_DIMENSIONAL_ANOMALY = "MULTI_DIMENSIONAL_ANOMALY"
    STANDARD_BOUNDS = "STANDARD_BOUNDS"


class AnomalySeverity(str, Enum):
    INFO = "INFO"
    WATCH = "WATCH"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class DimensionSignalStatus(str, Enum):
    TRIGGERED = "TRIGGERED"
    NORMAL = "NORMAL"
    CONTRADICTING = "CONTRADICTING"
    NOT_APPLICABLE = "NOT_APPLICABLE"
    UNAVAILABLE = "UNAVAILABLE"


@dataclass
class AnomalyEvidenceDimension:
    dimension_name: str
    status: DimensionSignalStatus
    metric_value: Optional[float] = None
    z_score: Optional[float] = None
    evidence_state: TransmissionEvidenceState = TransmissionEvidenceState.CALCULATED
    direction: str = "NEUTRAL"  # POSITIVE, NEGATIVE, NEUTRAL
    details: str = ""
    methodology: str = ""


@dataclass
class AnomalyLifecycle:
    first_detected: str
    last_detected: str
    duration_sessions: int = 1
    occurrence_count: int = 1
    is_persistent: bool = False


@dataclass
class AnomalyCluster:
    cluster_id: str
    cluster_name: str
    timestamp: str
    primary_driver: str
    member_symbols: List[str] = field(default_factory=list)
    cluster_rationale: str = ""
    severity: AnomalySeverity = AnomalySeverity.WATCH
    evidence_state: TransmissionEvidenceState = TransmissionEvidenceState.HISTORICALLY_SUPPORTED


@dataclass
class AlertDensityDiagnostics:
    assets_scanned: int
    anomalies_detected: int
    severe_anomalies_detected: int
    base_rate_pct: float
    severe_rate_pct: float
    alert_density_status: str  # HEALTHY, ELEVATED, DILUTED
    multiple_testing_correction: str  # BENJAMINI_HOCHBERG, BONFERRONI
    effective_alpha: float
    calculated_at: str


@dataclass
class GeneralizedAnomalyRecord:
    symbol: str
    asset_name: str
    sector: str
    timestamp: str
    price: float
    pct_change: float
    anomaly_category: AnomalyCategory
    severity: AnomalySeverity
    action: str  # MONITOR, WATCH, INVESTIGATE
    composite_score: float
    evidence_dimensions: Dict[str, AnomalyEvidenceDimension] = field(default_factory=dict)
    confirming_signals: List[str] = field(default_factory=list)
    contradicting_signals: List[str] = field(default_factory=list)
    unavailable_signals: List[str] = field(default_factory=list)
    lifecycle: Optional[AnomalyLifecycle] = None
    cluster_id: Optional[str] = None
    methodology_version: str = "6.0.0"
    provenance: Dict[str, Any] = field(default_factory=dict)


# ─────────────────────────────────────────────────────
# PHASE 7 — MACRO SCENARIO & SHOCK PROPAGATION CONTRACTS
# ─────────────────────────────────────────────────────

class MacroShockVariable(str, Enum):
    BRENT_CRUDE = "BRENT_CRUDE"
    WTI_CRUDE = "WTI_CRUDE"
    USDINR = "USDINR"
    RBI_POLICY_RATE = "RBI_POLICY_RATE"
    GSEC_YIELD = "GSEC_YIELD"
    NATURAL_GAS = "NATURAL_GAS"
    GOLD = "GOLD"
    COPPER = "COPPER"
    INFLATION = "INFLATION"


class ShockUnit(str, Enum):
    PERCENT = "PERCENT"                    # Relative percentage change (e.g. +20.0%)
    PERCENT_POINTS = "PERCENT_POINTS"      # Percentage point shift (e.g. +1.5 pp)
    ABSOLUTE = "ABSOLUTE"                  # Native currency/unit absolute delta (e.g. +$15.0/bbl)
    BASIS_POINTS = "BASIS_POINTS"          # Basis points for rates/yields (e.g. +100 bps)


class BaselineMethod(str, Enum):
    LATEST_OBSERVED = "LATEST_OBSERVED"    # Most recent EOD/live market observation
    HISTORICAL_AVERAGE = "HISTORICAL_AVERAGE"  # 252-day historical rolling mean
    REGIME_BASELINE = "REGIME_BASELINE"    # Median value during current macro regime
    SELECTED_DATE = "SELECTED_DATE"        # Explicit point-in-time date anchor


class ScenarioHorizon(str, Enum):
    H_1D = "1D"                            # Immediate shock reaction
    H_5D = "5D"                            # Initial repricing cycle
    H_20D = "20D"                          # Medium-term economic transmission
    H_60D = "60D"                          # Quarterly fundamental pass-through


class ScenarioType(str, Enum):
    BASE_CASE = "BASE_CASE"
    UPSIDE_SHOCK = "UPSIDE_SHOCK"
    DOWNSIDE_SHOCK = "DOWNSIDE_SHOCK"
    CUSTOM_SHOCK = "CUSTOM_SHOCK"
    REVERSE_RECOVERY = "REVERSE_RECOVERY"


class UncertaintyLevel(str, Enum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"


class ChannelType(str, Enum):
    DIRECT = "DIRECT"                      # Immediate primary cost/price exposure
    INDIRECT = "INDIRECT"                  # Multi-step economic or policy pass-through


class TransmissionChannelDirection(str, Enum):
    POSITIVE = "POSITIVE"
    NEGATIVE = "NEGATIVE"
    OFFSETTING = "OFFSETTING"
    UNKNOWN = "UNKNOWN"


@dataclass
class ScenarioShockSpecification:
    shock_variable: MacroShockVariable
    shock_value: float
    shock_unit: ShockUnit
    shock_direction: str                   # "UP" or "DOWN"
    baseline_method: BaselineMethod
    baseline_value: float
    shocked_value: float
    absolute_change: float
    percentage_change: float
    native_unit: str
    baseline_timestamp: str
    baseline_source: str


@dataclass
class TransmissionStageRecord:
    stage_number: int                      # Bounded at 1, 2, or 3
    stage_name: str
    mechanism: str
    channel_type: ChannelType
    direction: TransmissionChannelDirection
    evidence_state: TransmissionEvidenceState
    metrics_note: str = ""


@dataclass
class SectorImpactRecord:
    sector: str
    channel: str
    historical_beta: float
    sample_size: int
    window: str
    estimated_return_impact_pct: float
    uncertainty: UncertaintyLevel
    lower_bound_pct: float
    upper_bound_pct: float
    is_direct: bool
    offsetting_factors: List[str] = field(default_factory=list)
    evidence_state: TransmissionEvidenceState = TransmissionEvidenceState.HISTORICALLY_SUPPORTED


@dataclass
class CompanyImpactRecord:
    symbol: str
    name: str
    sector: str
    exposure_magnitude: Optional[float]
    exposure_unit: str
    exposure_direction: str
    financial_channel: str
    fundamental_metric_affected: str
    estimated_fundamental_impact: Optional[float]
    estimated_fundamental_unit: str
    estimated_market_impact_pct: Optional[float]
    lower_bound_pct: Optional[float] = None
    upper_bound_pct: Optional[float] = None
    derivative_positioning_context: Optional[Dict[str, Any]] = None
    anomaly_context: Optional[Dict[str, Any]] = None
    evidence_state: TransmissionEvidenceState = TransmissionEvidenceState.HISTORICALLY_SUPPORTED
    uncertainty: UncertaintyLevel = UncertaintyLevel.MEDIUM
    why_rationale: str = ""


@dataclass
class ScenarioSensitivityPoint:
    shock_magnitude_pct: float
    sector_impacts: Dict[str, float]
    sovereign_drag_note: str


@dataclass
class ScenarioHistoricalAnalogue:
    episode_date: str
    episode_name: str
    actual_shock_pct: float
    actual_sector_outcomes: Dict[str, float]
    model_estimated_pct: float
    directional_agreement: bool


@dataclass
class ScenarioResultRecord:
    scenario_id: str
    scenario_name: str
    created_at: str
    methodology_version: str = "7.0.0"
    shock: Optional[ScenarioShockSpecification] = None
    horizon: ScenarioHorizon = ScenarioHorizon.H_20D
    scenario_type: ScenarioType = ScenarioType.CUSTOM_SHOCK
    assumptions: List[str] = field(default_factory=list)
    model_limitations: List[str] = field(default_factory=list)
    transmission_stages: List[TransmissionStageRecord] = field(default_factory=list)
    sector_impacts: List[SectorImpactRecord] = field(default_factory=list)
    company_impacts: List[CompanyImpactRecord] = field(default_factory=list)
    conflicting_channels: List[str] = field(default_factory=list)
    sensitivity_analysis: List[ScenarioSensitivityPoint] = field(default_factory=list)
    historical_analogues: List[ScenarioHistoricalAnalogue] = field(default_factory=list)
    provenance: Dict[str, Any] = field(default_factory=dict)


# ====================================================================
# PHASE 8: GLOBAL EVENT INTELLIGENCE CONTRACTS
# ====================================================================

class EventTaxonomy(str, Enum):
    MONETARY_POLICY = "MONETARY_POLICY"
    FISCAL_POLICY = "FISCAL_POLICY"
    TRADE_POLICY = "TRADE_POLICY"
    GEOPOLITICAL = "GEOPOLITICAL"
    CONFLICT = "CONFLICT"
    SANCTIONS = "SANCTIONS"
    ELECTION = "ELECTION"
    COMMODITY_SUPPLY = "COMMODITY_SUPPLY"
    COMMODITY_DEMAND = "COMMODITY_DEMAND"
    ENERGY_INFRASTRUCTURE = "ENERGY_INFRASTRUCTURE"
    SHIPPING_LOGISTICS = "SHIPPING_LOGISTICS"
    FINANCIAL_STRESS = "FINANCIAL_STRESS"
    SOVEREIGN_RISK = "SOVEREIGN_RISK"
    BANKING = "BANKING"
    REGULATORY = "REGULATORY"
    NATURAL_DISASTER = "NATURAL_DISASTER"
    CORPORATE_SYSTEMIC = "CORPORATE_SYSTEMIC"
    OTHER = "OTHER"


class EventSubtype(str, Enum):
    RATE_HIKE = "RATE_HIKE"
    RATE_CUT = "RATE_CUT"
    QE = "QE"
    QT = "QT"
    TARIFF_INCREASE = "TARIFF_INCREASE"
    EXPORT_RESTRICTION = "EXPORT_RESTRICTION"
    OIL_SUPPLY_CUT = "OIL_SUPPLY_CUT"
    OIL_PRODUCTION_OUTAGE = "OIL_PRODUCTION_OUTAGE"
    SANCTION = "SANCTION"
    WAR_ESCALATION = "WAR_ESCALATION"
    SHIPPING_ROUTE_DISRUPTION = "SHIPPING_ROUTE_DISRUPTION"
    CREDIT_RATING_ACTION = "CREDIT_RATING_ACTION"
    GENERAL_POLICY = "GENERAL_POLICY"
    UNKNOWN = "UNKNOWN"


class EventNovelty(str, Enum):
    NEW_EVENT = "NEW_EVENT"
    DEVELOPING_EVENT = "DEVELOPING_EVENT"
    REPEATED_REPORTING = "REPEATED_REPORTING"
    ONGOING_EVENT = "ONGOING_EVENT"
    HISTORICAL_EVENT = "HISTORICAL_EVENT"


class EventSeverity(str, Enum):
    INFO = "INFO"
    WATCH = "WATCH"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class EventSourceQuality(str, Enum):
    PRIMARY = "PRIMARY"                          # Central bank, official government ministry, exchange filing
    HIGH_QUALITY_SECONDARY = "HIGH_QUALITY_SECONDARY" # Verified international/domestic wire (Reuters, Bloomberg, PTI)
    SECONDARY = "SECONDARY"                      # Financial press, commercial outlets
    AGGREGATOR = "AGGREGATOR"                    # GDELT, syndication, algorithmic scrapers
    UNKNOWN = "UNKNOWN"


class SourceConsensusState(str, Enum):
    SINGLE_SOURCE = "SINGLE_SOURCE"
    CONSENSUS_CONFIRMED = "CONSENSUS_CONFIRMED"
    DIVERGENT = "DIVERGENT"
    CONFLICTING_SOURCES = "CONFLICTING_SOURCES"
    UNVERIFIED = "UNVERIFIED"


class IndiaRelevanceLevel(str, Enum):
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"
    NONE = "NONE"
    UNKNOWN = "UNKNOWN"


class EventEvidenceState(str, Enum):
    OBSERVED = "OBSERVED"
    EXTRACTED = "EXTRACTED"
    CLASSIFIED = "CLASSIFIED"
    CALCULATED = "CALCULATED"
    HISTORICALLY_SUPPORTED = "HISTORICALLY_SUPPORTED"
    INFERRED = "INFERRED"
    HYPOTHESIS = "HYPOTHESIS"
    CONFLICTING_SOURCES = "CONFLICTING_SOURCES"
    UNVERIFIED = "UNVERIFIED"
    UNAVAILABLE = "UNAVAILABLE"


class EventLifecycleState(str, Enum):
    ONE_OFF = "ONE_OFF"
    DEVELOPING = "DEVELOPING"
    PERSISTENT = "PERSISTENT"
    RESOLVING = "RESOLVING"


@dataclass
class EventSourceCitation:
    source_id: str
    source_name: str
    url: str
    quality: EventSourceQuality = EventSourceQuality.AGGREGATOR
    published_at: Optional[str] = None
    title: str = ""
    domain: str = ""
    tone: float = 0.0
    is_primary: bool = False


@dataclass
class IndiaRelevanceBreakdown:
    level: IndiaRelevanceLevel = IndiaRelevanceLevel.UNKNOWN
    score: float = 0.0
    commodity_linkage: List[str] = field(default_factory=list)
    fx_linkage: List[str] = field(default_factory=list)
    trade_linkage: List[str] = field(default_factory=list)
    policy_linkage: List[str] = field(default_factory=list)
    affected_sectors: List[str] = field(default_factory=list)
    rationale: str = ""
    methodology: str = "Deterministic multi-factor keyword + macro linkage map"


@dataclass
class MarketContextSnapshot:
    brent_return_1d: Optional[float] = None
    usdinr_return_1d: Optional[float] = None
    nifty_return_1d: Optional[float] = None
    vix_level: Optional[float] = None
    gold_return_1d: Optional[float] = None
    observed_timestamp: str = ""
    temporal_co_movement_note: str = ""
    causal_disclaimer: str = "Temporal market co-movement only; does not establish causal attribution."
    evidence_state: str = "OBSERVED"



@dataclass
class StructuredEventRecord:
    event_id: str
    title: str
    description: str
    event_type: EventTaxonomy
    event_subtype: EventSubtype = EventSubtype.UNKNOWN
    novelty: EventNovelty = EventNovelty.NEW_EVENT
    severity: EventSeverity = EventSeverity.INFO
    event_timestamp: str = ""
    first_seen_timestamp: str = ""
    last_seen_timestamp: str = ""
    geography: str = "GLOBAL"
    countries: List[str] = field(default_factory=list)
    entities: List[str] = field(default_factory=list)
    commodities: List[str] = field(default_factory=list)
    currencies: List[str] = field(default_factory=list)
    sectors: List[str] = field(default_factory=list)
    magnitude: Optional[float] = None
    magnitude_unit: Optional[str] = None
    magnitude_basis: Optional[str] = None
    source_count: int = 1
    source_quality: EventSourceQuality = EventSourceQuality.AGGREGATOR
    sources: List[EventSourceCitation] = field(default_factory=list)
    consensus_state: SourceConsensusState = SourceConsensusState.SINGLE_SOURCE
    india_relevance: IndiaRelevanceBreakdown = field(default_factory=IndiaRelevanceBreakdown)
    lifecycle_state: EventLifecycleState = EventLifecycleState.DEVELOPING
    persistence_note: str = ""
    market_context: Optional[MarketContextSnapshot] = None
    anomaly_context: Optional[Dict[str, Any]] = None
    scenario_relevance: Optional[Dict[str, Any]] = None
    historical_analogue: Optional[Dict[str, Any]] = None
    cluster_id: Optional[str] = None
    evidence_state: EventEvidenceState = EventEvidenceState.CLASSIFIED
    freshness: FreshnessState = FreshnessState.RECENT
    methodology_version: str = "8.0.0"
    why_breakdown: Optional[Dict[str, Any]] = None


@dataclass
class EventCluster:
    cluster_id: str
    cluster_name: str
    cluster_type: str
    member_event_ids: List[str] = field(default_factory=list)
    relation_basis: str = ""
    primary_theme: str = ""
    created_at: str = ""


@dataclass
class EventDiagnostics:
    total_events: int = 0
    events_per_category: Dict[str, int] = field(default_factory=dict)
    events_per_source_quality: Dict[str, int] = field(default_factory=dict)
    india_relevant_count: int = 0
    duplicate_articles_filtered: int = 0
    conflict_count: int = 0
    intensity_z_score: Optional[float] = None
    intensity_status: str = "NOT_MEASURED"
    provider_status: str = "NOT_VERIFIED"
    freshness_state: str = "UNAVAILABLE"
    timestamp: str = ""


# ── PHASE 9: CANONICAL INDIA TRANSMISSION ENGINE CONTRACTS ─────────────────

class TransmissionNodeType(str, Enum):
    EVENT = "EVENT"
    CHANNEL = "CHANNEL"
    RESOURCE = "RESOURCE"
    MACRO_VARIABLE = "MACRO_VARIABLE"
    INDIA_EXPOSURE = "INDIA_EXPOSURE"
    SECTOR = "SECTOR"
    COMPANY = "COMPANY"
    ASSET = "ASSET"
    FINANCIAL_VARIABLE = "FINANCIAL_VARIABLE"


class TransmissionChannelType(str, Enum):
    IMPORT_COST = "IMPORT_COST"
    EXPORT_REVENUE = "EXPORT_REVENUE"
    FX_TRANSLATION = "FX_TRANSLATION"
    INPUT_COST = "INPUT_COST"
    INTEREST_COST = "INTEREST_COST"
    DEMAND = "DEMAND"
    INFLATION = "INFLATION"
    LIQUIDITY = "LIQUIDITY"
    CREDIT = "CREDIT"
    TRADE = "TRADE"
    SHIPPING = "SHIPPING"
    SUPPLY_CHAIN = "SUPPLY_CHAIN"
    FISCAL = "FISCAL"
    VALUATION = "VALUATION"
    EARNINGS = "EARNINGS"


class TransmissionDirection(str, Enum):
    POSITIVE = "POSITIVE"
    NEGATIVE = "NEGATIVE"
    MIXED = "MIXED"
    UNKNOWN = "UNKNOWN"


class TransmissionEvidenceHierarchy(str, Enum):
    PRIMARY_DISCLOSURE = "PRIMARY_DISCLOSURE"
    OFFICIAL_MACRO_DATA = "OFFICIAL_MACRO_DATA"
    HISTORICAL_STATISTICAL_EVIDENCE = "HISTORICAL_STATISTICAL_EVIDENCE"
    COMPANY_DISCLOSURE = "COMPANY_DISCLOSURE"
    MODELLED = "MODELLED"
    STRUCTURAL_HYPOTHESIS = "STRUCTURAL_HYPOTHESIS"
    UNKNOWN = "UNKNOWN"


class IndiaExposureLevel(str, Enum):
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"
    UNKNOWN = "UNKNOWN"


class TransmissionChainStatus(str, Enum):
    COMPLETE = "COMPLETE"
    PARTIALLY_SUPPORTED = "PARTIALLY_SUPPORTED"
    PARTIALLY_MEASURED = "PARTIALLY_MEASURED"
    HYPOTHETICAL = "HYPOTHETICAL"
    BROKEN = "BROKEN"
    UNKNOWN = "UNKNOWN"


class TransmissionFailureState(str, Enum):
    DATA_UNAVAILABLE = "DATA_UNAVAILABLE"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"
    BROKEN_CHAIN = "BROKEN_CHAIN"
    CONFLICTING_EVIDENCE = "CONFLICTING_EVIDENCE"
    EXPOSURE_HYPOTHESIS = "EXPOSURE_HYPOTHESIS"
    MODEL_LIMITATION = "MODEL_LIMITATION"
    UNKNOWN = "UNKNOWN"


class CoefficientType(str, Enum):
    HISTORICAL_BETA = "HISTORICAL_BETA"
    ELASTICITY = "ELASTICITY"
    EXPOSURE_SHARE = "EXPOSURE_SHARE"
    ACCOUNTING_PASS_THROUGH = "ACCOUNTING_PASS_THROUGH"
    STRUCTURAL_ESTIMATE = "STRUCTURAL_ESTIMATE"
    NOT_MEASURED = "NOT_MEASURED"


@dataclass
class CanonicalTransmissionNode:
    node_id: str
    node_type: TransmissionNodeType
    name: str
    unit: str = ""
    current_value: Optional[float] = None
    timestamp: str = ""
    evidence_state: str = "OBSERVED"
    source: str = ""
    freshness: FreshnessState = FreshnessState.RECENT
    description: str = ""
    exposure_level: IndiaExposureLevel = IndiaExposureLevel.UNKNOWN


@dataclass
class CanonicalTransmissionEdge:
    edge_id: str
    source_node: str
    target_node: str
    channel_type: TransmissionChannelType
    mechanism: str
    direction: TransmissionDirection
    magnitude: Optional[float] = None
    unit: str = ""
    coefficient: Optional[float] = None
    coefficient_type: CoefficientType = CoefficientType.HISTORICAL_BETA
    sample_size: Optional[int] = None
    historical_window: str = ""
    evidence_state: str = "HISTORICALLY_SUPPORTED"
    source: str = ""
    methodology: str = "Rolling Ordinary Least Squares Beta / Disclosed Statutory Balance Sheet Mix"
    stability: str = "STABLE"
    uncertainty: str = "LOW"
    is_contradicted: bool = False
    offsetting_notes: Optional[str] = None
    regime_dependence: str = "NORMAL"
    created_at: str = ""
    methodology_version: str = "9.0.0"


@dataclass
class TransmissionChainTrace:
    chain_id: str
    event_id: str
    nodes: List[Dict[str, Any]] = field(default_factory=list)
    edges: List[Dict[str, Any]] = field(default_factory=list)
    status: TransmissionChainStatus = TransmissionChainStatus.COMPLETE
    failure_state: Optional[TransmissionFailureState] = None
    broken_link_reason: Optional[str] = None
    offsetting_channels: List[Dict[str, Any]] = field(default_factory=list)
    conflicting_evidence: List[Dict[str, Any]] = field(default_factory=list)
    depth: int = 0
    confidence_summary: Dict[str, Any] = field(default_factory=dict)
    disclaimer: str = "Structural economic mechanism and statistical association. Does not constitute trade or buy/sell recommendation."


@dataclass
class TransmissionLead:
    lead_id: str
    event_id: str
    event_title: str
    channel_type: str
    shock_variable: str
    target_entity: str
    direction: TransmissionDirection
    evidence_state: str
    current_state_anomaly: Optional[Dict[str, Any]] = None
    exposure_summary: str = ""
    historical_sensitivity: Optional[float] = None
    lead_status: str = "RESEARCH_LEAD"  # Strict: never TRADE_SIGNAL
    disclaimer: str = "Macro research lead only. For institutional investigation; not a trade signal."
    created_at: str = ""


@dataclass
class TransmissionInspectorPayload:
    edge_id: str
    source_node: str
    target_node: str
    channel_type: str
    mechanism: str
    direction: str
    coefficient: Optional[float]
    coefficient_type: str
    sample_size: Optional[int]
    historical_window: str
    calculation: str
    raw_evidence: str
    source: str
    source_hierarchy: str
    confidence_interval: Optional[Dict[str, float]]
    stability: str
    uncertainty: str
    caveats: List[str] = field(default_factory=list)
    offsetting_notes: Optional[str] = None
    regime_notes: Optional[str] = None
    methodology_version: str = "9.0.0"


# ====================================================================
# PHASE 10: EVENT -> MARKET REACTION INTELLIGENCE CONTRACTS
# ====================================================================

class MarketOpenState(str, Enum):
    OPEN = "OPEN"
    CLOSED = "CLOSED"
    PRE_MARKET = "PRE_MARKET"
    AFTER_HOURS = "AFTER_HOURS"
    WEEKEND = "WEEKEND"
    HOLIDAY = "HOLIDAY"
    UNKNOWN = "UNKNOWN"


class ReactionWindow(str, Enum):
    PRE_EVENT = "PRE_EVENT"
    T_5M = "T+5m"
    T_15M = "T+15m"
    T_30M = "T+30m"
    T_1H = "T+1h"
    T_1D = "T+1D"
    T_3D = "T+3D"
    T_5D = "T+5D"


class AbnormalityState(str, Enum):
    NORMAL = "NORMAL"
    ELEVATED = "ELEVATED"
    UNUSUAL = "UNUSUAL"
    EXTREME = "EXTREME"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"


class TransmissionAlignment(str, Enum):
    ALIGNED = "ALIGNED"
    PARTIALLY_ALIGNED = "PARTIALLY_ALIGNED"
    DIVERGENT = "DIVERGENT"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"


class ReactionBaselineMethod(str, Enum):
    HISTORICAL_MEAN = "HISTORICAL_MEAN"
    BETA_ADJUSTED = "BETA_ADJUSTED"
    SECTOR_RELATIVE = "SECTOR_RELATIVE"
    MARKET_RELATIVE = "MARKET_RELATIVE"
    ZERO_BASELINE = "ZERO_BASELINE"
    NOT_MEASURED = "NOT_MEASURED"


@dataclass
class CanonicalEventReactionRecord:
    event_id: str
    event_timestamp: str
    event_publication_timestamp: Optional[str] = None
    first_known_to_market_timestamp: Optional[str] = None
    market_date: str = ""
    market_open_closed_state: MarketOpenState = MarketOpenState.UNKNOWN
    market_observation_timestamp: str = ""
    asset_id: str = ""
    asset_type: str = "EQUITY"
    reaction_window: str = "T+1D"
    start_timestamp: str = ""
    end_timestamp: str = ""
    pre_event_price: Optional[float] = None
    post_event_price: Optional[float] = None
    observed_return: Optional[float] = None
    expected_return: Optional[float] = None
    abnormal_return: Optional[float] = None
    cumulative_abnormal_return: Optional[float] = None
    volatility_context: Optional[float] = None
    market_relative_return: Optional[float] = None
    sector_relative_return: Optional[float] = None
    percentile: Optional[float] = None
    sample_size: int = 0
    statistical_method: str = "HISTORICAL_OLS_BASELINE"
    abnormality_state: AbnormalityState = AbnormalityState.NORMAL
    alignment_state: TransmissionAlignment = TransmissionAlignment.INSUFFICIENT_DATA
    evidence_state: str = "CALCULATED"
    confidence: str = "MODERATE"
    confounding_event_count: int = 0
    confounding_event_ids: List[str] = field(default_factory=list)
    source_identifiers: List[str] = field(default_factory=list)
    methodology_version: str = "10.0.0"
    data_frequency: str = "DAILY"
    causal_disclaimer: str = "Observed reaction reflects statistical deviation around event window; does not establish isolated causal attribution."
    provenance: Dict[str, Any] = field(default_factory=dict)


@dataclass
class EventReactionStudyReport:
    study_id: str
    event_id: str
    event_title: str
    event_taxonomy: str
    event_timestamp: str
    market_state_at_event: str
    market_effective_start: str
    expected_transmission: Dict[str, Any] = field(default_factory=dict)
    reactions: List[Dict[str, Any]] = field(default_factory=list)
    cross_market_context: Dict[str, Any] = field(default_factory=dict)
    confounding_events: List[Dict[str, Any]] = field(default_factory=list)
    confounding_event_count: int = 0
    overall_alignment: TransmissionAlignment = TransmissionAlignment.INSUFFICIENT_DATA
    overall_abnormality: AbnormalityState = AbnormalityState.NORMAL
    caveats: List[str] = field(default_factory=list)
    methodology_version: str = "10.0.0"
    timestamp: str = ""


# ====================================================================
# PHASE 11: RISK + RESEARCH EVALUATION CONTRACTS
# ====================================================================

class ResearchVerdict(str, Enum):
    SUPPORTED = "SUPPORTED"
    PARTIALLY_SUPPORTED = "PARTIALLY_SUPPORTED"
    WEAK_EVIDENCE = "WEAK_EVIDENCE"
    REGIME_DEPENDENT = "REGIME_DEPENDENT"
    FRAGILE = "FRAGILE"
    CONTRADICTED = "CONTRADICTED"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"
    NOT_MEASURED = "NOT_MEASURED"


class RobustnessState(str, Enum):
    ROBUST = "ROBUST"
    REGIME_DEPENDENT = "REGIME_DEPENDENT"
    FRAGILE = "FRAGILE"
    CONTRADICTED = "CONTRADICTED"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"


class EvaluationTargetType(str, Enum):
    ANOMALY_INTELLIGENCE = "ANOMALY_INTELLIGENCE"
    EVENT_REACTION = "EVENT_REACTION"
    TRANSMISSION_RELATIONSHIP = "TRANSMISSION_RELATIONSHIP"
    SCENARIO_FRAMEWORK = "SCENARIO_FRAMEWORK"
    ML_DIRECTIONAL_MODEL = "ML_DIRECTIONAL_MODEL"


class MultipleTestingCorrection(str, Enum):
    BONFERRONI = "BONFERRONI"
    BENJAMINI_HOCHBERG = "BENJAMINI_HOCHBERG"
    NONE = "NONE"


class FactualVerificationStatus(str, Enum):
    VERIFIED = "VERIFIED"
    PARTIALLY_VERIFIED = "PARTIALLY_VERIFIED"
    UNVERIFIED = "UNVERIFIED"
    CONTRADICTED = "CONTRADICTED"
    NOT_MEASURED = "NOT_MEASURED"


@dataclass
class ResearchEvaluationRecord:
    evaluation_id: str
    target_type: EvaluationTargetType
    target_id: str
    target_name: str
    hypothesis: str
    data_source: str
    feature_cutoff: str
    train_period: Dict[str, str]
    validation_period: Optional[Dict[str, str]] = None
    test_period: Dict[str, str] = field(default_factory=dict)
    baseline_method: str = "UNCONDITIONAL_HISTORICAL_BASELINE"
    baseline_version: str = "1.0.0"
    sample_size_in_sample: int = 0
    sample_size_out_of_sample: int = 0
    in_sample_metrics: Dict[str, Any] = field(default_factory=dict)
    out_of_sample_metrics: Dict[str, Any] = field(default_factory=dict)
    effect_size: Optional[float] = None
    statistical_test: str = "OLS_T_TEST"
    test_statistic: Optional[float] = None
    p_value: Optional[float] = None
    p_value_adjusted: Optional[float] = None
    confidence_interval: Optional[Dict[str, float]] = None
    multiple_testing_correction: MultipleTestingCorrection = MultipleTestingCorrection.BENJAMINI_HOCHBERG
    robustness_result: RobustnessState = RobustnessState.INSUFFICIENT_DATA
    regime_results: Dict[str, Any] = field(default_factory=dict)
    risk_results: Dict[str, Any] = field(default_factory=dict)
    phase10_methodology_review: Optional[Dict[str, Any]] = None
    research_verdict: ResearchVerdict = ResearchVerdict.NOT_MEASURED
    evidence_state: str = "NOT_MEASURED"
    
    # Methodological Rigor & Separation Fields
    measured_empirical_finding: Optional[str] = None
    hypothesized_economic_mechanism: Optional[str] = None
    statistical_assumptions_and_limitations: List[str] = field(default_factory=list)
    economic_significance_assessment: Optional[str] = None
    
    # External Factual Verification Fields
    factual_verification_status: FactualVerificationStatus = FactualVerificationStatus.NOT_MEASURED
    factual_verification_details: Dict[str, Any] = field(default_factory=dict)

    limitations: List[str] = field(default_factory=list)
    methodology_version: str = "11.0.0"
    provenance: Dict[str, Any] = field(default_factory=dict)
    timestamp: str = ""

    def __post_init__(self):
        if self.research_verdict in (ResearchVerdict.INSUFFICIENT_DATA, ResearchVerdict.NOT_MEASURED):
            self.robustness_result = RobustnessState.INSUFFICIENT_DATA
            self.regime_results = {}
            self.evidence_state = self.research_verdict.value
            self.factual_verification_status = FactualVerificationStatus.NOT_MEASURED
            self.factual_verification_details = {}
            self.measured_empirical_finding = None
            self.economic_significance_assessment = None


@dataclass
class ResearchDeskSummary:
    evaluations: List[Dict[str, Any]] = field(default_factory=list)
    total_evaluations: int = 0
    verdict_breakdown: Dict[str, int] = field(default_factory=dict)
    hypotheses_tested_count: int = 0
    nominally_significant_count: int = 0
    fdr_adjusted_significant_count: int = 0
    robust_count: int = 0
    regime_dependent_count: int = 0
    fragile_count: int = 0
    insufficient_data_count: int = 0
    verified_claims_count: int = 0
    partially_verified_claims_count: int = 0
    unverified_claims_count: int = 0
    methodology_version: str = "11.0.0"
    timestamp: str = ""


# =========================================================================
# PHASE 12: RAG / EVIDENCE RETRIEVAL CONTRACTS
# =========================================================================

class DocumentType(str, Enum):
    GOVERNMENT_RELEASE = "GOVERNMENT_RELEASE"
    CENTRAL_BANK = "CENTRAL_BANK"
    EXCHANGE_FILING = "EXCHANGE_FILING"
    COMPANY_ANNUAL_REPORT = "COMPANY_ANNUAL_REPORT"
    MACRO_STATISTICAL_RELEASE = "MACRO_STATISTICAL_RELEASE"
    VERIFIED_EVENT_RECORD = "VERIFIED_EVENT_RECORD"
    RESEARCH_LEDGER = "RESEARCH_LEDGER"
    SENSOR_TELEMETRY = "SENSOR_TELEMETRY"
    OTHER = "OTHER"


class RetrievalMode(str, Enum):
    LEXICAL = "LEXICAL"
    SEMANTIC = "SEMANTIC"
    HYBRID = "HYBRID"


@dataclass
class EvidenceChunk:
    chunk_id: str
    document_id: str
    chunk_position: int
    heading: str
    text: str
    token_count: int
    char_count: int
    content_hash: str
    metadata: Dict[str, Any] = field(default_factory=dict)


@dataclass
class EvidenceDocument:
    document_id: str
    title: str
    source_id: str
    source_name: str
    source_type: DocumentType
    authority_level: SourceAuthority
    publication_timestamp: str
    document_date: str
    retrieval_timestamp: str
    known_at: str
    language: str = "en"
    content: str = ""
    content_hash: str = ""
    url_or_reference: Optional[str] = None
    document_tags: List[str] = field(default_factory=list)
    entities: List[str] = field(default_factory=list)
    company_ids: List[str] = field(default_factory=list)
    sector_ids: List[str] = field(default_factory=list)
    commodity_ids: List[str] = field(default_factory=list)
    macro_ids: List[str] = field(default_factory=list)
    event_ids: List[str] = field(default_factory=list)
    evidence_state: str = "OBSERVED"
    data_quality: QualityState = QualityState.VERIFIED
    factual_verification_status: FactualVerificationStatus = FactualVerificationStatus.PARTIALLY_VERIFIED
    methodology_version: str = "12.0.0"
    chunks: List[EvidenceChunk] = field(default_factory=list)


@dataclass
class RetrievalFilter:
    source_type: Optional[str] = None
    authority_level: Optional[str] = None
    company_id: Optional[str] = None
    sector_id: Optional[str] = None
    commodity_id: Optional[str] = None
    macro_id: Optional[str] = None
    event_id: Optional[str] = None
    evidence_state: Optional[str] = None
    date_from: Optional[str] = None
    date_to: Optional[str] = None


@dataclass
class RetrievalQuery:
    query: str
    query_timestamp: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    known_at_cutoff: Optional[str] = None
    top_k: int = 5
    retrieval_mode: RetrievalMode = RetrievalMode.HYBRID
    filters: Optional[RetrievalFilter] = None


@dataclass
class RetrievalResultChunk:
    citation_id: str
    document_id: str
    chunk_id: str
    chunk_position: int
    title: str
    source_name: str
    source_type: DocumentType
    authority_level: SourceAuthority
    document_date: str
    known_at: str
    heading: str
    text: str
    evidence_state: str
    relevance_score: float
    lexical_score: float
    semantic_score: float
    authority_boost: float
    component_scores: Dict[str, float] = field(default_factory=dict)
    provenance_chain: List[str] = field(default_factory=list)


@dataclass
class RetrievalDiagnostics:
    total_indexed_documents: int = 0
    total_indexed_chunks: int = 0
    lexical_index_type: str = "SQLITE_FTS5_AND_TFIDF"
    semantic_index_type: str = "TFIDF_COSINE_SIMILARITY"
    point_in_time_enforced: bool = True
    authority_weight: float = 0.20
    lexical_weight: float = 0.40
    semantic_weight: float = 0.40
    evaluation_metrics: Dict[str, Any] = field(default_factory=dict)
    known_limitations: List[str] = field(default_factory=list)
    methodology_version: str = "12.0.0"
    timestamp: str = ""


@dataclass
class RetrievalResponse:
    query_id: str
    query: str
    retrieval_mode: RetrievalMode
    ranking_method: str
    results: List[RetrievalResultChunk] = field(default_factory=list)
    total_retrieved: int = 0
    known_at_cutoff: Optional[str] = None
    diagnostics: Optional[RetrievalDiagnostics] = None
    timestamp: str = ""


# =====================================================================
# PHASE 13: CANONICAL AI INVESTIGATOR CONTRACTS & EPISTEMIC SCHEMA
# =====================================================================

class EpistemicState(str, Enum):
    """
    Epistemic state classification for assertions in investigation briefs.
    Distinguishes observed facts from statistical calculations, historical
    associations, model outputs, inferences, hypotheses, and predictions.
    """
    OBSERVED = "OBSERVED"                          # Directly measured raw market/regulatory fact
    CALCULATED = "CALCULATED"                      # Deterministic mathematical/statistical metric (e.g. z-score, beta)
    HISTORICALLY_ASSOCIATED = "HISTORICALLY_ASSOCIATED" # Empirical co-movement in historical episodes
    MODELLED = "MODELLED"                          # Output of structural/transmission/scenario simulation
    INFERRED = "INFERRED"                          # Deductive/inductive logical connection between facts
    HYPOTHESIS = "HYPOTHESIS"                      # Unverified plausible explanation under test
    PREDICTION = "PREDICTION"                      # Forward-looking expectation or forecast


class InvestigatorToolName(str, Enum):
    """Controlled set of permitted deterministic tools for AI investigator."""
    MARKET_STATE = "MARKET_STATE"
    HISTORICAL_CONTEXT = "HISTORICAL_CONTEXT"
    ANOMALY_SCAN = "ANOMALY_SCAN"
    EVENT_SEARCH = "EVENT_SEARCH"
    EVENT_REACTION = "EVENT_REACTION"
    TRANSMISSION_CHAIN = "TRANSMISSION_CHAIN"
    SCENARIO_ANALYSIS = "SCENARIO_ANALYSIS"
    FUNDAMENTAL_LOOKUP = "FUNDAMENTAL_LOOKUP"
    FNO_LOOKUP = "FNO_LOOKUP"
    RESEARCH_EVALUATION = "RESEARCH_EVALUATION"
    EVIDENCE_RETRIEVAL = "EVIDENCE_RETRIEVAL"
    CONTRADICTION_CHECK = "CONTRADICTION_CHECK"


class InvestigationStepStatus(str, Enum):
    """Execution status for an individual investigation step."""
    SUCCESS = "SUCCESS"
    DATA_UNAVAILABLE = "DATA_UNAVAILABLE"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"
    NOT_MEASURED = "NOT_MEASURED"
    PIT_REJECTED = "PIT_REJECTED"
    FAILED = "FAILED"
    SKIPPED = "SKIPPED"


@dataclass
class InvestigationRequest:
    """Canonical request payload for an analyst investigation."""
    question: str
    cutoff_datetime: Optional[str] = None
    symbols: Optional[List[str]] = None
    sectors: Optional[List[str]] = None
    event_id: Optional[str] = None
    max_steps: int = 8
    mode: str = "DEEP"
    user_metadata: Dict[str, Any] = field(default_factory=dict)


@dataclass
class InvestigationStep:
    """Audit trace item representing a deterministic tool call and its bounded result."""
    step_id: str
    tool_name: str
    purpose: str
    arguments: Dict[str, Any] = field(default_factory=dict)
    status: str = "SUCCESS"
    result_summary: str = ""
    errors: Optional[str] = None
    provenance_references: List[str] = field(default_factory=list)
    epistemic_state: str = "OBSERVED"
    execution_time_ms: float = 0.0
    timestamp: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


@dataclass
class ContradictionItem:
    """Structured record of a counter-hypothesis or conflicting evidence."""
    claim: str
    counter: str
    resolution: str
    state: str = "UNRESOLVED"   # RECONCILED, PARTIAL, UNRESOLVED
    refs: List[str] = field(default_factory=list)
    severity: str = "MEDIUM"    # HIGH, MEDIUM, LOW


@dataclass
class EpistemicStatement:
    """Explicitly classified statement preserving epistemic pedigree."""
    statement: str
    epistemic_state: EpistemicState
    basis: str
    refs: List[str] = field(default_factory=list)


@dataclass
class InvestigationReport:
    """
    Canonical investigation brief produced by the bounded AI Investigator.
    Orchestrates deterministic tools, cites retrieved evidence, tracks contradictions,
    and surfaces yellow debt / epistemic caveats.
    """
    question: str
    answer: str
    key_findings: List[str] = field(default_factory=list)
    evidence: List[Dict[str, Any]] = field(default_factory=list)
    contradictions: List[Dict[str, Any]] = field(default_factory=list)
    uncertainty: List[str] = field(default_factory=list)
    epistemic_states: Dict[str, str] = field(default_factory=dict)
    tool_trace: List[InvestigationStep] = field(default_factory=list)
    limitations: List[str] = field(default_factory=list)
    generated_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    cutoff_datetime: Optional[str] = None
    status: str = "ASSESSED"
    # Institutional terminal workstation presentation fields
    case_title: str = ""
    risk: str = ""
    confidence: str = ""
    transmission: str = ""
    exposure: List[Dict[str, Any]] = field(default_factory=list)
    unknowns: List[str] = field(default_factory=list)
    top_anomalies: List[Dict[str, Any]] = field(default_factory=list)
    hypotheses: List[Dict[str, Any]] = field(default_factory=list)
    steps: List[Dict[str, Any]] = field(default_factory=list)
    observations: List[Dict[str, Any]] = field(default_factory=list)
    timeline: List[Dict[str, Any]] = field(default_factory=list)
    scope: Dict[str, Any] = field(default_factory=dict)
    retrieval: Dict[str, Any] = field(default_factory=dict)
    assessment: Dict[str, Any] = field(default_factory=dict)


# =====================================================================
# PHASE 14: EVIDENCE & PROVENANCE EXPANSION CONTRACTS
# =====================================================================

# Reused existing contracts: SourceAuthority and QualityState
SourceAuthorityLevel = SourceAuthority
DataQualityState = QualityState


class EvidenceState(str, Enum):
    """
    Evidence verification and audit admissibility states.
    """
    VERIFIED = "VERIFIED"
    PARTIALLY_VERIFIED = "PARTIALLY_VERIFIED"
    OBSERVED = "OBSERVED"
    CALCULATED = "CALCULATED"
    MODELLED = "MODELLED"
    INFERRED = "INFERRED"
    UNVERIFIED = "UNVERIFIED"
    UNCONFIRMED = "UNCONFIRMED"
    NOT_MEASURED = "NOT_MEASURED"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"
    CONFLICTING_SOURCES = "CONFLICTING_SOURCES"
    CONTRADICTED = "CONTRADICTED"
    STALE = "STALE"
    UNKNOWN = "UNKNOWN"
    UNAVAILABLE = "UNAVAILABLE"
    SYNTHETIC_TEST_ONLY = "SYNTHETIC_TEST_ONLY"


class EpistemicState(str, Enum):
    """
    Epistemic distinction preserving factual vs derived vs predictive assertions:
    - OBSERVED: Direct factual observation from an authentic primary/secondary feed
    - CALCULATED: Deterministic algebraic derivation (e.g., beta, z-score, PCR)
    - HISTORICALLY_ASSOCIATED: Empirical co-movement observed over historical windows
    - MODELLED: Mathematical simulation or stress-test scenario projection
    - INFERRED: Logical deduction from interconnected facts
    - HYPOTHESIS: Plausible candidate explanation subject to corroboration
    - PREDICTION: Ex-ante forecast of prospective market move
    """
    OBSERVED = "OBSERVED"
    CALCULATED = "CALCULATED"
    HISTORICALLY_ASSOCIATED = "HISTORICALLY_ASSOCIATED"
    MODELLED = "MODELLED"
    INFERRED = "INFERRED"
    HYPOTHESIS = "HYPOTHESIS"
    PREDICTION = "PREDICTION"

# Alias for backwards/test compatibility
EpistemicType = EpistemicState


class PITValidationState(str, Enum):
    """Point-in-Time historical audit validity state."""
    PIT_VALID = "PIT_VALID"          # Strictly known on or before the inquiry cutoff
    PIT_REJECTED = "PIT_REJECTED"    # Published after the cutoff (historical leakage)
    PIT_UNKNOWN = "PIT_UNKNOWN"      # Missing or ambiguous publication timestamp


class ConflictResolutionStatus(str, Enum):
    """Status for conflicting sources or contradictory observations."""
    NO_CONFLICT = "NO_CONFLICT"
    UNRESOLVED = "UNRESOLVED"
    SOURCE_PRIORITY = "SOURCE_PRIORITY"                  # Resolved in favor of higher authority (Primary > Secondary)
    DATA_QUALITY_EXPLANATION = "DATA_QUALITY_EXPLANATION"# Explained by divergence in feed quality or timing
    METHODOLOGY_DIFFERENCE = "METHODOLOGY_DIFFERENCE"    # Divergence due to differing formulas or baselines
    TEMPORAL_DIFFERENCE = "TEMPORAL_DIFFERENCE"          # Divergence due to differing observation times
    RESOLVED_WITH_EVIDENCE = "RESOLVED_WITH_EVIDENCE"    # Resolved by secondary corroborating evidence


class CitationValidationStatus(str, Enum):
    """Validation grade for a factual claim citation."""
    CITATION_EXISTS = "CITATION_EXISTS"                  # Document/Chunk ID exists in the vault
    CITATION_RELEVANT = "CITATION_RELEVANT"              # Document shares entities/topics with claim
    CITATION_SUPPORTS_CLAIM = "CITATION_SUPPORTS_CLAIM"  # Document direction and values corroborate claim
    CITATION_INSUFFICIENT = "CITATION_INSUFFICIENT"      # Citation does not substantiate the assertion


class ProvenanceCompletenessState(str, Enum):
    """Diagnostic rating of lineage audit completeness."""
    FULL = "FULL"              # Source, timestamp, known_at, calculation, inputs, and limitations recorded
    PARTIAL = "PARTIAL"        # Source and known_at recorded, but intermediate calculation or inputs unverified
    INCOMPLETE = "INCOMPLETE"  # Missing source, timestamp, or raw facts
    UNKNOWN = "UNKNOWN"        # Uninspected payload


@dataclass
class CalculationRecord:
    """
    Deterministic calculation ledger record preserving mathematical reproducibility.
    Links derived indicators (beta, z-score, CAR, PCR, elasticity) back to raw input series.
    """
    calculation_id: str
    metric: str
    formula_or_method: str
    parameters: Dict[str, Any] = field(default_factory=dict)
    window: Optional[str] = None
    sample_size: Optional[int] = None
    inputs: List[Dict[str, Any]] = field(default_factory=list)
    missing_data_policy: str = "STRICT_EXCLUSION"
    output_value: Any = None
    output_unit: Optional[str] = None
    methodology_version: str = "14.0.0"
    calculated_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    notes: Optional[str] = None


@dataclass
class ProvenanceConflict:
    """Structured record of a factual divergence between independent data sources."""
    conflict_id: str
    claim_or_metric: str
    source_a: Dict[str, Any]
    source_b: Dict[str, Any]
    value_a: Any
    value_b: Any
    authority_a: SourceAuthority
    authority_b: SourceAuthority
    resolution_status: ConflictResolutionStatus = ConflictResolutionStatus.UNRESOLVED
    resolution_rationale: str = ""
    timestamp: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


@dataclass
class CanonicalProvenanceRecord:
    """
    Canonical Phase 14 Provenance Record linking claims, calculations, raw data, and sources.
    Makes analytical assertions inspectable and reproducible.
    """
    provenance_id: str
    evidence_id: str
    source_id: str
    provider: str
    source_name: str
    claim_id: Optional[str] = None
    source_url: Optional[str] = None
    source_timestamp: str = ""
    retrieval_timestamp: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    known_at: str = ""
    market_timestamp: Optional[str] = None
    publication_timestamp: Optional[str] = None
    fiscal_period: Optional[str] = None
    evidence_state: str = "OBSERVED"
    epistemic_state: EpistemicState = EpistemicState.OBSERVED
    data_quality_state: QualityState = QualityState.VERIFIED
    freshness_state: FreshnessState = FreshnessState.RECENT
    authority_level: SourceAuthority = SourceAuthority.PRIMARY
    calculation_id: Optional[str] = None
    calculation_method: Optional[str] = None
    calculation_parameters: Dict[str, Any] = field(default_factory=dict)
    input_references: List[str] = field(default_factory=list)
    output_value: Optional[Any] = None
    pit_validation_state: PITValidationState = PITValidationState.PIT_VALID
    conflict_references: List[str] = field(default_factory=list)
    conflict_state: ConflictResolutionStatus = ConflictResolutionStatus.NO_CONFLICT
    confidence_score: Optional[float] = None
    uncertainty_notes: Optional[str] = None
    limitations: List[str] = field(default_factory=list)
    methodology_version: str = "14.0.0"
    notes: Optional[str] = None


@dataclass
class ClaimLineage:
    """
    Complete traversed lineage from an intelligence claim down to raw sources:
    CLAIM -> CALCULATION -> INPUTS -> RAW FACTS -> SOURCE
    """
    claim_id: str
    statement: str
    epistemic_state: EpistemicState
    provenance_id: str
    evidence_refs: List[str] = field(default_factory=list)
    calculation: Optional[CalculationRecord] = None
    raw_facts: List[Dict[str, Any]] = field(default_factory=list)
    sources: List[Dict[str, Any]] = field(default_factory=list)
    authority_hierarchy: List[str] = field(default_factory=list)
    pit_status: PITValidationState = PITValidationState.PIT_VALID
    conflicts: List[Dict[str, Any]] = field(default_factory=list)
    citation_status: CitationValidationStatus = CitationValidationStatus.CITATION_SUPPORTS_CLAIM
    completeness: ProvenanceCompletenessState = ProvenanceCompletenessState.FULL
    uncertainty: List[str] = field(default_factory=list)
    limitations: List[str] = field(default_factory=list)
    methodology_version: str = "14.0.0"


@dataclass
class TrustInspectionReport:
    """Institutional audit report produced by the Trust / Why Inspector."""
    target_id: str
    target_type: str                   # CLAIM, EVIDENCE, CALCULATION, ANOMALY, EVENT
    claim_statement: str
    epistemic_state: str
    source_name: str
    source_authority: str
    known_at: str
    data_status: str
    calculation_method: Optional[str] = None
    calculation_inputs: List[Dict[str, Any]] = field(default_factory=list)
    pit_validation: Dict[str, Any] = field(default_factory=dict)
    conflicts: List[Dict[str, Any]] = field(default_factory=list)
    citation_assessment: Dict[str, Any] = field(default_factory=dict)
    completeness: str = "FULL"
    uncertainty: List[str] = field(default_factory=list)
    limitations: List[str] = field(default_factory=list)
    methodology_version: str = "14.0.0"
    generated_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


# ==============================================================================
# PHASE 16: HOME / TERMINAL INTEGRATION CONTRACTS
# ==============================================================================

class SystemHealthLevel(str, Enum):
    HEALTHY = "HEALTHY"
    DEGRADED = "DEGRADED"
    STALE = "STALE"
    ERROR = "ERROR"
    UNAVAILABLE = "UNAVAILABLE"


@dataclass
class SystemHealthReport:
    market_data: SystemHealthLevel = SystemHealthLevel.HEALTHY
    macro: SystemHealthLevel = SystemHealthLevel.HEALTHY
    news: SystemHealthLevel = SystemHealthLevel.HEALTHY
    evidence: SystemHealthLevel = SystemHealthLevel.HEALTHY
    websocket: SystemHealthLevel = SystemHealthLevel.HEALTHY
    provenance: SystemHealthLevel = SystemHealthLevel.HEALTHY
    details: Dict[str, str] = field(default_factory=dict)
    checked_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


@dataclass
class DominantStoryCompanyExposure:
    symbol: str
    name: str
    exposure_channel: str
    evidence_state: str  # CALCULATED, MODELLED
    metric_label: str
    metric_value: Any
    sample_size: Optional[int] = None
    uncertainty: str = ""
    provenance_id: Optional[str] = None
    claim_id: Optional[str] = None


@dataclass
class DominantStoryContradictions:
    status: str  # CONVERGENT, MIXED_EVIDENCE, CONTRADICTED
    supporting_count: int
    contradicting_count: int
    conflicting_items: List[Dict[str, Any]] = field(default_factory=list)
    epistemic_state: str = "OBSERVED"
    notes: str = ""


@dataclass
class DominantStoryMarketReaction:
    benchmark: str
    key_asset: str
    model_used: str  # ZERO_ALPHA_MARKET_MODEL
    window: str      # WINDOW_ABNORMAL_RETURN (e.g. T+1D)
    observed_return: float
    expected_return: float
    abnormal_return: float
    z_score_band: str  # OPERATIONAL_Z_SCORE_BANDS (e.g. 2.8σ)
    historical_rarity: str
    event_alignment: str
    epistemic_state: str = "CALCULATED"


@dataclass
class DominantStoryEvidenceItem:
    evidence_id: str
    title: str
    source_name: str
    source_authority: str  # PRIMARY, SECONDARY, ENRICHMENT
    freshness: str         # LIVE, DAILY, RECENT
    claim_statement: str
    epistemic_state: str   # OBSERVED, CALCULATED
    provenance_id: Optional[str] = None


@dataclass
class DominantIntelligenceStory:
    story_id: str
    ranking_rationale: str  # e.g. "MATERIALITY PRIORITY — HEURISTIC"
    methodology_label: str  # e.g. "HEURISTIC_SYNTHESIS_V1"
    headline: str
    what_happened: Dict[str, Any]      # epistemic_state=OBSERVED, summary, source, timestamp
    why_it_matters: Dict[str, Any]     # epistemic_state=INFERRED, mechanism
    transmission_chain: List[str]      # ["GLOBAL EVENT", "COMMODITY", "IMPORT COST", "INR / INFLATION", "SECTOR", "COMPANY"]
    india_exposure: Dict[str, Any]     # epistemic_state=CALCULATED, headline, metrics
    company_exposures: List[DominantStoryCompanyExposure] = field(default_factory=list)
    market_reaction: Optional[DominantStoryMarketReaction] = None
    evidence_items: List[DominantStoryEvidenceItem] = field(default_factory=list)
    contradictions: Optional[DominantStoryContradictions] = None
    uncertainty: List[str] = field(default_factory=list)
    investigate_context: Dict[str, Any] = field(default_factory=dict)
    provenance_id: Optional[str] = None


@dataclass
class HomeMarketState:
    status: Dict[str, Any]
    indices: Dict[str, Dict[str, Any]]
    volatility: Dict[str, Any]
    fx: Dict[str, Any]
    commodities: List[Dict[str, Any]]
    anomalies_active_count: int
    events_active_count: int
    alert_state: Dict[str, Any]
    overall_freshness: str
    timestamp: str


@dataclass
class HomeActiveAlert:
    id: str
    title: str
    description: str
    priority: str        # MATERIAL, WATCH, DATA_QUALITY
    category: str        # Energy, Macro, Risk, Data
    epistemic_state: str # OBSERVED, CALCULATED, MODELLED
    timestamp: str
    provenance_id: Optional[str] = None


@dataclass
class HomeResearchLead:
    lead_id: str
    headline: str
    category: str        # COMMODITY, F&O, REGIME, CORPORATE, TRANSMISSION
    rationale: str
    epistemic_limitation: str
    carried_debt_phase: str


@dataclass
class HomeSnapshot:
    """
    Canonical Phase 16 Synthesis Contract for Home workstation.
    Synthesizes Market State, Dominant Intelligence, Transmission, Exposure,
    Market Reaction, Evidence, Alerts, Contradictions, and Research Leads.
    """
    generated_at: str
    market_state: HomeMarketState
    dominant_story: DominantIntelligenceStory
    active_alerts: List[HomeActiveAlert]
    transmission_summary: List[Dict[str, Any]]
    exposures: List[Dict[str, Any]]
    market_reaction: Dict[str, Any]
    evidence: List[Dict[str, Any]]
    contradictions: Dict[str, Any]
    research_leads: List[HomeResearchLead]
    freshness: str
    system_health: SystemHealthReport
    provenance: Dict[str, Any]
    methodology_version: str = "16.0.0"














