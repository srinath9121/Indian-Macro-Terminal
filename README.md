---
title: India Macro Terminal
emoji: 🦅
colorFrom: red
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
---

# India Macro Terminal

India Macro Terminal is a web workstation for exploring Indian market, macroeconomic, and geopolitical data. It combines provider data, stored datasets, and analytical models in one interface.

The application is for research and monitoring. It does not place trades, and a displayed value is not necessarily a live exchange quote. Check each screen's timestamp, freshness, source, and methodology before relying on a result.

## How the system works

1. The FastAPI service in `src/server.py` collects and serves data through HTTP endpoints and the `/ws/feed` WebSocket.
2. The React application in `frontend/` reads the API. It uses WebSocket updates when available and falls back to HTTP polling.
3. For selected datasets, the browser can use JSON snapshots in `frontend/public/data/` when the API is unavailable.

The snapshot fallback is limited to the datasets configured in `frontend/src/services/api.js`; it does not replace the full API.

## What is in the application

- **Overview and markets** — market overview, indices, movers, and market pulse.
- **Macro and transmission** — macro indicators, RBI-related views, exposure analysis, commodities, and transmission paths.
- **Risk and events** — geopolitical events, anomalies, alerts, and the risk radar.
- **Research** — evidence, investigation, backtesting, and Adani intelligence views.

The browser routes are declared in `frontend/src/App.jsx`. The API routes are declared in `src/server.py`.

## Repository map

| Path | Purpose |
| --- | --- |
| `src/` | FastAPI application and backend engines |
| `frontend/` | React application, Vite configuration, and static assets |
| `frontend/public/data/` | Static JSON snapshots used by selected frontend fallbacks |
| `data/` | Backend data files |
| `tests/` | Python backend tests |
| `scripts/sync_eod_data.py` | End-of-day dataset synchronization script |
| `.github/workflows/eod_market_sync.yml` | Scheduled EOD synchronization workflow |
| `Dockerfile`, `render.yaml` | Container and Render deployment configuration |

## Run locally

### Requirements

- Python 3.11
- Node.js 20 and npm

### Start the API

From the repository root:

```bash
python -m venv .venv
```

Activate the environment, then install the Python dependencies:

```bash
# Windows PowerShell
.\.venv\Scripts\Activate.ps1

# macOS or Linux
source .venv/bin/activate

python -m pip install -r requirements.txt
python -m uvicorn src.server:app --host 127.0.0.1 --port 8001
```

The API health endpoint is [http://127.0.0.1:8001/health](http://127.0.0.1:8001/health). FastAPI's interactive API documentation is at [http://127.0.0.1:8001/docs](http://127.0.0.1:8001/docs).

### Start the frontend

In a second terminal:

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

## Deployment

### Render

The `render.yaml` Blueprint builds the frontend and installs the Python dependencies in one service. It starts the FastAPI application with Uvicorn and checks `/health`.

### Docker / Hugging Face Spaces

The root `Dockerfile` builds the frontend, copies its output into the backend image, and starts the combined application on port 7860. The README metadata at the top configures Hugging Face Spaces to use this Docker setup.

```bash
docker build -t india-macro-terminal .
docker run --rm -p 7860:7860 india-macro-terminal
```

### Vercel frontend

The `frontend/vercel.json` file provides SPA route rewrites for a frontend-only Vercel deployment. When using this option, deploy the API separately, set the frontend API/WebSocket URLs at build time, and configure the backend's allowed origins for the deployed frontend.

## Data and interpretation

Provider availability, update frequency, and coverage vary by dataset. A live API response, a periodically refreshed value, and a static snapshot are different kinds of evidence. The interface and backend include freshness, source, and methodology metadata where available; use those details to understand what a metric can and cannot support.

Many outputs are screening measures, historical associations, or heuristic summaries. They should not be read as proof of causality or as investment instructions. The repository's `FINAL_RESEARCH_DEBT_REGISTER.md` documents known analytical limitations, and `NEXT_WORK_DISCOVERY_SYSTEM.md` describes the evidence required before changing those methods.

## Project conventions

Read `AGENTS.md` before changing the interface. It defines the terminal's visual and interaction constraints. For research or model changes, follow the evaluation process in `NEXT_WORK_DISCOVERY_SYSTEM.md`.
