import { useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Download } from "lucide-react";
import useSavedDataset from "../../hooks/useSavedDataset";
import ResearchState from "../ui/ResearchState";
import EconomyPlot from "./EconomyPlot";
import { ECONOMY_PATH, PANELS, SERIES, STATUS, revisionDelta, changeText, formatDay, formatValue, isDay, readEconomyReleases, releaseHistory, seriesAt, toCsv, todayInIndia } from "../../research/economyReleases.mjs";
import "./economy.css";

const COLOURS = ["#225d50", "#775382"];
const maxPoints = 12;

function save(content, mime, filename) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function DataTable({ rows }) {
  return <div className="econ-table-scroll" tabIndex={0} role="region" aria-label="Underlying data table">
    <table className="econ-table">
      <thead><tr><th scope="col">Period</th><th scope="col">Indicator</th><th scope="col">Value</th><th scope="col">Status</th><th scope="col">Published</th></tr></thead>
      <tbody>{rows.map(row => <tr key={[row.series, row.period, row.release.id].join("/")}>
        <td>{row.label}</td><td>{SERIES[row.series].label}</td><td>{formatValue(row.series, row.value)}</td><td>{STATUS[row.status]}</td>
        <td><a href={row.release.url}>{formatDay(row.release.publishedOn)} · {row.release.publisher}</a></td>
      </tr>)}</tbody>
    </table>
  </div>;
}

function RevisionNote({ current, earlier }) {
  const delta = revisionDelta(current, earlier);
  if (delta === null) return null;
  const finalized = current.status === "final" && earlier.status !== "final";
  return <dd className="econ-revision">
    <strong>{delta === 0 ? (finalized ? "Finalized without a change" : "No change in value")
      : changeText(current.series, delta) + " revision"}</strong>
    {delta === 0 ? " · " : " from "}<a href={earlier.release.url}>{formatValue(earlier.series, earlier.value)} on {formatDay(earlier.release.publishedOn)}</a>
  </dd>;
}

function LaterEditions({ selected, latest }) {
  const [open, setOpen] = useState(false);
  return <div className="econ-later">
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? "Hide later releases" : "Compare with latest archive"}
    </button>
    {open && <>
      <p>After the cutoff · excluded from chart and exports</p>
      <dl>{selected.map(earlier => {
        const current = latest.findLast(r => r.series === earlier.series && r.period === earlier.period);
        return <div key={earlier.series}>
          <dt>{SERIES[earlier.series].label}</dt>
          {!current || current.release.id === earlier.release.id ? <dd>No later edition in this archive.</dd> : <>
            <dd><a href={current.release.url}>{formatDay(current.release.publishedOn)} · {STATUS[current.status]} · {formatValue(current.series, current.value)}</a></dd>
            <RevisionNote current={current} earlier={earlier} />
          </>}
        </div>;
      })}</dl>
    </>}
  </div>;
}

