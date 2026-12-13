export const ECONOMY_PATH = "/data/economy-releases.json";

export const SERIES = Object.freeze({
  cpi: { label: "Retail inflation", unit: "% YoY", basis: "All-India combined CPI, 2024 = 100", frequency: "Monthly", precision: 2, publisher: "MoSPI", note: "How much more (or less) the national consumer basket costs than in the same month a year earlier." },
  food: { label: "Food inflation", unit: "% YoY", basis: "All-India combined CFPI, 2024 = 100", frequency: "Monthly", precision: 2, publisher: "MoSPI", note: "How food prices changed from a year earlier. This is a separate index, not a contribution to headline inflation." },
  gdp: { label: "Real GDP growth", unit: "% YoY", basis: "All-India GDP at constant 2022–23 prices", frequency: "Quarterly", precision: 1, publisher: "MoSPI", note: "How much the economy produced compared with the same quarter last year, after removing the effect of price changes." },
  repo: { label: "RBI repo rate", unit: "%", basis: "RBI policy rate under the liquidity adjustment facility", frequency: "MPC decisions", precision: 2, publisher: "RBI", note: "The rate the RBI charges banks for short-term liquidity against eligible collateral. It is not a household loan rate." },
});

export const PANELS = {
  prices: { label: "Prices", series: ["cpi", "food"] },
  growth: { label: "Growth", series: ["gdp"] },
  rates: { label: "Rates", series: ["repo"] },
};
export const STATUS = { provisional: "Provisional", final: "Final", estimate: "Estimate", decision: "Decision" };
const SOURCE_HOSTS = { MoSPI: new Set(["pib.gov.in", "mospi.gov.in"]), RBI: new Set(["rbi.org.in"]) };

export function isDay(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return !isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const indiaDate = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Kolkata",
});
const printedDate = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

export function todayInIndia(now = new Date()) {
  const parts = Object.fromEntries(indiaDate.formatToParts(now).map(({ type, value }) => [type, value]));
  return [parts.year, parts.month, parts.day].join("-");
}

export const formatDay = (day) => printedDate.format(new Date(day + "T00:00:00Z"));
export const formatValue = (series, value) => value.toFixed(SERIES[series].precision) + "%";

function officialUrl(raw, publisher) {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password && !url.port
      && SOURCE_HOSTS[publisher]?.has(url.hostname.replace(/^www\./, ""));
  } catch {
    return false;
  }
}

export function readEconomyReleases(input) {
  if (input?.schemaVersion !== 1 || !isDay(input.checkedOn) || !Array.isArray(input.releases)) {
    throw new Error("Invalid economy release archive");
  }
  const releases = new Set();
  const keys = new Set();
  for (const release of input.releases) {
    if (!release || typeof release.id !== "string" || !/^[a-z0-9-]+$/.test(release.id) || releases.has(release.id)
      || !isDay(release.publishedOn) || release.publishedOn > input.checkedOn
      || typeof release.title !== "string" || !release.title.trim()
      || !officialUrl(release.url, release.publisher)
      || !Array.isArray(release.observations) || !release.observations.length
      || (release.next && (!isDay(release.next.date) || release.next.date <= release.publishedOn
        || typeof release.next.label !== "string" || !release.next.label.trim()))
      || (release.publishedAt && (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+05:30$/.test(release.publishedAt)
        || !Number.isFinite(Date.parse(release.publishedAt)) || release.publishedAt.slice(0, 10) !== release.publishedOn))) {
      throw new Error("Invalid or duplicate release: " + release?.id);
    }
    releases.add(release.id);
    for (const row of release.observations) {
      const definition = row && Object.hasOwn(SERIES, row.series) ? SERIES[row.series] : null;
      const statuses = row?.series === "repo" ? ["decision"] : row?.series === "gdp" ? ["estimate", "provisional", "final"] : ["provisional", "final"];
      if (!definition || release.publisher !== definition.publisher || !isDay(row.period) || row.period > release.publishedOn
        || typeof row.label !== "string" || !row.label.trim() || !Number.isFinite(row.value) || !statuses.includes(row.status)) {
        throw new Error("Invalid observation in release: " + release.id);
      }
      const key = [row.series, row.period, release.publishedOn].join("/");
      if (keys.has(key)) throw new Error("Duplicate vintage: " + key);
      keys.add(key);
    }
  }
  return input;
}

export function releaseHistory(archive, asOf) {
  if (!isDay(asOf)) return [];
  return archive.releases.filter(r => r.publishedOn <= asOf)
    .flatMap(({ observations, ...release }) => observations.map(row => ({ ...row, release })))
    .sort((a, b) => a.period.localeCompare(b.period) || a.release.publishedOn.localeCompare(b.release.publishedOn));
}

export function seriesAt(history, series) {
  const periods = new Map();
  for (const row of history) if (row.series === series) periods.set(row.period, row);
  return [...periods.values()];
}

export function movement(current, previous) {
  if (!current || !previous || current.series !== previous.series || current.period === previous.period) return null;
  return Math.round((current.value - previous.value) * 100) / 100;
}

export function changeText(series, delta) {
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "";
  return series === "repo"
    ? sign + Math.round(Math.abs(delta) * 100) + " bps"
    : sign + Math.abs(delta).toFixed(SERIES[series].precision) + " pp";
}

function quote(value) {
  return '"' + String(value).replaceAll('"', '""') + '"';
}

export function toCsv(rows, asOf) {
  const header = "indicator,period_end,value,unit,base_or_method,status,published_on,published_at_ist,source,as_of_ist";
  const cells = rows.map(({ series, period, value, status, release }) => {
    const d = SERIES[series];
    return [d.label, period, value, d.unit, d.basis, STATUS[status], release.publishedOn, release.publishedAt || "", release.url, asOf].map(quote).join(",");
  });
  return [header, ...cells].join("\r\n") + "\r\n";
}
