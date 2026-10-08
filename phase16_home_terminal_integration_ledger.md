# Phase 16 — Home / Terminal Integration Ledger

**Project:** INDIA INTELLIGENCE — Economic & Market Intelligence Terminal  
**Phase:** 16 — Home / Terminal Integration  
**Model Policy:** Gemini Only (Zero Claude)  
**Execution Timestamp:** 2026-10-08T15:33:00+05:30  
**Methodology Version:** 16.0.0  
**Status Certification:**
- Engineering Status: 🟢 COMPLETE
- Research Validation: 🟡 CONTROLLED (Heuristic ranking v1; carried yellow debt preserved)
- External Factual Verification: 🟡 PARTIALLY_VERIFIED (Primary sovereign benchmarks verified; corporate pass-through unmeasured)

---

## 1. What Changed
- **Home Workstation Refactored:** Transformed `frontend/src/pages/Home.jsx` from a preliminary widget grid into a unified, high-density institutional analyst workstation that synthesizes the entire terminal pipeline to answer: **"What matters right now?"**
- **Canonical Home Data Contract (`HomeSnapshot`):** Added comprehensive data contracts in `src/contracts.py`:
  - `HomeSnapshot`
  - `DominantIntelligenceStory`
  - `HomeMarketState`
  - `HomeActiveAlert`
  - `HomeResearchLead`
  - `SystemHealthReport`
  - `DominantStoryCompanyExposure`
  - `DominantStoryMarketReaction`
  - `DominantStoryEvidenceItem`
  - `DominantStoryContradictions`
- **Canonical Aggregator Service (`src/home_engine.py`):** Created a zero-duplication synthesis engine that aggregates existing baseline stores, transmission graphs, event-reaction studies, provenance calculation ledgers, and active alert systems without recalculating business logic.
- **Canonical API Endpoint (`GET /api/home`):** Registered in `src/server.py` with point-in-time cutoff support and fast sub-250ms response time.
- **Interactive Bridges:**
  - **Trust Inspector (Phase 14):** Directly wired via `"WHY?"` / `"AUDIT"` buttons opening the audit drawer on any evidence ID or calculation ID.
  - **AI Investigator (Phase 13):** Wired via `"INVESTIGATE IN AI INVESTIGATOR →"` pre-filling query, target event, and asset parameters.
- **Test Suite (`tests/test_home_integration.py`):** Built 14 dedicated test cases verifying contract integrity, narrative heuristic ranking disclosure, epistemic language preservation, PIT filtering, and graceful degradation.

---

## 2. Home Architecture
```
                                     HOME (Workstation)
                                              │
    ┌────────────────────┬────────────────────┼────────────────────┬────────────────────┐
    ▼                    ▼                    ▼                    ▼                    ▼
SYSTEM TELEMETRY    MARKET STATE        DOMINANT STORY        ACTIVE ALERTS       RESEARCH LEADS
(Market, Macro,     (NIFTY, VIX, FX,    (Heuristic Rank       (Top 3-5 bounded    (Unresolved yellow
 News, Evidence,     Brent, Gold,        WHAT HAPPENED (OBS)   Material, Watch,    research debt
 Provenance)         Anomalies)          WHY IT MATTERS (INF)  Data Quality)       caveats)
                                         TRANSMISSION (6-Step)
                                         EXPOSURE (CALC)
                                         REACTION (Phase 10)
                                         EVIDENCE (Phase 12/14)
                                         CONTRADICTIONS (Phase 14)
                                              │
                         ┌────────────────────┴────────────────────┐
                         ▼                                         ▼
                 AI INVESTIGATOR                            TRUST INSPECTOR
                 (/investigate?q=...)                       (Audit Drawer)
```

---

## 3. APIs Reused / Added
### Added:
- `GET /api/home`: Canonical synthesis endpoint returning `HomeSnapshot` with point-in-time cutoff support (`?cutoff=ISO_TIMESTAMP`).

### Reused Existing APIs & Backends:
- `GET /api/market-status`: Exchange trading session hours and real-time countdown.
- `GET /api/signals`: India Risk Score (IRS), macro regime classification, and GDELT sentiment.
- `GET /api/evidence/all`: Verified records from Evidence Vault.
- `GET /api/evidence/provenance/{id}`: Canonical provenance records.
- `GET /api/evidence/calculation/{calc_id}`: Mathematical calculation ledger records (`CALC-BETA-BPCL-BRENT`).
- `GET /api/evidence/conflicts`: Structured non-averaged source divergence records (`CONF-01-CRUDE-BASKET`).
- `GET /api/evidence/trust/{target_id}`: Trust Inspector audit reports.
- `GET /api/events`: Structured global events surveillance.
- `GET /api/anomalies`: Volatility sigma and open interest buildup detections.
- `/ws/feed` and `/ws/live`: Real-time WebSocket terminal streams.

