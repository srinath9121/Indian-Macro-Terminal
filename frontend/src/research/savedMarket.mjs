const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric",
});
const timestampFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric",
  hour: "2-digit", minute: "2-digit",
});
const numberFormatter = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

export function isSession(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const sessionDate = value => isSession(value) ? dateFormatter.format(new Date(value)) : "Session not recorded";
export const points = value => Number.isFinite(value) ? numberFormatter.format(value) : "Not recorded";
export const signed = value => {
  if (!Number.isFinite(value)) return "Not recorded";
  const rounded = Number(value.toFixed(2));
  return `${rounded > 0 ? "+" : rounded < 0 ? "−" : ""}${Math.abs(rounded).toFixed(2)}%`;
};

export function savedTimestamp(value) {
  const ms = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(ms) ? { iso: new Date(ms).toISOString(), display: `${timestampFormatter.format(ms)} IST` } : null;
}

export function readSectorRows(book) {
  if (book?.version !== 1 || !Array.isArray(book.observations)) throw new Error("Invalid sector ledger");
  return book.observations.filter(row => typeof row?.symbol === "string" && row.symbol.trim()
    && typeof row.name === "string" && row.name.trim() && isSession(row.session)
    && Number.isFinite(row.observed));
}

export function latestSectorSession(rows) {
  const session = rows.reduce((latest, row) => row.session > latest ? row.session : latest, "");
  const bySymbol = new Map();
  for (const row of rows) {
    if (row.session !== session) continue;
    const previous = bySymbol.get(row.symbol);
    const timestamp = candidate => Date.parse(candidate.recorded_at) || 0;
    if (!previous || timestamp(row) > timestamp(previous)) bySymbol.set(row.symbol, row);
  }
  return { session, rows: [...bySymbol.values()].sort((a,b) => b.observed - a.observed || a.name.localeCompare(b.name)) };
}

export function readBenchmarks(snapshot) {
  if (!Array.isArray(snapshot?.data)) throw new Error("Invalid benchmark file");
  if (snapshot.verification !== "official_close") return [];
  return snapshot.data.filter(row => {
    if (!row || !isSession(row.session) || !Number.isFinite(row.value) || row.value <= 0) return false;
    const [year, month, day] = row.session.split("-");
    const filename = `ind_close_all_${day}${month}${year}.csv`;
    return snapshot.source === `https://www.niftyindices.com/Daily_Snapshot/${filename}`
      || snapshot.source === `https://archives.nseindia.com/content/indices/${filename}`;
  }).map(row => ({ ...row, source: snapshot.source }));
}

// The health result is a separate receipt; warn only when it matches the displayed ledger.
export function sectorIsStale(health, session) {
  return health?.status === "stale" && health.observed_on === session
    && isSession(session) && isSession(health.expected_on) && session < health.expected_on;
}

export function sectorWarning(health, session) {
  if (sectorIsStale(health, session)) {
    return `Sector data for ${sessionDate(health.expected_on)} is not published yet. Showing the last saved session.`;
  }
  if (health?.status === "incomplete" && isSession(session) && health.observed_on === session) {
    return `Incomplete sector data for ${sessionDate(session)}. The seven-sector check failed. Treat rankings as partial.`;
  }
  return null;
}
