import { useEffect, useState } from "react";
import { fetchApi } from "../services/api";
import { isSession, sessionDate, points, signed } from "../research/savedMarket.mjs";
import { Link } from "react-router-dom";

const publisherHosts = {
  fed: "www.federalreserve.gov",
  eia: "www.eia.gov",
};

function validItem(row, payload) {
  if (!row || typeof row.title !== "string" || !row.title.trim() ||
      !isSession(row.published_on) || row.published_on < payload.start_on ||
      row.published_on > payload.end_on || typeof row.india_note !== "string" ||
      typeof row.source !== "string") return false;
  try {
    const url = new URL(row.url);
    return url.protocol === "https:" && !url.username && !url.password &&
      url.hostname === publisherHosts[row.source_id];
  } catch {
    return false;
  }
}

const evidenceSeries = {
  DCOILBRENTEU: { name: "Brent spot", unit: "USD/barrel", publisher: "EIA via FRED" },
  DEXINUS: { name: "USD/INR", unit: "INR/USD", publisher: "Federal Reserve via FRED" },
};

function Evidence({ evidence, publishedOn }) {
  if (!evidence || evidence.status === "not_tracked") {
    return <p className="risk-current-note">Market check: No matching series yet.</p>;
  }
  const series = evidenceSeries[evidence.series];
  if (!series) return null;
  const safePoint = point => isSession(point?.date) && Number.isFinite(point?.value) && point.value > 0;
  const observed = evidence.status === "observed" && safePoint(evidence.before) && safePoint(evidence.after)
    && evidence.before.date < publishedOn && evidence.after.date > publishedOn
    && Number.isFinite(evidence.change_pct);
  const label = observed ? signed(evidence.change_pct) : evidence.status === "awaiting" ? "Awaiting data" : "Unavailable";
  return <details className="risk-evidence">
    <summary>{series.name}: {label}</summary>
    {observed ? <>
      <p>{sessionDate(evidence.before.date)}: {points(evidence.before.value)} {series.unit}</p>
      <p>{sessionDate(evidence.after.date)}: {points(evidence.after.value)} {series.unit}</p>
      <p>Change across the release date; not proof of cause.</p>
    </> : <p>{evidence.status === "awaiting" && isSession(evidence.latest_on)
      ? "Latest reading: " + sessionDate(evidence.latest_on) + ". Need both before and after readings."
      : "No verified comparison available."}</p>}
    <a href={`https://fred.stlouisfed.org/series/${evidence.series}`} target="_blank" rel="noopener noreferrer">{series.publisher} ↗</a>
  </details>;
}

export function readBrief(payload, period) {
  if (payload?.window !== period || !isSession(payload.start_on) ||
      !isSession(payload.end_on) || payload.start_on > payload.end_on ||
      !["ready", "partial", "unavailable"].includes(payload.status) ||
      !Array.isArray(payload.items) || !Array.isArray(payload.sources) ||
      !payload.items.every(row => validItem(row, payload))) return null;
  return payload;
}

export default function OfficialBriefPanel({ period }) {
  const today = period === "today";
  const [state, setState] = useState({ loading: true, data: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    let busy = false;
    async function refresh() {
      if (busy) return;
      busy = true;
      const payload = await fetchApi(`/global-brief/${period}`, { timeout: 35000 });
      if (alive) setState({ loading: false, data: readBrief(payload, period) });
      busy = false;
    }
    refresh();
    // Periods refresh independently; the backend shares one bounded source cache.
    const timer = setInterval(refresh, today ? 15 * 60 * 1000 : 60 * 60 * 1000);
    return () => { alive = false; clearInterval(timer); };
  }, [period, attempt, today]);

  const data = state.data;
  const failure = !state.loading && (!data || data.status === "unavailable");
  const heading = today ? "Today" : "Past 7 days";
  const titleId = `risk-${period}-title`;
  return <section className={`risk-current-panel risk-current-${period}`} aria-labelledby={titleId}>
    <div className="risk-current-heading">
      <h2 id={titleId}>{heading}</h2>
      {data && <span className="risk-current-date">{today ? sessionDate(data.end_on) :
        `${sessionDate(data.start_on)} – ${sessionDate(data.end_on)}`}</span>}
    </div>
    {state.loading && <p className="risk-current-status" role="status">Checking official sources…</p>}
    {failure && <p className="risk-current-status" role="status">Updates unavailable. Coverage is incomplete.</p>}
    {data?.status === "partial" && <p className="risk-current-status" role="status">Some sources could not be checked.</p>}
    {data?.items.length ? <ul className="risk-current-list">
      {data.items.slice(0, today ? 3 : 5).map(item => <li key={item.url}>
        <div className="risk-current-meta"><time dateTime={item.published_on}>{sessionDate(item.published_on)}</time> · {item.topic}
          {item.cached && " · Saved report"}</div>
        <a href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a>
        <p className="risk-current-meta">{item.source}</p>
        <p className="risk-current-note"><strong>Possible link:</strong> {item.india_note}</p>
        <Evidence evidence={item.evidence} publishedOn={item.published_on} />
      </li>)}
    </ul> : data?.status === "ready" && <p className="risk-current-status">No new releases from these sources {today ? "today" : "in this period"}.</p>}
    {data && <div className="risk-current-sources">
      {data.sources.map(source => {
        const time = Date.parse(source.checked_at);
        const checked = Number.isFinite(time) ? new Date(time).toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"
        }) + " IST" : "Not checked";
        return <p key={source.id}>{source.id === "fed" ? "Fed" : "EIA"} · {source.status === "ready" ? "Checked" : "Check failed"} {checked}</p>;
      })}
    </div>}
    {(failure || data?.status === "partial") && <button className="risk-current-retry" type="button"
      onClick={() => { setState({ loading: true, data: null }); setAttempt(value => value + 1); }}>Try again</button>}
    {today && <p className="research-source"><Link to="/markets">See latest saved market closes</Link></p>}
  </section>;
}
