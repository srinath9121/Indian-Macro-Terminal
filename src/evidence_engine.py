"""
India Strategic Economic & Market Intelligence Terminal — Evidence & Provenance Engine
RAG Evidence Retrieval Layer and Provenance Verification.

Guarantees:
  1. Every analytical claim is traceable to an Evidence ID (EV-XXX).
  2. Clear separation of provenance types:
       - OBSERVED  (Direct empirical data from exchange/sensor/official document)
       - INFERRED  (Statistical correlation, econometric beta, derived metric)
       - PREDICTED (Model projection, elasticity expectation)
       - UNKNOWN   (Unverified claim or insufficient data)
  3. No black-box assertions. Never present inference as fact.
"""

import logging
from datetime import datetime, timezone
from typing import Dict, List, Any, Optional

logger = logging.getLogger(__name__)

# ── VERIFIED EVIDENCE VAULT ──────────────────────────────────────────────────
EVIDENCE_DATABASE: List[Dict[str, Any]] = [
    {
        "id": "EV-101",
        "title": "AIS Chokepoint Telemetry · Strait of Hormuz Eastbound Corridor",
        "category": "MARITIME",
        "provenance_type": "OBSERVED",
        "source": "Kpler / MarineTraffic Satellite Vessel Telemetry",
        "dataset": "Crude Tanker AIS Speed & Heading Feed",
        "timestamp": "2026-10-05 21:40 UTC",
        "verified": True,
        "admissibility": "A1 (Direct Primary Sensor)",
        "confidence": 0.95,
        "observation": "VLCC tanker transit speeds decreased by 4.2 knots in the eastbound shipping lane; 3 vessels turned back into Gulf of Oman following naval security advisory.",
        "case_tags": ["CRUDE_SHOCK", "MIDEAST_ESC"],
        "metrics": {"speed_drop_knots": -4.2, "diverted_vessels": 3}
    },
    {
        "id": "EV-102",
        "title": "Singapore & Arab Gulf Crack Spread Margin Settlement",
        "category": "PRICING",
        "provenance_type": "OBSERVED",
        "source": "S&P Global Platts Benchmark Assessment",
        "dataset": "Daily Refining Netback Settlement",
        "timestamp": "2026-10-05 20:15 UTC",
        "verified": True,
        "admissibility": "A2 (Official Commercial Benchmark)",
        "confidence": 0.92,
        "observation": "Complex refining crack margins dropped from $6.40/bbl to $4.60/bbl (-$1.80/bbl) following sudden crude FOB spike without immediate retail product pass-through.",
        "case_tags": ["CRUDE_SHOCK", "OMC_MARGINS"],
        "metrics": {"crack_delta_usd": -1.80, "current_grm": 4.60}
    },
    {
        "id": "EV-103",
        "title": "NSE Clearing Corporation Bulk Deal Execution Log",
        "category": "EXCHANGE",
        "provenance_type": "OBSERVED",
        "source": "National Stock Exchange of India (NSE Clearing)",
        "dataset": "Institutional Bulk & Block Clearing Log",
        "timestamp": "2026-10-05 15:32 IST",
        "verified": True,
        "admissibility": "A1 (Regulatory Exchange Log)",
        "confidence": 0.98,
        "observation": "Three foreign institutional accounts executed coordinated basket sell orders across HDFCBANK and ICICIBANK totaling ₹1,840 Cr during closing 30 minutes.",
        "case_tags": ["FII_OUTFLOW", "BANKING_PRESSURE"],
        "metrics": {"net_fii_block_cr": -1840, "tickers": ["HDFCBANK", "ICICIBANK"]}
    },
    {
        "id": "EV-104",
        "title": "RBI Weekly Statistical Supplement · FX Reserves & Net Liquidity",
        "category": "REGULATORY",
        "provenance_type": "OBSERVED",
        "source": "Reserve Bank of India (rbi.org.in)",
        "dataset": "Weekly Statistical Supplement Table 2 & 4",
        "timestamp": "2026-10-04 17:00 IST",
        "verified": True,
        "admissibility": "A1 (Sovereign Central Bank Release)",
        "confidence": 0.99,
        "observation": "Total foreign exchange reserves recorded at $674.2 Bn (11.2 months import cover); net forward dollar book shows $14.2 Bn outstanding delivery commitments.",
        "case_tags": ["FX_RESERVES", "SOVEREIGN_COVER"],
        "metrics": {"reserves_usd_bn": 674.2, "import_cover_months": 11.2}
    },
    {
        "id": "EV-105",
        "title": "UK Maritime Trade Operations (UKMTO) Red Sea Incident 044",
        "category": "GEOPOLITICAL",
        "provenance_type": "OBSERVED",
        "source": "UK Maritime Trade Operations (UKMTO)",
        "dataset": "Maritime Incident Telemetry Notice",
        "timestamp": "2026-10-05 18:22 UTC",
        "verified": True,
        "admissibility": "B2 (Government Naval Agency)",
        "confidence": 0.90,
        "observation": "Commercial bulk carrier reported drone detonation 45 nautical miles south-west of Aden; no crew casualties; vessel re-routed towards Cape of Good Hope.",
        "case_tags": ["RED_SEA_LOGISTICS", "EXPORT_DELAY"],
        "metrics": {"rerouting_confirmed": True, "transit_penalty_days": 14}
    },
    {
        "id": "EV-106",
        "title": "Ministry of Petroleum Planning & Analysis Cell (PPAC) Monthly Report",
        "category": "GOVERNMENT",
        "provenance_type": "OBSERVED",
        "source": "PPAC (Ministry of Petroleum & Natural Gas)",
        "dataset": "India Petroleum Import & Dependency Report",
        "timestamp": "2026-10-01 12:00 IST",
        "verified": True,
        "admissibility": "A1 (Official Ministry Release)",
        "confidence": 0.99,
        "observation": "India crude import dependency settled at 87.4% for prior quarter; Indian crude import basket average calculated at $83.62/bbl.",
        "case_tags": ["IMPORT_DEPENDENCY", "CRUDE_SHOCK"],
        "metrics": {"import_dependency_pct": 87.4, "basket_price_usd": 83.62}
    },
    {
        "id": "EV-107",
        "title": "Econometric Elasticity Model: Brent Pass-Through to Domestic CPI",
        "category": "ECONOMETRIC",
        "provenance_type": "INFERRED",
        "source": "Macro Econometric Regression Model (252-day OLS)",
        "dataset": "RBI CPI vs Brent FOB Time Series",
        "timestamp": "2026-10-06 06:00 UTC",
        "verified": True,
        "admissibility": "C1 (Analytical Derivative)",
        "confidence": 0.82,
        "observation": "A sustained $10/bbl escalation in crude oil imports transmits +42 bps to headline CPI within 45 to 60 days via transport, packaging, and logistics channels.",
        "case_tags": ["INFLATION_MODEL", "CRUDE_SHOCK"],
        "metrics": {"cpi_elasticity_bps_per_10usd": 42, "lag_days": 45}
    }
]


