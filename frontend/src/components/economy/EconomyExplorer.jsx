import { useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Download } from "lucide-react";
import useSavedDataset from "../../hooks/useSavedDataset";
import ResearchState from "../ui/ResearchState";
import { ECONOMY_PATH, PANELS, SERIES, STATUS, formatDay, formatValue, isDay, readEconomyReleases, releaseHistory, seriesAt, toCsv, todayInIndia } from "../../research/economyReleases.mjs";
import "./economy.css";

const COLOURS = ["#225d50", "#775382"];
const DAY = 86400000;
const maxPoints = 12;

function save(content, mime, filename) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Geometry({ sets, activePeriod, unit, chartRef }) {
  const series = sets.map(group => ({ ...group, rows: group.rows.slice(-maxPoints) })).filter(group => group.rows.length);
  const rows = series.flatMap(group => group.rows);
  if (!rows.length) return null;

  const values = rows.map(r => r.value);
  const step = Math.max(1, Math.ceil((Math.max(0, ...values) - Math.min(0, ...values)) / 5));
  const high = Math.max(step, Math.ceil(Math.max(...values) / step) * step);
  const low = Math.min(0, Math.floor(Math.min(...values) / step) * step);
  const periods = [...new Map(rows.map(row => [row.period, row.label])).entries()].sort(([a], [b]) => a.localeCompare(b));
  const dates = periods.map(([date]) => Date.parse(date) / DAY);
  const start = dates[0];
  const end = dates.at(-1);
  const x = date => start === end ? 300 : 54 + (Date.parse(date) / DAY - start) * 501 / (end - start);
  const y = value => 175 - 133 * (value - low) / (high - low);
  const ticks = Array.from({ length: (high - low) / step + 1 }, (_, i) => low + i * step);
  const xLabels = periods.filter((_, i) => periods.length <= 5 || i === 0 || i === periods.length - 1 || i % Math.ceil(periods.length / 4) === 0);
  return (
    <svg ref={chartRef} className="econ-plot" viewBox="0 0 600 230" role="img"
      xmlns="http://www.w3.org/2000/svg" aria-label={series.map(s => SERIES[s.id].label).join(" and ") + ", " + unit}
      fontFamily="system-ui, sans-serif">
      <title>{series.map(s => SERIES[s.id].label).join(" and ") + " — India"}</title>
      <rect className="econ-plot-bg" x="0" y="0" width="600" height="230" fill="#ffffff" />
      <text className="econ-svg-label" x="54" y="26" fill="#46514a" fontSize="13">{unit}</text>
      {ticks.map(v => <g key={v}>
        <line className="econ-gridline" x1="54" x2="555" y1={y(v)} y2={y(v)} stroke="#cfdbd4" strokeWidth={v === 0 ? 2 : 1} />
        <text className="econ-svg-label" x="45" y={y(v) + 4} fill="#46514a" fontSize="13" textAnchor="end">{v}%</text>
      </g>)}
      {activePeriod && <line className="econ-gridline" x1={x(activePeriod)} x2={x(activePeriod)} y1="38" y2="176" stroke="#cfdbd4" strokeDasharray="4 4" />}
      {xLabels.map(([date, label], i) => (
        <text className="econ-svg-label" x={x(date)} y="197" fill="#46514a" fontSize="12" key={date}
          textAnchor={xLabels.length === 1 ? "middle" : i === 0 ? "start" : i === xLabels.length - 1 ? "end" : "middle"}>{label}</text>
      ))}
      {series.map(({ id, rows: group, colour, alt }, i) => {
        const path = group.map((r, index) => {
          const point = x(r.period) + " " + y(r.value);
          return index === 0 ? "M " + point : id === "repo" ? "H " + x(r.period) + " V " + y(r.value) : "L " + point;
        }).join(" ");
        return <g key={id}>
          <path className={"econ-series " + (alt ? "econ-series-alt" : "")} d={path} fill="none" stroke={colour} strokeWidth="2.5" strokeDasharray={alt ? "6 4" : undefined} />
          {group.map(r => <circle className={"econ-series " + (alt ? "econ-series-alt" : "")} key={r.period} cx={x(r.period)} cy={y(r.value)}
            r={r.period === activePeriod ? "5" : "3"} stroke={colour} fill="#fff" strokeWidth="2">
            <title>{r.label + ": " + formatValue(id, r.value)}</title>
          </circle>)}
          <text className="econ-svg-label" x={54 + i * 165} y="220" fontSize="12" fill="#46514a">{SERIES[id].label}</text>
          <line className={"econ-series " + (alt ? "econ-series-alt" : "")} x1={34 + i * 165} x2={48 + i * 165} y1="216" y2="216" stroke={colour} strokeWidth="2.5" strokeDasharray={alt ? "4 3" : undefined} />
        </g>;
      })}
    </svg>
  );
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

function Comparison({ history, panel, asOf }) {
  const chartRef = useRef(null);
  const [showFood, setShowFood] = useState(true);
  const [chosenPeriod, setChosenPeriod] = useState("");
  const activeIds = PANELS[panel].series.filter(id => id !== "food" || showFood);
  const sets = activeIds.map((id, i) => ({ id, rows: seriesAt(history, id), colour: COLOURS[i], alt: i > 0 }));
  const plotted = sets.flatMap(group => group.rows.slice(-maxPoints));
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
    copy.setAttribute("width", "1200");
    copy.setAttribute("height", "460");
    const title = copy.querySelector("title");
    title.textContent += " | Indian Macro | As known on " + asOf + " (IST)";
    const metadata = document.createElementNS("http://www.w3.org/2000/svg", "desc");
    metadata.textContent = "Sources: " + [...new Set(plotted.map(row => row.release.url))].join(" | ");
    copy.insertBefore(metadata, title.nextSibling);
    const credit = document.createElementNS("http://www.w3.org/2000/svg", "text");
    credit.setAttribute("x", "555");
    credit.setAttribute("y", "220");
    credit.setAttribute("font-size", "10");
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
        <Geometry sets={sets} activePeriod={activePeriod} unit={SERIES[activeIds[0]].unit} chartRef={chartRef} />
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
          </div>)}
        </dl>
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
        <span>Official national releases · limited archive</span>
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
      <p className="econ-cutoff">{asOf === today ? "Latest verified releases in this archive." : <>As known by the end of <time dateTime={asOf}>{formatDay(asOf)}</time> IST. Later releases and revisions are hidden.</>}
        {data && <> Source check: <time dateTime={data.checkedOn}>{formatDay(data.checkedOn)}</time>.</>}
      </p>
      {data ? <Comparison key={panel} history={history} panel={panel} asOf={asOf} /> :
        <ResearchState status={status} dataset="official economic releases" emptyMessage="No verified releases are saved yet." onRetry={retry} />}
    </section>
  );
}
