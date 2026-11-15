# Ultimate Claude Opus Prompt Playbook: India Macro Terminal Refactor

Use these prompts sequentially with **Claude Opus**. Each prompt is scoped to prevent context-window truncation, enforces strict build verification, and addresses both your **"Calm Editorial" UI overhaul** and the **critical backend bugs** uncovered during our code audit.

---

## Prompt 0: Global Guardrails & Shared Primitives + `Markets.jsx` Pilot
*(Copy and paste this first to complete Step 2 of your current plan while ensuring the app shell and shared tables don't clash with `Markets.jsx`.)*

```text
Act as a Principal Frontend Architect and Quantitative UX Designer. We are executing the "Calm Editorial" design system migration across the India Macro Terminal (`frontend/src/`).

Before we batch-migrate all 17 pages, we must complete the Gold-Standard Pilot on `frontend/src/pages/Markets.jsx` AND align our shared layout/UI primitives so `Markets.jsx` does not sit inside a hardcoded dark cyber-terminal shell.

### 1. DESIGN SYSTEM TOKENS & RULES ("CALM EDITORIAL")
- **Surfaces & Containers**: Use `bg-surface border border-border-subtle rounded-card p-5 shadow-card`. Eliminate all hardcoded dark hex wells (`#06080c`, `#0a0e17`, `#0e131d`, `#121824`, `#1a2230`) and rigid `2px` brutalist borders.
- **Typography & Tabular Figures**:
  - Editorial headers: Clean, readable hierarchy with a 1-line plain-English subtitle explaining *what* the desk measures and *why* it matters.
  - All numeric values (indices, stock prices, % changes, ₹ Cr flows, z-scores, PCR, IV): MUST enforce `tabular-price` (`font-mono tabular-nums`).
- **Muted Semantic Market Badges**:
  - Bullish / Positive: Text `#15803D` on `#F0FDF4` mint surface (Dark mode: `#34D399` text on `rgba(16, 185, 129, 0.12)`).
  - Bearish / Negative: Text `#B91C1C` on `#FEF2F2` rose surface (Dark mode: `#F87171` text on `rgba(244, 63, 94, 0.12)`).
  - Neutral / Watch / Synthetic: Text `#B45309` on `#FFFBEB` amber cream surface (Dark mode: `#FBBF24` text on `rgba(245, 158, 11, 0.12)`).
- **Epistemic Honesty**: If any F&O or market payload has `is_synthetic: true` or `freshness: "SYNTHETIC_TEST_ONLY"`, display a calm, unmistakable `"Simulated Baseline (EOD Reference)"` badge rather than passing it off as live exchange order flow.

### 2. FILES TO REFACTOR IN THIS TURN
1. **Shared Primitives & Layout Shell** (update hardcoded hexes/borders to match `tailwind.config.js` and `index.css`):
   - `frontend/src/components/ui/Card.jsx`
   - `frontend/src/components/ui/Badge.jsx`
   - `frontend/src/components/ui/Section.jsx`
   - `frontend/src/components/ui/InstitutionalTable.jsx`
   - `frontend/src/components/layout/Layout.jsx`
   - `frontend/src/components/layout/Navbar.jsx`
   - `frontend/src/components/layout/SidebarNav.jsx`
2. **Gold-Standard Pilot Page**:
   - `frontend/src/pages/Markets.jsx`
   - `frontend/src/components/intel/MarketReactionDesk.jsx` (if rendered inside Markets/shared views)

### 3. SPECIFIC COPY & TABLE UPDATES FOR `Markets.jsx`
- Rename `"MULTI-ASSET CASH MATRIX"` → **"Top Traded Indian Equities"**
  - Subtitle: *"Live pricing, institutional delivery volume, and statistical activity across benchmark constituents."*
- Rename `"F&O POSITIONING & BUILDUP"` → **"Futures & Options Market Sentiment"**
  - Subtitle: *"Derivatives open interest analysis identifying institutional accumulation and short defense."*
- Rename `"CASH DELIVERY INTEL"` → **"Institutional Delivery Insights"**
  - Subtitle: *"Tracking real equity ownership transfers vs. intraday speculative noise."*
- Clarify raw acronym column headers with plain-English labels + tooltips:
  - `Vol (σ)` → `Unusual Volume`
  - `PCR` → `Put-Call Ratio`
  - `VWAP` → `Avg Traded Price (VWAP)`
  - `OI Chg %` → `Open Interest Change`

### 4. VERIFICATION
- Preserve all Zustand store bindings (`useTerminalStore`), API calls, and sorting/filtering state.
- Run `npm run build` in `frontend/` and fix any JSX, import, or Tailwind class errors before finishing.
```

---

## Prompt 1: Frontend Batch 1 — Core Retail & Narrative Views (`Home`, `Pulse`, `Events`, `Evidence`)
*(Run this once `Markets.jsx` and the layout shell pass `npm run build`.)*

```text
Proceed to **Batch 1 (Core Retail & Narrative Views)** of the "Calm Editorial" refactoring. Apply the exact same container, typography, semantic badge, and plain-English editorial standards established in `Markets.jsx`.

### FILES TO REFACTOR IN THIS BATCH
1. `frontend/src/pages/Home.jsx`
2. `frontend/src/pages/Pulse.jsx`
3. `frontend/src/pages/Events.jsx`
4. `frontend/src/pages/Evidence.jsx`
5. `frontend/src/components/intel/TrustInspector.jsx` (shared provenance drawer/modal used across Home, Events, and Evidence)
6. `frontend/src/components/telemetry/HighDensityIndexGrid.jsx`

### PAGE-SPECIFIC REQUIREMENTS
1. **`Home.jsx` (Command Desk)**:
   - Replace hardcoded `#06080c` and `#1f1015` terminal boxes and heavy inline RGBA styles with `bg-surface border border-border-subtle rounded-card p-5 shadow-card`.
   - Translate raw epistemic enum badges into readable editorial pills:
     - `OBSERVED` → `"Verified Exchange Data"`
     - `CALCULATED` → `"Statistical Calculation"`
     - `MODELLED` → `"Econometric Estimate"`
     - `INFERRED` → `"Analytical Inference"`
   - Ensure the Dominant Intelligence Story card reads like a clean *Financial Times* / *Bloomberg* lead brief with a clear 1-line "Why It Matters for India" takeaway.
2. **`Pulse.jsx` (Market Pulse)**:
   - Remove `#0a0e17` dark wells.
   - Add 1-line plain-English takeaways under the India Risk Score (IRS), VIX regime, and FII/DII institutional flow cards.
   - Format all prices, basis points, and ₹ Crore values with `tabular-price`.
3. **`Events.jsx` (Geopolitical & Macro Events)**:
   - Replace cryptic GDELT Goldstein/Admiralty codes (`A1–F6`, raw tone numbers) with human-readable severity and source reliability badges (e.g., `"Primary Official Source"`, `"High India Spillover"`).
   - Keep the raw code in a subtle `font-mono text-xs` secondary tag or tooltip for analysts who want it.
4. **`Evidence.jsx` & `TrustInspector.jsx` (Evidence Vault & Lineage Inspector)**:
   - Convert dense uncarded disclosure rows into structured, scannable editorial cards with clear visual separation between **Claim → Calculation → Raw Inputs → Primary Source**.
   - Style Point-in-Time (`PIT_VALID`, `PIT_REJECTED`) and Conflict (`SOURCE_PRIORITY`, `UNRESOLVED`) badges using our muted semantic palette.

### VERIFICATION
- Do not break any API payload mappings or click handlers opening `TrustInspector`.
- Run `npm run build` in `frontend/` and verify zero build or lint errors.
```

---

## Prompt 2: Frontend Batch 2 — Macro, Commodities & Risk Desks (`Macro`, `Commodities`, `Exposure`, `RiskRadar`, `Alerts`)
*(Run this after Batch 1 completes.)*

```text
Proceed to **Batch 2 (Macro, Commodities & Risk Desks)** of the "Calm Editorial" migration.

### FILES TO REFACTOR IN THIS BATCH
1. `frontend/src/pages/Macro.jsx`
2. `frontend/src/pages/Commodities.jsx`
3. `frontend/src/pages/Exposure.jsx`
4. `frontend/src/pages/RiskRadar.jsx`
5. `frontend/src/pages/Alerts.jsx`
6. `frontend/src/components/intel/ScenarioDesk.jsx`
7. `frontend/src/components/MacroChartWrapper.jsx`

### PAGE-SPECIFIC REQUIREMENTS
1. **`Macro.jsx` & `MacroChartWrapper.jsx`**:
   - Replace rigid `2px` borders on RBI Repo Rate, CPI Inflation, Systemic Liquidity (LAF), and Sovereign Yield Curve panels with `rounded-card shadow-card border-border-subtle bg-surface`.
   - Update Recharts axes, gridlines, and tooltips inside `Macro.jsx` and `MacroChartWrapper.jsx` so they use soft editorial gridlines and clean light/dark theme-aware tooltip containers instead of hardcoded `#000`/`#111` backgrounds.
2. **`Commodities.jsx`**:
   - Replace `#0e131d` and `#121824` cards across Energy (Brent, WTI, NatGas), Precious Metals (Gold, Silver), and Base Metals (Copper, Aluminium).
   - Present the **USD Global Benchmark → FX Conversion → Import Duty / GST → Landed India Price (₹)** formula breakdown as a clean, step-by-step horizontal or stacked editorial ledger using `tabular-price`.
   - Clearly badge `NOT_MEASURED` items (such as private refinery crack spreads) with a calm neutral note explaining why public feeds cannot observe private refinery run rates.
3. **`Exposure.jsx` & `ScenarioDesk.jsx`**:
   - Add a 1-line plain-English takeaway to every sector and company sensitivity row (e.g., *"BPCL: Crude feedstock equals 74% of revenue; spikes compress marketing margins when pump prices are frozen"*).
   - Format historical betas ($\beta$), sample sizes ($N=252$), and confidence bounds in clean `tabular-price` cells.
4. **`RiskRadar.jsx`**:
   - Convert high-contrast cyber gauge dials and multi-factor tables into soft editorial cards with calm semantic badges (`Low Risk`, `Moderate Watch`, `Elevated Stress`, `Critical`).
5. **`Alerts.jsx`**:
   - Replace raw inline `rgba(244, 63, 94, 0.12)` and neon severity tints with our semantic mint/rose/amber badge tokens.
   - Group alerts cleanly by category (`Macro`, `Market`, `FII/DII`, `Risk`, `Opportunity`) with readable timestamps.

### VERIFICATION
- Run `npm run build` in `frontend/` and confirm zero compilation warnings or broken imports.
```

---

## Prompt 3: Frontend Batch 3 — Deep Analytics, WebGL Globe & Forensics (`Anomalies`, `Transmission`, `Investigate`, `AdaniIntel`, `Backtest`, `GeoMap`, `NotFound`)
*(Run this after Batch 2 completes.)*

```text
Proceed to **Batch 3 (Deep Analytics, Graph, Globe & Utilities)** to complete all 17 pages of the "Calm Editorial" migration.

### FILES TO REFACTOR IN THIS BATCH
1. `frontend/src/pages/Anomalies.jsx`
2. `frontend/src/pages/Transmission.jsx`
3. `frontend/src/pages/Investigate.jsx`
4. `frontend/src/pages/AdaniIntel.jsx`
5. `frontend/src/pages/Backtest.jsx`
6. `frontend/src/pages/GeoMap.jsx`
7. `frontend/src/pages/NotFound.jsx`
8. `frontend/src/components/intel/TransmissionGraph.jsx`
9. `frontend/src/components/intel/IndiaTransmissionDesk.jsx`
10. `frontend/src/components/intel/ResearchDesk.jsx`
11. `frontend/src/components/telemetry/HistoricalDislocationLedger.jsx`
12. `frontend/src/components/MainGlobe.jsx` & `frontend/src/components/globe/Globe.jsx`

### PAGE-SPECIFIC REQUIREMENTS
1. **`Anomalies.jsx` & `HistoricalDislocationLedger.jsx`**:
   - Translate dense statistical headers (*"Bonferroni & Benjamini-Hochberg FDR Multiple-Testing Control"*, *"Orthogonal Z-Contribution"*) into clear editorial section headers with a 1-line plain-English explanation (e.g., *"False Discovery Filter: Adjusts statistical thresholds across monitored assets so random daily market noise isn't flagged as a crisis"*).
   - Keep the exact $z$-scores, percentiles, and $\alpha$ figures in `tabular-price` badges.
2. **`Transmission.jsx`, `TransmissionGraph.jsx`, `IndiaTransmissionDesk.jsx`**:
   - Replace hardcoded `#121d28` graph node backgrounds with theme-aware editorial card surfaces.
   - Clearly distinguish **Confirmed Channels**, **Offsetting Channels** (e.g., INR depreciation hurting oil importers while helping IT exporters), and **Broken Links** (`NOT_MEASURED`).
3. **`Investigate.jsx` & `ResearchDesk.jsx` (AI Investigator & Research Evaluation)**:
   - Redesign the multi-step tool execution trace and hypothesis workbench into a clean editorial research dossier (like an institutional analyst memo) with clickable inline citation pills (`[EV-101]`, `[EV-106]`).
   - Present the Contradiction & Counter-Evidence ledger clearly side-by-side.
4. **`AdaniIntel.jsx` & `Backtest.jsx`**:
   - Replace alarmist cyber-red styling on the 5-Layer Warning Radar and Hindenburg/DoJ Forensic Backtest timelines with objective, calm forensic typography and semantic badges.
5. **`GeoMap.jsx` & `MainGlobe.jsx`**:
   - Wrap floating HUD overlays, maritime chokepoint cards (Strait of Hormuz, Bab-el-Mandeb, Malacca), and trade corridor legends in soft translucent alabaster/charcoal editorial cards (`backdrop-blur-md bg-surface/90 border border-border-subtle rounded-card shadow-card`).
   - **Performance Fix**: Ensure `MainGlobe.jsx` / `Globe.jsx` properly disposes Three.js geometries, materials, and animation frames (`cancelAnimationFrame`) on component unmount to prevent WebGL memory leaks during route changes.
6. **`NotFound.jsx`**:
   - Replace the terminal 404 screen with a clean editorial "Page Not Found" card with a direct link back to the Command Desk (`/`).

### FINAL FRONTEND AUDIT
- Run a global grep across `frontend/src/` for leftover hardcoded hex backgrounds (`#06080c`, `#0a0e17`, `#0e131d`, `#121824`, `#1a2230`, `#1f1015`, `#121d28`) and replace any stragglers.
- Run `npm run build` in `frontend/` and verify a clean production bundle.
```

---

## Prompt 4: Phase 5 — Critical Backend Bug & Quantitative Integrity Fixes
*(Once the frontend is clean, paste this prompt so Opus fixes the exact Python backend bugs we discovered in `server.py`, `anomaly_engine.py`, `investigator_engine.py`, and `nse_fetcher.py`.)*

```text
Now switch to the Python FastAPI backend (`src/`). During a senior quantitative code audit, we identified 6 critical bugs in `src/server.py`, `src/anomaly_engine.py`, `src/investigator_engine.py`, and `src/nse_fetcher.py` that silently corrupt data or shadow endpoints. Fix all 6 without breaking any existing pytest suites.

### BUG 1: Duplicate Route Collisions in `src/server.py` (Dead Endpoints)
In FastAPI, when two routes share the exact same path and HTTP method, the first function registered wins and the second function is dead code:
1. `GET /api/alerts` is defined twice in `src/server.py`:
   - Line ~486: returns raw `{"alerts": alerts, "count": len(alerts)}`
   - Line ~887: returns the rich structured alerts with `high_count`, `medium_count`, `low_count`, and seeded macro/VIX alerts.
   - **Fix**: Remove the primitive duplicate at line ~486 so the rich structured `/api/alerts` handler at line ~887 serves all requests (and include a `count` key alongside `total` for backward compatibility).
2. `GET /api/fii-history` is defined twice in `src/server.py`:
   - Line ~491 (`api_fii_history` calling `get_live_fii_dii()`) and Line ~969 (`api_fii_dii` calling `_nse.fetch_fii_dii()`).
   - **Fix**: Unify them into a single `GET /api/fii-history` endpoint that attempts live official NSE EOD fetch first, and if blocked by cloud IP firewall, returns an honest `"unavailable": True` payload (never fabricated numbers) while preserving both `fii`/`dii` schema keys (`net`, `net_value`, `buy`, `sell`, `net_label`).
3. `GET /api/evidence/all` is defined twice in `src/server.py` (Line ~704 and Line ~824).
   - **Fix**: Remove the duplicate at line ~704 and keep the canonical Phase 14 version at line ~824.

### BUG 2: Missing `aiohttp` Import in `src/server.py`
- In `src/server.py` inside `GET /api/sentiment` (line ~799), the code calls `async with aiohttp.ClientSession() as session:`, but `aiohttp` is never imported, causing an immediate `NameError` on every call.
- **Fix**: Replace the `aiohttp` call with `asyncio.get_event_loop().run_in_executor(None, lambda: requests.post(...))` (since `requests` is already imported and in `requirements.txt`) with a strict 4-second timeout, falling back cleanly to the deterministic lexicon scorer.

### BUG 3: `anomaly_engine.py` Always Ignores Live Prices & Hardcodes `1000.0` in Inspector
1. Look at `AnomalyEngine.scan_monitored_universe(self, market_state)` in `src/anomaly_engine.py` (line ~498):
   - It looks up `adani_prices = market_state.get("adani_prices", {})`.
   - However, `src/server.py` passes `GLOBAL_STATE.get("market", {})` into `scan_monitored_universe()`, whereas `adani_prices` lives at `GLOBAL_STATE["adani_prices"]`! Thus `adani_prices` is always `{}` and the scanner permanently returns hardcoded static prices (`1421.20`, `597.85`).
   - **Fix**: In `src/server.py`, pass `{**GLOBAL_STATE.get("market", {}), "adani_prices": GLOBAL_STATE.get("adani_prices", {})}` (or pass `GLOBAL_STATE`) into `anomaly_engine.scan_monitored_universe`, AND in `scan_monitored_universe`, also update `USDINR-FUT`, `BRENT`, and Nifty constituents from live `market_state` / `yfinance` cache when available, tagging any fallback seed items with `"freshness": "SEED_BASELINE"`.
2. Look at `AnomalyEngine.get_anomaly_inspector(self, symbol, market_state)` (line ~549):
   - It hardcodes `price=1000.0, pct_change=0.0` for every single symbol!
   - **Fix**: Look up the actual price, `pct_change`, and `volume` from `market_state`, `adani_prices`, or the corresponding `scan_monitored_universe` item before calling `self.evaluate_asset(...)`.

### BUG 4: `or True` Citation Spoofing & Walrus Operator Typo in `src/investigator_engine.py`
1. In `ContradictionDetector.evaluate` (lines ~369, ~380, ~393, ~408, ~417), `claim:=...` uses the walrus operator `:=` instead of keyword argument `claim=...`. Change all of them to `claim=...`.
2. On lines ~373, ~384, ~397, ~412, ~421, ~434, and ~601–605, the code writes:
   `if c in retrieved_citations or True`
   That `or True` bypasses retrieval verification!
   - **Fix**: Remove `or True` and properly intersect against `retrieved_citations` (with a fallback to canonical vault IDs only when verified in `evidence_engine`), ensuring all `pytest` tests in `tests/test_ai_investigator.py` still pass honestly.

### BUG 5: Fake FII Proxy Numbers & Hardcoded `ADANIPORTS` Option Spike in `src/nse_fetcher.py`
1. In `src/nse_fetcher.py` inside `fetch_fii_dii()` (lines ~301–312), when NSE and Moneycontrol fail, the final fallback fabricates exact rupee numbers (`fii_net = -2150.50`, `buy: 14500`) and sets `"unavailable": False`!
   - **Fix**: Set `"unavailable": True`, `"source": "VOLUME_PROXY_ESTIMATE"`, and never fabricate fake ₹ Crore buy/sell figures when upstream exchange EOD feeds are unreachable.
2. In `src/nse_fetcher.py` inside `fetch_options_chain(self, symbol)` (line ~334):
   - Remove the hardcoded fake anomaly injection (`if symbol == 'ADANIPORTS' and i == -3: put_oi = 150000`) and mark the generated fallback chain with `"is_synthetic": True, "freshness": "SYNTHETIC_TEST_ONLY"`.

### BUG 6: SQLite Concurrency Locking in `src/baseline_store.py`
- In `src/baseline_store.py`, ensure every SQLite connection context manager (`_get_conn`) sets:
  - `timeout=30.0` on `sqlite3.connect(...)`
  - `PRAGMA journal_mode=WAL;`
  - `PRAGMA synchronous=NORMAL;`
  - `PRAGMA busy_timeout=5000;`
  so background ingestion threads and FastAPI async workers never throw `sqlite3.OperationalError: database is locked`.

### VERIFICATION
Run `pytest` across the entire `tests/` directory and verify 100% of unit and integration tests pass.
```

---

## Prompt 5: Phase 6 — Free-Tier Deployment Architecture (GitHub Actions EOD Scraper + Render/Vercel Config)
*(Run this final prompt to make the project 100% resilient on Render Free Tier + Vercel Hobby Tier at ₹0 cost.)*

```text
We are deploying this platform on a ₹0 Free-Tier stack (Vercel for the Vite React SPA + Render Free Web Service for FastAPI).

Because Render Free Tier has a 512MB RAM cap, spins down after 15 minutes of inactivity, and uses datacenter IPs that NSE Akamai blocks with `403 Forbidden`, implement the following 3 free-tier hardening upgrades:

### 1. GitHub Actions Scheduled EOD Data Sync (`.github/workflows/eod_market_sync.yml` & `scripts/sync_eod_data.py`)
- Create `scripts/sync_eod_data.py` that runs post-market (using `yfinance` batch download + public RSS/GDELT + NSE EOD endpoints with retry headers) and writes clean, timestamped JSON snapshots to:
  - `frontend/public/data/indices.json`
  - `frontend/public/data/movers.json`
  - `frontend/public/data/sectors.json`
  - `frontend/public/data/fii-dii.json`
  - `data/gdelt_snapshot.json`
- Create `.github/workflows/eod_market_sync.yml` scheduled via `cron: '15 10,14 * * 1-5'` (3:45 PM IST and 7:45 PM IST, Mon–Fri) plus `workflow_dispatch` that runs `scripts/sync_eod_data.py` and auto-commits updated JSON snapshots back to the repository.
- Update `src/server.py` and `src/nse_fetcher.py` so that when live NSE scraping fails on Render, the backend reads the latest timestamped snapshot from `frontend/public/data/*.json` and explicitly tags `"freshness": "EOD_SNAPSHOT"` with the snapshot's actual timestamp.

### 2. Render 512MB RAM Protection (`src/server.py`)
- Audit `unified_sync_service()` and `_refresh_index_cache()` in `src/server.py`:
  - You currently have BOTH `_refresh_index_cache()` (a `threading.Timer` loop running `yf.Ticker(sym).history()` every 5 minutes) AND `unified_sync_service()` (an `asyncio` loop running `yf.download()` every 60 seconds). Running two overlapping `yfinance` polling loops in threads + asyncio wastes RAM and triggers Yahoo rate-limits.
  - Consolidate into `unified_sync_service()` running every 180 seconds during market hours (and every 900 seconds when market is closed/weekend), populating `_INDEX_CACHE` directly from the single batch download, and explicitly calling `gc.collect()` after dropping temporary DataFrames.

### 3. Vercel + Render Environment Wiring (`frontend/vercel.json` & `frontend/src/services/api.js`)
- Ensure `frontend/src/services/api.js` and `frontend/src/hooks/useWebSocketFeed.js` read `import.meta.env.VITE_API_BASE_URL` and `import.meta.env.VITE_WS_BASE_URL` (falling back to relative `/` in local dev/monolith mode).
- If the Render backend is waking up from a cold start (HTTP timeout > 4s or 502/503), ensure the frontend gracefully hydrates from the static `frontend/public/data/*.json` snapshots and displays a calm `"Waking Live Compute Engine — Showing Latest EOD Snapshot"` banner in the navbar until the WebSocket connects.
- Create `frontend/vercel.json` with SPA rewrite rules (`"source": "/(.*)", "destination": "/index.html"`).

### VERIFICATION
- Run `pytest` to verify all backend tests pass.
- Run `npm run build` inside `frontend/` to verify the production build succeeds.
```