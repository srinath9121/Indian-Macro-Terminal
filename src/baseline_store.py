"""
India Strategic Economic & Market Intelligence Terminal — Baseline Store
Local lightweight SQLite persistence for 6-12 month statistical distribution baselines.

Implements Phase 1 & Phase 4 requirements:
  - Rolling mean, standard deviation (sigma), beta, and fundamental metrics
  - Sector baselines extension: NIFTY 50, NIFTY IT, NIFTY BANK, NIFTY AUTO
  - Versioned metadata table: calculation_date, record_count, methodology_version
  - Idempotent EOD batch update pipeline: transactional execution, stale rejection
"""

import sqlite3
import os
import json
import logging
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Dict, List, Any, Optional

logger = logging.getLogger(__name__)

DB_PATH = os.environ.get(
    "BASELINE_DB_PATH",
    os.path.join(os.path.dirname(__file__), "../data/baselines.db"),
)


class BaselineStore:
    def __init__(self, db_path: str = DB_PATH):
        self.db_path = db_path
        if self.db_path != ":memory:":
            os.makedirs(os.path.dirname(self.db_path), exist_ok=True)
        self._init_db()
        self._seed_default_baselines()

    @contextmanager
    def _get_conn(self):
        conn = sqlite3.connect(self.db_path, timeout=30.0)
        try:
            try:
                conn.execute("PRAGMA journal_mode=WAL;")
            except sqlite3.OperationalError:
                pass
            conn.execute("PRAGMA synchronous=NORMAL;")
            conn.execute("PRAGMA busy_timeout=5000;")
            yield conn
        finally:
            conn.close()

    def _init_db(self):
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS asset_baselines (
                    symbol TEXT PRIMARY KEY,
                    category TEXT,
                    window_days INTEGER,
                    mean_return REAL,
                    sigma_return REAL,
                    mean_volume REAL,
                    sigma_volume REAL,
                    beta REAL,
                    pe_ratio REAL,
                    pb_ratio REAL,
                    debt_to_equity REAL,
                    roe_pct REAL,
                    roce_pct REAL,
                    methodology_version TEXT DEFAULT '1.0.0',
                    last_updated TEXT
                )
            """)
            # Schema migration for existing databases created before Phase 1
            cursor.execute("PRAGMA table_info(asset_baselines)")
            columns = [c[1] for c in cursor.fetchall()]
            if "methodology_version" not in columns:
                cursor.execute("ALTER TABLE asset_baselines ADD COLUMN methodology_version TEXT DEFAULT '1.0.0'")

            cursor.execute("""
                CREATE TABLE IF NOT EXISTS baseline_run_metadata (
                    run_id TEXT PRIMARY KEY,
                    trading_date TEXT,
                    source_id TEXT,
                    records_updated INTEGER,
                    methodology_version TEXT,
                    execution_timestamp TEXT,
                    status TEXT,
                    notes TEXT
                )
            """)

            # Phase 2: Historical observations repository
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS market_observations_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    symbol TEXT NOT NULL,
                    trading_date TEXT NOT NULL,
                    open REAL,
                    high REAL,
                    low REAL,
                    close REAL NOT NULL,
                    volume REAL,
                    source_id TEXT DEFAULT 'NSE_INDIA',
                    quality_state TEXT DEFAULT 'VERIFIED',
                    provenance_json TEXT,
                    UNIQUE(symbol, trading_date)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_obs_sym_date ON market_observations_history(symbol, trading_date)")

            # Phase 2: Historical feature store (point-in-time)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS historical_features (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    asset TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    feature_name TEXT NOT NULL,
                    window INTEGER,
                    parameter TEXT,
                    value REAL,
                    valid_observations INTEGER DEFAULT 0,
                    source_data_version TEXT DEFAULT '1.0.0',
                    calculation_timestamp TEXT NOT NULL,
                    methodology_version TEXT DEFAULT '2.0.0',
                    quality_state TEXT DEFAULT 'VERIFIED',
                    benchmark TEXT,
                    UNIQUE(asset, timestamp, feature_name, window, parameter)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_feat_asset_ts ON historical_features(asset, timestamp)")

            # Phase 2: Pairwise relationships store (rolling beta & correlation)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS pairwise_relationships (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    asset_a TEXT NOT NULL,
                    asset_b TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    metric TEXT NOT NULL,
                    window INTEGER NOT NULL,
                    value REAL,
                    overlap_count INTEGER DEFAULT 0,
                    calculation_timestamp TEXT NOT NULL,
                    methodology_version TEXT DEFAULT '2.0.0',
                    quality_state TEXT DEFAULT 'VERIFIED',
                    notes TEXT,
                    UNIQUE(asset_a, asset_b, timestamp, metric, window)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_pair_lookup ON pairwise_relationships(asset_a, asset_b, timestamp)")

            # Phase 2.1: Relationship stability history (beta stability & correlation regimes)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS relationship_stability_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    asset_a TEXT NOT NULL,
                    asset_b TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    beta_20 REAL,
                    beta_60 REAL,
                    beta_252 REAL,
                    beta_difference REAL,
                    beta_ratio REAL,
                    beta_volatility REAL,
                    beta_percentile REAL,
                    beta_stability TEXT NOT NULL DEFAULT 'STABLE',
                    corr_20 REAL,
                    corr_60 REAL,
                    corr_252 REAL,
                    correlation_change REAL,
                    correlation_dispersion REAL,
                    correlation_stability TEXT NOT NULL DEFAULT 'NORMAL',
                    evidence_state TEXT NOT NULL DEFAULT 'OBSERVED',
                    sample_size INTEGER DEFAULT 0,
                    calculation_timestamp TEXT NOT NULL,
                    UNIQUE(asset_a, asset_b, timestamp)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_rel_stab_pair ON relationship_stability_history(asset_a, asset_b, timestamp)")

            # Phase 2.1: Regime shift history (volatility & relationship transitions)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS regime_shift_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    asset TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    feature_affected TEXT NOT NULL,
                    previous_regime TEXT,
                    current_regime TEXT,
                    shift_magnitude REAL,
                    p_value_or_confidence REAL,
                    evidence_window INTEGER,
                    method TEXT NOT NULL,
                    detection_timestamp TEXT NOT NULL,
                    notes TEXT,
                    UNIQUE(asset, timestamp, feature_affected, method)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_regime_asset ON regime_shift_history(asset, timestamp)")

            # Phase 3: Commodity observations repository (with full provenance and unit conversion audit)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS commodity_observations_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    commodity_id TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    price_usd REAL NOT NULL,
                    unit_usd TEXT NOT NULL,
                    price_inr REAL NOT NULL,
                    unit_inr TEXT NOT NULL,
                    fx_rate REAL NOT NULL,
                    fx_timestamp TEXT NOT NULL,
                    fx_is_stale INTEGER DEFAULT 0,
                    original_value REAL NOT NULL,
                    original_unit TEXT NOT NULL,
                    conversion_formula TEXT NOT NULL,
                    duty_gst_note TEXT,
                    landed_cost_inr REAL,
                    source_id TEXT DEFAULT 'YAHOO_FINANCE_EOD',
                    source_timestamp TEXT,
                    retrieval_timestamp TEXT,
                    freshness_state TEXT DEFAULT 'EOD',
                    quality_state TEXT DEFAULT 'VERIFIED',
                    provenance_json TEXT,
                    UNIQUE(commodity_id, timestamp)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_comm_obs_id_ts ON commodity_observations_history(commodity_id, timestamp)")

            # Phase 3: Commodity transmission edges (analytical edge model)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS commodity_transmission_edges (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    source_commodity TEXT NOT NULL,
                    target_node TEXT NOT NULL,
                    mechanism TEXT NOT NULL,
                    relationship_type TEXT NOT NULL,
                    current_signal TEXT,
                    historical_beta REAL,
                    recent_beta REAL,
                    correlation REAL,
                    stability TEXT DEFAULT 'STABLE',
                    regime TEXT DEFAULT 'NORMAL',
                    evidence_state TEXT DEFAULT 'OBSERVED',
                    is_contradicted INTEGER DEFAULT 0,
                    sample_size INTEGER DEFAULT 0,
                    timestamp TEXT NOT NULL,
                    UNIQUE(source_commodity, target_node, timestamp)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_comm_edge_lookup ON commodity_transmission_edges(source_commodity, target_node)")

            # Phase 4: Futures observations history
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS futures_observations_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    underlying TEXT NOT NULL,
                    contract_id TEXT NOT NULL,
                    expiry TEXT NOT NULL,
                    days_to_expiry INTEGER DEFAULT 0,
                    timestamp TEXT NOT NULL,
                    futures_price REAL NOT NULL,
                    spot_price REAL NOT NULL,
                    basis REAL NOT NULL,
                    basis_pct REAL NOT NULL,
                    volume REAL DEFAULT 0,
                    open_interest REAL DEFAULT 0,
                    oi_change REAL DEFAULT 0,
                    oi_change_pct REAL DEFAULT 0,
                    source_id TEXT DEFAULT 'NSE_FUTURES_EOD',
                    freshness_state TEXT DEFAULT 'EOD',
                    quality_state TEXT DEFAULT 'VERIFIED',
                    provenance_json TEXT,
                    UNIQUE(underlying, expiry, timestamp)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_fut_obs_lookup ON futures_observations_history(underlying, expiry, timestamp)")

            # Phase 4: Option chain observations history
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS option_chain_observations_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    underlying TEXT NOT NULL,
                    expiry TEXT NOT NULL,
                    strike REAL NOT NULL,
                    timestamp TEXT NOT NULL,
                    call_price REAL,
                    call_oi REAL DEFAULT 0,
                    call_oi_change REAL DEFAULT 0,
                    call_volume REAL DEFAULT 0,
                    call_iv REAL,
                    put_price REAL,
                    put_oi REAL DEFAULT 0,
                    put_oi_change REAL DEFAULT 0,
                    put_volume REAL DEFAULT 0,
                    put_iv REAL,
                    source_id TEXT DEFAULT 'NSE_OPTIONS_EOD',
                    quality_state TEXT DEFAULT 'VERIFIED',
                    UNIQUE(underlying, expiry, strike, timestamp)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_opt_obs_lookup ON option_chain_observations_history(underlying, expiry, timestamp)")

            # Phase 4: Participant positioning history (FII, DII, Pro, Client)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS participant_positioning_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    trading_date TEXT NOT NULL,
                    participant_category TEXT NOT NULL,
                    future_index_long REAL DEFAULT 0,
                    future_index_short REAL DEFAULT 0,
                    future_stock_long REAL DEFAULT 0,
                    future_stock_short REAL DEFAULT 0,
                    option_index_call_long REAL DEFAULT 0,
                    option_index_call_short REAL DEFAULT 0,
                    option_index_put_long REAL DEFAULT 0,
                    option_index_put_short REAL DEFAULT 0,
                    net_index_future_oi REAL DEFAULT 0,
                    source_id TEXT DEFAULT 'NSE_PARTICIPANT_OI',
                    quality_state TEXT DEFAULT 'VERIFIED',
                    UNIQUE(trading_date, participant_category)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_part_pos_lookup ON participant_positioning_history(trading_date, participant_category)")

            # Phase 4: Derived positioning features history
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS fo_positioning_features_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    symbol TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    expiry TEXT NOT NULL,
                    spot REAL NOT NULL,
                    futures_price REAL NOT NULL,
                    basis REAL NOT NULL,
                    basis_pct REAL NOT NULL,
                    basis_percentile_252 REAL,
                    total_oi REAL NOT NULL,
                    oi_change_pct REAL NOT NULL,
                    oi_percentile_252 REAL,
                    oi_change_percentile_252 REAL,
                    volume REAL NOT NULL,
                    volume_percentile_252 REAL,
                    oi_pcr REAL NOT NULL,
                    volume_pcr REAL NOT NULL,
                    pcr_percentile_252 REAL,
                    iv REAL,
                    iv_percentile_252 REAL,
                    iv_skew REAL,
                    max_pain REAL,
                    delivery_pct REAL,
                    delivery_percentile_252 REAL,
                    positioning_state TEXT NOT NULL,
                    confirmation_state TEXT NOT NULL,
                    positioning_regime TEXT NOT NULL,
                    evidence_state TEXT NOT NULL,
                    is_contradicted INTEGER DEFAULT 0,
                    evidence_rationale TEXT,
                    source_id TEXT DEFAULT 'NSE_DERIVATIVES',
                    UNIQUE(symbol, timestamp)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_fo_pos_feat_lookup ON fo_positioning_features_history(symbol, timestamp)")

            # Phase 5: Company profiles
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS company_profiles (
                    company_id TEXT PRIMARY KEY,
                    symbol TEXT NOT NULL UNIQUE,
                    name TEXT NOT NULL,
                    sector TEXT NOT NULL,
                    industry TEXT NOT NULL,
                    currency TEXT DEFAULT 'INR',
                    exchange TEXT DEFAULT 'NSE',
                    fiscal_year_end TEXT DEFAULT '03-31',
                    is_financial INTEGER DEFAULT 0,
                    source_id TEXT DEFAULT 'YAHOO_FINANCE_EOD',
                    provenance_json TEXT
                )
            """)

            # Phase 5: Company filings (Point-in-Time anchor)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS company_filings (
                    filing_id TEXT PRIMARY KEY,
                    company_id TEXT NOT NULL,
                    symbol TEXT NOT NULL,
                    period_end TEXT NOT NULL,
                    publication_date TEXT NOT NULL,
                    filing_type TEXT NOT NULL,
                    accounting_basis TEXT DEFAULT 'CONSOLIDATED',
                    audit_status TEXT DEFAULT 'AUDITED',
                    source_id TEXT DEFAULT 'YAHOO_FINANCE_EOD',
                    source_url TEXT,
                    retrieval_timestamp TEXT,
                    UNIQUE(company_id, period_end, accounting_basis)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_filings_lookup ON company_filings(symbol, period_end, publication_date)")

            # Phase 5: Fundamental facts history (Immutable, PIT with known_at)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS fundamental_facts_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    company_id TEXT NOT NULL,
                    symbol TEXT NOT NULL,
                    period_end TEXT NOT NULL,
                    publication_date TEXT NOT NULL,
                    known_at TEXT NOT NULL,
                    statement_type TEXT NOT NULL,
                    accounting_basis TEXT NOT NULL,
                    metric_code TEXT NOT NULL,
                    value REAL NOT NULL,
                    currency TEXT DEFAULT 'INR',
                    unit TEXT DEFAULT 'INR_CRORE',
                    source_id TEXT DEFAULT 'YAHOO_FINANCE_EOD',
                    superseded_by TEXT,
                    UNIQUE(company_id, period_end, accounting_basis, metric_code, publication_date)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_facts_pit_lookup ON fundamental_facts_history(symbol, metric_code, known_at)")

            # Phase 5: Company exposure disclosures
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS company_exposures_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    company_id TEXT NOT NULL,
                    symbol TEXT NOT NULL,
                    exposure_type TEXT NOT NULL,
                    factor TEXT NOT NULL,
                    magnitude REAL,
                    unit TEXT,
                    direction TEXT DEFAULT 'NEUTRAL',
                    hedged_fraction REAL,
                    period_end TEXT NOT NULL,
                    publication_date TEXT NOT NULL,
                    evidence_state TEXT DEFAULT 'OBSERVED',
                    source_note TEXT,
                    UNIQUE(company_id, exposure_type, factor, period_end)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_exp_sym_factor ON company_exposures_history(symbol, factor)")

            # Phase 5: Company transmission edges
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS company_transmission_edges_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    shock_factor TEXT NOT NULL,
                    company_id TEXT NOT NULL,
                    symbol TEXT NOT NULL,
                    financial_channel TEXT NOT NULL,
                    fundamental_target TEXT NOT NULL,
                    exposure_evidence TEXT DEFAULT 'OBSERVED',
                    historical_beta REAL,
                    correlation REAL,
                    beta_stability TEXT DEFAULT 'STABLE',
                    formula_note TEXT,
                    as_of TEXT NOT NULL,
                    UNIQUE(shock_factor, symbol, financial_channel, as_of)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_ctx_sym_factor ON company_transmission_edges_history(symbol, shock_factor)")

            # Phase 6: Anomaly Events History
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS anomaly_events_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    symbol TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    anomaly_category TEXT NOT NULL,
                    severity TEXT NOT NULL,
                    action TEXT NOT NULL,
                    composite_score REAL NOT NULL,
                    price REAL NOT NULL,
                    pct_change REAL NOT NULL,
                    evidence_groups_json TEXT NOT NULL,
                    confirming_signals_json TEXT NOT NULL,
                    contradicting_signals_json TEXT NOT NULL,
                    unavailable_signals_json TEXT NOT NULL,
                    is_persistent INTEGER DEFAULT 0,
                    duration_sessions INTEGER DEFAULT 1,
                    occurrence_count INTEGER DEFAULT 1,
                    cluster_id TEXT,
                    methodology_version TEXT DEFAULT '6.0.0',
                    provenance_json TEXT,
                    UNIQUE(symbol, timestamp)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_anom_sym_ts ON anomaly_events_history(symbol, timestamp)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_anom_sev_ts ON anomaly_events_history(severity, timestamp)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_anom_cat ON anomaly_events_history(anomaly_category)")

            # Phase 6: Anomaly Clusters History
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS anomaly_clusters_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    cluster_id TEXT NOT NULL,
                    cluster_name TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    primary_driver TEXT NOT NULL,
                    member_symbols_json TEXT NOT NULL,
                    cluster_rationale TEXT NOT NULL,
                    severity TEXT NOT NULL,
                    evidence_state TEXT DEFAULT 'HISTORICALLY_SUPPORTED',
                    UNIQUE(cluster_id, timestamp)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_anom_cluster_ts ON anomaly_clusters_history(cluster_id, timestamp)")

            # Phase 6: Anomaly Lifecycle Tracker
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS anomaly_lifecycle_tracker (
                    symbol TEXT PRIMARY KEY,
                    first_detected TEXT NOT NULL,
                    last_detected TEXT NOT NULL,
                    duration_sessions INTEGER DEFAULT 1,
                    occurrence_count INTEGER DEFAULT 1,
                    is_currently_anomalous INTEGER DEFAULT 1,
                    latest_severity TEXT NOT NULL,
                    latest_category TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
            """)

            # Phase 7: Macro Scenario Definitions History
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS scenario_definitions_history (
                    scenario_id TEXT PRIMARY KEY,
                    scenario_name TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    methodology_version TEXT DEFAULT '7.0.0',
                    shock_variable TEXT NOT NULL,
                    shock_value REAL NOT NULL,
                    shock_unit TEXT NOT NULL,
                    baseline_method TEXT NOT NULL,
                    baseline_value REAL NOT NULL,
                    shocked_value REAL NOT NULL,
                    horizon TEXT NOT NULL,
                    scenario_type TEXT NOT NULL,
                    assumptions_json TEXT NOT NULL,
                    provenance_json TEXT
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_scn_var_ts ON scenario_definitions_history(shock_variable, created_at)")

            # Phase 7: Macro Scenario Runs History
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS scenario_runs_history (
                    run_id TEXT PRIMARY KEY,
                    scenario_id TEXT NOT NULL,
                    executed_at TEXT NOT NULL,
                    summary_impact_json TEXT NOT NULL,
                    sector_results_json TEXT NOT NULL,
                    company_results_json TEXT NOT NULL,
                    stages_json TEXT NOT NULL,
                    sensitivity_json TEXT NOT NULL,
                    analogues_json TEXT NOT NULL,
                    methodology_version TEXT DEFAULT '7.0.0'
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_scn_run_id ON scenario_runs_history(scenario_id, executed_at)")

            # Phase 8: Global Events History
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS global_events_history (
                    event_id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    description TEXT,
                    event_type TEXT NOT NULL,
                    event_subtype TEXT DEFAULT 'UNKNOWN',
                    novelty TEXT DEFAULT 'NEW_EVENT',
                    severity TEXT DEFAULT 'INFO',
                    event_timestamp TEXT,
                    first_seen_timestamp TEXT,
                    last_seen_timestamp TEXT,
                    geography TEXT DEFAULT 'GLOBAL',
                    countries_json TEXT,
                    entities_json TEXT,
                    commodities_json TEXT,
                    currencies_json TEXT,
                    sectors_json TEXT,
                    magnitude REAL,
                    magnitude_unit TEXT,
                    magnitude_basis TEXT,
                    source_count INTEGER DEFAULT 1,
                    source_quality TEXT DEFAULT 'AGGREGATOR',
                    consensus_state TEXT DEFAULT 'SINGLE_SOURCE',
                    india_relevance_level TEXT DEFAULT 'UNKNOWN',
                    india_relevance_score REAL DEFAULT 0.0,
                    india_relevance_json TEXT,
                    lifecycle_state TEXT DEFAULT 'DEVELOPING',
                    persistence_note TEXT,
                    market_context_json TEXT,
                    anomaly_context_json TEXT,
                    scenario_relevance_json TEXT,
                    historical_analogue_json TEXT,
                    cluster_id TEXT,
                    evidence_state TEXT DEFAULT 'CLASSIFIED',
                    freshness TEXT DEFAULT 'RECENT',
                    methodology_version TEXT DEFAULT '8.0.0',
                    why_breakdown_json TEXT,
                    created_at TEXT NOT NULL
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_evt_ts ON global_events_history(event_timestamp)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_evt_type ON global_events_history(event_type)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_evt_india ON global_events_history(india_relevance_level)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_evt_sev ON global_events_history(severity)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_evt_cluster ON global_events_history(cluster_id)")

            # Phase 8: Event Sources History
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS event_sources_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    event_id TEXT NOT NULL,
                    source_id TEXT NOT NULL,
                    source_name TEXT NOT NULL,
                    url TEXT,
                    quality TEXT DEFAULT 'AGGREGATOR',
                    published_at TEXT,
                    title TEXT,
                    domain TEXT,
                    tone REAL DEFAULT 0.0,
                    is_primary INTEGER DEFAULT 0
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_evt_src_evtid ON event_sources_history(event_id)")

            # Phase 8: Event Clusters History
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS event_clusters_history (
                    cluster_id TEXT PRIMARY KEY,
                    cluster_name TEXT NOT NULL,
                    cluster_type TEXT NOT NULL,
                    member_event_ids_json TEXT NOT NULL,
                    relation_basis TEXT,
                    primary_theme TEXT,
                    created_at TEXT NOT NULL
                )
            """)

            # Phase 9: Canonical Transmission Engine Graph & Leads
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS transmission_nodes (
                    node_id TEXT PRIMARY KEY,
                    node_type TEXT NOT NULL,
                    name TEXT NOT NULL,
                    unit TEXT,
                    current_value REAL,
                    timestamp TEXT,
                    evidence_state TEXT NOT NULL,
                    source TEXT,
                    freshness TEXT,
                    description TEXT,
                    exposure_level TEXT
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_trans_node_type ON transmission_nodes(node_type)")

            cursor.execute("""
                CREATE TABLE IF NOT EXISTS transmission_edges (
                    edge_id TEXT PRIMARY KEY,
                    source_node TEXT NOT NULL,
                    target_node TEXT NOT NULL,
                    channel_type TEXT NOT NULL,
                    mechanism TEXT NOT NULL,
                    direction TEXT NOT NULL,
                    magnitude REAL,
                    unit TEXT,
                    coefficient REAL,
                    coefficient_type TEXT,
                    sample_size INTEGER,
                    historical_window TEXT,
                    evidence_state TEXT NOT NULL,
                    source TEXT,
                    methodology TEXT,
                    stability TEXT,
                    uncertainty TEXT,
                    is_contradicted INTEGER DEFAULT 0,
                    offsetting_notes TEXT,
                    regime_dependence TEXT,
                    created_at TEXT NOT NULL,
                    methodology_version TEXT NOT NULL
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_trans_edge_src ON transmission_edges(source_node)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_trans_edge_tgt ON transmission_edges(target_node)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_trans_edge_chan ON transmission_edges(channel_type)")

            cursor.execute("""
                CREATE TABLE IF NOT EXISTS transmission_leads_history (
                    lead_id TEXT PRIMARY KEY,
                    event_id TEXT NOT NULL,
                    event_title TEXT NOT NULL,
                    channel_type TEXT NOT NULL,
                    shock_variable TEXT NOT NULL,
                    target_entity TEXT NOT NULL,
                    direction TEXT NOT NULL,
                    evidence_state TEXT NOT NULL,
                    current_state_anomaly_json TEXT,
                    exposure_summary TEXT,
                    historical_sensitivity REAL,
                    lead_status TEXT NOT NULL,
                    disclaimer TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_trans_lead_evt ON transmission_leads_history(event_id)")

            conn.commit()


    def _seed_default_baselines(self):
        """Pre-populates verified 252-day historical statistical and fundamental baselines including sector benchmarks."""
        defaults = [
            # Corporates
            ("ADANIPORTS", "INFRA", 252, 0.08, 1.55, 12000000, 4200000, 1.25, 28.4, 3.8, 1.45, 14.8, 12.2),
            ("ADANIENT", "INCUBATOR", 252, 0.12, 2.10, 3400000, 1500000, 1.45, 78.5, 7.2, 1.95, 11.2, 9.8),
            ("ADANIPOWER", "UTILITIES", 252, 0.15, 2.30, 85000000, 24000000, 1.30, 14.2, 2.8, 1.10, 21.4, 18.6),
            ("TATAMOTORS", "AUTO", 252, 0.10, 1.40, 18000000, 5600000, 1.15, 12.8, 3.4, 0.82, 28.5, 22.4),
            ("BPCL", "ENERGY", 252, 0.05, 1.60, 24000000, 7800000, 1.10, 9.4, 1.8, 0.95, 19.2, 16.5),
            ("HDFCBANK", "BANKING", 252, 0.03, 0.95, 28000000, 8900000, 1.05, 18.2, 2.6, 6.80, 15.4, 14.2),
            ("ICICIBANK", "BANKING", 252, 0.06, 1.05, 14000000, 4800000, 1.10, 17.5, 3.1, 5.90, 18.2, 16.8),
            ("RELIANCE", "ENERGY_CONGL", 252, 0.04, 1.10, 8240000, 2500000, 0.95, 24.6, 2.2, 0.42, 9.8, 10.4),
            ("TCS", "IT", 252, 0.04, 0.90, 4200000, 1200000, 0.75, 27.8, 12.4, 0.02, 48.5, 54.2),
            ("INFY", "IT", 252, 0.03, 1.10, 6500000, 2100000, 0.85, 23.4, 6.8, 0.05, 31.2, 36.4),
            ("JSWSTEEL", "METALS", 252, 0.02, 1.45, 9200000, 3100000, 1.20, 22.1, 2.4, 1.35, 12.4, 11.8),
            
            # Benchmarks & Sectors (Section 18 extension)
            ("NIFTY 50", "INDEX", 252, 0.05, 0.75, 250000000, 65000000, 1.00, 22.8, 3.9, 0.0, 14.5, 15.0),
            ("NIFTY IT", "SECTOR_INDEX", 252, 0.06, 1.15, 45000000, 18000000, 0.88, 28.2, 7.8, 0.05, 36.4, 42.1),
            ("NIFTY BANK", "SECTOR_INDEX", 252, 0.04, 1.05, 120000000, 42000000, 1.12, 16.4, 2.4, 6.20, 16.8, 15.4),
            ("NIFTY AUTO", "SECTOR_INDEX", 252, 0.07, 1.25, 38000000, 14000000, 1.05, 24.5, 4.2, 0.75, 21.2, 19.8),
            
            # Macro / Global
            ("BRENT", "COMMODITY", 252, 0.02, 1.80, 500000, 180000, 0.35, 0.0, 0.0, 0.0, 0.0, 0.0),
        ]
        now_ts = datetime.now(timezone.utc).isoformat()
        with self._get_conn() as conn:
            cursor = conn.cursor()
            for row in defaults:
                cursor.execute("""
                    INSERT OR IGNORE INTO asset_baselines 
                    (symbol, category, window_days, mean_return, sigma_return, mean_volume, sigma_volume, beta, pe_ratio, pb_ratio, debt_to_equity, roe_pct, roce_pct, methodology_version, last_updated)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '1.0.0', ?)
                """, (*row, now_ts))
            conn.commit()

    def get_baseline(self, symbol: str) -> Optional[Dict[str, Any]]:
        clean_sym = symbol.upper().replace(".NS", "").replace("-FUT", "").strip()
        with self._get_conn() as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM asset_baselines WHERE symbol = ?", (clean_sym,))
            row = cursor.fetchone()
            if row:
                return dict(row)
        return None

    def get_all_baselines(self) -> List[Dict[str, Any]]:
        with self._get_conn() as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM asset_baselines ORDER BY symbol")
            return [dict(r) for r in cursor.fetchall()]

    def update_eod_baselines(
        self,
        trading_date: str,
        observations: List[Dict[str, Any]],
        source_id: str = "NSE_INDIA",
        methodology_version: str = "1.0.0"
    ) -> Dict[str, Any]:
        """
        Idempotent EOD batch calculation and update.
        Rejects stale/unverified inputs.
        Safe to run multiple times for the same trading_date.
        """
        if not observations:
            return {"success": False, "records_updated": 0, "reason": "Empty observations payload"}

        run_id = f"EOD-{trading_date}-{source_id}-{methodology_version}"
        now_ts = datetime.now(timezone.utc).isoformat()

        # Input verification: verify each observation has valid numerical values
        verified_items = []
        for item in observations:
            sym = item.get("symbol", "").upper().strip()
            if not sym:
                continue
            # Rejection of unverified/stale inputs
            if item.get("is_stale", False) or item.get("quality_state") == "REJECTED":
                logger.warning(f"EOD Baseline: Rejecting stale/invalid input for {sym}")
                continue

            sigma_ret = float(item.get("sigma_return", 1.0))
            if sigma_ret <= 0:
                logger.warning(f"EOD Baseline: Invalid non-positive sigma for {sym}. Rejecting.")
                continue

            verified_items.append({
                "symbol": sym,
                "category": item.get("category", "EQUITY"),
                "window_days": int(item.get("window_days", 252)),
                "mean_return": float(item.get("mean_return", 0.0)),
                "sigma_return": sigma_ret,
                "mean_volume": float(item.get("mean_volume", 1000000)),
                "sigma_volume": float(item.get("sigma_volume", 200000)),
                "beta": float(item.get("beta", 1.0)),
                "pe_ratio": float(item.get("pe_ratio", 20.0)),
                "pb_ratio": float(item.get("pb_ratio", 3.0)),
                "debt_to_equity": float(item.get("debt_to_equity", 1.0)),
                "roe_pct": float(item.get("roe_pct", 15.0)),
                "roce_pct": float(item.get("roce_pct", 12.0)),
            })

        if not verified_items:
            return {"success": False, "records_updated": 0, "reason": "No observations passed verification"}

        with self._get_conn() as conn:
            cursor = conn.cursor()
            try:
                # Transactional upsert
                for v in verified_items:
                    cursor.execute("""
                        INSERT INTO asset_baselines (
                            symbol, category, window_days, mean_return, sigma_return,
                            mean_volume, sigma_volume, beta, pe_ratio, pb_ratio,
                            debt_to_equity, roe_pct, roce_pct, methodology_version, last_updated
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ON CONFLICT(symbol) DO UPDATE SET
                            category=excluded.category,
                            window_days=excluded.window_days,
                            mean_return=excluded.mean_return,
                            sigma_return=excluded.sigma_return,
                            mean_volume=excluded.mean_volume,
                            sigma_volume=excluded.sigma_volume,
                            beta=excluded.beta,
                            pe_ratio=excluded.pe_ratio,
                            pb_ratio=excluded.pb_ratio,
                            debt_to_equity=excluded.debt_to_equity,
                            roe_pct=excluded.roe_pct,
                            roce_pct=excluded.roce_pct,
                            methodology_version=excluded.methodology_version,
                            last_updated=excluded.last_updated
                    """, (
                        v["symbol"], v["category"], v["window_days"], v["mean_return"],
                        v["sigma_return"], v["mean_volume"], v["sigma_volume"], v["beta"],
                        v["pe_ratio"], v["pb_ratio"], v["debt_to_equity"], v["roe_pct"],
                        v["roce_pct"], methodology_version, now_ts
                    ))

                # Record metadata run
                cursor.execute("""
                    INSERT INTO baseline_run_metadata (
                        run_id, trading_date, source_id, records_updated,
                        methodology_version, execution_timestamp, status, notes
                    ) VALUES (?, ?, ?, ?, ?, ?, 'SUCCESS', 'Idempotent EOD batch complete')
                    ON CONFLICT(run_id) DO UPDATE SET
                        records_updated=excluded.records_updated,
                        execution_timestamp=excluded.execution_timestamp,
                        status='RERUN_SUCCESS'
                """, (run_id, trading_date, source_id, len(verified_items), methodology_version, now_ts))

                conn.commit()
                return {
                    "success": True,
                    "run_id": run_id,
                    "trading_date": trading_date,
                    "records_updated": len(verified_items),
                    "timestamp": now_ts
                }
            except Exception as e:
                conn.rollback()
                logger.error(f"EOD Baseline transaction aborted: {e}")
                raise e

    # ── PHASE 2: HISTORICAL OBSERVATIONS ────────────────────────────────────

    def save_market_observations(self, observations: List[Dict[str, Any]]) -> int:
        """
        Saves historical market observations idempotently (upsert on symbol, trading_date).
        Observations must be verified or provisional (not REJECTED/ERROR).
        """
        if not observations:
            return 0
        inserted_or_updated = 0
        with self._get_conn() as conn:
            cursor = conn.cursor()
            for obs in observations:
                sym = obs.get("symbol", "").upper().strip()
                date_str = str(obs.get("timestamp") or obs.get("trading_date", "")).split("T")[0].strip()
                close = obs.get("close")
                if not sym or not date_str or close is None:
                    continue
                try:
                    close_val = float(close)
                    if close_val <= 0:
                        continue
                except (ValueError, TypeError):
                    continue

                open_val = float(obs["open"]) if obs.get("open") is not None else None
                high_val = float(obs["high"]) if obs.get("high") is not None else None
                low_val = float(obs["low"]) if obs.get("low") is not None else None
                vol_val = float(obs["volume"]) if obs.get("volume") is not None else None
                src = obs.get("source_id", "NSE_INDIA")
                quality = obs.get("quality_state", "VERIFIED")
                prov = obs.get("provenance_json", "")

                cursor.execute("""
                    INSERT INTO market_observations_history 
                    (symbol, trading_date, open, high, low, close, volume, source_id, quality_state, provenance_json)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(symbol, trading_date) DO UPDATE SET
                        open=excluded.open,
                        high=excluded.high,
                        low=excluded.low,
                        close=excluded.close,
                        volume=excluded.volume,
                        source_id=excluded.source_id,
                        quality_state=excluded.quality_state,
                        provenance_json=excluded.provenance_json
                """, (sym, date_str, open_val, high_val, low_val, close_val, vol_val, src, quality, prov))
                inserted_or_updated += 1
            conn.commit()
        return inserted_or_updated

    def get_market_observations(
        self,
        symbol: str,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Returns sorted chronological observations for symbol."""
        clean_sym = symbol.upper().replace(".NS", "").replace("-FUT", "").strip()
        query = "SELECT * FROM market_observations_history WHERE symbol = ?"
        params: List[Any] = [clean_sym]
        if start_date:
            query += " AND trading_date >= ?"
            params.append(start_date.split("T")[0])
        if end_date:
            query += " AND trading_date <= ?"
            params.append(end_date.split("T")[0])
        query += " ORDER BY trading_date ASC"

        with self._get_conn() as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            cursor.execute(query, params)
            return [dict(r) for r in cursor.fetchall()]

    def get_all_observation_symbols(self) -> List[str]:
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT DISTINCT symbol FROM market_observations_history ORDER BY symbol")
            return [r[0] for r in cursor.fetchall()]

    # ── PHASE 2: HISTORICAL FEATURES PERSISTENCE ────────────────────────────

    def save_historical_features(self, features: List[Dict[str, Any]]) -> int:
        """Persists derived point-in-time features with methodology and provenance."""
        if not features:
            return 0
        now_ts = datetime.now(timezone.utc).isoformat()
        count = 0
        with self._get_conn() as conn:
            cursor = conn.cursor()
            for f in features:
                asset = f.get("asset", "").upper().strip()
                ts = str(f.get("timestamp", "")).split("T")[0].strip()
                feat_name = f.get("feature_name", "").strip()
                val = f.get("value")
                if not asset or not ts or not feat_name:
                    continue

                val_float = float(val) if val is not None else None
                window = int(f["window"]) if f.get("window") is not None else None
                param = str(f.get("parameter", "")) if f.get("parameter") is not None else None
                valid_obs = int(f.get("valid_observations", 0))
                src_ver = f.get("source_data_version", "1.0.0")
                calc_ts = f.get("calculation_timestamp", now_ts)
                method_ver = f.get("methodology_version", "2.0.0")
                qual = f.get("quality_state", "VERIFIED")
                benchmark = f.get("benchmark")

                cursor.execute("""
                    INSERT INTO historical_features (
                        asset, timestamp, feature_name, window, parameter, value,
                        valid_observations, source_data_version, calculation_timestamp,
                        methodology_version, quality_state, benchmark
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(asset, timestamp, feature_name, window, parameter) DO UPDATE SET
                        value=excluded.value,
                        valid_observations=excluded.valid_observations,
                        calculation_timestamp=excluded.calculation_timestamp,
                        quality_state=excluded.quality_state,
                        benchmark=excluded.benchmark
                """, (asset, ts, feat_name, window, param, val_float, valid_obs, src_ver, calc_ts, method_ver, qual, benchmark))
                count += 1
            conn.commit()
        return count

    def get_historical_features(
        self,
        asset: str,
        timestamp: Optional[str] = None,
        feature_name: Optional[str] = None,
        window: Optional[int] = None
    ) -> List[Dict[str, Any]]:
        clean_asset = asset.upper().replace(".NS", "").replace("-FUT", "").strip()
        query = "SELECT * FROM historical_features WHERE asset = ?"
        params: List[Any] = [clean_asset]
        if timestamp:
            query += " AND timestamp = ?"
            params.append(timestamp.split("T")[0])
        if feature_name:
            query += " AND feature_name = ?"
            params.append(feature_name)
        if window is not None:
            query += " AND window = ?"
            params.append(window)
        query += " ORDER BY timestamp ASC, feature_name ASC"

        with self._get_conn() as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            cursor.execute(query, params)
            return [dict(r) for r in cursor.fetchall()]

    def get_latest_features(self, asset: str) -> Dict[str, Any]:
        """Retrieves most recent snapshot of features for an asset."""
        clean_asset = asset.upper().replace(".NS", "").replace("-FUT", "").strip()
        with self._get_conn() as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            # Find the latest timestamp for this asset
            cursor.execute("SELECT MAX(timestamp) FROM historical_features WHERE asset = ?", (clean_asset,))
            row = cursor.fetchone()
            if not row or not row[0]:
                return {}
            latest_ts = row[0]
            cursor.execute("SELECT * FROM historical_features WHERE asset = ? AND timestamp = ?", (clean_asset, latest_ts))
            features = [dict(r) for r in cursor.fetchall()]
            result: Dict[str, Any] = {"asset": clean_asset, "timestamp": latest_ts}
            for f in features:
                key = f["feature_name"]
                if f.get("window"):
                    key = f"{key}_{f['window']}"
                result[key] = f["value"]
            return result

    # ── PHASE 2: PAIRWISE RELATIONSHIPS PERSISTENCE ─────────────────────────

    def save_pairwise_relationships(self, relationships: List[Dict[str, Any]]) -> int:
        if not relationships:
            return 0
        now_ts = datetime.now(timezone.utc).isoformat()
        count = 0
        with self._get_conn() as conn:
            cursor = conn.cursor()
            for r in relationships:
                a_a = r.get("asset_a", "").upper().strip()
                a_b = r.get("asset_b", "").upper().strip()
                ts = str(r.get("timestamp", "")).split("T")[0].strip()
                metric = r.get("metric", "CORRELATION").upper().strip()
                window = int(r.get("window", 20))
                val = r.get("value")
                val_float = float(val) if val is not None else None
                overlap = int(r.get("overlap_count", 0))
                calc_ts = r.get("calculation_timestamp", now_ts)
                method_ver = r.get("methodology_version", "2.0.0")
                qual = r.get("quality_state", "VERIFIED")
                notes = r.get("notes")

                cursor.execute("""
                    INSERT INTO pairwise_relationships (
                        asset_a, asset_b, timestamp, metric, window, value,
                        overlap_count, calculation_timestamp, methodology_version, quality_state, notes
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(asset_a, asset_b, timestamp, metric, window) DO UPDATE SET
                        value=excluded.value,
                        overlap_count=excluded.overlap_count,
                        calculation_timestamp=excluded.calculation_timestamp,
                        quality_state=excluded.quality_state,
                        notes=excluded.notes
                """, (a_a, a_b, ts, metric, window, val_float, overlap, calc_ts, method_ver, qual, notes))
                count += 1
            conn.commit()
        return count

    def get_pairwise_relationships(
        self,
        asset_a: str,
        asset_b: Optional[str] = None,
        metric: Optional[str] = None,
        window: Optional[int] = None,
        timestamp: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        clean_a = asset_a.upper().replace(".NS", "").replace("-FUT", "").strip()
        query = "SELECT * FROM pairwise_relationships WHERE asset_a = ?"
        params: List[Any] = [clean_a]
        if asset_b:
            clean_b = asset_b.upper().replace(".NS", "").replace("-FUT", "").strip()
            query += " AND asset_b = ?"
            params.append(clean_b)
        if metric:
            query += " AND metric = ?"
            params.append(metric.upper())
        if window is not None:
            query += " AND window = ?"
            params.append(window)
        if timestamp:
            query += " AND timestamp = ?"
            params.append(timestamp.split("T")[0])
        query += " ORDER BY timestamp ASC, window ASC"

        with self._get_conn() as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            cursor.execute(query, params)
            return [dict(r) for r in cursor.fetchall()]

    # ── PHASE 2.1: RELATIONSHIP STABILITY & REGIME SHIFTS ─────────────────────

    def save_relationship_stability(self, records: List[Dict[str, Any]]) -> int:
        """Saves beta and correlation stability diagnostics."""
        if not records:
            return 0
        inserted = 0
        with self._get_conn() as conn:
            cursor = conn.cursor()
            for rec in records:
                a = rec.get("asset_a", "").upper().strip()
                b = rec.get("asset_b", "").upper().strip()
                ts = str(rec.get("timestamp", "")).split("T")[0].strip()
                if not a or not b or not ts:
                    continue
                cursor.execute("""
                    INSERT INTO relationship_stability_history
                    (asset_a, asset_b, timestamp, beta_20, beta_60, beta_252,
                     beta_difference, beta_ratio, beta_volatility, beta_percentile, beta_stability,
                     corr_20, corr_60, corr_252, correlation_change, correlation_dispersion,
                     correlation_stability, evidence_state, sample_size, calculation_timestamp)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(asset_a, asset_b, timestamp) DO UPDATE SET
                        beta_20=excluded.beta_20,
                        beta_60=excluded.beta_60,
                        beta_252=excluded.beta_252,
                        beta_difference=excluded.beta_difference,
                        beta_ratio=excluded.beta_ratio,
                        beta_volatility=excluded.beta_volatility,
                        beta_percentile=excluded.beta_percentile,
                        beta_stability=excluded.beta_stability,
                        corr_20=excluded.corr_20,
                        corr_60=excluded.corr_60,
                        corr_252=excluded.corr_252,
                        correlation_change=excluded.correlation_change,
                        correlation_dispersion=excluded.correlation_dispersion,
                        correlation_stability=excluded.correlation_stability,
                        evidence_state=excluded.evidence_state,
                        sample_size=excluded.sample_size,
                        calculation_timestamp=excluded.calculation_timestamp
                """, (
                    a, b, ts,
                    rec.get("beta_20"), rec.get("beta_60"), rec.get("beta_252"),
                    rec.get("beta_difference_short_long") or rec.get("beta_difference"),
                    rec.get("beta_ratio_where_valid") or rec.get("beta_ratio"),
                    rec.get("beta_volatility"), rec.get("beta_percentile"),
                    rec.get("beta_stability", "STABLE"),
                    rec.get("corr_20"), rec.get("corr_60"), rec.get("corr_252"),
                    rec.get("correlation_change"), rec.get("correlation_dispersion"),
                    rec.get("correlation_stability", "NORMAL"),
                    rec.get("evidence_state", "OBSERVED"),
                    rec.get("sample_size", 0),
                    rec.get("calculation_timestamp", datetime.now(timezone.utc).isoformat())
                ))
                inserted += 1
            conn.commit()
        return inserted

    def get_relationship_stability(
        self,
        asset_a: str,
        asset_b: str,
        limit: int = 30
    ) -> List[Dict[str, Any]]:
        """Queries historical relationship stability records for pair."""
        clean_a = asset_a.upper().replace(".NS", "").replace("-FUT", "").strip()
        clean_b = asset_b.upper().replace(".NS", "").replace("-FUT", "").strip()
        query = """
            SELECT * FROM relationship_stability_history
            WHERE (asset_a = ? AND asset_b = ?) OR (asset_a = ? AND asset_b = ?)
            ORDER BY timestamp DESC LIMIT ?
        """
        with self._get_conn() as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            cursor.execute(query, (clean_a, clean_b, clean_b, clean_a, limit))
            return [dict(r) for r in cursor.fetchall()]

    def save_regime_shifts(self, records: List[Dict[str, Any]]) -> int:
        """Saves detected regime transition / change-point events."""
        if not records:
            return 0
        inserted = 0
        with self._get_conn() as conn:
            cursor = conn.cursor()
            for rec in records:
                sym = rec.get("asset", "").upper().strip()
                ts = str(rec.get("timestamp", "")).split("T")[0].strip()
                feature = rec.get("feature_affected", "VOLATILITY")
                method = rec.get("method", "VARIANCE_RATIO_F_TEST")
                if not sym or not ts:
                    continue
                cursor.execute("""
                    INSERT INTO regime_shift_history
                    (asset, timestamp, feature_affected, previous_regime, current_regime,
                     shift_magnitude, p_value_or_confidence, evidence_window, method, detection_timestamp, notes)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(asset, timestamp, feature_affected, method) DO UPDATE SET
                        previous_regime=excluded.previous_regime,
                        current_regime=excluded.current_regime,
                        shift_magnitude=excluded.shift_magnitude,
                        p_value_or_confidence=excluded.p_value_or_confidence,
                        evidence_window=excluded.evidence_window,
                        detection_timestamp=excluded.detection_timestamp,
                        notes=excluded.notes
                """, (
                    sym, ts, feature,
                    rec.get("previous_regime"), rec.get("current_regime"),
                    rec.get("shift_magnitude", 0.0), rec.get("p_value_or_confidence", 0.0),
                    rec.get("evidence_window", 20), method,
                    rec.get("detection_timestamp", datetime.now(timezone.utc).isoformat()),
                    rec.get("notes")
                ))
                inserted += 1
            conn.commit()
        return inserted

    def get_regime_shifts(
        self,
        asset: Optional[str] = None,
        limit: int = 50
    ) -> List[Dict[str, Any]]:
        """Retrieves detected regime shift records."""
        query = "SELECT * FROM regime_shift_history"
        params: List[Any] = []
        if asset:
            clean = asset.upper().replace(".NS", "").replace("-FUT", "").strip()
            query += " WHERE asset = ?"
            params.append(clean)
        query += " ORDER BY timestamp DESC LIMIT ?"
        params.append(limit)
        with self._get_conn() as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            cursor.execute(query, params)
            return [dict(r) for r in cursor.fetchall()]

    # ── PHASE 3: COMMODITY STORAGE METHODS ────────────────────────────────────

    def save_commodity_observations(self, records: List[Dict[str, Any]]) -> int:
        """
        Idempotently persists verified commodity observations with full conversion audit trail.
        """
        if not records:
            return 0
        inserted = 0
        with self._get_conn() as conn:
            cursor = conn.cursor()
            for r in records:
                cursor.execute("""
                    INSERT INTO commodity_observations_history (
                        commodity_id, timestamp, price_usd, unit_usd,
                        price_inr, unit_inr, fx_rate, fx_timestamp, fx_is_stale,
                        original_value, original_unit, conversion_formula,
                        duty_gst_note, landed_cost_inr, source_id,
                        source_timestamp, retrieval_timestamp, freshness_state,
                        quality_state, provenance_json
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(commodity_id, timestamp) DO UPDATE SET
                        price_usd = excluded.price_usd,
                        price_inr = excluded.price_inr,
                        fx_rate = excluded.fx_rate,
                        fx_timestamp = excluded.fx_timestamp,
                        fx_is_stale = excluded.fx_is_stale,
                        landed_cost_inr = excluded.landed_cost_inr,
                        source_timestamp = excluded.source_timestamp,
                        retrieval_timestamp = excluded.retrieval_timestamp,
                        freshness_state = excluded.freshness_state,
                        quality_state = excluded.quality_state,
                        provenance_json = excluded.provenance_json
                """, (
                    r["commodity_id"],
                    r["timestamp"],
                    r["price_usd"],
                    r["unit_usd"],
                    r["price_inr"],
                    r["unit_inr"],
                    r["fx_rate"],
                    r["fx_timestamp"],
                    1 if r.get("fx_is_stale") else 0,
                    r["original_value"],
                    r["original_unit"],
                    r["conversion_formula"],
                    r.get("duty_gst_note"),
                    r.get("landed_cost_inr"),
                    r.get("source_id", "YAHOO_FINANCE_EOD"),
                    r.get("source_timestamp"),
                    r.get("retrieval_timestamp"),
                    r.get("freshness_state", "EOD"),
                    r.get("quality_state", "VERIFIED"),
                    r.get("provenance_json")
                ))
                inserted += 1
            conn.commit()
        return inserted

    def get_commodity_observations(self, commodity_id: Optional[str] = None, limit: int = 100) -> List[Dict[str, Any]]:
        """Retrieves stored commodity observations with conversion metadata."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            if commodity_id:
                cursor.execute("""
                    SELECT id, commodity_id, timestamp, price_usd, unit_usd,
                           price_inr, unit_inr, fx_rate, fx_timestamp, fx_is_stale,
                           original_value, original_unit, conversion_formula,
                           duty_gst_note, landed_cost_inr, source_id,
                           source_timestamp, retrieval_timestamp, freshness_state,
                           quality_state, provenance_json
                    FROM commodity_observations_history
                    WHERE commodity_id = ?
                    ORDER BY timestamp DESC
                    LIMIT ?
                """, (commodity_id.upper(), limit))
            else:
                cursor.execute("""
                    SELECT id, commodity_id, timestamp, price_usd, unit_usd,
                           price_inr, unit_inr, fx_rate, fx_timestamp, fx_is_stale,
                           original_value, original_unit, conversion_formula,
                           duty_gst_note, landed_cost_inr, source_id,
                           source_timestamp, retrieval_timestamp, freshness_state,
                           quality_state, provenance_json
                    FROM commodity_observations_history
                    ORDER BY timestamp DESC
                    LIMIT ?
                """, (limit,))
            rows = cursor.fetchall()
            cols = [
                "id", "commodity_id", "timestamp", "price_usd", "unit_usd",
                "price_inr", "unit_inr", "fx_rate", "fx_timestamp", "fx_is_stale",
                "original_value", "original_unit", "conversion_formula",
                "duty_gst_note", "landed_cost_inr", "source_id",
                "source_timestamp", "retrieval_timestamp", "freshness_state",
                "quality_state", "provenance_json"
            ]
            return [dict(zip(cols, r)) for r in rows]

    def save_commodity_transmission_edges(self, records: List[Dict[str, Any]]) -> int:
        """Idempotently saves transmission edge diagnostics for commodities."""
        if not records:
            return 0
        inserted = 0
        with self._get_conn() as conn:
            cursor = conn.cursor()
            for r in records:
                cursor.execute("""
                    INSERT INTO commodity_transmission_edges (
                        source_commodity, target_node, mechanism, relationship_type,
                        current_signal, historical_beta, recent_beta, correlation,
                        stability, regime, evidence_state, is_contradicted,
                        sample_size, timestamp
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(source_commodity, target_node, timestamp) DO UPDATE SET
                        mechanism = excluded.mechanism,
                        relationship_type = excluded.relationship_type,
                        current_signal = excluded.current_signal,
                        historical_beta = excluded.historical_beta,
                        recent_beta = excluded.recent_beta,
                        correlation = excluded.correlation,
                        stability = excluded.stability,
                        regime = excluded.regime,
                        evidence_state = excluded.evidence_state,
                        is_contradicted = excluded.is_contradicted,
                        sample_size = excluded.sample_size
                """, (
                    r["source_commodity"],
                    r["target_node"],
                    r["mechanism"],
                    r["relationship_type"],
                    r.get("current_signal"),
                    r.get("historical_beta"),
                    r.get("recent_beta"),
                    r.get("correlation"),
                    r.get("stability", "STABLE"),
                    r.get("regime", "NORMAL"),
                    r.get("evidence_state", "OBSERVED"),
                    1 if r.get("is_contradicted") else 0,
                    r.get("sample_size", 0),
                    r["timestamp"]
                ))
                inserted += 1
            conn.commit()
        return inserted

    def get_commodity_transmission_edges(self, commodity_id: Optional[str] = None) -> List[Dict[str, Any]]:
        """Retrieves transmission edges for a commodity or all commodities."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            if commodity_id:
                cursor.execute("""
                    SELECT id, source_commodity, target_node, mechanism, relationship_type,
                           current_signal, historical_beta, recent_beta, correlation,
                           stability, regime, evidence_state, is_contradicted,
                           sample_size, timestamp
                    FROM commodity_transmission_edges
                    WHERE source_commodity = ?
                    ORDER BY id ASC
                """, (commodity_id.upper(),))
            else:
                cursor.execute("""
                    SELECT id, source_commodity, target_node, mechanism, relationship_type,
                           current_signal, historical_beta, recent_beta, correlation,
                           stability, regime, evidence_state, is_contradicted,
                           sample_size, timestamp
                    FROM commodity_transmission_edges
                    ORDER BY id ASC
                """)
            rows = cursor.fetchall()
            cols = [
                "id", "source_commodity", "target_node", "mechanism", "relationship_type",
                "current_signal", "historical_beta", "recent_beta", "correlation",
                "stability", "regime", "evidence_state", "is_contradicted",
                "sample_size", "timestamp"
            ]
            return [dict(zip(cols, r)) for r in rows]

    # ── PHASE 4: F&O DERIVATIVE PERSISTENCE & QUERIES ─────────────────────────

    def save_futures_observation(self, record: Dict[str, Any]) -> None:
        """Persists a normalized futures contract observation."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT INTO futures_observations_history (
                    underlying, contract_id, expiry, days_to_expiry, timestamp,
                    futures_price, spot_price, basis, basis_pct, volume,
                    open_interest, oi_change, oi_change_pct, source_id,
                    freshness_state, quality_state, provenance_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(underlying, expiry, timestamp) DO UPDATE SET
                    futures_price=excluded.futures_price,
                    spot_price=excluded.spot_price,
                    basis=excluded.basis,
                    basis_pct=excluded.basis_pct,
                    volume=excluded.volume,
                    open_interest=excluded.open_interest,
                    oi_change=excluded.oi_change,
                    oi_change_pct=excluded.oi_change_pct,
                    freshness_state=excluded.freshness_state,
                    provenance_json=excluded.provenance_json
            """, (
                record["underlying"].upper(),
                record["contract_id"],
                record["expiry"],
                record.get("days_to_expiry", 0),
                record["timestamp"],
                record["futures_price"],
                record["spot_price"],
                record["basis"],
                record["basis_pct"],
                record.get("volume", 0),
                record.get("open_interest", 0),
                record.get("oi_change", 0),
                record.get("oi_change_pct", 0),
                record.get("source_id", "NSE_FUTURES_EOD"),
                record.get("freshness_state", "EOD"),
                record.get("quality_state", "VERIFIED"),
                str(record.get("provenance_json", "{}"))
            ))
            conn.commit()

    def get_futures_observations(self, underlying: str, limit: int = 252) -> List[Dict[str, Any]]:
        """Retrieves historical futures contract observations for an underlying."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT underlying, contract_id, expiry, days_to_expiry, timestamp,
                       futures_price, spot_price, basis, basis_pct, volume,
                       open_interest, oi_change, oi_change_pct, source_id,
                       freshness_state, quality_state
                FROM futures_observations_history
                WHERE underlying = ?
                ORDER BY timestamp ASC
                LIMIT ?
            """, (underlying.upper(), limit))
            rows = cursor.fetchall()
            cols = [
                "underlying", "contract_id", "expiry", "days_to_expiry", "timestamp",
                "futures_price", "spot_price", "basis", "basis_pct", "volume",
                "open_interest", "oi_change", "oi_change_pct", "source_id",
                "freshness_state", "quality_state"
            ]
            return [dict(zip(cols, r)) for r in rows]

    def save_option_chain_observations(self, underlying: str, expiry: str, timestamp: str, strikes: List[Dict[str, Any]]) -> None:
        """Persists snapshot strikes for an option chain."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            for s in strikes:
                cursor.execute("""
                    INSERT INTO option_chain_observations_history (
                        underlying, expiry, strike, timestamp,
                        call_price, call_oi, call_oi_change, call_volume, call_iv,
                        put_price, put_oi, put_oi_change, put_volume, put_iv,
                        source_id, quality_state
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(underlying, expiry, strike, timestamp) DO UPDATE SET
                        call_price=excluded.call_price,
                        call_oi=excluded.call_oi,
                        call_oi_change=excluded.call_oi_change,
                        call_volume=excluded.call_volume,
                        call_iv=excluded.call_iv,
                        put_price=excluded.put_price,
                        put_oi=excluded.put_oi,
                        put_oi_change=excluded.put_oi_change,
                        put_volume=excluded.put_volume,
                        put_iv=excluded.put_iv
                """, (
                    underlying.upper(), expiry, s["strike"], timestamp,
                    s.get("call_price"), s.get("call_oi", 0), s.get("call_oi_change", 0),
                    s.get("call_volume", 0), s.get("call_iv"),
                    s.get("put_price"), s.get("put_oi", 0), s.get("put_oi_change", 0),
                    s.get("put_volume", 0), s.get("put_iv"),
                    s.get("source_id", "NSE_OPTIONS_EOD"),
                    s.get("quality_state", "VERIFIED")
                ))
            conn.commit()

    def get_option_chain_observations(self, underlying: str, expiry: Optional[str] = None, timestamp: Optional[str] = None) -> List[Dict[str, Any]]:
        """Retrieves option chain strike observations."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            query = "SELECT underlying, expiry, strike, timestamp, call_price, call_oi, call_oi_change, call_volume, call_iv, put_price, put_oi, put_oi_change, put_volume, put_iv FROM option_chain_observations_history WHERE underlying = ?"
            params = [underlying.upper()]
            if expiry:
                query += " AND expiry = ?"
                params.append(expiry)
            if timestamp:
                query += " AND timestamp = ?"
                params.append(timestamp)
            query += " ORDER BY strike ASC"
            cursor.execute(query, tuple(params))
            rows = cursor.fetchall()
            cols = [
                "underlying", "expiry", "strike", "timestamp", "call_price", "call_oi",
                "call_oi_change", "call_volume", "call_iv", "put_price", "put_oi",
                "put_oi_change", "put_volume", "put_iv"
            ]
            return [dict(zip(cols, r)) for r in rows]

    def save_participant_positioning(self, records: List[Dict[str, Any]]) -> None:
        """Persists official participant positioning records (FII, DII, PRO, CLIENT)."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            for r in records:
                cursor.execute("""
                    INSERT INTO participant_positioning_history (
                        trading_date, participant_category,
                        future_index_long, future_index_short,
                        future_stock_long, future_stock_short,
                        option_index_call_long, option_index_call_short,
                        option_index_put_long, option_index_put_short,
                        net_index_future_oi, source_id, quality_state
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(trading_date, participant_category) DO UPDATE SET
                        future_index_long=excluded.future_index_long,
                        future_index_short=excluded.future_index_short,
                        future_stock_long=excluded.future_stock_long,
                        future_stock_short=excluded.future_stock_short,
                        option_index_call_long=excluded.option_index_call_long,
                        option_index_call_short=excluded.option_index_call_short,
                        option_index_put_long=excluded.option_index_put_long,
                        option_index_put_short=excluded.option_index_put_short,
                        net_index_future_oi=excluded.net_index_future_oi
                """, (
                    r["trading_date"], r["participant_category"].upper(),
                    r.get("future_index_long", 0), r.get("future_index_short", 0),
                    r.get("future_stock_long", 0), r.get("future_stock_short", 0),
                    r.get("option_index_call_long", 0), r.get("option_index_call_short", 0),
                    r.get("option_index_put_long", 0), r.get("option_index_put_short", 0),
                    r.get("net_index_future_oi", 0),
                    r.get("source_id", "NSE_PARTICIPANT_OI"),
                    r.get("quality_state", "VERIFIED")
                ))
            conn.commit()

    def get_participant_positioning(self, trading_date: Optional[str] = None) -> List[Dict[str, Any]]:
        """Retrieves official participant positioning records."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            if trading_date:
                cursor.execute("""
                    SELECT trading_date, participant_category,
                           future_index_long, future_index_short,
                           future_stock_long, future_stock_short,
                           option_index_call_long, option_index_call_short,
                           option_index_put_long, option_index_put_short,
                           net_index_future_oi, source_id, quality_state
                    FROM participant_positioning_history
                    WHERE trading_date = ?
                    ORDER BY participant_category ASC
                """, (trading_date,))
            else:
                cursor.execute("""
                    SELECT trading_date, participant_category,
                           future_index_long, future_index_short,
                           future_stock_long, future_stock_short,
                           option_index_call_long, option_index_call_short,
                           option_index_put_long, option_index_put_short,
                           net_index_future_oi, source_id, quality_state
                    FROM participant_positioning_history
                    WHERE trading_date = (SELECT MAX(trading_date) FROM participant_positioning_history)
                    ORDER BY participant_category ASC
                """)
            rows = cursor.fetchall()
            cols = [
                "trading_date", "participant_category",
                "future_index_long", "future_index_short",
                "future_stock_long", "future_stock_short",
                "option_index_call_long", "option_index_call_short",
                "option_index_put_long", "option_index_put_short",
                "net_index_future_oi", "source_id", "quality_state"
            ]
            return [dict(zip(cols, r)) for r in rows]

    def save_fo_positioning_features(self, record: Dict[str, Any]) -> None:
        """Persists derived F&O positioning features."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT INTO fo_positioning_features_history (
                    symbol, timestamp, expiry, spot, futures_price, basis, basis_pct,
                    basis_percentile_252, total_oi, oi_change_pct, oi_percentile_252,
                    oi_change_percentile_252, volume, volume_percentile_252,
                    oi_pcr, volume_pcr, pcr_percentile_252, iv, iv_percentile_252,
                    iv_skew, max_pain, delivery_pct, delivery_percentile_252,
                    positioning_state, confirmation_state, positioning_regime,
                    evidence_state, is_contradicted, evidence_rationale, source_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(symbol, timestamp) DO UPDATE SET
                    spot=excluded.spot,
                    futures_price=excluded.futures_price,
                    basis=excluded.basis,
                    basis_pct=excluded.basis_pct,
                    basis_percentile_252=excluded.basis_percentile_252,
                    total_oi=excluded.total_oi,
                    oi_change_pct=excluded.oi_change_pct,
                    oi_percentile_252=excluded.oi_percentile_252,
                    oi_change_percentile_252=excluded.oi_change_percentile_252,
                    volume=excluded.volume,
                    volume_percentile_252=excluded.volume_percentile_252,
                    oi_pcr=excluded.oi_pcr,
                    volume_pcr=excluded.volume_pcr,
                    pcr_percentile_252=excluded.pcr_percentile_252,
                    iv=excluded.iv,
                    iv_percentile_252=excluded.iv_percentile_252,
                    iv_skew=excluded.iv_skew,
                    max_pain=excluded.max_pain,
                    delivery_pct=excluded.delivery_pct,
                    delivery_percentile_252=excluded.delivery_percentile_252,
                    positioning_state=excluded.positioning_state,
                    confirmation_state=excluded.confirmation_state,
                    positioning_regime=excluded.positioning_regime,
                    evidence_state=excluded.evidence_state,
                    is_contradicted=excluded.is_contradicted,
                    evidence_rationale=excluded.evidence_rationale
            """, (
                record["symbol"].upper(),
                record["timestamp"],
                record.get("expiry", "CURRENT_MONTH"),
                record["spot"],
                record["futures_price"],
                record["basis"],
                record["basis_pct"],
                record.get("basis_percentile_252"),
                record["total_oi"],
                record["oi_change_pct"],
                record.get("oi_percentile_252"),
                record.get("oi_change_percentile_252"),
                record.get("volume", 0),
                record.get("volume_percentile_252"),
                record.get("oi_pcr", 1.0),
                record.get("volume_pcr", 1.0),
                record.get("pcr_percentile_252"),
                record.get("iv"),
                record.get("iv_percentile_252"),
                record.get("iv_skew"),
                record.get("max_pain"),
                record.get("delivery_pct"),
                record.get("delivery_percentile_252"),
                record["positioning_state"],
                record.get("confirmation_state", "CONFIRMED"),
                record.get("positioning_regime", "NORMAL"),
                record.get("evidence_state", "OBSERVED"),
                1 if record.get("is_contradicted") else 0,
                record.get("evidence_rationale", ""),
                record.get("source_id", "NSE_DERIVATIVES")
            ))
            conn.commit()

    def get_fo_positioning_features(self, symbol: Optional[str] = None, timestamp: Optional[str] = None) -> List[Dict[str, Any]]:
        """Retrieves derived positioning features."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            query = "SELECT * FROM fo_positioning_features_history"
            params = []
            clauses = []
            if symbol:
                clauses.append("symbol = ?")
                params.append(symbol.upper())
            if timestamp:
                clauses.append("timestamp = ?")
                params.append(timestamp)
            if clauses:
                query += " WHERE " + " AND ".join(clauses)
            query += " ORDER BY timestamp DESC"
            cursor.execute(query, tuple(params))
            rows = cursor.fetchall()
            cols = [d[0] for d in cursor.description]
            return [dict(zip(cols, r)) for r in rows]

    def get_historical_summary_stats(self) -> Dict[str, Any]:
        """Provides audit metrics on stored historical observations, features, commodities, and derivatives."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT 
                    MIN(trading_date) as earliest,
                    MAX(trading_date) as latest,
                    COUNT(*) as total_obs,
                    COUNT(DISTINCT symbol) as unique_symbols
                FROM market_observations_history
            """)
            obs_stats = cursor.fetchone()

            cursor.execute("SELECT source_id, COUNT(*) FROM market_observations_history GROUP BY source_id")
            source_dist = {r[0]: r[1] for r in cursor.fetchall()}

            cursor.execute("SELECT COUNT(*) FROM historical_features")
            total_features = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM pairwise_relationships")
            total_pairs = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM relationship_stability_history")
            total_stability = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM regime_shift_history")
            total_regimes = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM commodity_observations_history")
            total_comm_obs = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM commodity_transmission_edges")
            total_comm_edges = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM futures_observations_history")
            total_fut_obs = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM option_chain_observations_history")
            total_opt_obs = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM participant_positioning_history")
            total_part_obs = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM fo_positioning_features_history")
    # ── PHASE 5: CORPORATE FUNDAMENTALS PERSISTENCE & QUERIES ─────────────────

    @staticmethod
    def _coerce_dict(item: Any) -> Dict[str, Any]:
        if isinstance(item, dict):
            return item
        if hasattr(item, "__dataclass_fields__"):
            from dataclasses import asdict
            return asdict(item)
        return getattr(item, "__dict__", {})

    def save_company_profile(self, record: Any) -> None:
        """Persists canonical company profile (accepts dict or dataclass)."""
        r = self._coerce_dict(record)
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT INTO company_profiles (
                    company_id, symbol, name, sector, industry,
                    currency, exchange, fiscal_year_end, is_financial,
                    source_id, provenance_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(company_id) DO UPDATE SET
                    name=excluded.name,
                    sector=excluded.sector,
                    industry=excluded.industry,
                    provenance_json=excluded.provenance_json
            """, (
                r["company_id"],
                r["symbol"].upper(),
                r["name"],
                r["sector"],
                r["industry"],
                r.get("currency", "INR"),
                r.get("exchange", "NSE"),
                r.get("fiscal_year_end", "03-31"),
                1 if r.get("is_financial") else 0,
                r.get("source_id", "YAHOO_FINANCE_EOD"),
                str(r.get("provenance_json", "{}"))
            ))
            conn.commit()

    def get_company_profile(self, symbol: str) -> Optional[Dict[str, Any]]:
        """Retrieves canonical company profile by symbol."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT company_id, symbol, name, sector, industry,
                       currency, exchange, fiscal_year_end, is_financial,
                       source_id, provenance_json
                FROM company_profiles
                WHERE symbol = ?
            """, (symbol.upper(),))
            row = cursor.fetchone()
            if not row:
                return None
            cols = [
                "company_id", "symbol", "name", "sector", "industry",
                "currency", "exchange", "fiscal_year_end", "is_financial",
                "source_id", "provenance_json"
            ]
            d = dict(zip(cols, row))
            d["is_financial"] = bool(d["is_financial"])
            return d

    def save_company_filing(self, record: Any) -> None:
        """Persists official filing publication date (accepts dict or dataclass)."""
        r = self._coerce_dict(record)
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT INTO company_filings (
                    filing_id, company_id, symbol, period_end, publication_date,
                    filing_type, accounting_basis, audit_status, source_id,
                    source_url, retrieval_timestamp
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(company_id, period_end, accounting_basis) DO UPDATE SET
                    publication_date=excluded.publication_date,
                    filing_type=excluded.filing_type,
                    audit_status=excluded.audit_status
            """, (
                r["filing_id"],
                r["company_id"],
                r["symbol"].upper(),
                r["period_end"],
                r["publication_date"],
                r.get("filing_type", "Q"),
                r.get("accounting_basis", "CONSOLIDATED"),
                r.get("audit_status", "AUDITED"),
                r.get("source_id", "YAHOO_FINANCE_EOD"),
                r.get("source_url", ""),
                r.get("retrieval_timestamp", datetime.now(timezone.utc).isoformat())
            ))
            conn.commit()

    def save_fundamental_facts(self, facts: List[Any]) -> None:
        """Persists granular fundamental facts with known_at point-in-time timestamp."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            for raw_f in facts:
                f = self._coerce_dict(raw_f)
                cursor.execute("""
                    INSERT INTO fundamental_facts_history (
                        company_id, symbol, period_end, publication_date, known_at,
                        statement_type, accounting_basis, metric_code, value,
                        currency, unit, source_id, superseded_by
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(company_id, period_end, accounting_basis, metric_code, publication_date) DO UPDATE SET
                        value=excluded.value,
                        superseded_by=excluded.superseded_by
                """, (
                    f["company_id"],
                    f["symbol"].upper(),
                    f["period_end"],
                    f["publication_date"],
                    f.get("known_at", f["publication_date"]),
                    f["statement_type"],
                    f.get("accounting_basis", "CONSOLIDATED"),
                    f["metric_code"],
                    f["value"],
                    f.get("currency", "INR"),
                    f.get("unit", "INR_CRORE"),
                    f.get("source_id", "YAHOO_FINANCE_EOD"),
                    f.get("superseded_by")
                ))
            conn.commit()

    def get_fundamental_facts_pit(
        self,
        symbol: str,
        as_of_date: Optional[str] = None,
        statement_type: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """
        Point-in-Time fundamental query: strictly returns facts known_at <= as_of_date.
        Prevents look-ahead leakage.
        """
        target_as_of = as_of_date or datetime.now(timezone.utc).strftime("%Y-%m-%d")
        with self._get_conn() as conn:
            cursor = conn.cursor()
            query = """
                SELECT company_id, symbol, period_end, publication_date, known_at,
                       statement_type, accounting_basis, metric_code, value,
                       currency, unit, source_id, superseded_by
                FROM fundamental_facts_history
                WHERE symbol = ? AND known_at <= ?
            """
            params = [symbol.upper(), target_as_of]
            if statement_type:
                query += " AND statement_type = ?"
                params.append(statement_type)
            query += " ORDER BY period_end DESC, metric_code ASC"
            cursor.execute(query, tuple(params))
            rows = cursor.fetchall()
            cols = [
                "company_id", "symbol", "period_end", "publication_date", "known_at",
                "statement_type", "accounting_basis", "metric_code", "value",
                "currency", "unit", "source_id", "superseded_by"
            ]
            return [dict(zip(cols, r)) for r in rows]

    def save_company_exposure(self, exp: Any) -> None:
        """Persists disclosed company-level factor exposure (accepts dict or dataclass)."""
        e = self._coerce_dict(exp)
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT INTO company_exposures_history (
                    company_id, symbol, exposure_type, factor, magnitude,
                    unit, direction, hedged_fraction, period_end, publication_date,
                    evidence_state, source_note
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(company_id, exposure_type, factor, period_end) DO UPDATE SET
                    magnitude=excluded.magnitude,
                    direction=excluded.direction,
                    hedged_fraction=excluded.hedged_fraction,
                    evidence_state=excluded.evidence_state,
                    source_note=excluded.source_note
            """, (
                e["company_id"],
                e["symbol"].upper(),
                e["exposure_type"],
                e["factor"].upper(),
                e.get("magnitude"),
                e.get("unit", ""),
                e.get("direction", "NEUTRAL"),
                e.get("hedged_fraction"),
                e["period_end"],
                e["publication_date"],
                e.get("evidence_state", "OBSERVED"),
                e.get("source_note", "")
            ))
            conn.commit()

    def get_company_exposures(self, symbol: str) -> List[Dict[str, Any]]:
        """Retrieves disclosed exposures for a company."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT company_id, symbol, exposure_type, factor, magnitude,
                       unit, direction, hedged_fraction, period_end, publication_date,
                       evidence_state, source_note
                FROM company_exposures_history
                WHERE symbol = ?
                ORDER BY factor ASC
            """, (symbol.upper(),))
            rows = cursor.fetchall()
            cols = [
                "company_id", "symbol", "exposure_type", "factor", "magnitude",
                "unit", "direction", "hedged_fraction", "period_end", "publication_date",
                "evidence_state", "source_note"
            ]
            return [dict(zip(cols, r)) for r in rows]

    def save_company_transmission_edge(self, edge: Any) -> None:
        """Persists structured company transmission edge (accepts dict or dataclass)."""
        ed = self._coerce_dict(edge)
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT INTO company_transmission_edges_history (
                    shock_factor, company_id, symbol, financial_channel,
                    fundamental_target, exposure_evidence, historical_beta,
                    correlation, beta_stability, formula_note, as_of
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(shock_factor, symbol, financial_channel, as_of) DO UPDATE SET
                    historical_beta=excluded.historical_beta,
                    correlation=excluded.correlation,
                    beta_stability=excluded.beta_stability,
                    exposure_evidence=excluded.exposure_evidence,
                    formula_note=excluded.formula_note
            """, (
                ed["shock_factor"].upper(),
                ed["company_id"],
                ed["symbol"].upper(),
                ed["financial_channel"],
                ed["fundamental_target"],
                ed.get("exposure_evidence", "OBSERVED"),
                ed.get("historical_beta"),
                ed.get("correlation"),
                ed.get("beta_stability", "STABLE"),
                ed.get("formula_note", ""),
                ed.get("as_of", datetime.now(timezone.utc).strftime("%Y-%m-%d"))
            ))
            conn.commit()

    def get_company_transmission_edges(self, symbol: Optional[str] = None) -> List[Dict[str, Any]]:
        """Retrieves structured transmission edges for a company."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            if symbol:
                cursor.execute("""
                    SELECT shock_factor, company_id, symbol, financial_channel,
                           fundamental_target, exposure_evidence, historical_beta,
                           correlation, beta_stability, formula_note, as_of
                    FROM company_transmission_edges_history
                    WHERE symbol = ?
                    ORDER BY shock_factor ASC
                """, (symbol.upper(),))
            else:
                cursor.execute("""
                    SELECT shock_factor, company_id, symbol, financial_channel,
                           fundamental_target, exposure_evidence, historical_beta,
                           correlation, beta_stability, formula_note, as_of
                    FROM company_transmission_edges_history
                    ORDER BY symbol ASC, shock_factor ASC
                """)
            rows = cursor.fetchall()
            cols = [
                "shock_factor", "company_id", "symbol", "financial_channel",
                "fundamental_target", "exposure_evidence", "historical_beta",
                "correlation", "beta_stability", "formula_note", "as_of"
            ]
            return [dict(zip(cols, r)) for r in rows]

    # ─────────────────────────────────────────────────────
    # PHASE 6: GENERALIZED ANOMALY PERSISTENCE & LIFECYCLE
    # ─────────────────────────────────────────────────────

    def save_anomaly_event(self, event: Dict[str, Any]) -> int:
        """Persists a detected multi-dimensional anomaly record with full dimensional evidence."""
        d = self._coerce_dict(event)
        evidence_json = json.dumps(d.get("evidence_dimensions", {}))
        confirm_json = json.dumps(d.get("confirming_signals", []))
        contra_json = json.dumps(d.get("contradicting_signals", []))
        unavail_json = json.dumps(d.get("unavailable_signals", []))
        prov_json = json.dumps(d.get("provenance", {}))

        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT INTO anomaly_events_history (
                    symbol, timestamp, anomaly_category, severity, action,
                    composite_score, price, pct_change, evidence_groups_json,
                    confirming_signals_json, contradicting_signals_json,
                    unavailable_signals_json, is_persistent, duration_sessions,
                    occurrence_count, cluster_id, methodology_version, provenance_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(symbol, timestamp) DO UPDATE SET
                    anomaly_category=excluded.anomaly_category,
                    severity=excluded.severity,
                    action=excluded.action,
                    composite_score=excluded.composite_score,
                    evidence_groups_json=excluded.evidence_groups_json,
                    confirming_signals_json=excluded.confirming_signals_json,
                    contradicting_signals_json=excluded.contradicting_signals_json,
                    unavailable_signals_json=excluded.unavailable_signals_json,
                    is_persistent=excluded.is_persistent,
                    duration_sessions=excluded.duration_sessions,
                    occurrence_count=excluded.occurrence_count,
                    cluster_id=excluded.cluster_id
            """, (
                d["symbol"],
                d["timestamp"],
                str(d.get("anomaly_category", "MULTI_DIMENSIONAL_ANOMALY")),
                str(d.get("severity", "WATCH")),
                str(d.get("action", "MONITOR")),
                float(d.get("composite_score", 0.0)),
                float(d.get("price", 0.0)),
                float(d.get("pct_change", 0.0)),
                evidence_json,
                confirm_json,
                contra_json,
                unavail_json,
                1 if d.get("is_persistent") else 0,
                int(d.get("duration_sessions", 1)),
                int(d.get("occurrence_count", 1)),
                d.get("cluster_id"),
                d.get("methodology_version", "6.0.0"),
                prov_json
            ))
            conn.commit()
            return cursor.lastrowid

    def get_recent_anomalies(self, limit: int = 50, symbol: Optional[str] = None, severity: Optional[str] = None) -> List[Dict[str, Any]]:
        """Retrieves recent persisted anomaly events with parsed JSON dimensions."""
        query = "SELECT * FROM anomaly_events_history"
        params: List[Any] = []
        conditions = []
        if symbol:
            conditions.append("symbol = ?")
            params.append(symbol)
        if severity:
            conditions.append("severity = ?")
            params.append(severity)
        if conditions:
            query += " WHERE " + " AND ".join(conditions)
        query += " ORDER BY timestamp DESC LIMIT ?"
        params.append(limit)

        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute(query, params)
            rows = cursor.fetchall()
            cols = [col[0] for col in cursor.description]
            results = []
            for r in rows:
                row_dict = dict(zip(cols, r))
                try:
                    row_dict["evidence_dimensions"] = json.loads(row_dict.get("evidence_groups_json") or "{}")
                    row_dict["confirming_signals"] = json.loads(row_dict.get("confirming_signals_json") or "[]")
                    row_dict["contradicting_signals"] = json.loads(row_dict.get("contradicting_signals_json") or "[]")
                    row_dict["unavailable_signals"] = json.loads(row_dict.get("unavailable_signals_json") or "[]")
                    row_dict["provenance"] = json.loads(row_dict.get("provenance_json") or "{}")
                except Exception:
                    pass
                results.append(row_dict)
            return results

    def update_anomaly_lifecycle(self, symbol: str, is_anomalous: bool, severity: str, category: str, timestamp: str) -> Dict[str, Any]:
        """Updates and tracks the persistence lifecycle for an asset anomaly."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT first_detected, last_detected, duration_sessions, occurrence_count, is_currently_anomalous FROM anomaly_lifecycle_tracker WHERE symbol = ?", (symbol,))
            row = cursor.fetchone()
            if row is None:
                if is_anomalous:
                    cursor.execute("""
                        INSERT INTO anomaly_lifecycle_tracker (
                            symbol, first_detected, last_detected, duration_sessions, occurrence_count,
                            is_currently_anomalous, latest_severity, latest_category, updated_at
                        ) VALUES (?, ?, ?, 1, 1, 1, ?, ?, ?)
                    """, (symbol, timestamp, timestamp, severity, category, timestamp))
                    conn.commit()
                    return {
                        "first_detected": timestamp,
                        "last_detected": timestamp,
                        "duration_sessions": 1,
                        "occurrence_count": 1,
                        "is_persistent": False,
                        "is_currently_anomalous": True
                    }
                else:
                    return {
                        "first_detected": timestamp,
                        "last_detected": timestamp,
                        "duration_sessions": 0,
                        "occurrence_count": 0,
                        "is_persistent": False,
                        "is_currently_anomalous": False
                    }
            else:
                first_det, last_det, duration, occ_count, was_anom = row
                if is_anomalous:
                    new_duration = duration + 1 if was_anom else 1
                    new_occ = occ_count + 1
                    cursor.execute("""
                        UPDATE anomaly_lifecycle_tracker SET
                            last_detected = ?,
                            duration_sessions = ?,
                            occurrence_count = ?,
                            is_currently_anomalous = 1,
                            latest_severity = ?,
                            latest_category = ?,
                            updated_at = ?
                        WHERE symbol = ?
                    """, (timestamp, new_duration, new_occ, severity, category, timestamp, symbol))
                    conn.commit()
                    return {
                        "first_detected": first_det,
                        "last_detected": timestamp,
                        "duration_sessions": new_duration,
                        "occurrence_count": new_occ,
                        "is_persistent": new_duration >= 2,
                        "is_currently_anomalous": True
                    }
                else:
                    cursor.execute("""
                        UPDATE anomaly_lifecycle_tracker SET
                            is_currently_anomalous = 0,
                            updated_at = ?
                        WHERE symbol = ?
                    """, (timestamp, symbol))
                    conn.commit()
                    return {
                        "first_detected": first_det,
                        "last_detected": last_det,
                        "duration_sessions": duration,
                        "occurrence_count": occ_count,
                        "is_persistent": False,
                        "is_currently_anomalous": False
                    }

    def get_anomaly_lifecycle(self, symbol: str) -> Optional[Dict[str, Any]]:
        """Queries the current persistence lifecycle of an asset."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT first_detected, last_detected, duration_sessions, occurrence_count, is_currently_anomalous, latest_severity, latest_category FROM anomaly_lifecycle_tracker WHERE symbol = ?", (symbol,))
            row = cursor.fetchone()
            if not row:
                return None
            return {
                "symbol": symbol,
                "first_detected": row[0],
                "last_detected": row[1],
                "duration_sessions": row[2],
                "occurrence_count": row[3],
                "is_currently_anomalous": bool(row[4]),
                "is_persistent": row[2] >= 2 and bool(row[4]),
                "latest_severity": row[5],
                "latest_category": row[6]
            }

    def save_anomaly_cluster(self, cluster: Dict[str, Any]) -> int:
        """Persists an anomaly cluster linking cross-asset or sectoral dislocations."""
        c = self._coerce_dict(cluster)
        members_json = json.dumps(c.get("member_symbols", []))
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT INTO anomaly_clusters_history (
                    cluster_id, cluster_name, timestamp, primary_driver,
                    member_symbols_json, cluster_rationale, severity, evidence_state
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(cluster_id, timestamp) DO UPDATE SET
                    member_symbols_json=excluded.member_symbols_json,
                    cluster_rationale=excluded.cluster_rationale,
                    severity=excluded.severity
            """, (
                c["cluster_id"],
                c["cluster_name"],
                c["timestamp"],
                c["primary_driver"],
                members_json,
                c.get("cluster_rationale", ""),
                str(c.get("severity", "WATCH")),
                str(c.get("evidence_state", "HISTORICALLY_SUPPORTED"))
            ))
            conn.commit()
            return cursor.lastrowid

    def get_active_anomaly_clusters(self, limit: int = 20) -> List[Dict[str, Any]]:
        """Retrieves recent anomaly cluster records."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM anomaly_clusters_history ORDER BY timestamp DESC LIMIT ?", (limit,))
            rows = cursor.fetchall()
            cols = [col[0] for col in cursor.description]
            results = []
            for r in rows:
                item = dict(zip(cols, r))
                try:
                    item["member_symbols"] = json.loads(item.get("member_symbols_json") or "[]")
                except Exception:
                    pass
                results.append(item)
            return results

    def get_anomaly_base_rate_diagnostics(self, limit_events: int = 100) -> Dict[str, Any]:
        """Calculates alert density diagnostics across recent scans to guard against false discovery floods."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT COUNT(*), COUNT(DISTINCT symbol) FROM anomaly_events_history")
            total_events, unique_symbols = cursor.fetchone()

            cursor.execute("SELECT COUNT(*) FROM anomaly_events_history WHERE severity IN ('HIGH', 'CRITICAL')")
            severe_events = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(DISTINCT symbol) FROM asset_baselines")
            total_monitored = cursor.fetchone()[0] or 12

            base_rate = round((unique_symbols / total_monitored) * 100.0, 1) if total_monitored > 0 else 0.0
            severe_rate = round((severe_events / max(1, total_events)) * 100.0, 1) if total_events > 0 else 0.0

            # Density classification (Directive 23)
            if base_rate > 40.0:
                density_status = "DILUTED"  # Overly sensitive or systemic market shock
            elif base_rate >= 25.0:
                density_status = "ELEVATED"
            else:
                density_status = "HEALTHY"

            # Bonferroni multiple testing alpha correction (Directive 22)
            alpha_nominal = 0.05
            bonferroni_alpha = round(alpha_nominal / max(1, total_monitored), 6)

            return {
                "total_events_recorded": total_events,
                "unique_symbols_flagged": unique_symbols,
                "total_monitored_universe": total_monitored,
                "severe_events_count": severe_events,
                "base_rate_pct": base_rate,
                "severe_rate_pct": severe_rate,
                "alert_density_status": density_status,
                "multiple_testing_method": "BONFERRONI_AND_BENJAMINI_HOCHBERG",
                "nominal_alpha": alpha_nominal,
                "effective_alpha": bonferroni_alpha,
                "calculated_at": datetime.now(timezone.utc).isoformat()
            }

    def get_historical_summary_stats(self) -> Dict[str, Any]:
        """Provides audit metrics on stored historical observations, features, commodities, derivatives, and fundamentals."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT 
                    MIN(trading_date) as earliest,
                    MAX(trading_date) as latest,
                    COUNT(*) as total_obs,
                    COUNT(DISTINCT symbol) as unique_symbols
                FROM market_observations_history
            """)
            obs_stats = cursor.fetchone()

            cursor.execute("SELECT source_id, COUNT(*) FROM market_observations_history GROUP BY source_id")
            source_dist = {r[0]: r[1] for r in cursor.fetchall()}

            cursor.execute("SELECT COUNT(*) FROM historical_features")
            total_features = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM pairwise_relationships")
            total_pairs = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM relationship_stability_history")
            total_stability = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM regime_shift_history")
            total_regimes = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM commodity_observations_history")
            total_comm_obs = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM commodity_transmission_edges")
            total_comm_edges = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM futures_observations_history")
            total_fut_obs = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM option_chain_observations_history")
            total_opt_obs = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM participant_positioning_history")
            total_part_obs = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM fo_positioning_features_history")
            total_fo_feats = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM company_profiles")
            total_profiles = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM fundamental_facts_history")
            total_facts = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM company_exposures_history")
            total_exposures = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM company_transmission_edges_history")
            total_company_edges = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM anomaly_events_history")
            total_anomalies = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM anomaly_clusters_history")
            total_clusters = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM scenario_definitions_history")
            total_scenarios = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM scenario_runs_history")
            total_scenario_runs = cursor.fetchone()[0]

            return {
                "earliest_observation": obs_stats[0] if obs_stats else None,
                "latest_observation": obs_stats[1] if obs_stats else None,
                "observation_count": obs_stats[2] if obs_stats else 0,
                "number_of_assets": obs_stats[3] if obs_stats else 0,
                "source_distribution": source_dist,
                "total_features_persisted": total_features,
                "total_relationships_persisted": total_pairs,
                "total_stability_records": total_stability,
                "total_regime_shifts": total_regimes,
                "total_commodity_observations": total_comm_obs,
                "total_commodity_transmission_edges": total_comm_edges,
                "total_futures_observations": total_fut_obs,
                "total_option_chain_observations": total_opt_obs,
                "total_participant_records": total_part_obs,
                "total_fo_features_persisted": total_fo_feats,
                "total_company_profiles": total_profiles,
                "total_fundamental_facts": total_facts,
                "total_company_exposures": total_exposures,
                "total_company_transmission_edges": total_company_edges,
                "total_anomalies_recorded": total_anomalies,
                "total_anomaly_clusters": total_clusters,
                "total_scenarios_defined": total_scenarios,
                "total_scenario_runs": total_scenario_runs
            }

    # ── PHASE 7: MACRO SCENARIO & SHOCK PROPAGATION PERSISTENCE ──────────────

    def save_scenario_definition(self, scenario_dict: Dict[str, Any]) -> None:
        """Persists a macro scenario definition for audit, replay and reproducibility."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT OR REPLACE INTO scenario_definitions_history (
                    scenario_id, scenario_name, created_at, methodology_version,
                    shock_variable, shock_value, shock_unit, baseline_method,
                    baseline_value, shocked_value, horizon, scenario_type,
                    assumptions_json, provenance_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                scenario_dict["scenario_id"],
                scenario_dict["scenario_name"],
                scenario_dict.get("created_at", datetime.now(timezone.utc).isoformat()),
                scenario_dict.get("methodology_version", "7.0.0"),
                scenario_dict["shock_variable"],
                float(scenario_dict["shock_value"]),
                scenario_dict["shock_unit"],
                scenario_dict.get("baseline_method", "LATEST_OBSERVED"),
                float(scenario_dict["baseline_value"]),
                float(scenario_dict["shocked_value"]),
                scenario_dict.get("horizon", "20D"),
                scenario_dict.get("scenario_type", "CUSTOM_SHOCK"),
                json.dumps(scenario_dict.get("assumptions", [])),
                json.dumps(scenario_dict.get("provenance", {}))
            ))
            conn.commit()

    def get_scenario_definition(self, scenario_id: str) -> Optional[Dict[str, Any]]:
        """Retrieves a persisted scenario definition by ID."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT scenario_id, scenario_name, created_at, methodology_version,
                       shock_variable, shock_value, shock_unit, baseline_method,
                       baseline_value, shocked_value, horizon, scenario_type,
                       assumptions_json, provenance_json
                FROM scenario_definitions_history
                WHERE scenario_id = ?
            """, (scenario_id,))
            row = cursor.fetchone()
            if not row:
                return None
            return {
                "scenario_id": row[0],
                "scenario_name": row[1],
                "created_at": row[2],
                "methodology_version": row[3],
                "shock_variable": row[4],
                "shock_value": row[5],
                "shock_unit": row[6],
                "baseline_method": row[7],
                "baseline_value": row[8],
                "shocked_value": row[9],
                "horizon": row[10],
                "scenario_type": row[11],
                "assumptions": json.loads(row[12]) if row[12] else [],
                "provenance": json.loads(row[13]) if row[13] else {}
            }

    def list_scenario_definitions(self, limit: int = 50) -> List[Dict[str, Any]]:
        """Lists recently saved scenario definitions."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT scenario_id, scenario_name, created_at, methodology_version,
                       shock_variable, shock_value, shock_unit, baseline_method,
                       baseline_value, shocked_value, horizon, scenario_type
                FROM scenario_definitions_history
                ORDER BY created_at DESC
                LIMIT ?
            """, (limit,))
            rows = cursor.fetchall()
            return [
                {
                    "scenario_id": r[0],
                    "scenario_name": r[1],
                    "created_at": r[2],
                    "methodology_version": r[3],
                    "shock_variable": r[4],
                    "shock_value": r[5],
                    "shock_unit": r[6],
                    "baseline_method": r[7],
                    "baseline_value": r[8],
                    "shocked_value": r[9],
                    "horizon": r[10],
                    "scenario_type": r[11]
                }
                for r in rows
            ]

    def save_scenario_run(self, run_dict: Dict[str, Any]) -> None:
        """Persists the execution result of a macro scenario run."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT OR REPLACE INTO scenario_runs_history (
                    run_id, scenario_id, executed_at, summary_impact_json,
                    sector_results_json, company_results_json, stages_json,
                    sensitivity_json, analogues_json, methodology_version
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                run_dict["run_id"],
                run_dict["scenario_id"],
                run_dict.get("executed_at", datetime.now(timezone.utc).isoformat()),
                json.dumps(run_dict.get("summary_impact", {})),
                json.dumps(run_dict.get("sector_impacts", [])),
                json.dumps(run_dict.get("company_impacts", [])),
                json.dumps(run_dict.get("stages", [])),
                json.dumps(run_dict.get("sensitivity_analysis", [])),
                json.dumps(run_dict.get("historical_analogues", [])),
                run_dict.get("methodology_version", "7.0.0")
            ))
            conn.commit()

    def get_recent_scenario_runs(self, limit: int = 50) -> List[Dict[str, Any]]:
        """Retrieves recent scenario execution runs."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT r.run_id, r.scenario_id, r.executed_at, r.summary_impact_json,
                       r.sector_results_json, r.company_results_json, r.stages_json,
                       r.sensitivity_json, r.analogues_json, r.methodology_version,
                       d.scenario_name, d.shock_variable, d.shock_value, d.shock_unit
                FROM scenario_runs_history r
                LEFT JOIN scenario_definitions_history d ON r.scenario_id = d.scenario_id
                ORDER BY r.executed_at DESC
                LIMIT ?
            """, (limit,))
            rows = cursor.fetchall()
            return [
                {
                    "run_id": r[0],
                    "scenario_id": r[1],
                    "executed_at": r[2],
                    "summary_impact": json.loads(r[3]) if r[3] else {},
                    "sector_impacts": json.loads(r[4]) if r[4] else [],
                    "company_impacts": json.loads(r[5]) if r[5] else [],
                    "stages": json.loads(r[6]) if r[6] else [],
                    "sensitivity_analysis": json.loads(r[7]) if r[7] else [],
                    "historical_analogues": json.loads(r[8]) if r[8] else [],
                    "methodology_version": r[9],
                    "scenario_name": r[10] or r[1],
                    "shock_variable": r[11],
                    "shock_value": r[12],
                    "shock_unit": r[13]
                }
                for r in rows
            ]

    def get_scenario_run(self, run_id: str) -> Optional[Dict[str, Any]]:
        """Retrieves a specific scenario execution run by ID."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT r.run_id, r.scenario_id, r.executed_at, r.summary_impact_json,
                       r.sector_results_json, r.company_results_json, r.stages_json,
                       r.sensitivity_json, r.analogues_json, r.methodology_version,
                       d.scenario_name, d.shock_variable, d.shock_value, d.shock_unit,
                       d.baseline_method, d.baseline_value, d.shocked_value, d.horizon
                FROM scenario_runs_history r
                LEFT JOIN scenario_definitions_history d ON r.scenario_id = d.scenario_id
                WHERE r.run_id = ?
            """, (run_id,))
            r = cursor.fetchone()
            if not r:
                return None
            return {
                "run_id": r[0],
                "scenario_id": r[1],
                "executed_at": r[2],
                "summary_impact": json.loads(r[3]) if r[3] else {},
                "sector_impacts": json.loads(r[4]) if r[4] else [],
                "company_impacts": json.loads(r[5]) if r[5] else [],
                "stages": json.loads(r[6]) if r[6] else [],
                "sensitivity_analysis": json.loads(r[7]) if r[7] else [],
                "historical_analogues": json.loads(r[8]) if r[8] else [],
                "methodology_version": r[9],
                "scenario_name": r[10] or r[1],
                "shock_variable": r[11],
                "shock_value": r[12],
                "shock_unit": r[13],
                "baseline_method": r[14],
                "baseline_value": r[15],
                "shocked_value": r[16],
                "horizon": r[17]
            }


    def save_structured_event(self, event: Dict[str, Any]) -> bool:
        """Saves or updates a structured event and its associated citations in SQLite."""
        event_id = event.get("event_id")
        if not event_id:
            return False

        with self._get_conn() as conn:
            cursor = conn.cursor()
            now_iso = datetime.now(timezone.utc).isoformat()
            
            # Serialize JSON fields
            countries_json = json.dumps(event.get("countries", []))
            entities_json = json.dumps(event.get("entities", []))
            commodities_json = json.dumps(event.get("commodities", []))
            currencies_json = json.dumps(event.get("currencies", []))
            sectors_json = json.dumps(event.get("sectors", []))
            
            india_rel = event.get("india_relevance", {})
            if isinstance(india_rel, dict):
                india_rel_level = india_rel.get("level", "UNKNOWN")
                india_rel_score = float(india_rel.get("score", 0.0))
                india_rel_json = json.dumps(india_rel)
            else:
                india_rel_level = getattr(india_rel, "level", "UNKNOWN")
                india_rel_score = float(getattr(india_rel, "score", 0.0))
                india_rel_json = json.dumps({
                    "level": str(india_rel_level),
                    "score": india_rel_score,
                    "commodity_linkage": getattr(india_rel, "commodity_linkage", []),
                    "fx_linkage": getattr(india_rel, "fx_linkage", []),
                    "trade_linkage": getattr(india_rel, "trade_linkage", []),
                    "policy_linkage": getattr(india_rel, "policy_linkage", []),
                    "affected_sectors": getattr(india_rel, "affected_sectors", []),
                    "rationale": getattr(india_rel, "rationale", ""),
                    "methodology": getattr(india_rel, "methodology", "")
                })

            market_ctx_json = json.dumps(event.get("market_context", {})) if event.get("market_context") else None
            anomaly_ctx_json = json.dumps(event.get("anomaly_context", {})) if event.get("anomaly_context") else None
            scenario_rel_json = json.dumps(event.get("scenario_relevance", {})) if event.get("scenario_relevance") else None
            historical_analogue_json = json.dumps(event.get("historical_analogue", {})) if event.get("historical_analogue") else None
            why_breakdown_json = json.dumps(event.get("why_breakdown", {})) if event.get("why_breakdown") else None

            cursor.execute("""
                INSERT OR REPLACE INTO global_events_history (
                    event_id, title, description, event_type, event_subtype, novelty, severity,
                    event_timestamp, first_seen_timestamp, last_seen_timestamp, geography,
                    countries_json, entities_json, commodities_json, currencies_json, sectors_json,
                    magnitude, magnitude_unit, magnitude_basis, source_count, source_quality,
                    consensus_state, india_relevance_level, india_relevance_score, india_relevance_json,
                    lifecycle_state, persistence_note, market_context_json, anomaly_context_json,
                    scenario_relevance_json, historical_analogue_json, cluster_id, evidence_state,
                    freshness, methodology_version, why_breakdown_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                event_id,
                event.get("title", ""),
                event.get("description", ""),
                str(event.get("event_type", "OTHER")),
                str(event.get("event_subtype", "UNKNOWN")),
                str(event.get("novelty", "NEW_EVENT")),
                str(event.get("severity", "INFO")),
                event.get("event_timestamp", now_iso),
                event.get("first_seen_timestamp", now_iso),
                event.get("last_seen_timestamp", now_iso),
                event.get("geography", "GLOBAL"),
                countries_json,
                entities_json,
                commodities_json,
                currencies_json,
                sectors_json,
                event.get("magnitude"),
                event.get("magnitude_unit"),
                event.get("magnitude_basis"),
                int(event.get("source_count", 1)),
                str(event.get("source_quality", "AGGREGATOR")),
                str(event.get("consensus_state", "SINGLE_SOURCE")),
                str(india_rel_level),
                india_rel_score,
                india_rel_json,
                str(event.get("lifecycle_state", "DEVELOPING")),
                event.get("persistence_note", ""),
                market_ctx_json,
                anomaly_ctx_json,
                scenario_rel_json,
                historical_analogue_json,
                event.get("cluster_id"),
                str(event.get("evidence_state", "CLASSIFIED")),
                str(event.get("freshness", "RECENT")),
                str(event.get("methodology_version", "8.0.0")),
                why_breakdown_json,
                event.get("created_at", now_iso)
            ))

            # Store sources/citations (clear any previous citations for idempotency)
            cursor.execute("DELETE FROM event_sources_history WHERE event_id = ?", (event_id,))
            sources = event.get("sources", [])

            for src in sources:
                if isinstance(src, dict):
                    src_id = src.get("source_id", "src_unknown")
                    src_name = src.get("source_name", src.get("domain", "Unknown"))
                    src_url = src.get("url", "")
                    src_qual = str(src.get("quality", "AGGREGATOR"))
                    src_pub = src.get("published_at", "")
                    src_title = src.get("title", "")
                    src_domain = src.get("domain", "")
                    src_tone = float(src.get("tone", 0.0))
                    src_primary = 1 if src.get("is_primary") else 0
                else:
                    src_id = getattr(src, "source_id", "src_unknown")
                    src_name = getattr(src, "source_name", getattr(src, "domain", "Unknown"))
                    src_url = getattr(src, "url", "")
                    src_qual = str(getattr(src, "quality", "AGGREGATOR"))
                    src_pub = getattr(src, "published_at", "")
                    src_title = getattr(src, "title", "")
                    src_domain = getattr(src, "domain", "")
                    src_tone = float(getattr(src, "tone", 0.0))
                    src_primary = 1 if getattr(src, "is_primary", False) else 0

                cursor.execute("""
                    INSERT INTO event_sources_history (
                        event_id, source_id, source_name, url, quality,
                        published_at, title, domain, tone, is_primary
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    event_id, src_id, src_name, src_url, src_qual,
                    src_pub, src_title, src_domain, src_tone, src_primary
                ))

            conn.commit()
            return True

    def get_structured_event(self, event_id: str) -> Optional[Dict[str, Any]]:
        """Retrieves a single structured event by event_id with its sources."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT event_id, title, description, event_type, event_subtype, novelty, severity,
                       event_timestamp, first_seen_timestamp, last_seen_timestamp, geography,
                       countries_json, entities_json, commodities_json, currencies_json, sectors_json,
                       magnitude, magnitude_unit, magnitude_basis, source_count, source_quality,
                       consensus_state, india_relevance_level, india_relevance_score, india_relevance_json,
                       lifecycle_state, persistence_note, market_context_json, anomaly_context_json,
                       scenario_relevance_json, historical_analogue_json, cluster_id, evidence_state,
                       freshness, methodology_version, why_breakdown_json, created_at
                FROM global_events_history
                WHERE event_id = ?
            """, (event_id,))
            row = cursor.fetchone()
            if not row:
                return None

            # Fetch sources
            cursor.execute("""
                SELECT source_id, source_name, url, quality, published_at, title, domain, tone, is_primary
                FROM event_sources_history
                WHERE event_id = ?
            """, (event_id,))
            sources = []
            for s in cursor.fetchall():
                sources.append({
                    "source_id": s[0],
                    "source_name": s[1],
                    "url": s[2],
                    "quality": s[3],
                    "published_at": s[4],
                    "title": s[5],
                    "domain": s[6],
                    "tone": s[7],
                    "is_primary": bool(s[8])
                })

            return {
                "event_id": row[0],
                "title": row[1],
                "description": row[2],
                "event_type": row[3],
                "event_subtype": row[4],
                "novelty": row[5],
                "severity": row[6],
                "event_timestamp": row[7],
                "first_seen_timestamp": row[8],
                "last_seen_timestamp": row[9],
                "geography": row[10],
                "countries": json.loads(row[11]) if row[11] else [],
                "entities": json.loads(row[12]) if row[12] else [],
                "commodities": json.loads(row[13]) if row[13] else [],
                "currencies": json.loads(row[14]) if row[14] else [],
                "sectors": json.loads(row[15]) if row[15] else [],
                "magnitude": row[16],
                "magnitude_unit": row[17],
                "magnitude_basis": row[18],
                "source_count": row[19],
                "source_quality": row[20],
                "consensus_state": row[21],
                "india_relevance": json.loads(row[24]) if row[24] else {"level": row[22], "score": row[23]},
                "lifecycle_state": row[25],
                "persistence_note": row[26],
                "market_context": json.loads(row[27]) if row[27] else None,
                "anomaly_context": json.loads(row[28]) if row[28] else None,
                "scenario_relevance": json.loads(row[29]) if row[29] else None,
                "historical_analogue": json.loads(row[30]) if row[30] else None,
                "cluster_id": row[31],
                "evidence_state": row[32],
                "freshness": row[33],
                "methodology_version": row[34],
                "why_breakdown": json.loads(row[35]) if row[35] else None,
                "created_at": row[36],
                "sources": sources
            }

    def list_structured_events(
        self,
        limit: int = 50,
        event_type: Optional[str] = None,
        india_relevance: Optional[str] = None,
        severity: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Lists structured events with optional filtering ordered by event_timestamp DESC."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            query = """
                SELECT event_id, title, description, event_type, event_subtype, novelty, severity,
                       event_timestamp, first_seen_timestamp, last_seen_timestamp, geography,
                       countries_json, entities_json, commodities_json, currencies_json, sectors_json,
                       magnitude, magnitude_unit, magnitude_basis, source_count, source_quality,
                       consensus_state, india_relevance_level, india_relevance_score, india_relevance_json,
                       lifecycle_state, persistence_note, market_context_json, anomaly_context_json,
                       scenario_relevance_json, historical_analogue_json, cluster_id, evidence_state,
                       freshness, methodology_version, why_breakdown_json, created_at
                FROM global_events_history
                WHERE 1=1
            """
            params = []
            if event_type and event_type != "ALL":
                query += " AND event_type = ?"
                params.append(event_type)
            if india_relevance and india_relevance != "ALL":
                query += " AND india_relevance_level = ?"
                params.append(india_relevance)
            if severity and severity != "ALL":
                query += " AND severity = ?"
                params.append(severity)

            query += " ORDER BY event_timestamp DESC LIMIT ?"
            params.append(limit)

            cursor.execute(query, params)
            rows = cursor.fetchall()

            res = []
            for row in rows:
                ev_id = row[0]
                cursor.execute("""
                    SELECT source_id, source_name, url, quality, published_at, title, domain, tone, is_primary
                    FROM event_sources_history
                    WHERE event_id = ?
                """, (ev_id,))
                sources = []
                for s in cursor.fetchall():
                    sources.append({
                        "source_id": s[0],
                        "source_name": s[1],
                        "url": s[2],
                        "quality": s[3],
                        "published_at": s[4],
                        "title": s[5],
                        "domain": s[6],
                        "tone": s[7],
                        "is_primary": bool(s[8])
                    })

                res.append({
                    "event_id": row[0],
                    "title": row[1],
                    "description": row[2],
                    "event_type": row[3],
                    "event_subtype": row[4],
                    "novelty": row[5],
                    "severity": row[6],
                    "event_timestamp": row[7],
                    "first_seen_timestamp": row[8],
                    "last_seen_timestamp": row[9],
                    "geography": row[10],
                    "countries": json.loads(row[11]) if row[11] else [],
                    "entities": json.loads(row[12]) if row[12] else [],
                    "commodities": json.loads(row[13]) if row[13] else [],
                    "currencies": json.loads(row[14]) if row[14] else [],
                    "sectors": json.loads(row[15]) if row[15] else [],
                    "magnitude": row[16],
                    "magnitude_unit": row[17],
                    "magnitude_basis": row[18],
                    "source_count": row[19],
                    "source_quality": row[20],
                    "consensus_state": row[21],
                    "india_relevance": json.loads(row[24]) if row[24] else {"level": row[22], "score": row[23]},
                    "lifecycle_state": row[25],
                    "persistence_note": row[26],
                    "market_context": json.loads(row[27]) if row[27] else None,
                    "anomaly_context": json.loads(row[28]) if row[28] else None,
                    "scenario_relevance": json.loads(row[29]) if row[29] else None,
                    "historical_analogue": json.loads(row[30]) if row[30] else None,
                    "cluster_id": row[31],
                    "evidence_state": row[32],
                    "freshness": row[33],
                    "methodology_version": row[34],
                    "why_breakdown": json.loads(row[35]) if row[35] else None,
                    "created_at": row[36],
                    "sources": sources
                })
            return res

    def save_event_cluster(self, cluster: Dict[str, Any]) -> bool:
        """Saves an event cluster linking related occurrences."""
        cluster_id = cluster.get("cluster_id")
        if not cluster_id:
            return False
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT OR REPLACE INTO event_clusters_history (
                    cluster_id, cluster_name, cluster_type, member_event_ids_json,
                    relation_basis, primary_theme, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """, (
                cluster_id,
                cluster.get("cluster_name", ""),
                cluster.get("cluster_type", "GENERAL"),
                json.dumps(cluster.get("member_event_ids", [])),
                cluster.get("relation_basis", ""),
                cluster.get("primary_theme", ""),
                cluster.get("created_at", datetime.now(timezone.utc).isoformat())
            ))
            conn.commit()
            return True

    def get_event_clusters(self) -> List[Dict[str, Any]]:
        """Retrieves all tracked event clusters."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT cluster_id, cluster_name, cluster_type, member_event_ids_json,
                       relation_basis, primary_theme, created_at
                FROM event_clusters_history
                ORDER BY created_at DESC
            """)
            clusters = []
            for row in cursor.fetchall():
                clusters.append({
                    "cluster_id": row[0],
                    "cluster_name": row[1],
                    "cluster_type": row[2],
                    "member_event_ids": json.loads(row[3]) if row[3] else [],
                    "relation_basis": row[4],
                    "primary_theme": row[5],
                    "created_at": row[6]
                })
            return clusters

    def get_event_diagnostics(self) -> Dict[str, Any]:
        """Calculates system-level event telemetry and quality metrics."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT COUNT(*) FROM global_events_history")
            total = cursor.fetchone()[0]

            cursor.execute("SELECT event_type, COUNT(*) FROM global_events_history GROUP BY event_type")
            per_cat = {r[0]: r[1] for r in cursor.fetchall()}

            cursor.execute("SELECT source_quality, COUNT(*) FROM global_events_history GROUP BY source_quality")
            per_qual = {r[0]: r[1] for r in cursor.fetchall()}

            cursor.execute("SELECT COUNT(*) FROM global_events_history WHERE india_relevance_level IN ('HIGH', 'MEDIUM')")
            india_rel_count = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM global_events_history WHERE consensus_state = 'CONFLICTING_SOURCES'")
            conflicts = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM event_sources_history")
            total_articles = cursor.fetchone()[0]

            dup_filtered = max(0, total_articles - total)

            return {
                "total_events": total,
                "total_articles_ingested": total_articles,
                "duplicate_articles_filtered": dup_filtered,
                "conflict_count": conflicts,
                "india_relevant_count": india_rel_count,
                "events_per_category": per_cat,
                "events_per_source_quality": per_qual,
                "timestamp": datetime.now(timezone.utc).isoformat()
            }

    # ── PHASE 9: CANONICAL TRANSMISSION GRAPH PERSISTENCE ─────────────────────

    def save_transmission_nodes(self, nodes: List[Dict[str, Any]]) -> int:
        """Saves or updates canonical transmission nodes."""
        if not nodes:
            return 0
        count = 0
        with self._get_conn() as conn:
            cursor = conn.cursor()
            for n in nodes:
                cursor.execute("""
                    INSERT INTO transmission_nodes (
                        node_id, node_type, name, unit, current_value, timestamp,
                        evidence_state, source, freshness, description, exposure_level
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(node_id) DO UPDATE SET
                        node_type=excluded.node_type,
                        name=excluded.name,
                        unit=excluded.unit,
                        current_value=excluded.current_value,
                        timestamp=excluded.timestamp,
                        evidence_state=excluded.evidence_state,
                        source=excluded.source,
                        freshness=excluded.freshness,
                        description=excluded.description,
                        exposure_level=excluded.exposure_level
                """, (
                    n.get("node_id"),
                    n.get("node_type", "RESOURCE"),
                    n.get("name", ""),
                    n.get("unit", ""),
                    n.get("current_value"),
                    n.get("timestamp", datetime.now(timezone.utc).isoformat()),
                    n.get("evidence_state", "OBSERVED"),
                    n.get("source", ""),
                    n.get("freshness", "RECENT"),
                    n.get("description", ""),
                    n.get("exposure_level", "UNKNOWN")
                ))
                count += 1
            conn.commit()
        return count

    def get_transmission_nodes(self, node_type: Optional[str] = None) -> List[Dict[str, Any]]:
        """Retrieves canonical transmission nodes, optionally filtered by node_type."""
        query = "SELECT * FROM transmission_nodes"
        params: List[Any] = []
        if node_type:
            query += " WHERE node_type = ?"
            params.append(node_type.upper())
        query += " ORDER BY node_type, node_id"
        with self._get_conn() as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            cursor.execute(query, params)
            return [dict(r) for r in cursor.fetchall()]

    def save_transmission_edges(self, edges: List[Dict[str, Any]]) -> int:
        """Saves or updates canonical transmission edges."""
        if not edges:
            return 0
        count = 0
        with self._get_conn() as conn:
            cursor = conn.cursor()
            for e in edges:
                cursor.execute("""
                    INSERT INTO transmission_edges (
                        edge_id, source_node, target_node, channel_type, mechanism,
                        direction, magnitude, unit, coefficient, coefficient_type,
                        sample_size, historical_window, evidence_state, source,
                        methodology, stability, uncertainty, is_contradicted,
                        offsetting_notes, regime_dependence, created_at, methodology_version
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(edge_id) DO UPDATE SET
                        source_node=excluded.source_node,
                        target_node=excluded.target_node,
                        channel_type=excluded.channel_type,
                        mechanism=excluded.mechanism,
                        direction=excluded.direction,
                        magnitude=excluded.magnitude,
                        unit=excluded.unit,
                        coefficient=excluded.coefficient,
                        coefficient_type=excluded.coefficient_type,
                        sample_size=excluded.sample_size,
                        historical_window=excluded.historical_window,
                        evidence_state=excluded.evidence_state,
                        source=excluded.source,
                        methodology=excluded.methodology,
                        stability=excluded.stability,
                        uncertainty=excluded.uncertainty,
                        is_contradicted=excluded.is_contradicted,
                        offsetting_notes=excluded.offsetting_notes,
                        regime_dependence=excluded.regime_dependence,
                        created_at=excluded.created_at,
                        methodology_version=excluded.methodology_version
                """, (
                    e.get("edge_id"),
                    e.get("source_node"),
                    e.get("target_node"),
                    e.get("channel_type", "INPUT_COST"),
                    e.get("mechanism", ""),
                    e.get("direction", "NEGATIVE"),
                    e.get("magnitude"),
                    e.get("unit", ""),
                    e.get("coefficient"),
                    e.get("coefficient_type", "HISTORICAL_BETA"),
                    e.get("sample_size"),
                    e.get("historical_window", "252D"),
                    e.get("evidence_state", "HISTORICALLY_SUPPORTED"),
                    e.get("source", ""),
                    e.get("methodology", ""),
                    e.get("stability", "STABLE"),
                    e.get("uncertainty", "LOW"),
                    1 if e.get("is_contradicted") else 0,
                    e.get("offsetting_notes"),
                    e.get("regime_dependence", "NORMAL"),
                    e.get("created_at", datetime.now(timezone.utc).isoformat()),
                    e.get("methodology_version", "9.0.0")
                ))
                count += 1
            conn.commit()
        return count

    def get_transmission_edges(
        self,
        source_node: Optional[str] = None,
        target_node: Optional[str] = None,
        channel_type: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Retrieves canonical transmission edges with optional filters."""
        query = "SELECT * FROM transmission_edges WHERE 1=1"
        params: List[Any] = []
        if source_node:
            query += " AND source_node = ?"
            params.append(source_node)
        if target_node:
            query += " AND target_node = ?"
            params.append(target_node)
        if channel_type:
            query += " AND channel_type = ?"
            params.append(channel_type.upper())
        query += " ORDER BY source_node, target_node"
        with self._get_conn() as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            cursor.execute(query, params)
            return [dict(r) for r in cursor.fetchall()]

    def save_transmission_lead(self, lead: Dict[str, Any]) -> bool:
        """Persists a macro-to-company transmission research lead."""
        lead_id = lead.get("lead_id")
        if not lead_id:
            return False
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT OR REPLACE INTO transmission_leads_history (
                    lead_id, event_id, event_title, channel_type, shock_variable,
                    target_entity, direction, evidence_state, current_state_anomaly_json,
                    exposure_summary, historical_sensitivity, lead_status, disclaimer, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                lead_id,
                lead.get("event_id", ""),
                lead.get("event_title", ""),
                lead.get("channel_type", ""),
                lead.get("shock_variable", ""),
                lead.get("target_entity", ""),
                lead.get("direction", "NEGATIVE"),
                lead.get("evidence_state", "HISTORICALLY_SUPPORTED"),
                json.dumps(lead.get("current_state_anomaly")) if lead.get("current_state_anomaly") else None,
                lead.get("exposure_summary", ""),
                lead.get("historical_sensitivity"),
                "RESEARCH_LEAD",
                lead.get("disclaimer", "Macro research lead only; not a trade signal."),
                lead.get("created_at", datetime.now(timezone.utc).isoformat())
            ))
            conn.commit()
            return True

    def get_transmission_leads(self, limit: int = 50) -> List[Dict[str, Any]]:
        """Retrieves recently identified transmission research leads."""
        with self._get_conn() as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            cursor.execute("""
                SELECT * FROM transmission_leads_history
                ORDER BY created_at DESC LIMIT ?
            """, (limit,))
            rows = []
            for r in cursor.fetchall():
                d = dict(r)
                if d.get("current_state_anomaly_json"):
                    try:
                        d["current_state_anomaly"] = json.loads(d["current_state_anomaly_json"])
                    except Exception:
                        d["current_state_anomaly"] = None
                rows.append(d)
            return rows

    def get_transmission_db_diagnostics(self) -> Dict[str, Any]:
        """Telemetry on transmission nodes, edges, contradictions, and versioning."""
        with self._get_conn() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT COUNT(*) FROM transmission_nodes")
            node_cnt = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM transmission_edges")
            edge_cnt = cursor.fetchone()[0]

            cursor.execute("SELECT evidence_state, COUNT(*) FROM transmission_edges GROUP BY evidence_state")
            edges_by_evidence = {r[0]: r[1] for r in cursor.fetchall()}

            cursor.execute("SELECT COUNT(*) FROM transmission_edges WHERE is_contradicted = 1")
            contradictions = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM transmission_leads_history")
            leads_cnt = cursor.fetchone()[0]

            return {
                "total_nodes": node_cnt,
                "total_edges": edge_cnt,
                "edges_by_evidence_state": edges_by_evidence,
                "contradiction_count": contradictions,
                "total_research_leads": leads_cnt,
                "methodology_version": "9.0.0",
                "timestamp": datetime.now(timezone.utc).isoformat()
            }


# Global singleton

baseline_store = BaselineStore()