---

## 4. Existing Engines Reused
1. `src/baseline_store.py`: Structured events, recent anomalies, and historical features.
2. `src/transmission_engine.py`: 6-stage shock transmission graph (`TRANSMISSION_CHAINS`, Middle East crude disruption).
3. `src/reaction_engine.py`: Event-study framework, `ZERO_ALPHA_MARKET_MODEL`, `WINDOW_ABNORMAL_RETURN`, operational z-score bands.
4. `src/provenance_engine.py`: Calculation ledger, canonical provenance records, source conflict registry, PIT validation.
5. `src/evidence_engine.py`: Evidence retrieval, verification states, and citation hashes.
6. `src/commodity_engine.py`: Landed cost formulas, duty adjustments, and cross-commodity spreads.
7. `src/scenario_engine.py`: Macroeconomic shock baseline indicators (RBI repo rate, G-Sec 10Y, USD/INR).

---

## 5. Dominant-Story Methodology
- **Labeling Disclosure:** Explicitly labeled in contract and UI as:
  `"MATERIALITY PRIORITY — HEURISTIC (Highest severity x India exposure index)"` with `methodology_label="HEURISTIC_SYNTHESIS_V1"`.
- **Epistemic Classification:**
  - **WHAT HAPPENED:** `OBSERVED` (Brent surge +4.80% to $85.12/bbl; ICE futures settlement).
  - **WHY IT MATTERS:** `INFERRED` (India crude import dependency 87.4%; pass-through to downstream margins).
  - **INDIA TRANSMISSION:** 6-step structural pipeline.
  - **INDIA EXPOSURE:** `CALCULATED` (+$10/bbl expands trade deficit ~$14-16 Bn; +10% crude adds 35-45 bps CPI).
  - **COMPANY EXPOSURES:** `CALCULATED` / `MODELLED` (Empirical betas: BPCL -0.42, IOC -0.38, HPCL -0.46, INDIGO 38-42% fuel ratio, ONGC +0.32).
  - **MARKET REACTION:** `CALCULATED` (Observed -2.40%, Expected +0.32%, Abnormal Return -2.72%, 2.8σ operational z-score).
  - **EVIDENCE:** `OBSERVED` / `CALCULATED` (EV-101, EV-102, EV-106).
  - **CONTRADICTIONS:** `OBSERVED` (CONF-01-CRUDE-BASKET: physical PPAC lag vs prompt paper ICE).
  - **UNCERTAINTY:** Carried yellow research debt explicitly displayed.

---

## 6. Alert Integration
- Bounded prioritization of top active alerts (Phase 15 integration):
  1. `MATERIAL`: Energy Anomaly: OMC Margin Compression (BPCL/HPCL -2.4% / -2.8% drawdowns with +19% OI buildup).
  2. `WATCH`: Global Risk Watch: Strait of Hormuz Tanker Transit Alert (war risk premiums +40-70%).
  3. `DATA_QUALITY`: Data Quality: Secondary Commodity Feed Latency (secondary feed delayed 15m; ICE prompt benchmark used).

---

## 7. Transmission Integration
- Displays horizontal 6-step structural transmission pipeline:
  $$\text{GLOBAL EVENT} \longrightarrow \text{COMMODITY (Brent)} \longrightarrow \text{IMPORT BILL} \longrightarrow \text{CURRENCY / MACRO} \longrightarrow \text{SECTOR (OMCs)} \longrightarrow \text{COMPANY (BPCL / HPCL)}$$
- Links directly to `/transmission` for complete multi-sector graph inspection.

---

## 8. Reaction Integration
- Reuses Phase 10 event-study engine:
  - Benchmark: `NIFTY 50`
  - Key Asset: `BPCL`
  - Model: `ZERO_ALPHA_MARKET_MODEL`
  - Window: `WINDOW_ABNORMAL_RETURN (T+1D)`
  - Observed Return: `-2.40%`
  - Expected Return: `+0.32%`
  - Abnormal Return: `-2.72%`
  - Operational Z-Score: `2.8σ (OPERATIONAL_Z_SCORE_BANDS)`
  - Historical Rarity: `96th historical percentile`
  - Event Alignment: `ALIGNED_WITH_TRANSMISSION`

