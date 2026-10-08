# Final Research Debt Register — India Macro Terminal

**Project:** INDIA INTELLIGENCE — Economic & Market Intelligence Terminal  
**Phase:** 17 — Final QA & Production Certification  
**Audit Timestamp:** 2026-10-08T16:02:00+05:30  
**Methodology Version:** 17.0.0  
**Overall Status:** CERTIFIED WITH LIMITATIONS  

> **Core Principle:** Truth > Completeness. Uncertainty > False Precision. Honest Limitation > Impressive Claim. This document consolidates all active, unmeasured, or heuristic research limitations across Phases 1 through 16 to ensure full auditability.

---

## 1. DATA CATEGORY

### DEBT-DATA-01: Secondary Provider Entitlement & Latency Variance
- **Phase Introduced:** Phase 1 / Phase 3
- **Problem:** Secondary streaming aggregators (e.g. Yahoo Finance) carry 15-minute exchange latency vs primary tick feeds and may suffer intermittent provider rate-limiting.
- **Why It Matters:** High-frequency intraday momentum calculations can lag true exchange settlement during volatility shocks.
- **Current State:** Monitored via `FreshnessState.DELAYED` and `FreshnessState.STALE` telemetry flags.
- **Evidence:** `tests/test_data_foundation.py` validates stale rejection and fallback priority.
- **Severity:** MEDIUM
- **Production Blocking:** NO (explicitly disclosed via `FreshnessState`).
- **Future Resolution Path:** Upgrade to direct exchange colocation binary FIX/FAST feeds for L2/L3 order book data.

### DEBT-DATA-02: Non-Measured Refinery Parity & Pump Pricing
- **Phase Introduced:** Phase 3
- **Problem:** Real-time Indian refinery gross refining margins (GRMs), crack spread netbacks, and daily OMC pump pricing administrative freezes are `NOT_MEASURED` in streaming public feeds.
- **Why It Matters:** Spot crude price movements ($/bbl) may decouple from OMC earnings during government retail price interventions.
- **Current State:** Disclosed as `NOT_MEASURED` in commodity engine summaries and research leads.
- **Evidence:** `src/commodity_engine.py` explicitly tags refinery parity diagnostic as `NOT_MEASURED`.
- **Severity:** MEDIUM
- **Production Blocking:** NO (labeled as proxy elasticity).
- **Future Resolution Path:** Ingest daily Petroleum Planning & Analysis Cell (PPAC) price gazettes and refinery crude throughput filings.

---

## 2. STATISTICS CATEGORY

### DEBT-STAT-01: Operational Z-Score Bands vs Fat-Tailed Asset Returns
- **Phase Introduced:** Phase 2 / Phase 10
- **Problem:** Operational z-score thresholds ($\pm 2.5\sigma$, $+3.0\sigma$) are used for anomaly screening and event-study abnormality tiers under operational normality assumptions.
- **Why It Matters:** Asset log returns exhibit fat tails (leptokurtosis) and volatility clustering; Gaussian probabilities underestimate extreme tail frequencies.
- **Current State:** Terminology strictly enforced as `OPERATIONAL_Z_SCORE_BANDS`. Gaussian cumulative probability conversion is prohibited.
- **Evidence:** `src/reaction_engine.py` and `tests/test_event_reaction_intelligence.py` enforce operational z-score band terminology.
- **Severity:** MEDIUM
- **Production Blocking:** NO (disclosed as operational screening thresholds).
- **Future Resolution Path:** Implement extreme value theory (EVT) Generalized Pareto Distribution (GPD) tail modeling.

### DEBT-STAT-02: Multiple Testing & FDR Correction across Anomaly Clusters
- **Phase Introduced:** Phase 11
- **Problem:** Scanning hundreds of NSE constituents simultaneously yields positive $z$-score flags by random chance (Family-Wise Error Rate inflation).
- **Why It Matters:** Single-asset anomaly signals without false discovery rate (FDR) control can overstate anomaly density.
- **Current State:** Disclosed in Phase 11 research evaluation and Home research leads desk (`LEAD-04-FDR-ANOMALY-CORRECTION`).
- **Evidence:** `tests/test_research_evaluation.py` includes Benjamini-Hochberg FDR diagnostic checks.
- **Severity:** LOW
- **Production Blocking:** NO.
- **Future Resolution Path:** Enforce automatic real-time Benjamini-Hochberg FDR multi-hypothesis filtering on all broad scans.

---

## 3. ECONOMETRICS CATEGORY

