import sys
import os
from pathlib import Path

# Add project root to sys.path
BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

import json
import logging
from starlette.testclient import TestClient
from src.server import app

logging.basicConfig(level=logging.INFO)

def test_api_endpoints(monkeypatch):
    from src import security
    monkeypatch.setattr(security, "TERMINAL_ADMIN_KEY", "test-admin-key")
    client = TestClient(app)
    
    # 1. Health check
    res_health = client.get("/health")
    assert res_health.status_code == 200, f"Health check failed: {res_health.status_code}"
    health_data = res_health.json()
    assert health_data.get("status") == "ok"
    print("[PASS] /health -> 200 OK")

    # 2. Market status
    res_status = client.get("/api/market-status")
    assert res_status.status_code == 200
    status_data = res_status.json()
    assert "status" in status_data
    assert "is_open" in status_data
    print(f"[PASS] /api/market-status -> {status_data['status']}")

    # 3. Market indices
    res_indices = client.get("/api/indices")
    assert res_indices.status_code == 200
    assert "data" in res_indices.json()
    print("[PASS] /api/indices -> 200 OK")

    # 4. Commodities
    res_comm = client.get("/api/commodities")
    assert res_comm.status_code == 200
    assert "commodities" in res_comm.json()
    print("[PASS] /api/commodities -> 200 OK")

    # 5. IRS
    res_irs = client.get("/api/india-risk-score")
    assert res_irs.status_code == 200
    assert "irs" in res_irs.json()
    print("[PASS] /api/india-risk-score -> 200 OK")

    # 6. Alerts
    res_alerts = client.get("/api/alerts")
    assert res_alerts.status_code == 200
    assert "alerts" in res_alerts.json()
    print("[PASS] /api/alerts -> 200 OK")

    # 7. Transmission Chains & Live Evaluation
    res_tx = client.get("/api/transmission/chains")
    assert res_tx.status_code == 200
    assert res_tx.json().get("count", 0) >= 3
    print(f"[PASS] /api/transmission/chains -> {res_tx.json()['count']} chains loaded")

    res_tx_live = client.get("/api/transmission/live")
    assert res_tx_live.status_code == 200
    assert "overall_transmission_risk" in res_tx_live.json()
    print("[PASS] /api/transmission/live -> 200 OK")

    # 8. Reaction Divergence
    res_rx = client.get("/api/reactions/live")
    assert res_rx.status_code == 200
    assert "reports" in res_rx.json()
    print("[PASS] /api/reactions/live -> 200 OK")

    # 9. Anomaly Scan
    res_anom = client.get("/api/anomalies/scan")
    assert res_anom.status_code == 200
    assert "anomalies" in res_anom.json()
    print(f"[PASS] /api/anomalies/scan -> {res_anom.json()['count']} assets evaluated")

    # 10. Evidence Repository
    res_ev = client.get("/api/evidence/all")
    assert res_ev.status_code == 200
    assert res_ev.json().get("count", 0) >= 5
    print(f"[PASS] /api/evidence/all -> {res_ev.json()['count']} verified records")

    # 11. AI Investigator Brief
    res_inv = client.get("/api/investigator/query?q=Why+is+India+risk+increasing+today%3F")
    assert res_inv.status_code == 200
    inv_data = res_inv.json()
    assert "assessment" in inv_data
    assert "risk" in inv_data
    assert "confidence" in inv_data
    assert "evidence" in inv_data
    print(f"[PASS] /api/investigator/query -> Brief generated ({inv_data['risk']})")

    # 12. Phase 2: Historical Intelligence Endpoints
    res_hist_ctx = client.get("/api/historical/context/ADANIPORTS")
    assert res_hist_ctx.status_code == 200
    ctx_data = res_hist_ctx.json()
    assert "asset" in ctx_data
    assert "historical_context" in ctx_data
    assert "terminal_display" in ctx_data
    print(f"[PASS] /api/historical/context/ADANIPORTS -> 200 OK")

    res_hist_rel = client.get("/api/historical/relationships?asset_a=BPCL&asset_b=BRENT")
    assert res_hist_rel.status_code == 200
    assert "relationships" in res_hist_rel.json()
    print(f"[PASS] /api/historical/relationships -> 200 OK")

    res_hist_stats = client.get("/api/historical/stats")
    assert res_hist_stats.status_code == 200
    stats_data = res_hist_stats.json()
    assert "observation_count" in stats_data
    print(f"[PASS] /api/historical/stats -> {stats_data['observation_count']} observations")

    res_hist_comp = client.post("/api/historical/compute", headers={"X-Terminal-Admin-Key": "test-admin-key"}, json={"assets": ["ADANIPORTS"], "full_rebuild": False})
    assert res_hist_comp.status_code == 200
    assert res_hist_comp.json().get("success") is True
    print("[PASS] /api/historical/compute -> 200 OK")

    # 13. Unified Terminal Routes
    res_mkt = client.get("/api/market")
    assert res_mkt.status_code == 200
    assert "nifty" in res_mkt.json()
    assert "fii_flows" in res_mkt.json()
    print("[PASS] /api/market -> 200 OK")

    res_mac = client.get("/api/macro")
    assert res_mac.status_code == 200
    assert "gdp" in res_mac.json()
    assert "inflation" in res_mac.json()
    assert "fx_crosses" in res_mac.json()
    print("[PASS] /api/macro -> 200 OK")

    res_ada = client.get("/api/adani")
    assert res_ada.status_code == 200
    assert "stocks" in res_ada.json()
    print("[PASS] /api/adani -> 200 OK")

    res_mkt_idx = client.get("/api/market/indices")
    assert res_mkt_idx.status_code == 200
    assert "data" in res_mkt_idx.json()
    print("[PASS] /api/market/indices -> 200 OK")

    res_fii = client.get("/api/fii-history")
    assert res_fii.status_code == 200
    assert "fii" in res_fii.json()
    assert "provenance" in res_fii.json()
    print("[PASS] /api/fii-history -> 200 OK")

    res_evt = client.get("/api/events")
    assert res_evt.status_code == 200
    assert "events" in res_evt.json()
    print("[PASS] /api/events -> 200 OK")

    # Phase 2.1 Historical Intelligence Deep Dive Endpoints
    res_tail = client.get("/api/historical/tail/BPCL")
    assert res_tail.status_code == 200
    tail_json = res_tail.json()
    assert "classification" in tail_json
    assert "empirical_cdf" in tail_json
    print("[PASS] /api/historical/tail/BPCL -> 200 OK")

    res_stab = client.get("/api/historical/stability?asset_a=BPCL&asset_b=BRENT")
    stab_json = res_stab.json()
    assert "beta_stability" in stab_json
    assert "correlation_stability" in stab_json
    print("[PASS] /api/historical/stability -> 200 OK")

    res_cond = client.get("/api/historical/conditional?conditioning_asset=BRENT&target_asset=BPCL&condition_type=UPPER_TAIL")
    assert res_cond.status_code == 200
    cond_json = res_cond.json()
    assert "status" in cond_json
    print(f"[PASS] /api/historical/conditional -> {cond_json.get('status')}")

    res_ana = client.get("/api/historical/analogues/BRENT?k=3")
    assert res_ana.status_code == 200
    ana_json = res_ana.json()
    assert "analogues" in ana_json
    print(f"[PASS] /api/historical/analogues/BRENT -> count={ana_json.get('count')}")

    res_reg = client.get("/api/historical/regimes/BPCL")
    assert res_reg.status_code == 200
    reg_json = res_reg.json()
    assert "shifts" in reg_json
    print("[PASS] /api/historical/regimes/BPCL -> 200 OK")

if __name__ == "__main__":
    test_api_endpoints()

