import { useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import { Link } from "react-router-dom";
import useSavedDataset from "../../hooks/useSavedDataset";
import ResearchState from "../ui/ResearchState";
import { ECONOMY_PATH, SERIES, STATUS, revisionDelta, changeText, formatDay, formatValue, movement, readEconomyReleases, releaseHistory, seriesAt, todayInIndia } from "../../research/economyReleases.mjs";
import "./economy.css";

const indicators = [
  ["cpi", "prices", "Prices"], ["food", "prices", "Prices"],
  ["gdp", "growth", "Growth"], ["repo", "rates", "Monetary policy"],
];

function Trend({ rows }) {
  const points = rows.slice(-12);
  const id = points[0].series;
  const start = Date.parse(points[0].period);
  const duration = Date.parse(points.at(-1).period) - start;
  const values = points.map(row => row.value);
  const low = Math.min(...values), spread = Math.max(...values) - low;
  const coords = points.map(row => ({
    x: duration ? 3 + 102 * (Date.parse(row.period) - start) / duration : 54,
    y: spread ? 31 - 26 * (row.value - low) / spread : 18,
  }));
  const label = SERIES[id].label + " · " + points.map(r => r.label + " " + formatValue(id, r.value)).join(", ");
  const month = day => new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(day));
  const first = points[0].period, last = points.at(-1).period;
  const shortPeriod = day => month(day) + " ’" + day.slice(2, 4);
  const dates = points.length === 1 ? shortPeriod(first)
    : first.slice(0, 4) === last.slice(0, 4)
      ? month(first) + "–" + shortPeriod(last)
      : shortPeriod(first) + "–" + shortPeriod(last);
  const range = points.length === 1 ? "1 recorded reading"
    : "Range " + formatValue(id, low).replace(/%$/, "") + "–" + formatValue(id, low + spread);
  return <span className="econ-trend-wrap">
    <svg className="econ-trend" role="img" aria-label={label + " · independent vertical scale"} viewBox="0 0 108 36">
      <title>{label} · independent vertical scale</title>
      {points.length > 1 && <path d={coords.map(({ x, y }, i) => i && id === "repo" ? "H" + x + "V" + y : (i ? "L" : "M") + x + " " + y).join(" ")}
        fill="none" stroke="currentColor" strokeWidth="1.8" />}
      {coords.map(({ x, y }, i) => <circle key={points[i].period} cx={x} cy={y} r={i === points.length - 1 ? 2.7 : 2} fill="currentColor" />)}
    </svg>
    <small className="econ-trend-range">{dates}</small>
    <small className="econ-trend-range" title="Each series uses its own vertical scale">{range}</small>
  </span>;
}

function IndicatorList({ history, today }) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const markets = term && "markets benchmark closes nifty bank nifty india vix".includes(term);
  const commodities = term && "commodities commodity oil brent gold".includes(term);
  const visible = indicators.filter(([id, , group]) => {
    const { label, publisher, basis } = SERIES[id];
    return [id, label, group, publisher, basis].join(" ").toLowerCase().includes(term);
  });
  return <>
    <div className="econ-filter">
      <h3>Economic indicators</h3>
      <label><Search size={16} aria-hidden="true" />
        <input type="search" aria-label="Search indicators" placeholder="Search indicators, e.g. CPI or GDP"
          value={query} onChange={e => setQuery(e.target.value)} />
      </label>
    </div>
    {markets && <p><a href="#market-context">View saved benchmark closes</a></p>}
    {commodities && <p><Link to="/commodities">Open commodity benchmarks and sources</Link></p>}
    {!visible.length && !markets && !commodities && <p role="status">No matching indicators.</p>}
    {visible.length > 0 && <dl className="econ-kpis">
      {visible.map(([id, view, group]) => {
        const rows = seriesAt(history, id);
        const current = rows.at(-1);
        const next = current?.release.next?.date;
        const change = movement(current, rows.at(-2));
        const comparison = id === "repo" ? "vs previous decision" : id === "gdp" ? "vs prior quarter’s annual rate" : "vs prior month’s annual rate";
        return <div className="econ-kpi" key={id}>
          <dt><small>{group} · {SERIES[id].frequency}</small>
            <Link to={"/macro?view=" + view + "#economy-data"}>{SERIES[id].label} <ArrowUpRight size={14} aria-hidden="true" /></Link>
          </dt>
          {current ? <>
            <dd className="econ-kpi-value"><span>{formatValue(id, current.value)}</span>
              <Trend rows={rows} />
            </dd>
            <dd>{current.label} · {STATUS[current.status]}{id !== "repo" && " · YoY"}</dd>
            {change !== null && <dd><b>{changeText(id, change)}</b> {comparison}</dd>}
            {!next && <dd>Next release date unavailable</dd>}
            {next && today > next && <dd>{id === "repo" ? "Meeting date passed · check for a decision" : "Update unverified · last saved value"}</dd>}
            <dd className="econ-issued"><a href={current.release.url}>{current.release.publisher} · Published {formatDay(current.release.publishedOn)}</a></dd>
          </> : <dd>Not available</dd>}
        </div>;
      })}
    </dl>}
  </>;
}

