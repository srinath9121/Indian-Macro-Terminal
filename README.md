# India Macro Terminal

An India-focused market research terminal for checking what moved, how it compared with the broader market, and which sources support the answer. Start with a dated RBI decision, then explore sector moves, commodities, and possible transmission paths.

**[Open the terminal](https://india-macro-terminal.onrender.com/)** · **[Run it locally](#run-locally)**

[![Indian Macro Terminal home with India Pulse, sourced economic releases and dated benchmark closes](docs/home-dashboard.jpg)](https://india-macro-terminal.onrender.com/)

*Home view, captured from the deployed terminal on 22 December 2026. Release and benchmark dates remain visible; displayed values are a snapshot.*

## Where to start

| Start here | What you can explore |
| --- | --- |
| [Home](https://india-macro-terminal.onrender.com/) | Start with India Pulse: sourced inflation, growth and RBI rates, with a short brief and the next release. The RBI replay and dated market snapshots are below it. |
| [Economy](https://india-macro-terminal.onrender.com/macro) | Compare official series, see earlier release vintages, and download the series data or chart. |
| [Markets](https://india-macro-terminal.onrender.com/markets) | Explore benchmarks and market tables. Check each table’s data label before interpreting it. |
| [Transmission](https://india-macro-terminal.onrender.com/transmission) | Follow a possible path from an economic event to market exposure. Use the audit trail to see what supports it. |

The terminal is a dated research tool, not an exchange live feed. Pages that require an unconnected corporate filing, verified anomaly, or historical data source report unavailable instead of filling gaps with samples. The terminal does not place trades. A displayed value may be delayed or come from a saved snapshot. Check the source and timestamp before using it; a suggested transmission path is not evidence of causation.

## Verify a market move

Home preserves a dated replay of the **7 February 2025 RBI decision**. The brief links the official RBI statement and the NSE closing files for Bank Nifty and Nifty 50. It compares returns on the decision day and over the following five trading sessions. Open **View prices and calculation** to reproduce the figures. The brief is historical, and differences in closing returns cannot isolate the effect of the decision.

**Sector Research** asks a separate question: does the sector with the largest gap from its modelled return reverse more over five sessions than a randomly selected eligible sector from the same day? Each pair is recorded in advance. A pending pair contributes no result, and older observations without a frozen comparator are excluded from the paired score. The gap is a model residual, not proof of mispricing.

- [RBI brief component](frontend/src/components/RbiDayBrief.jsx) and [public sector ledger](frontend/public/data/sector-review.json)
- [Sector recorder](scripts/sector_review.py) and [ledger audit](scripts/audit_sector_history.py)

## How the system works

- **Saved releases and closes.** Home and Economy read the [reviewed economy archive](frontend/public/data/economy-releases.json). Home and Markets read the [saved benchmark closes](frontend/public/data/indices.json) and the [sector ledger](frontend/public/data/sector-review.json). These views use the saved files directly, not just when a live API fails.
- **Server data.** FastAPI in [`src/server.py`](src/server.py) serves HTTP endpoints and a WebSocket. Some screens use those feeds instead of the saved files. A current server quote does not prove that the saved close on Home or Markets has been updated.
- **Historical research.** The RBI decision and global risk replays are dated examples. Use their original sources and periods when comparing results.

### Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="architecture-dark.svg">
  <img src="architecture-light.svg" alt="Architecture of the Indian Macro Terminal: NSE and Yahoo market pipelines, economy releases, saved JSON snapshots, Python FastAPI and React research pages, and historical replay.">
</picture>

[Editable diagram source](architecture.json) · Rendered with [Archify](https://github.com/tt-a1i/archify).

The terminal has two data paths: published files for dated closes and economic releases, and Python APIs for provider snapshots and analysis. The frontend does not treat the two as interchangeable.

```mermaid
flowchart LR
    NSE["NSE Indices / NSE archive: official closing CSV"] --> Sync["Python Market Sync / GitHub Actions"]
    Sync --> Guard["Validate all three closes"] --> Close["Saved indices.json"]
    Sync -.-> Ledger["Run Ledger: checks publication"]
    Close -.-> Ledger
    Close --> MarketPages["React: Home and Markets"]

    Yahoo["Yahoo Finance: daily sector bars"] --> Sector["Python Sector Review / GitHub Actions"]
    Sector --> SectorFile["Saved sector-review.json"] --> MarketPages

    Releases["RBI decisions and MoSPI / PIB releases"] --> Review["Intake and review"]
    Review --> Archive["Saved economy-releases.json"] --> MacroPages["React: Home and Economy"]

    Providers["Yahoo Finance, NSE snapshots, GDELT"] --> Python["Python fetchers and analysis"]
    Evidence["Stored baselines and bundled evidence"] --> Python
    Python --> API["FastAPI: HTTP and WebSocket"]
    API --> Desks["React: quotes, commodities and research desks"]

    History["Bundled historical study with source links"] --> Replay["React: Global Risk replay"]
```

GitHub holds the published JSON files; Render serves the React build and FastAPI from the same deployment. Runtime provider results and saved files can have different dates. The [page health endpoint](https://india-macro-terminal.onrender.com/api/health/pages) reports the observed and expected market sessions separately. **Run Ledger checks what was saved; it does not fetch the NSE report or publish to the site.**

On Commodities, **IBJA, MCX and PPAC are reference links**, not connected domestic price feeds. The Global Risk replay is a sourced historical example, not a live feed.

### Trace a Nifty 50 close

1. Open the [saved benchmark file](frontend/public/data/indices.json) and find the `^NSEI` row. `session` is the trading date, `value` is the index close, and `source` links to the report used.
2. Check whether the [end-of-day workflow](.github/workflows/eod_market_sync.yml) actually wrote a new snapshot. [Run Ledger](docs/run-ledger.md) checks the saved Nifty row against the expected session. The sync accepts only the same dated official report from NSE Indices or the official NSE archive; if neither can supply valid data, it keeps the last verified close. The ledger does not independently fetch the official price.
3. Check the [published page health](https://india-macro-terminal.onrender.com/api/health/pages). If the observed session is earlier than the expected session, the site is still serving the last saved close. An HTTP 200 or a green job alone is not proof that today's data reached Home.

The economy archive's verification rules and known gaps are documented in [Flagship foundation](docs/flagship-foundation.md).

## What is in the application

- **Overview and markets** — market overview, indices, movers, and market pulse.
- **Macro and transmission** — macro indicators, RBI-related views, exposure analysis, commodities, and transmission paths.
- **Risk and events** — geopolitical events, anomalies, alerts, and the risk radar.
- **Research** — evidence, investigation, backtesting, and Adani intelligence views.

| Route group | Pages |
| --- | --- |
| Overview | Home, Markets, Events, Market Pulse |
| Macro and risk | Transmission, Exposure, Commodities, Economy, Global Risk, Anomalies, Adani Intel |
| Research | AI Investigator, Evidence, Alerts, Risk Radar, Backtest |

The browser routes are declared in [`frontend/src/App.jsx`](frontend/src/App.jsx). The API routes are declared in [`src/server.py`](src/server.py).

## Repository map

| Path | Purpose |
| --- | --- |
| `src/` | FastAPI application and backend engines |
| `frontend/` | React application, Vite configuration, and static assets |
| `frontend/public/data/` | Saved releases, benchmark closes, and sector observations |
| `data/` | Backend data files |
| `tests/` | Python backend tests |
| [`scripts/sync_eod_data.py`](scripts/sync_eod_data.py) | End-of-day dataset synchronization script |
| [`.github/workflows/eod_market_sync.yml`](.github/workflows/eod_market_sync.yml) | Scheduled EOD synchronization workflow |
| [Run Ledger](docs/run-ledger.md) | Read-only check of the Nifty 50 snapshot session |
| [`Dockerfile`](Dockerfile), [`render.yaml`](render.yaml) | Container and Render deployment configuration |

## Run locally

### Requirements

- Python 3.11
- Node.js 20 and npm

### Start the API

Clone the repo, then run the API commands from its root:

```bash
git clone https://github.com/srinath9121/Indian-Macro-Terminal.git
cd Indian-Macro-Terminal
python -m venv .venv
```

Activate the environment for your operating system:

- **Windows PowerShell:** `.\.venv\Scripts\Activate.ps1`
- **macOS or Linux:** `source .venv/bin/activate`

Then install the dependencies and start the API:

```bash
python -m pip install -r requirements.txt
python -m uvicorn src.server:app --host 127.0.0.1 --port 8001
```

The API health endpoint is [http://127.0.0.1:8001/health](http://127.0.0.1:8001/health). FastAPI's interactive API documentation is at [http://127.0.0.1:8001/docs](http://127.0.0.1:8001/docs).

### Start the frontend

In a second terminal, from the repository root:

```bash
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite, usually [http://localhost:5173](http://localhost:5173). The Vite development server proxies `/api` and `/ws` requests to the API on port 8001.

## Configuration

For local development, no frontend URL variables are needed: the frontend uses its own origin, and Vite proxies requests to the API.

For a separately hosted frontend and API, set these variables when building the frontend:

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Base URL for HTTP API requests. Leave empty to use the current origin. |
| `VITE_WS_BASE_URL` | Optional WebSocket base URL. If omitted, the app derives it from `VITE_API_BASE_URL` or the current origin. |
| `VITE_TERMINAL_API_KEY` | Optional key sent by the frontend when the backend requires API authentication. |

The backend reads `TERMINAL_API_KEY` and `ALLOWED_ORIGINS`; `ALLOW_ALL_ORIGINS` can disable the origin allowlist. Values prefixed with `VITE_` are included in the browser build and are visible to users. Do not put a private credential in a `VITE_` variable. If a protected API needs a secret, keep it behind a server-side proxy or another server-side authentication layer.

## Build and checks

Build the frontend:

```bash
cd frontend
npm ci
npm run build
```

Run the frontend tests:

```bash
cd frontend
npm test
```

Run the Python tests from the repository root. Install `pytest` in the active environment if it is not already available:

```bash
python -m pip install pytest
python -m pytest
```

### Reproducibility limits

Historical calculation tests use explicitly synthetic fixtures in isolated temporary SQLite databases. They verify the calculations and API contracts, not actual market observations. The populated production database is not included in a fresh clone; missing historical data is reported as unavailable, never replaced by invented prices or returns.

For the dated market-close publication checks, no external price request or populated database is required:

```bash
python -m unittest discover -s tests -p test_eod_close_guard.py
python -m unittest discover -s tests -p test_run_ledger.py
python -m scripts.run_ledger --validate-structure
```

Run the sector checks from the repository root:

```bash
node frontend/checks/sector-followup.mjs
python -m unittest discover -s tests -p test_sector_review.py
python -m scripts.audit_sector_history
```

The audit reads the ledger’s Git history. Use a full clone to verify earlier revisions.

## Deployment

### Render

The [`render.yaml`](render.yaml) Blueprint builds the frontend and installs the Python dependencies in one service. It starts the FastAPI application with Uvicorn and checks `/health`.

### Docker / Hugging Face Spaces

The root [`Dockerfile`](Dockerfile) builds the frontend, copies its output into the backend image, and starts the combined application on port 7860. For Hugging Face Spaces, use the Docker SDK.

```bash
docker build -t india-macro-terminal .
docker run --rm -p 7860:7860 india-macro-terminal
```

### Vercel frontend

The [`frontend/vercel.json`](frontend/vercel.json) file provides SPA route rewrites for a frontend-only Vercel deployment. When using this option, deploy the API separately, set the frontend API/WebSocket URLs at build time, and configure the backend's allowed origins for the deployed frontend.

## Data and interpretation

Provider availability, update frequency, and coverage vary by dataset. A live API response, a periodically refreshed value, and a static snapshot are different kinds of evidence. The interface and backend include freshness, source, and methodology metadata where available; use those details to understand what a metric can and cannot support.

Many outputs are screening measures, historical associations, or heuristic summaries. They should not be read as proof of causality or as investment instructions. The repository's [`FINAL_RESEARCH_DEBT_REGISTER.md`](FINAL_RESEARCH_DEBT_REGISTER.md) documents known analytical limitations, and [`NEXT_WORK_DISCOVERY_SYSTEM.md`](NEXT_WORK_DISCOVERY_SYSTEM.md) describes the evidence required before changing those methods.

### V1 data-source and storage limits

- **Markets:** NSE benchmark snapshots contain the reported closing session, not a live trading quote. Yahoo Finance daily bars can lag. Sector Review requires the expected trading session and all seven sectors; a missing or mismatched close must leave the previous journal intact, not masquerade as a fresh result. The NSE archive fallback for sector observations is disabled pending verified redistribution permission.
- **Commodities:** Global futures are context, not Indian exchange prices. Domestic MCX and IBJA cards are reference links unless a verified, permitted Indian quote is available; the expiry calendar describes contracts, not forecast prices.
- **Economic and research evidence:** RBI/MoSPI releases change on their own publication schedules, not daily. GDELT discovers articles; discovery is not corroboration. Historical replays, seeded records and model-derived signals are dated research evidence, not real-time observations or predictions.
- **Data reuse:** Free download or API access does not establish permission for public redistribution. See the [NSE Indices disclaimer](https://www.niftyindices.com/disclaimer) and [MCX data policy](https://www.mcxindia.com/technology/datafeed). Written redistribution authorization for the new sector archive fallback and domestic MCX prices has not been verified; existing third-party feeds also require a reuse-rights review.
- **Persistence:** Git-tracked snapshots remain available from the deployed revision. The [Render free service](https://render.com/docs/free) has an ephemeral filesystem, so runtime SQLite records and disk caches are not guaranteed to survive a restart or redeploy; in-memory caches rebuild. The separate GitHub Actions page-health history records five page groups, not all sixteen, with a rolling 30-day window; it is not proof of durable application storage.

## Research and model changes

Before changing research or model behavior, follow the evaluation process in [`NEXT_WORK_DISCOVERY_SYSTEM.md`](NEXT_WORK_DISCOVERY_SYSTEM.md).
