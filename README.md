# India Intelligence Terminal

> Institutional economic, geopolitical, and cross-asset market intelligence platform for the Indian financial ecosystem.

---

## Overview

The **India Intelligence Terminal** bridges macroeconomic data (RBI liquidity, G-Sec yield curves, inflation), global geopolitical events (GDELT), deterministic transmission channels, and real-time Indian capital market reactions (NSE cash & derivatives order flow).

Designed as an institutional analyst workstation prioritizing information density, statistical rigor, and verifiable evidence.

---

## Key Desks

- **Command Desk (`/`)**: Real-time macro regime detector, event synthesis, and benchmark ticker strip.
- **Markets (`/markets`)**: Equities matrix, volume z-scores, institutional delivery accumulation, and F&O positioning.
- **Macro & RBI (`/macro`)**: Sovereign yield curve, systemic liquidity (LAF balances), and external spillovers.
- **Risk Globe (`/geo-map`)**: 3D WebGL globe mapping maritime chokepoints, trade corridors, and geopolitical tension indices.
- **Transmission (`/transmission`)**: Deterministic 7-stage economic shock transmission topology.
- **Anomalies (`/anomalies`)**: Statistical dislocation scanner with Bonferroni & FDR multiple-testing control.
- **AI Investigator (`/investigate`)**: Multi-engine investigation agent with verifiable citation ledgers.
- **Evidence Vault (`/evidence`)**: Immutable provenance audit trail and epistemic state validation.

---

## Tech Stack

- **Backend**: Python 3.11+, FastAPI, SQLite (FTS5 / vector search), Pydantic
- **Frontend**: React 18, Vite, Three.js / WebGL, Recharts, Zustand
- **Design System**: High-density terminal interface (monospaced figures, 2px borders, zero consumer bloat)

---

## Quick Start

### 1. Backend
```bash
python -m venv venv
# Windows: .\venv\Scripts\Activate.ps1 | Linux/macOS: source venv/bin/activate
pip install -r requirements.txt
python -m uvicorn src.server:app --host 127.0.0.1 --port 8001
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

---

## Tests

```bash
python -m pytest tests/
```
*262 unit and integration tests passing.*

---

## License

MIT