function heading(current, delta) {
  if (!current) return "India’s latest economic releases";
  const value = formatValue(current.series, current.value);
  const verb = delta === null ? "was" : delta > 0 ? "rose to" : delta < 0 ? "eased to" : "held at";
  return "Retail inflation " + verb + " " + value + " in " + current.label;
}

export default function IndiaPulse() {
  const { data, status, retry } = useSavedDataset(ECONOMY_PATH, readEconomyReleases);
  const today = todayInIndia();
  const history = data ? releaseHistory(data, today) : [];
  const prices = seriesAt(history, "cpi");
  const price = prices.at(-1);
  const prior = prices.at(-2);
  const delta = movement(price, prior);
  const firstPrior = history.find(r => r.series === "cpi" && r.period === prior?.period);
  const revision = prior?.release.id === price?.release.id ? revisionDelta(prior, firstPrior) : null;
  const food = seriesAt(history, "food").at(-1);
  const recent = [...new Map(history.map(row => [row.release.id, row.release])).values()]
    .sort((a, b) => b.publishedOn.localeCompare(a.publishedOn)).slice(0, 3);
  const watch = ["cpi", "gdp", "repo"].flatMap(id => {
    const release = seriesAt(history, id).at(-1)?.release;
    return release?.next ? [{ id, ...release.next, href: release.url, publisher: release.publisher }] : [];
  }).sort((a, b) => a.date.localeCompare(b.date));
  return (
    <section id="india-pulse" className="research-section econ-pulse" aria-labelledby="india-pulse-title">
      <header className="research-section-heading">
        <h2 id="india-pulse-title">India Pulse</h2>
        {data && <span>Official releases checked <time dateTime={data.checkedOn}>{formatDay(data.checkedOn)}</time></span>}
      </header>
      {history.length ? <>
        <div className="econ-lead" id="macro-brief">
          <article className="econ-lead-story" aria-labelledby="econ-brief-title">
            <h3 id="econ-brief-title">{heading(price, delta)}</h3>
            {price && <div className="econ-change-group" role="group" aria-label="Latest change and evidence">
              {prior && delta !== null ? <div className="econ-change-row">
                <div><small>{prior.label}</small><strong>{formatValue("cpi", prior.value)}</strong></div>
                <span className="econ-change-arrow" aria-hidden="true">→</span>
                <div><small>{price.label}</small><strong>{formatValue("cpi", price.value)}</strong></div>
                <div className="econ-change-delta"><small>Change</small><strong>{changeText("cpi", delta)}</strong></div>
              </div> : <p className="econ-change-unavailable">No earlier comparable reading in this archive.</p>}
              <p className="econ-brief-note">Year-on-year inflation{food?.period === price.period && <> · Food inflation: <b>{formatValue("food", food.value)}</b></>}.</p>
              <p className="econ-byline"><a href={price.release.url}>{price.release.publisher} · {price.release.title}</a>
                {" · "}<time dateTime={price.release.publishedOn}>{formatDay(price.release.publishedOn)}</time> · {STATUS[price.status]}</p>
            </div>}
            {revision !== null && <Link to={"/macro?period=" + prior.period + "#economy-data"}>
              {prior.label} · {revision === 0 ? "Finalized without a change" : changeText("cpi", revision) + " revision"} · See both releases
            </Link>}
          </article>
          <section className="econ-recent" aria-label="Recent releases">
            <h3>Recent releases</h3>
            {recent.map(r => <a key={r.id} href={r.url}>
              <time dateTime={r.publishedOn}>{formatDay(r.publishedOn)}</time>
              <span>{r.title}</span><small>{r.publisher}</small>
            </a>)}
          </section>
        </div>
        <IndicatorList history={history} today={today} />
        <aside className="econ-upcoming" aria-label="Sources and next release">
          <h3>What to watch</h3>
          {watch.length ? <ul className="econ-release-calendar">
            {watch.map(item => <li key={item.id}>
              <a href={item.href}>{item.label}</a>
              <small><time dateTime={item.date}>{formatDay(item.date)}</time> · {item.publisher}
                {today > item.date && " · Verification pending"}
              </small>
            </li>)}
          </ul> : <p>No next release is recorded.</p>}
        </aside>
      </> : <ResearchState status={status} dataset="official economic releases" emptyMessage="No verified releases are saved yet." onRetry={retry} />}
    </section>
  );
}