function Comparison({ history, panel, asOf, latest, initialPeriod }) {
  const chartRef = useRef(null);
  const [showFood, setShowFood] = useState(true);
  const [chosenPeriod, setChosenPeriod] = useState(initialPeriod);
  const activeIds = PANELS[panel].series.filter(id => id !== "food" || showFood);
  const sets = activeIds.map((id, i) => ({ id, rows: seriesAt(history, id), colour: COLOURS[i], alt: i > 0 }));
  const visibleSets = sets.map(group => ({ ...group, rows: group.rows.slice(-maxPoints) }));
  const plotted = visibleSets.flatMap(group => group.rows);
  const rows = sets.flatMap(group => group.rows).sort((a, b) => b.period.localeCompare(a.period) || activeIds.indexOf(a.series) - activeIds.indexOf(b.series));
  const options = [...new Map(plotted.map(r => [r.period, r.label])).entries()].sort(([a], [b]) => b.localeCompare(a));
  const activePeriod = options.some(([date]) => chosenPeriod === date) ? chosenPeriod : options[0]?.[0];
  const selected = plotted.filter(row => row.period === activePeriod);
  const vintages = history.filter(row => row.period === activePeriod && activeIds.includes(row.series))
    .sort((a, b) => b.release.publishedOn.localeCompare(a.release.publishedOn));
  if (!rows.length) return <p className="econ-empty" role="status">No verified {PANELS[panel].label.toLowerCase()} releases were available in this archive on that date.</p>;

  function exportSvg() {
    if (!chartRef.current) return;
    const copy = chartRef.current.cloneNode(true);
    // XMLSerializer writes the namespace from the SVG node itself.
    copy.removeAttribute("xmlns");
    const [, , width, height] = copy.getAttribute("viewBox").split(" ").map(Number);
    copy.setAttribute("width", String(width * 2));
    copy.setAttribute("height", String(height * 2));
    const title = copy.querySelector("title");
    title.textContent += " | Indian Macro | As known on " + asOf + " (IST)";
    const metadata = copy.querySelector("desc");
    metadata.textContent += " Sources: " + [...new Set(plotted.map(row => row.release.url))].join(" | ");
    const credit = document.createElementNS("http://www.w3.org/2000/svg", "text");
    credit.setAttribute("x", String(width - 14));
    credit.setAttribute("y", String(height - 3));
    credit.setAttribute("font-size", "9");
    credit.setAttribute("fill", "#46514a");
    credit.setAttribute("text-anchor", "end");
    credit.textContent = "Indian Macro · As known " + asOf;
    copy.append(credit);
    save(new XMLSerializer().serializeToString(copy), "image/svg+xml;charset=utf-8", "indian-macro-" + panel + "-" + asOf + ".svg");
  }

  return <>
    <div className="econ-lab">
      <figure className="econ-chart">
        <figcaption><strong>{panel === "prices" && showFood ? "Retail and food inflation" : SERIES[activeIds[0]].label}</strong>
          <span>{SERIES[activeIds[0]].basis}{panel === "prices" && showFood ? "; food uses CFPI (2024 = 100)" : ""}</span>
        </figcaption>
        <div className="econ-chart-controls">
          <label>Read a period
            <select value={activePeriod} onChange={e => setChosenPeriod(e.target.value)}>
              {options.map(([date, label]) => <option key={date} value={date}>{label}</option>)}
            </select>
          </label>
          {panel === "prices" && <label className="econ-check"><input type="checkbox" checked={showFood} onChange={e => setShowFood(e.target.checked)} /> Compare food inflation</label>}
        </div>
        <EconomyPlot series={visibleSets} panel={panel} activePeriod={activePeriod} unit={SERIES[activeIds[0]].unit} chartRef={chartRef} />
        <div className="econ-actions">
          <button type="button" onClick={() => save(toCsv(rows, asOf), "text/csv;charset=utf-8", "indian-macro-" + panel + "-" + asOf + ".csv")}><Download size={14} aria-hidden="true" /> CSV</button>
          <button type="button" onClick={exportSvg}><Download size={14} aria-hidden="true" /> SVG</button>
        </div>
      </figure>
      <aside className="econ-evidence econ-inspector" aria-label="Selected period and source" aria-live="polite">
        <h3>{options.find(([date]) => date === activePeriod)?.[1]}</h3>
        <dl className="econ-facts">
          {selected.map(row => <div key={row.series}>
            <dt>{SERIES[row.series].label}</dt><dd>{formatValue(row.series, row.value)}</dd>
            <dd className="research-citation"><a href={row.release.url}>{row.release.publisher} · {formatDay(row.release.publishedOn)}</a> · {STATUS[row.status]}</dd>
            {row.release.provenance && <dd className="research-citation">
              <details><summary>Source check</summary>
                <p>{row.release.provenance.mode === "official" ? "Official page checked" : "Offline copy checked"} {formatDay(row.release.provenance.checkedAt.slice(0, 10))} IST</p>
                <code style={{ overflowWrap: "anywhere" }}>SHA-256 {row.release.provenance.documentSha256}</code>
              </details>
            </dd>}
            <RevisionNote current={row} earlier={vintages.findLast(r => r.series === row.series)} />
          </div>)}
        </dl>
        {latest && <LaterEditions key={asOf + activePeriod} selected={selected} latest={latest} />}
        <p>{SERIES[activeIds[0]].note}</p>
        <details className="econ-vintages">
          <summary>Release history for this period</summary>
          <ul>{vintages.map(row => <li key={row.series + row.release.id}>
            <a href={row.release.url}>{formatDay(row.release.publishedOn)}</a> · {SERIES[row.series].label}: <b>{formatValue(row.series, row.value)}</b> ({STATUS[row.status].toLowerCase()})
          </li>)}</ul>
        </details>
      </aside>
    </div>
    <details className="econ-data">
      <summary>Show data and sources</summary>
      <DataTable rows={rows} />
    </details>
  </>;
}

export default function EconomyExplorer() {
  const { data, status, retry } = useSavedDataset(ECONOMY_PATH, readEconomyReleases);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const today = todayInIndia();
  const choice = params.get("view");
  const panel = Object.hasOwn(PANELS, choice) ? choice : "prices";
  const requestedDate = params.get("asof");
  const asOf = isDay(requestedDate) && requestedDate <= today ? requestedDate : today;
  const history = data ? releaseHistory(data, asOf) : [];
  function update(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    // Keep in-page navigation intact: useSearchParams otherwise drops the hash.
    navigate({ pathname: location.pathname, search: next.toString(), hash: location.hash }, { replace: true, preventScrollReset: true });
  }
  return (
    <section className="research-section econ-explorer" id="economy-data" aria-labelledby="econ-lab-title">
      <header className="research-section-heading">
        <h2 id="econ-lab-title">Macro Lab</h2>
        <span>Limited release history</span>
      </header>
      <div className="econ-explorer-top">
        <div className="econ-tabs" role="group" aria-label="Indicator category">
          {Object.entries(PANELS).map(([id, { label }]) => <button key={id} type="button" aria-pressed={panel === id} onClick={() => update("view", id)}>{label}</button>)}
        </div>
        <div className="econ-time">
          <label>Time Machine <input aria-label="As known on (IST date)" type="date" value={requestedDate && asOf !== today ? asOf : ""} max={today}
            onChange={e => { const v = e.target.value; if (!v || (isDay(v) && v <= today)) update("asof", v === today ? "" : v); }} /></label>
          {requestedDate && asOf !== today && <button type="button" onClick={() => update("asof", "")}>Latest releases</button>}
        </div>
      </div>
      <p className="econ-cutoff">{asOf === today ? "Latest verified releases in this archive." : <>As known by the end of <time dateTime={asOf}>{formatDay(asOf)}</time> IST. Chart and exports exclude later releases.</>}
        {data && <> Archive checked <time dateTime={data.checkedOn}>{formatDay(data.checkedOn)}</time>.</>}
      </p>
      {data ? <Comparison key={panel} history={history} panel={panel} asOf={asOf}
        initialPeriod={params.get("period") || ""} latest={asOf < today ? releaseHistory(data, today) : null} /> :
        <ResearchState status={status} dataset="official economic releases" emptyMessage="No verified releases are saved yet." onRetry={retry} />}
    </section>
  );
}