---

## 9. Evidence & Provenance Integration
- Every claim is traceable to primary citations:
  - `EV-101`: RBI Reference USD/INR Telemetry (`PRIMARY`, `LIVE`).
  - `EV-102`: NSE OMC Return Dispersion & Delivery (`PRIMARY`, `LIVE`).
  - `EV-106`: PPAC Petroleum Basket Gazette (`PRIMARY`, `DAILY`).
- Directly opens Phase 14 `TrustInspector` on clicking `"WHY?"` or `"AUDIT"`.

---

## 10. AI Investigator Bridge
- `"INVESTIGATE IN AI INVESTIGATOR →"` button bridges directly to `/investigate` pre-populating:
  - Query: `"Why did Brent crude surge +4.8% and how does the shock propagate into Indian OMCs and USD/INR?"`
  - Symbols: `BPCL`, `IOC`, `HPCL`, `ONGC`, `INDIGO`
  - Sectors: `ENERGY`, `OMC`, `AVIATION`
  - Target Event: `EVT-MIDEAST-CRUDE-01`
  - Cutoff timestamp.

---

## 11. Freshness Handling
- Preserves explicit freshness states:
  - `LIVE`: NIFTY, SENSEX, VIX, USD/INR, minute alerts.
  - `RECENT`: Commodity prompt prices, calculated rolling betas.
  - `DAILY`: PPAC crude basket price, macro sovereign indicators.
- Prohibits flattening live market data into daily macro series without disclosure.

---

## 12. Failure States
- **Graceful Subsystem Degradation:** If individual components fail or are empty:
  - Market data falls back to safe cached values.
  - News/events surveillance degrades to `DEGRADED` telemetry without crashing.
  - Subsystems report their actual state (`DEGRADED`, `STALE`, `UNAVAILABLE`) instead of masking failures.

---

## 13. System Health
- Real-time telemetry monitoring 6 independent subsystems:
  1. `market_data`: `HEALTHY` (Baseline store responsive with tracked anomalies).
  2. `macro`: `HEALTHY` (Scenario engine macro shock variables active).
  3. `news`: `HEALTHY` (Surveillance tracking structured events).
  4. `evidence`: `HEALTHY` (Evidence Vault contains verified indexed documents).
  5. `websocket`: `HEALTHY` (WebSocket hub active).
  6. `provenance`: `HEALTHY` (Provenance records, calculation ledgers, and conflict registry verified).

---

## 14. Frontend Changes
- `frontend/src/pages/Home.jsx`:
  - Institutional dark terminal theme (`#080a0e`, `#0d1117`, `#1b222f`).
  - Removed static disconnected mock cards.
  - High-density 12-column analytical workstation.
  - Monospace tabular figures with `TickValue`.
  - Dominant story narrative breakdown with epistemic badges.
  - Company exposure table with direct `"WHY?"` audit triggers.
  - Phase 10 observed market reaction comparison.
  - Supporting evidence vs contradictory evidence panels.
  - Active alerts strip & research leads desk.
  - Integrated `TrustInspector` drawer.

---

## 15. Tests
- Created `tests/test_home_integration.py` with 14 comprehensive test cases:
  1. `test_api_home_snapshot_status_and_schema` (200 OK and complete schema)
  2. `test_dominant_story_heuristic_ranking_label` (explicit heuristic label)
  3. `test_epistemic_language_preservation_in_narrative` (OBSERVED, INFERRED, CALCULATED, MODELLED)
  4. `test_transmission_chain_integration_phase9` (6-stage structural transmission)
  5. `test_market_reaction_study_integration_phase10` (Zero-Alpha model, window AR, z-score bands)
  6. `test_provenance_linkage_phase14` (CALC-BETA-BPCL-BRENT and PROV-EV102 linkages)
  7. `test_contradictions_and_conflict_preservation` (no synthetic averaging)
  8. `test_active_alerts_bounded_prioritization_phase15` (top material, watch, data quality)
  9. `test_research_leads_surface_carried_yellow_debt` (4 research leads with debt phases)
  10. `test_system_health_telemetry` (all 6 subsystems monitored)
  11. `test_ai_investigator_bridge_context` (pre-structured investigator query context)
  12. `test_home_engine_cutoff_pit_preservation` (PIT validation and cutoff propagation)
  13. `test_home_engine_graceful_degradation_on_empty_server_state` (safe defaults on None)
  14. `test_zero_duplicate_calculations` (retrieves seeded calculation ledger, no recomputation)