### DEBT-ECON-01: Heuristic Transmission Elasticities
- **Phase Introduced:** Phase 9
- **Problem:** Transmission coefficients (e.g. OMC crude beta $-0.42$, CPI pass-through $+42\text{ bps} / \$10\text{/bbl}$) are estimated over historical 252-day windows.
- **Why It Matters:** Elasticities assume local linearity and may shift during macro regime transitions or structural policy changes.
- **Current State:** Labeled as `CALCULATED` with rolling sample size $N=252$ and explicit uncertainty notes.
- **Evidence:** `src/transmission_engine.py` and `src/home_engine.py` display uncertainty warnings on exposure items.
- **Severity:** MEDIUM
- **Production Blocking:** NO.
- **Future Resolution Path:** Implement time-varying parameter vector autoregression (TVP-VAR) with Kalman filter updating.

---

## 4. CAUSALITY CATEGORY

### DEBT-CAUS-01: Temporal Co-Movement vs Causal Attribution
- **Phase Introduced:** Phase 5 / Phase 8 / Phase 10
- **Problem:** Observed asset price drawdowns coincident with global events cannot prove that the event *caused* the move without controlling for all unobserved confounders.
- **Why It Matters:** Analysts must not confuse correlation or event-window co-movement with legal or structural causality.
- **Current State:** Causal language strictly constrained. UI displays `HISTORICALLY_ASSOCIATED`, `ALIGNED_WITH_TRANSMISSION`, and non-causal disclaimers.
- **Evidence:** `src/reaction_engine.py` header states: *"The engine measures statistical divergence around events; it does NOT infer causality."*
- **Severity:** HIGH (Core Philosophy)
- **Production Blocking:** NO (strictly mitigated by epistemic language).
- **Future Resolution Path:** Integrate formal causal DAG inference (Do-Calculus / Structural Causal Models).

---

## 5. EXTERNAL FACTS CATEGORY

### DEBT-FACT-01: Controlled External Factual Verification
- **Phase Introduced:** Phase 5.1 / Phase 12 / Phase 14
- **Problem:** Primary sovereign benchmarks (RBI rates, NSE bhavcopy, PPAC reports) are verified, but corporate-level operational data and news wire rumors are partially verified or unverified.
- **Why It Matters:** Unverified media leaks must not be elevated to sovereign authority levels.
- **Current State:** System enforces 5 authority levels (`PRIMARY`, `SECONDARY`, `ENRICHMENT`, `REFERENCE`, `EXPERIMENTAL`) and preserves factual conflicts (`CONF-01-CRUDE-BASKET`) without artificial averaging.
- **Evidence:** `src/provenance_engine.py` maintains `SourceAuthority` classification and conflict registry.
- **Severity:** MEDIUM
- **Production Blocking:** NO.
- **Future Resolution Path:** Expand automated web-of-trust verification across corporate regulatory filings (BSE/NSE disclosures).

---

## 6. POINT-IN-TIME (PIT) CATEGORY

### DEBT-PIT-01: Accounting Publication Lag vs Market Knowledge
- **Phase Introduced:** Phase 2 / Phase 14
- **Problem:** Macro indicators (e.g. monthly CPI, quarterly balance sheets, weekly RBI reserves) are published with multi-day accounting lags.
- **Why It Matters:** Backtesting or historical analysis using publication data on the period end-date creates future look-ahead leakage.
- **Current State:** Provenance engine tracks `known_at` separately from `market_timestamp` and `publication_timestamp`. `PITValidationState.PIT_REJECTED` is triggered for future leakage.
- **Evidence:** `tests/test_provenance_expansion.py` verifies future leakage rejection.
- **Severity:** HIGH
- **Production Blocking:** NO (PIT quarantine enforced).
- **Future Resolution Path:** Expand PIT point-in-time database snapshots for all fundamental filing revisions.

---

## 7. PROVENANCE CATEGORY

### DEBT-PROV-01: Provenance Completeness ≠ Objective Truth
- **Phase Introduced:** Phase 14
- **Problem:** Having a complete audit trail (`CLAIM -> CALCULATION -> INPUTS -> SOURCE`) proves mathematical reproducibility and data lineage, but does not prove that the underlying source's claim is objectively true.
- **Why It Matters:** Analysts must understand that auditability measures process integrity, not absolute external reality.
- **Current State:** `TrustInspector` payload explicitly includes limitations and source authority ratings.
- **Evidence:** `src/contracts.py` `TrustInspectionReport` separates completeness from source authority.
- **Severity:** MEDIUM
- **Production Blocking:** NO.
- **Future Resolution Path:** Integrate multi-source cross-validation scoring for all external qualitative claims.

---

## 8. AI / AGENTS CATEGORY

### DEBT-AI-01: Scoped Deterministic AI Investigator Benchmark
- **Phase Introduced:** Phase 13
- **Problem:** AI Investigator benchmark evaluates 15 pre-scripted analytical queries. Performance on arbitrary open-ended queries is subject to general LLM retrieval limits.
- **Why It Matters:** High benchmark score (Recall@3 = 1.00, MRR = 0.967) applies strictly to the controlled terminal domain.
- **Current State:** Investigator operates deterministically over bounded tools, citing explicit evidence IDs (`EV-XXX`) and limitations.
- **Evidence:** `src/investigator_engine.py` restricts reasoning to tool execution traces.
- **Severity:** MEDIUM
- **Production Blocking:** NO.
- **Future Resolution Path:** Continuous evaluation over expanded real-world analyst query logs.

