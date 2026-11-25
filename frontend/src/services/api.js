// Base fetch wrapper to standardize API calls and handle errors
import { useTerminalStore } from "../store/useTerminalStore";

const API_BASE = import.meta.env.VITE_API_BASE_URL ? import.meta.env.VITE_API_BASE_URL.replace(/\/$/, "") : "";
const BASE_URL = `${API_BASE}/api`;
const API_KEY = import.meta.env.VITE_TERMINAL_API_KEY || "";

const STATIC_FALLBACK_MAP = {
  "/indices": "/data/indices.json",
  "/sectors": "/data/sectors.json",
  "/movers": "/data/movers.json",
  "/fii-dii": "/data/fii-dii.json",
  "/signals": "/data/signals.json",
  "/rbi": "/data/rbi.json",
  "/gdelt/india-events": "/data/gdelt_snapshot.json",
};

export async function fetchApi(endpoint, options = {}) {
  const timeoutMs = options.timeout || 4000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const authHeaders = {};
  if (API_KEY) {
    authHeaders["X-API-KEY"] = API_KEY;
  }

  try {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
        ...options.headers,
      },
      signal: controller.signal,
      ...options,
    });
    clearTimeout(timer);

    if (response.status === 502 || response.status === 503 || response.status === 504) {
      throw new Error(`ColdStart: ${response.status}`);
    }

    if (!response.ok) {
      throw new Error(`API Error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    // Live response succeeded -> clear waking state
    useTerminalStore.setState({ isBackendWaking: false });
    return data;
  } catch (error) {
    clearTimeout(timer);
    console.warn(`[API] Fetch failed or timed out for ${endpoint}:`, error.message);

    // Flag that backend is waking up or temporarily unreachable
    useTerminalStore.setState({ isBackendWaking: true });

    // Fallback: Attempt hydrating from static EOD JSON snapshot in public/data
    const staticPath = STATIC_FALLBACK_MAP[endpoint];
    if (staticPath) {
      try {
        const staticResp = await fetch(staticPath);
        if (staticResp.ok) {
          const staticData = await staticResp.json();
          console.info(`[API] Hydrated ${endpoint} from static EOD fallback ${staticPath}`);
          return staticData;
        }
      } catch (staticErr) {
        console.warn(`[API] Static fallback failed for ${endpoint}:`, staticErr);
      }
    }

    // Special fallback for /market endpoint
    if (endpoint === "/market") {
      try {
        const staticResp = await fetch("/data/indices.json");
        if (staticResp.ok) {
          const indicesData = await staticResp.json();
          return {
            indices: indicesData.data || {},
            freshness: "EOD_SNAPSHOT",
            timestamp: indicesData.timestamp,
            data_quality: "EOD_SNAPSHOT"
          };
        }
      } catch (e) {
        // ignore
      }
    }

    return null; // Return null on failure to prevent crashing the UI
  }
}
