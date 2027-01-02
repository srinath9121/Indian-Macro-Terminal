"""
India Intelligence — Central Source Registry
Phase 1: Conceptual registry of all Indian and Global providers, capabilities,
rate limits, authentication profiles, and authority levels.
"""

from dataclasses import dataclass, field
from typing import Dict, List, Optional, Any
from src.contracts import SourceAuthority, FreshnessState


@dataclass
class SourceCapability:
    endpoint: str
    asset_class: str
    data_type: str
    frequency: str
    historical_depth: str
    entitlement_required: str
    supported: bool = True
    notes: Optional[str] = None


@dataclass
class SourceRecord:
    source_id: str
    provider_name: str
    domain: str
    geography: str
    asset_classes: List[str]
    data_types: List[str]
    authority_level: SourceAuthority
    role: str
    access_type: str                  # e.g., "REST_HTTP", "WEBSOCKET", "SCRAPER_HTML", "SQLITE"
    authentication_type: str          # e.g., "NONE", "API_KEY", "OAUTH2", "SESSION_COOKIE"
    documented_rate_limit: str        # e.g., "5 req/min", "UNKNOWN", "NOT_DOCUMENTED"
    historical_depth: str             # e.g., "252 days", "20 years", "NOT_VERIFIED"
    frequency: str                    # e.g., "EOD", "15M_DELAYED", "REALTIME_TICK"
    expected_latency: str             # e.g., "< 500ms", "1-2s", "BATCH_DAILY"
    freshness_policy: FreshnessState  # Baseline assumption
    license_status: str               # e.g., "PUBLIC_FREE", "COMMERCIAL_TIER", "PROPRIETARY"
    commercial_use_status: str        # e.g., "PERMITTED", "NON_COMMERCIAL_ONLY", "NOT_VERIFIED"
    reliability_class: str            # e.g., "HIGH_SOVEREIGN", "MEDIUM_PUBLIC_API", "BEST_EFFORT"
    fallback_priority: int            # 1 = primary, 2 = secondary, 3 = tertiary
    validation_strategy: str          # e.g., "OHLC_RANGE_AND_TIME", "HTTP_STATUS_AND_SCHEMA"
    enabled: bool = True
    capabilities: List[SourceCapability] = field(default_factory=list)
    notes: Optional[str] = None


