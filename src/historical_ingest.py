"""
India Strategic Economic & Market Intelligence Terminal — Historical Ingest Service
Phase 2.0: Verified Data Foundation Substrate.

Ingests authentic 2-year EOD OHLCV observations from Yahoo Finance for the
default macro universe into BaselineStore (SQLite), filtering out unverified or corrupt records.
"""

import logging
import json
from datetime import datetime, timezone
from typing import Dict, List, Any, Optional
import yfinance as yf
import pandas as pd

from src.baseline_store import baseline_store, BaselineStore

logger = logging.getLogger(__name__)

UNIVERSE_MAPPING: Dict[str, str] = {
    "NIFTY 50": "^NSEI",
    "NIFTY BANK": "^NSEBANK",
    "NIFTY IT": "^CNXIT",
    "MARUTI": "MARUTI.NS",
    "ADANIPORTS": "ADANIPORTS.NS",
    "ADANIENT": "ADANIENT.NS",
    "ADANIPOWER": "ADANIPOWER.NS",
    "BPCL": "BPCL.NS",
    "HDFCBANK": "HDFCBANK.NS",
    "ICICIBANK": "ICICIBANK.NS",
    "RELIANCE": "RELIANCE.NS",
    "TCS": "TCS.NS",
    "INFY": "INFY.NS",
    "JSWSTEEL": "JSWSTEEL.NS",
    "BRENT": "BZ=F",
    "WTI": "CL=F",
    "NATGAS": "NG=F",
    "GOLD": "GC=F",
    "SILVER": "SI=F",
    "COPPER": "HG=F",
    "ALUMINIUM": "ALI=F",
    "ZINC": "ZNC=F",
    "USDINR": "USDINR=X",
}

def ingest_verified_universe(
    store: Optional[BaselineStore] = None,
    period: str = "2y",
    assets: Optional[List[str]] = None
) -> Dict[str, Any]:
    """
    Downloads authentic OHLCV history from Yahoo Finance and persists
    idempotently into BaselineStore's market_observations_history.
    """
    target_store = store or baseline_store
    universe = {k: v for k, v in UNIVERSE_MAPPING.items() if assets is None or k in assets}
    
    total_saved = 0
    results_by_symbol = {}
    
    for symbol, ticker_sym in universe.items():
        try:
            logger.info(f"Ingesting verified EOD candles for {symbol} ({ticker_sym})...")
            ticker = yf.Ticker(ticker_sym)
            hist = ticker.history(period=period, interval="1d")
            
            if hist.empty:
                logger.warning(f"No history returned for {symbol} ({ticker_sym})")
                results_by_symbol[symbol] = {"status": "EMPTY", "rows": 0}
                continue

            observations: List[Dict[str, Any]] = []
            for dt, row in hist.iterrows():
                close_p = float(row.get("Close", 0))
                if close_p <= 0 or pd.isna(close_p):
                    continue
                
                open_p = float(row.get("Open", close_p)) if not pd.isna(row.get("Open")) else close_p
                high_p = float(row.get("High", close_p)) if not pd.isna(row.get("High")) else close_p
                low_p = float(row.get("Low", close_p)) if not pd.isna(row.get("Low")) else close_p
                vol = float(row.get("Volume", 0)) if not pd.isna(row.get("Volume")) else 0.0
                
                date_str = dt.strftime("%Y-%m-%d")
                
                prov = json.dumps({
                    "provider": "Yahoo Finance (EOD Engine)",
                    "ticker": ticker_sym,
                    "ingested_at": datetime.now(timezone.utc).isoformat(),
                    "frequency": "1D"
                })

                observations.append({
                    "symbol": symbol,
                    "timestamp": date_str,
                    "open": open_p,
                    "high": high_p,
                    "low": low_p,
                    "close": close_p,
                    "volume": vol,
                    "source_id": "YAHOO_FINANCE_EOD",
                    "quality_state": "VERIFIED",
                    "provenance_json": prov
                })

            saved = target_store.save_market_observations(observations)
            total_saved += saved
            results_by_symbol[symbol] = {
                "status": "SUCCESS",
                "rows_ingested": saved,
                "first_date": observations[0]["timestamp"] if observations else None,
                "last_date": observations[-1]["timestamp"] if observations else None,
            }
            logger.info(f"Successfully saved {saved} verified observations for {symbol}")

        except Exception as e:
            logger.error(f"Ingestion failed for {symbol}: {e}")
            results_by_symbol[symbol] = {"status": "ERROR", "error": str(e)}

    return {
        "status": "COMPLETED",
        "total_observations_saved": total_saved,
        "assets_processed": len(universe),
        "results": results_by_symbol
    }

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    res = ingest_verified_universe()
    print(json.dumps(res, indent=2))