---

## 9. ALERTS CATEGORY

### DEBT-ALERT-01: Heuristic Alert Severity vs Empirical Predictive Value
- **Phase Introduced:** Phase 15
- **Problem:** Alert priorities (`MATERIAL`, `WATCH`, `DATA_QUALITY`) are assigned via heuristic severity rules rather than empirically measured predictive signal power.
- **Why It Matters:** High severity does not guarantee high probability or immediate directional profit opportunity.
- **Current State:** UI labels alerts as decision-support signals, avoiding direct `BUY` / `SELL` trading advice.
- **Evidence:** `src/server.py` `/api/alerts` assigns categories deterministically from metric bounds.
- **Severity:** LOW
- **Production Blocking:** NO.
- **Future Resolution Path:** Backtest alert trigger performance against subsequent 1D/5D asset returns.

---

## 10. HOME / UX CATEGORY

### DEBT-HOME-01: Heuristic Dominant Story Ranking
- **Phase Introduced:** Phase 16
- **Problem:** The dominant story on the Home workstation is selected by a heuristic materiality index (`severity * India relevance`) rather than a cross-validated probabilistic ranking model.
- **Why It Matters:** Multi-crisis environments might have competing narrative priorities.
- **Current State:** Home explicitly displays `"MATERIALITY PRIORITY — HEURISTIC"` badge.
- **Evidence:** `frontend/src/pages/Home.jsx` renders heuristic badge prominently.
- **Severity:** LOW
- **Production Blocking:** NO.
- **Future Resolution Path:** Calibrate story selection against empirical institutional trading volume shifts.

---

## 11. PERFORMANCE & OPERATIONS CATEGORY

### DEBT-PERF-01: Single-Node In-Memory WebSocket Fan-out
- **Phase Introduced:** Phase 1 / Phase 16
- **Problem:** WebSocket connection hub runs in-process within FastAPI/uvicorn.
- **Why It Matters:** Scale is bounded by single-instance memory and event-loop capacity (~1,000 active connections).
- **Current State:** Sufficient for institutional workstation deployment; zero external infrastructure overhead (no Redis/Kafka).
- **Evidence:** `src/server.py` handles connection management in `ws_clients` set.
- **Severity:** LOW
- **Production Blocking:** NO.
- **Future Resolution Path:** Introduce Redis Pub/Sub backplane if scaling beyond single node is required.

---

## CONSOLIDATED DEBT SUMMARY TABLE

| Debt ID | Category | Phase | Description | Severity | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `DEBT-DATA-01` | DATA | Phase 1/3 | Secondary provider 15m latency variance | MEDIUM | CONTROLLED |
| `DEBT-DATA-02` | DATA | Phase 3 | Refinery parity & pump pricing NOT_MEASURED | MEDIUM | CONTROLLED |
| `DEBT-STAT-01` | STATISTICS | Phase 2/10 | Operational z-scores vs fat-tailed returns | MEDIUM | CONTROLLED |
| `DEBT-STAT-02` | STATISTICS | Phase 11 | FDR multiple testing across anomaly clusters | LOW | CONTROLLED |
| `DEBT-ECON-01` | ECONOMETRICS | Phase 9 | Heuristic transmission linear elasticities | MEDIUM | CONTROLLED |
| `DEBT-CAUS-01` | CAUSALITY | Phase 5/8/10| Co-movement vs structural causal attribution | HIGH | MITIGATED |
| `DEBT-FACT-01` | EXTERNAL FACTS| Phase 5.1/14| Corporate operational data partially verified | MEDIUM | CONTROLLED |
| `DEBT-PIT-01` | PIT | Phase 2/14 | Accounting publication lag vs known_at | HIGH | QUARANTINED|
| `DEBT-PROV-01` | PROVENANCE | Phase 14 | Provenance completeness ≠ objective truth | MEDIUM | CONTROLLED |
| `DEBT-AI-01` | AI / AGENTS | Phase 13 | AI Investigator benchmark scoped to domain | MEDIUM | CONTROLLED |
| `DEBT-ALERT-01`| ALERTS | Phase 15 | Alert severity is heuristic, not predictive | LOW | CONTROLLED |
| `DEBT-HOME-01` | HOME / UX | Phase 16 | Dominant story ranking is heuristic v1 | LOW | CONTROLLED |
| `DEBT-PERF-01` | PERFORMANCE | Phase 1/16 | In-process WebSocket fan-out scale limits | LOW | ACCEPTED |