class SourceRegistry:
    """Central catalog of data sources with capability tracking and authority classification."""

    def __init__(self):
        self._sources: Dict[str, SourceRecord] = {}
        self._register_defaults()

    def register_source(self, record: SourceRecord) -> None:
        if record.source_id in self._sources:
            raise ValueError(f"Duplicate source_id rejected: {record.source_id}")
        self._sources[record.source_id] = record

    def get_source(self, source_id: str) -> Optional[SourceRecord]:
        return self._sources.get(source_id)

    def list_sources(self, enabled_only: bool = False) -> List[SourceRecord]:
        if enabled_only:
            return [s for s in self._sources.values() if s.enabled]
        return list(self._sources.values())

    def _register_defaults(self):
        # 1. National Stock Exchange of India (NSE)
        self.register_source(SourceRecord(
            source_id="NSE_INDIA",
            provider_name="National Stock Exchange of India",
            domain="https://www.nseindia.com",
            geography="INDIA",
            asset_classes=["EQUITIES", "INDICES", "FNO", "CURRENCY_DERIVATIVES"],
            data_types=["PRICE_TICKS", "OI", "DELIVERY", "OPTIONS_CHAIN"],
            authority_level=SourceAuthority.PRIMARY,
            role="Primary Indian exchange price and derivatives discovery",
            access_type="SESSION_COOKIE_HTTP",
            authentication_type="SESSION_COOKIE",
            documented_rate_limit="NOT_DOCUMENTED",
            historical_depth="NOT_VERIFIED",
            frequency="15M_DELAYED",
            expected_latency="500ms-1500ms",
            freshness_policy=FreshnessState.DELAYED,
            license_status="PUBLIC_WEB_TERMS",
            commercial_use_status="NOT_VERIFIED",
            reliability_class="MEDIUM_PUBLIC_API",
            fallback_priority=1,
            validation_strategy="OHLC_RANGE_AND_TIME",
            enabled=True,
            capabilities=[
                SourceCapability("/api/marketStatus", "INDICES", "MARKET_HOURS", "SESSION", "CURRENT", "NONE", True),
                SourceCapability("/api/equity-stockIndices", "EQUITIES", "INDEX_CONSTITUENTS", "15M", "CURRENT", "NONE", True),
                SourceCapability("/api/option-chain-indices", "FNO", "OPTION_CHAIN", "15M", "CURRENT", "NONE", True),
            ],
            notes="Public access does not establish redistribution rights; review the exact NSE dataset and terms before public reuse."
        ))

        # 2. Reserve Bank of India (RBI)
        self.register_source(SourceRecord(
            source_id="RBI_OFFICIAL",
            provider_name="Reserve Bank of India",
            domain="https://www.rbi.org.in",
            geography="INDIA",
            asset_classes=["MACRO", "RATES", "SOVEREIGN_DEBT", "FX_RESERVES"],
            data_types=["LAF_LIQUIDITY", "REPO_RATE", "WACR", "FX_RESERVES_USD"],
            authority_level=SourceAuthority.PRIMARY,
            role="Primary sovereign macroeconomic and systemic banking liquidity releases",
            access_type="REST_HTTP_SCRAPING",
            authentication_type="NONE",
            documented_rate_limit="NOT_DOCUMENTED",
            historical_depth="5_YEARS_WEEKLY",
            frequency="DAILY",
            expected_latency="BATCH_DAILY",
            freshness_policy=FreshnessState.DAILY,
            license_status="PUBLIC_GOVERNMENT",
            commercial_use_status="NOT_VERIFIED",
            reliability_class="HIGH_SOVEREIGN",
            fallback_priority=1,
            validation_strategy="NUMERIC_AND_SCHEMA",
            enabled=True,
            capabilities=[
                SourceCapability("rbi.org.in/scripts/BS_PressReleaseDisplay.aspx", "MACRO", "LAF_AUCTION", "DAILY", "1_YEAR", "NONE", True),
                SourceCapability("rbi.org.in/scripts/WSSView.aspx", "MACRO", "FX_RESERVES", "WEEKLY", "5_YEARS", "NONE", True),
            ],
            notes="Official publisher; reuse rights depend on the particular release and applicable terms."
        ))

        # 3. Alpha Vantage
        self.register_source(SourceRecord(
            source_id="ALPHA_VANTAGE",
            provider_name="Alpha Vantage Inc.",
            domain="https://www.alphavantage.co",
            geography="GLOBAL",
            asset_classes=["EQUITIES", "FX", "COMMODITIES", "MACRO"],
            data_types=["TIME_SERIES", "TECHNICAL_INDICATORS", "ECONOMIC_DATA"],
            authority_level=SourceAuthority.SECONDARY,
            role="Global multi-asset secondary historical time-series and FX cross-check",
            access_type="REST_HTTP",
            authentication_type="API_KEY",
            documented_rate_limit="25 req/day (Free tier)",
            historical_depth="20+ years (Global Equities), Compact=100 days",
            frequency="DAILY",
            expected_latency="500ms-1200ms",
            freshness_policy=FreshnessState.DAILY,
            license_status="COMMERCIAL_TIER",
            commercial_use_status="PERMITTED_WITH_TERMS",
            reliability_class="MEDIUM_PUBLIC_API",
            fallback_priority=2,
            validation_strategy="OHLC_RANGE_AND_TIME",
            enabled=True,
            capabilities=[
                SourceCapability("TIME_SERIES_DAILY", "EQUITIES", "DAILY_CANDLES", "DAILY", "20_YEARS", "FREE_TIER", True),
                SourceCapability("FX_DAILY", "FX", "DAILY_EXCHANGE_RATE", "DAILY", "20_YEARS", "FREE_TIER", True),
                SourceCapability("GLOBAL_QUOTE", "EQUITIES", "REALTIME_SNAPSHOT", "REALTIME", "CURRENT", "FREE_TIER", True),
            ],
            notes="Alpha Vantage API adapter configured via ALPHA_VANTAGE_API_KEY. Strictly respects rate-limit budget."
        ))

        # 4. GDELT Project 2.0
        self.register_source(SourceRecord(
            source_id="GDELT_2_0",
            provider_name="The GDELT Project",
            domain="https://www.gdeltproject.org",
            geography="GLOBAL",
            asset_classes=["GEOPOLITICAL", "NEWS", "EVENTS"],
            data_types=["NEWS_TONE", "CONFLICT_EVENTS", "GOLDSTEIN_SCALE"],
            authority_level=SourceAuthority.PRIMARY,
            role="Primary source for its own geopolitical event and sentiment telemetry",
            access_type="REST_HTTP",
            authentication_type="NONE",
            documented_rate_limit="1 req/5s (Subject to dynamic 429 throttling)",
            historical_depth="15_MIN_ROLLING",
            frequency="RECENT",
            expected_latency="1-3s",
            freshness_policy=FreshnessState.RECENT,
            license_status="PUBLIC_OPEN_RESEARCH",
            commercial_use_status="PERMITTED",
            reliability_class="MEDIUM_PUBLIC_API",
            fallback_priority=1,
            validation_strategy="HTTP_STATUS_AND_SCHEMA",
            enabled=True,
            capabilities=[
                SourceCapability("/api/v2/doc/doc", "NEWS", "ARTICLE_LIST", "15M", "3_MONTHS", "NONE", True),
                SourceCapability("/api/v2/geo/geo", "GEOPOLITICAL", "GEO_HEATMAP", "15M", "3_MONTHS", "NONE", True),
            ],
            notes="Must handle HTTP 429 backoff and persistent snapshot fallback."
        ))

        # 5. Yahoo Finance Ecosystem (yfinance)
        self.register_source(SourceRecord(
            source_id="YFINANCE_ECOSYSTEM",
            provider_name="Yahoo Finance / Third-party Library",
            domain="https://finance.yahoo.com",
            geography="GLOBAL",
            asset_classes=["EQUITIES", "INDICES", "COMMODITIES", "FX"],
            data_types=["HISTORICAL_OHLCV", "SPARKLINE_PRICES"],
            authority_level=SourceAuthority.SECONDARY,
            role="Secondary enrichment and historical chart generation",
            access_type="REST_HTTP_SCRAPING",
            authentication_type="NONE",
            documented_rate_limit="NOT_DOCUMENTED",
            historical_depth="MAX_AVAILABLE",
            frequency="DELAYED",
            expected_latency="800ms-2500ms",
            freshness_policy=FreshnessState.DELAYED,
            license_status="TERMS_OF_SERVICE_RESTRICTED",
            commercial_use_status="NOT_VERIFIED",
            reliability_class="BEST_EFFORT",
            fallback_priority=3,
            validation_strategy="OHLC_RANGE_AND_TIME",
            enabled=True,
            notes="Provider data is subject to Yahoo terms; the yfinance project documents personal use only. Public redistribution is not verified."
        ))

        # 6. Angel One SmartAPI (Candidate - Disabled pending user credentials)
        self.register_source(SourceRecord(
            source_id="ANGEL_ONE_SMARTAPI",
            provider_name="Angel One Ltd.",
            domain="https://smartapi.angelbroking.com",
            geography="INDIA",
            asset_classes=["EQUITIES", "FNO", "COMMODITIES", "CURRENCIES"],
            data_types=["HISTORICAL_CANDLES", "MARKET_DEPTH", "ORDER_ROUTING"],
            authority_level=SourceAuthority.SECONDARY,
            role="Indian institutional broker market data adapter",
            access_type="REST_HTTP_WEBSOCKET",
            authentication_type="API_KEY_AND_TOTP",
            documented_rate_limit="3 req/sec, Historical 1 req/sec",
            historical_depth="1_YEAR_INTRADAY",
            frequency="REALTIME_TICK",
            expected_latency="< 200ms",
            freshness_policy=FreshnessState.LIVE,
            license_status="COMMERCIAL_BROKERAGE",
            commercial_use_status="PERMITTED",
            reliability_class="HIGH_SOVEREIGN",
            fallback_priority=2,
            validation_strategy="OHLC_RANGE_AND_TIME",
            enabled=False,
            notes="Requires client_code, api_key, password, and TOTP key. Currently disabled."
        ))

        # 7. FYERS (Candidate - Disabled pending credentials)
        self.register_source(SourceRecord(
            source_id="FYERS_API",
            provider_name="FYERS Securities",
            domain="https://fyers.in/api",
            geography="INDIA",
            asset_classes=["EQUITIES", "FNO", "COMMODITIES"],
            data_types=["HISTORICAL_DATA", "WEBSOCKET_FEED"],
            authority_level=SourceAuthority.SECONDARY,
            role="Indian broker data candidate",
            access_type="REST_HTTP",
            authentication_type="OAUTH2",
            documented_rate_limit="NOT_VERIFIED",
            historical_depth="NOT_VERIFIED",
            frequency="REALTIME_TICK",
            expected_latency="< 300ms",
            freshness_policy=FreshnessState.LIVE,
            license_status="COMMERCIAL_BROKERAGE",
            commercial_use_status="PERMITTED",
            reliability_class="MEDIUM_PUBLIC_API",
            fallback_priority=2,
            validation_strategy="OHLC_RANGE_AND_TIME",
            enabled=False,
            notes="OAuth2 flow required daily. Currently disabled."
        ))

        # 8. Upstox (Candidate - Disabled pending credentials)
        self.register_source(SourceRecord(
            source_id="UPSTOX_API",
            provider_name="Upstox (RKSV Securities)",
            domain="https://upstox.com/developer/api-documentation",
            geography="INDIA",
            asset_classes=["EQUITIES", "FNO", "COMMODITIES"],
            data_types=["INSTRUMENT_KEY_FEED", "HISTORICAL_CANDLES"],
            authority_level=SourceAuthority.SECONDARY,
            role="Indian broker data candidate with instrument-key model",
            access_type="REST_HTTP_WEBSOCKET",
            authentication_type="OAUTH2",
            documented_rate_limit="NOT_VERIFIED",
            historical_depth="NOT_VERIFIED",
            frequency="REALTIME_TICK",
            expected_latency="< 300ms",
            freshness_policy=FreshnessState.LIVE,
            license_status="COMMERCIAL_BROKERAGE",
            commercial_use_status="PERMITTED",
            reliability_class="MEDIUM_PUBLIC_API",
            fallback_priority=2,
            validation_strategy="OHLC_RANGE_AND_TIME",
            enabled=False,
            notes="Requires instrument mapping (e.g. NSE_EQ|INE...). Currently disabled."
        ))

        # 9. StockFit (US / SEC Corporate Intelligence)
        self.register_source(SourceRecord(
            source_id="STOCKFIT_US",
            provider_name="StockFit Intelligence",
            domain="https://stockfit.example",
            geography="UNITED_STATES",
            asset_classes=["US_EQUITIES", "SEC_FILINGS"],
            data_types=["10K_10Q_FUNDAMENTALS", "EXECUTIVE_COMPENSATION"],
            authority_level=SourceAuthority.ENRICHMENT,
            role="US/SEC corporate intelligence enrichment only; never used for Indian stocks",
            access_type="REST_HTTP",
            authentication_type="API_KEY",
            documented_rate_limit="NOT_DOCUMENTED",
            historical_depth="10_YEARS",
            frequency="DAILY",
            expected_latency="1s",
            freshness_policy=FreshnessState.DAILY,
            license_status="COMMERCIAL_TIER",
            commercial_use_status="PERMITTED",
            reliability_class="MEDIUM_PUBLIC_API",
            fallback_priority=3,
            validation_strategy="SCHEMA_VALIDATION",
            enabled=False,
            notes="US SEC coverage only. Strict guardrail: Do NOT use for Indian companies."
        ))

        # 10. Finviz (Screening / Reference)
        self.register_source(SourceRecord(
            source_id="FINVIZ_REFERENCE",
            provider_name="Finviz Financial Visualizations",
            domain="https://finviz.com",
            geography="GLOBAL",
            asset_classes=["US_EQUITIES", "MACRO_MAPS"],
            data_types=["SCREENER_METRICS", "HEATMAPS"],
            authority_level=SourceAuthority.REFERENCE,
            role="Screening and reference only; no core ingestion scraping in Phase 1",
            access_type="WEB_BROWSER_REFERENCE",
            authentication_type="NONE",
            documented_rate_limit="NOT_DOCUMENTED",
            historical_depth="NOT_DOCUMENTED",
            frequency="DAILY",
            expected_latency="N/A",
            freshness_policy=FreshnessState.DAILY,
            license_status="TERMS_OF_SERVICE_RESTRICTED",
            commercial_use_status="NON_COMMERCIAL_ONLY",
            reliability_class="BEST_EFFORT",
            fallback_priority=4,
            validation_strategy="REFERENCE_ONLY",
            enabled=False,
            notes="Registered as REFERENCE only. Direct scraping disallowed in production."
        ))

        # 11. Investing.com (Reference)
        self.register_source(SourceRecord(
            source_id="INVESTING_COM_REFERENCE",
            provider_name="Investing.com",
            domain="https://investing.com",
            geography="GLOBAL",
            asset_classes=["COMMODITIES", "BONDS", "INDICES"],
            data_types=["ECONOMIC_CALENDAR", "GLOBAL_QUOTES"],
            authority_level=SourceAuthority.REFERENCE,
            role="Reference only; no automated scraping into production pipeline",
            access_type="WEB_BROWSER_REFERENCE",
            authentication_type="NONE",
            documented_rate_limit="NOT_DOCUMENTED",
            historical_depth="NOT_DOCUMENTED",
            frequency="DAILY",
            expected_latency="N/A",
            freshness_policy=FreshnessState.DAILY,
            license_status="TERMS_OF_SERVICE_RESTRICTED",
            commercial_use_status="NON_COMMERCIAL_ONLY",
            reliability_class="BEST_EFFORT",
            fallback_priority=4,
            validation_strategy="REFERENCE_ONLY",
            enabled=False,
            notes="Registered as REFERENCE only. Disallowed from production automated ingestion."
        ))


# Global singleton
source_registry = SourceRegistry()