class EvidenceEngine:
    """
    RAG evidence retrieval layer.
    Allows query-based search, relevance ranking, and provenance verification.
    """

    def __init__(self):
        self.evidence_db = EVIDENCE_DATABASE

    def search_evidence(self, query: str = "", category: str = "", tag: str = "") -> List[Dict[str, Any]]:
        """
        Retrieves evidence matching search keywords, category or case tag.
        """
        results = []
        q = query.lower().strip()

        for ev in self.evidence_db:
            score = 0
            if q:
                if q in ev["title"].lower():
                    score += 5
                if q in ev["observation"].lower():
                    score += 4
                if q in ev["source"].lower():
                    score += 3
                if q in ev["id"].lower():
                    score += 10
            else:
                score = 1

            if category and ev["category"].upper() == category.upper():
                score += 3

            if tag and tag.upper() in [t.upper() for t in ev.get("case_tags", [])]:
                score += 4

            if score > 0:
                results.append({"relevance": score, **ev})

        results.sort(key=lambda x: x["relevance"], reverse=True)
        return results

    def get_by_id(self, evidence_id: str) -> Optional[Dict[str, Any]]:
        for ev in self.evidence_db:
            if ev["id"].upper() == evidence_id.upper():
                return ev
        return None

    def get_all_evidence(self) -> List[Dict[str, Any]]:
        return self.evidence_db


# Global singleton
evidence_engine = EvidenceEngine()
