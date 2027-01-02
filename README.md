# Indian Macro Terminal

**Monitor India's economy today. Preserve what was known at the time.**

An India-focused economic intelligence and market research terminal. It brings official economic releases, dated market closes, sector analysis and source-linked historical research into one interface. The economic archive retains original releases alongside revisions so that later information does not overwrite earlier evidence.

[Open the terminal](https://india-macro-terminal.onrender.com/) · [Page data health](https://india-macro-terminal.onrender.com/api/health/pages) · [Run locally](#run-locally)

**Release status:** v1 research release candidate; scope frozen. See the [dated route audit and release gates](docs/v1-release-checkpoint.md) and [security and recovery audit](docs/security-audit-2027-01-02.md). This is a research application, not a live trading feed or investment advisory service. Production certification is not asserted.

[![Macro Lab with official inflation readings, Time Machine cutoff and export controls](docs/macro-lab-2027-01-01.jpg)](https://india-macro-terminal.onrender.com/macro)

*Macro Lab, captured from production on 1 January 2027. Observation and release dates remain visible.*

## Start here

| Desk | What you can do |
| --- | --- |
| [Home](https://india-macro-terminal.onrender.com/) | See the latest saved national economic releases, their dates, recent changes, compact trends, benchmark closes and unusual sector moves. |
| [Markets](https://india-macro-terminal.onrender.com/markets) | Compare all seven tracked sectors with the same-session Nifty 50 close and inspect dated observations. |
| [Economy / Macro Lab](https://india-macro-terminal.onrender.com/macro) | Explore inflation, food inflation, GDP and RBI policy; choose a historical cutoff, compare revisions and export the series. |
| [Commodities](https://india-macro-terminal.onrender.com/commodities) | View Indian OroPocket gold/silver buy and sell quotes, separate global benchmarks, and review the MCX expiry calendar. |
| [Evidence](https://india-macro-terminal.onrender.com/evidence) | Search indexed research references and inspect their source provenance and limitations. |

The journal distinguishes what was published, when it was collected, and what was available at a selected historical date. For example, August 2026 retail inflation was first reported as **4.82%** on [14 September](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2310058&lang=1&reg=48) and revised to **4.83%** on [12 October](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2322244&lang=1&reg=3). Both editions are retained.

## Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="architecture-dark.svg">
  <img src="architecture-light.svg" alt="Indian Macro Terminal architecture: source pipelines, Git-backed release archives and market snapshots, FastAPI, SQLite, and React research pages.">
</picture>

[Editable architecture source](architecture.json) · Rendered with [Archify](https://github.com/tt-a1i/archify).

| Layer | Implementation |
| --- | --- |
| Frontend | React, Vite, Zustand, Recharts |
| API | Python, FastAPI, HTTP and WebSocket |
| Durable published data | Reviewed JSON files in Git: economic releases, benchmark closes and sector research |
| Runtime storage | SQLite, FTS5 and in-memory caches on Render |
| Research methods | Deterministic checks, residuals, historical replay and lexical/TF-IDF retrieval |
| Automation | GitHub Actions, release intake, sector review, market publication, health and ledger checks |

There are two distinct data paths:

1. **Published research data:** official reports or provider observations → acquisition and validation → dated JSON → reviewed Git history → Render build → Home and Markets / Economy. New CPI, GDP and RBI releases are staged as candidates for review, not automatically approved.
2. **Runtime analysis:** provider adapters → Python transforms and SQLite indexes → FastAPI HTTP/WebSocket → research desks. Runtime observations may have different dates from the published datasets. Missing inputs must remain unavailable.

## Reliability and reproducibility

The production contract is **a successful job is not a successful data update**. Each source has its own freshness and completeness rules.

| Workflow | What it verifies |
| --- | --- |
| [EOD Market Data Sync](.github/workflows/eod_market_sync.yml) | Validate the dated official NSE closing report and all three benchmark rows before publishing. |
| [Run Ledger](.github/workflows/run-ledger.yml) | Check publication metadata and expected session; it does not fetch the exchange report independently. |
| [Sector Review](.github/workflows/sector-review.yml) | Require the expected trading session and seven distinct tracked sector symbols. Preserve the prior ledger if inputs are incomplete. |
| [Sector History Audit](.github/workflows/sector-history-audit.yml) | Independently inspect the saved history, latest expected session and completeness. |
| [CPI Intake](.github/workflows/cpi-refresh.yml) · [RBI/GDP Intake](.github/workflows/policy-growth-refresh.yml) | Check the publisher, period, values and next release date; retain append-only revision candidates for review. |
| [Page Data Health](.github/workflows/page-data-health.yml) | Inspect the published data contract and record failures, including stale snapshots. Covers five page groups, not all 16 routes. See the [one-time 16-page audit](docs/v1-release-checkpoint.md). |

### Dated verification checkpoint — 1 January 2027

- [Market Sync #48](https://github.com/srinath9121/Indian-Macro-Terminal/actions/runs/53173274842), [Sector Review #69](https://github.com/srinath9121/Indian-Macro-Terminal/actions/runs/53173318267) and [Run Ledger #40](https://github.com/srinath9121/Indian-Macro-Terminal/actions/runs/53173380881) passed. The first two runs were manually triggered.
- The deployed Home and Markets pages showed the 1 January trading session for all three benchmarks and seven unique sectors. A successful publication is not independent certification of exchange figures or redistribution rights.
- All 16 route shells rendered. The production economic archive retained nine releases and 21 observations after redeployment.
- [PR #64](https://github.com/srinath9121/Indian-Macro-Terminal/pull/64) improved official-release intake and the national overview. [PR #65](https://github.com/srinath9121/Indian-Macro-Terminal/pull/65) hardened GDELT cooldowns, error reporting and local snapshot replacement. Its CI passed, along with 105 local frontend tests and the production build.

Autonomous publication of a new session or official release, protected publication cutover, current news coverage, runtime persistence and source reuse permissions remain release gates. Existing saved observations stay dated; missing inputs stay unavailable.

### Research examples

- **RBI policy replay:** The 7 February 2025 rate decision is a historical case study linking the policy statement and NSE closing reports. Decision-day and five-session returns are descriptive, not causal estimates.
- **Sector research:** Compare a frozen largest-residual sector selection with a randomly selected eligible same-session sector. Pending outcomes and historic observations without a frozen comparator are excluded. Missing sessions are not filled retrospectively.
- **Evidence retrieval:** SQLite FTS5 and TF-IDF help find relevant indexed references. A search match is not independently verified evidence, and unmeasured outcomes are not predictions.

## 15 active desks and one archived route

| Core | Analysis | Intelligence and research |
| --- | --- | --- |
| Home | Transmission | AI Investigator |
| Markets | Exposure (archived; not in navigation) | Evidence |
| Events | Commodities | Alerts |
| Market Pulse | Economy | Risk Radar |
| | Global Risk | Backtest |
| | Anomalies | |
| | Adani Intel | |

Exposure is retained as an archived research route, hidden from navigation until independently verified filings exist. Some other desks are incomplete or historical-only. They remain accessible with the available evidence clearly labelled; the presence of a page does not prove live data coverage.

## Repository map

| Path | Purpose |
| --- | --- |
| [`frontend/src/App.jsx`](frontend/src/App.jsx) | 16 browser routes |
| [`src/server.py`](src/server.py) | FastAPI and runtime provider integrations |
| [`frontend/public/data/`](frontend/public/data/) | Versioned economy archive, market and sector snapshots |
| [`scripts/`](scripts/) | Data ingestion, validation and audits |
| [`tests/`](tests/) | Python regression and data-integrity tests |
| [`frontend/src/`](frontend/src/) | React pages, UI components, state and tests |
| [`.github/workflows/`](.github/workflows/) | Automated jobs and CI |
| [`render.yaml`](render.yaml) · [`Dockerfile`](Dockerfile) | Deployment |

## Run locally

Requires the security-patched Python 3.11.18 (or compatible newer Python) and Node.js 22 with npm. Install the pinned `requirements.txt`; direct requirements are maintained in `requirements.in`.

```bash
git clone https://github.com/srinath9121/Indian-Macro-Terminal.git
cd Indian-Macro-Terminal
python -m venv .venv
```

Activate `.\.venv\Scripts\Activate.ps1` in Windows PowerShell or `source .venv/bin/activate` on macOS/Linux.

```bash
python -m pip install -r requirements.txt
python -m uvicorn src.server:app --host 127.0.0.1 --port 8001
```

In a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open the Vite URL (usually http://localhost:5173). The development server proxies `/api` and `/ws` to port 8001. API docs: http://127.0.0.1:8001/docs.

For a separately hosted frontend, set `VITE_API_BASE_URL` and, if needed, `VITE_WS_BASE_URL` at build time. Configure the API origin allowlist through `ALLOWED_ORIGINS`. A `VITE_` variable is included in the public browser bundle; never put a private credential there.

### Tests and build

From the repository root:

```bash
python -m pip install pytest
python -m pytest
python -m scripts.run_ledger --validate-structure
python -m scripts.audit_sector_history
node frontend/checks/economy-releases.mjs
```

Use a full Git clone for historical ledger audits. Tests with synthetic inputs verify behavior, not actual market prices or predictive performance.

```bash
cd frontend
npm ci
npm test
npm run build
```

### Deployment

[Render](render.yaml) serves the React build and FastAPI application together. The root [Dockerfile](Dockerfile) exposes the combined service on port 7860; a frontend-only [Vercel configuration](frontend/vercel.json) requires a separately hosted API.

## Data and interpretation limits

- **Market data:** Closing snapshots are not live exchange quotes. Free research access does not establish public redistribution permission. See the [NSE data-sharing policy](https://nsearchives.nseindia.com/web/sites/default/files/inline-files/Data%20list%20under%20NSE%20Data%20Sharing%20Policy%20for%20Research%20and%20Analysis_20250728.pdf) and [yfinance's data-use notice](https://ranaroussi.github.io/yfinance/index.html).
- **Commodities:** MCX, IBJA and PPAC remain domestic reference links where no permitted feed is confirmed. Global futures are not Indian contract prices.
- **News and analysis:** GDELT discovery is not corroboration. Respect provider rate limits; report missing/partial evidence. Heuristic scores and historical associations are not validated predictions.
- **Persistence:** The approved Git archive is durable across deploys. [Render Free](https://render.com/docs/free) does not preserve runtime SQLite or cache files across restarts. The separate health-history artifacts are expiring operational records, not a durable application database.
- **Economic releases:** New figures follow official publication calendars. The archive preserves provisional and later final figures separately. A failed intake cannot advance the published archive.

See [production readiness](docs/production-readiness.md), [scheduling and publication](docs/scheduling.md), [data contracts and pilot checks](docs/data-contracts.md), [release intake](docs/cpi-refresh.md), [Run Ledger methodology](docs/run-ledger.md), [research limitations](FINAL_RESEARCH_DEBT_REGISTER.md), and [research change criteria](NEXT_WORK_DISCOVERY_SYSTEM.md).

Research use only. No trading execution or personalized investment advice.