---

## 16. Full Regression
- **Full Pytest Suite:**
  ```text
  collected 255 items
  ====================== 255 passed, 12 warnings in 25.24s ======================
  ```
  - **Zero regressions** across all 15 previous test suites.

---

## 17. Frontend Build
- **Vite Production Build:**
  ```text
  vite v5.4.21 building for production...
  ✓ 1735 modules transformed.
  ✓ built in 12.23s
  ```
  - Zero JSX compilation errors, zero routing breaks.

---

## 18. Browser / Runtime Verification
- Runtime smoke test via test client verified:
  - `GET /api/home` $\longrightarrow$ `200 OK`
  - Headline: `"Middle East Transit Stress & Crude Escalation: Strategic Pass-Through into Indian Energy & FX"`
  - Exposures: 5 companies
  - Alerts: 3 bounded alerts
  - System Health: `HEALTHY`

---

## 19. Research Validation
- **Status:** 🟡 CONTROLLED
- **Rationale:** Home's dominant story selection uses heuristic materiality ranking (`severity * India relevance`) rather than an empirically validated probabilistic ranking model. The heuristic nature is explicitly labeled in the UI and contracts.

---

## 20. External Factual Verification
- **Status:** 🟡 PARTIALLY_VERIFIED
- **Rationale:** Primary sovereign benchmarks (RBI reference rate, NSE bhavcopy settlement, PPAC petroleum import statistics) are verified against official releases. However, corporate-level marketing margin pass-through and administrative pump price caps are subject to policy discretion and are unmeasured in streaming feeds.

---

## 21. All Carried-Forward Yellow Debt
1. **Phase 2 / 2.1:** Heuristic statistical thresholds (sigma bands); limited broad-regime validation.
2. **Phase 3:** Refinery parity and daily crack spread margins: `NOT_MEASURED` in streaming feeds.
3. **Phase 4:** High delivery percentage does not prove institutional conviction vs retail capitulation.
4. **Phase 5 / 5.1:** Corporate exposure filings verification and non-linear debt pass-through.
5. **Phase 6:** Anomaly orthogonality, double-counting, and cross-validation limitations.
6. **Phase 7:** Heuristic scenario uncertainty bounds; limited historical stress validation.
7. **Phase 8:** Controlled research universe; event taxonomy generalization limits.
8. **Phase 9:** Calibrated transmission elasticities require real-time empirical monitoring.
9. **Phase 10:** Zero-alpha abnormal returns use operational z-score bands; does not imply universal Gaussianity.
10. **Phase 11:** Methodology FDR multiple-testing correction across simultaneous anomaly clusters.
11. **Phase 12:** Scoped RAG benchmark; controlled external verification.
12. **Phase 13:** Scoped AI investigator benchmark; citation entailment limitations on edge queries.
13. **Phase 14:** Provenance ensures auditability and reproducibility, not underlying objective truth of third-party claims.
14. **Phase 15:** Alert thresholds are heuristic; historical predictive power of alerts remains unmeasured.

---

## 22. New Yellow Debt
- **Home Ranking Heuristic:** Dominant story selection prioritizes highest severity and India relevance by heuristic score; optimal ranking under multi-crisis regimes is not yet cross-validated against historical analyst attention logs.

---

## 23. Not Implemented
- Automatic automated narrative rewriting via third-party LLMs on every tick (prohibited to maintain deterministic latency and PIT safety).
- Third-party message queues (Kafka/Redis) — preserved in-process architecture.

---

## 24. Not Verified
- Multi-month continuous production runtime under heavy real-time tick load.

---

## 25. Data Unavailable
- Real-time internal daily OMC gross refining margin (GRM) accounting ledgers (proprietary and confidential to refiners).

---

## 26. Performance & Security Limitations
- In-memory WebSocket hub caps concurrent client fan-out to single-node capacity (~1,000 active connections).

---

## 27. Exact Stopping Point
- **Phase 16 is 100% COMPLETE.**
- **STOPPED BEFORE PHASE 17 (Final QA / Production Certification).** Zero Phase 17 code written.
