---
title: India Macro Intelligence Terminal
emoji: 🦅
colorFrom: red
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
---

# India Intelligence Terminal

> Institutional economic, geopolitical, and cross-asset market intelligence platform for the Indian financial ecosystem. Built on a **Calm Editorial** design philosophy with verifiable evidence ledgers, deterministic transmission pipelines, and free-tier deployment resilience.

---

## Highlights & System Architecture

The **India Intelligence Terminal** bridges Indian macro indicators (RBI liquidity, G-Sec yield curves, CPI dynamics), geopolitical intelligence streams (GDELT), deterministic economic transmission channels, and live market flows (NSE equities, derivatives, institutional positioning).

- **Design Philosophy**: *"Bloomberg Terminal + Intelligence Analyst Workstation + Scientific Instrument"*. Strict adherence to tabular numeric alignment (`tabular-nums`), high informational density, zero consumer SaaS bloat, and muted semantic market tones.
- **Decision Engine (Home Overview)**:
  - **Action vs. Wait Barometer**: Real-time VIX regime and crude landed-cost synthesis generating tactical deployment vs. hedging bias.
  - **Crude & FX Pass-Through Matrix**: Direct sector sensitivity mapping (Paints/Tyres margin squeeze vs. IT/Pharma exporter tailwinds vs. Upstream energy windfall risk).
  - **Institutional Flow Divergence Radar**: FII vs. DII cash flow divergence tracker with automated absorption signal analysis.
  - **Pre-Market Catalyst Desk (8:45 AM IST)**: Overnight GIFT Nifty implied opening delta, US 10Y yield, DXY, and Brent shifts relative to the previous 3:30 PM IST cash close.
- **Continuous Market Telemetry**: Seamless infinite ticker marquee with direction-aware mini-sparklines (green upward / red downward) and calibrated INR benchmarks.
- **Verifiable Forensics**: Point-in-time citation engine, anti-spoofing contradiction detector, and epistemic state audit trails.
- **Free-Tier Deployment Hardening**:
  - Automated post-market EOD sync via GitHub Actions (`scripts/sync_eod_data.py`).
  - Render 512MB RAM optimization (consolidated polling loop, dynamic market-hour intervals, explicit garbage collection).
  - Vercel SPA rewrites and graceful static snapshot hydration during backend cold-starts.

---

## Terminal Desks

| Desk | Route | Purpose & Key Features |
| :--- | :--- | :--- |
| **Overview** | `/` | Action barometer, sector stress matrix, FII/DII flow divergence, and dominant intelligence hero. |
| **Markets** | `/markets` | Top traded equities, unusual volume alerts, delivery accumulation, and F&O implied volatility metrics. |
| **Market Pulse** | `/pulse` | Dislocation ledger, India Risk Score (IRS), volatility regime monitor, and net institutional flows. |
| **Transmission** | `/transmission` | Deterministic 7-stage macro transmission topology from global catalysts to Indian assets. |
| **Macro & RBI** | `/macro` | Sovereign yield curves, policy rate trajectory, systemic liquidity (LAF), and external spillovers. |
| **Commodities** | `/commodities` | Crude, gold, agricultural inputs, and domestic landed-price conversion models. |
| **Anomalies** | `/anomalies` | Multi-testing statistical anomaly scanner with Bonferroni & FDR correction. |
| **AI Investigator** | `/investigate` | Hypothesis verification engine with strict citation trails and forensic evidence extraction. |
| **Evidence Vault** | `/evidence` | Admissibility ratings, authority scoring, immutable provenance, and lineage inspection. |
| **Global Risk** | `/geo-map` | 3D WebGL globe tracking maritime corridors, chokepoints, and regional stress heatmaps. |
| **Adani Forensic Intel**| `/adani-intel` | Conglomerate debt surveillance, governance lineage, and structural risk models. |
| **Risk Radar** | `/risk-radar` | Multi-Factor Stress Index (IMSI) combining liquidity, currency, and systemic indicators. |
| **Regime Backtest** | `/backtest` | Historical macro shock backtester across prior monetary and geopolitical episodes. |
| **Live Alerts** | `/alerts` | Parametric surveillance rule engine with audio triggers and severity classification. |

---

## Tech Stack

- **Frontend**:
  - React 18, Vite, React Router 7
  - Tailwind CSS + Calm Editorial design tokens
  - Recharts, Three.js, React Three Fiber, React-Globe.gl
  - Zustand (state management & streaming telemetry cache)
  - Lucide React (feather-style monoline iconography)
- **Backend**:
  - Python 3.11+, FastAPI, Uvicorn
  - Async IO & thread pool execution
  - SQLite with WAL mode, busy timeouts, and vector search capabilities
  - `yfinance`, Requests, GDELT API with persistent fallbacks
- **CI / CD & Deployment**:
  - GitHub Actions (Scheduled EOD Market Sync at 3:45 PM & 7:45 PM IST Mon–Fri)
  - Vercel (React Vite SPA with rewrites)
  - Render (FastAPI Web Service with 512MB RAM guardrails)

---

## Local Setup & Development

### 1. Prerequisites
- Python 3.11 or newer
- Node.js 18+ and `npm`

### 2. Backend Installation
```bash
# From repository root
python -m venv venv

# Activate virtual environment
# Windows:
.\venv\Scripts\Activate.ps1
# macOS / Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Launch FastAPI backend
python -m uvicorn src.server:app --host 127.0.0.1 --port 8001
```
*Backend runs on `http://127.0.0.1:8001` (Health endpoint: `http://127.0.0.1:8001/health`).*

### 3. Frontend Installation
```bash
cd frontend
npm install
npm run dev
```
*Frontend terminal runs on `http://localhost:5173` with automatic proxy routing to the backend.*

---

## Production Build & Verification

### Frontend Build
```bash
cd frontend
npm run build
```

### Backend Test Suite
```bash
# Run AI investigator and commodity verification tests
python -m pytest tests/test_ai_investigator.py tests/test_commodity_intelligence.py
```

### EOD Market Sync Test
```bash
python scripts/sync_eod_data.py
```

---

## Deployment Architecture

- **Frontend (Vercel)**:
  - Root directory: `frontend/`
  - Output directory: `dist/`
  - Rewrites handled via `frontend/vercel.json` for seamless client-side routing.
  - Environment variables: `VITE_API_BASE_URL` and `VITE_WS_BASE_URL` (optional in monolithic proxy mode).
- **Backend (Render)**:
  - Build command: `pip install -r requirements.txt`
  - Start command: `python -m uvicorn src.server:app --host 0.0.0.0 --port $PORT`
  - Memory optimizations ensure steady operation within 512MB RAM.

---

## Contributing & Directives

All components adhere to the project's **Design & Agent Directives**:
- Never use neon cyberpunk gradients, glassmorphism, or artificial sci-fi widgets.
- Always enforce `tabular-nums` (`tabular-price`) for every currency, percentage, and ratio.
- Keep copy institutional, analytical, and plain-English.

---

## License

MIT License. Designed for institutional researchers, macro analysts, and risk desks.
