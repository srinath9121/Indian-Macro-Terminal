import { isSession } from "./savedMarket.mjs";

// A successful HTTP response is not evidence that any instruments were scanned.
export function formatAlertTimestamp(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !isSession(value.slice(0, 10))) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }) + " IST";
}

export function readAlertSnapshot(payload) {
  const records = Array.isArray(payload?.alerts)
    ? payload.alerts.filter(a => a && typeof a.title === "string" && a.title.trim())
    : [];
  const scanAt = formatAlertTimestamp(payload?.scan_at);
  const observed = payload?.observed_stocks;
  const expected = payload?.expected_stocks;
  const enoughMetadata = Number.isInteger(observed) && Number.isInteger(expected) && observed > 0 && observed <= expected;
  const coverageStatus = observed === expected ? "complete" : "partial";
  const scanAvailable = Boolean(scanAt && enoughMetadata && payload?.scan_status === coverageStatus &&
    Array.isArray(payload?.alerts) && records.length === payload.alerts.length);
  const scanLabel = scanAvailable
    ? `${payload.scan_status === "partial" ? "Partial scan" : "Last scan"} · ${scanAt} · ${payload.observed_stocks}/${payload.expected_stocks || "?"} stocks`
    : "Alert scan unavailable or undated";
  return { records, scanAvailable, hasSnapshot: records.length > 0 || scanAvailable, scanLabel };
}
