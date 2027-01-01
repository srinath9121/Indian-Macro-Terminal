import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import useSavedDataset from "../../hooks/useSavedDataset";
import ResearchState from "../ui/ResearchState";
import { ECONOMY_PATH, SERIES, STATUS, revisionDelta, changeText, formatDay, formatValue, movement, readEconomyReleases, releaseHistory, seriesAt, todayInIndia } from "../../research/economyReleases.mjs";
import "./economy.css";

const highlights = [["cpi", "prices"], ["gdp", "growth"], ["repo", "rates"]];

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
  const watch = highlights.flatMap(([id]) => {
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
        <dl className="econ-kpis">
          {highlights.map(([id, view]) => {
            const rows = seriesAt(history, id);
            const current = rows.at(-1);
            const change = movement(current, rows.at(-2));
            const comparison = id === "repo" ? "vs previous decision" : id === "gdp" ? "vs prior quarter’s annual rate" : "vs prior month’s annual rate";
            return <div className="econ-kpi" key={id}>
              <dt><Link to={"/macro?view=" + view + "#economy-data"}>{SERIES[id].label} <ArrowUpRight size={13} aria-hidden="true" /></Link></dt>
              <dd className="econ-kpi-value">{current ? formatValue(id, current.value) : "Not available"}
                {current && id !== "repo" && <small>year on year</small>}
              </dd>
              {current && <>
                <dd>{current.label} · {STATUS[current.status]}</dd>
                {change !== null && <dd><b>{changeText(id, change)}</b> {comparison}</dd>}
                <dd className="research-citation"><a href={current.release.url}>{current.release.publisher} · {formatDay(current.release.publishedOn)}</a></dd>
              </>}
            </div>;
          })}
        </dl>
        <div className="econ-lead" id="macro-brief">
          <article className="econ-lead-story" aria-labelledby="econ-brief-title">
            <div className="econ-kicker">Macro Brief</div>
            <h3 id="econ-brief-title">{heading(price, delta)}</h3>
            {price && <p>{price.value === 0 ? "The national consumer basket cost the same as a year earlier." : <>The national consumer basket cost {formatValue("cpi", Math.abs(price.value))} {price.value < 0 ? "less" : "more"} than a year earlier.</>}
              {prior && <> In {prior.label}, the annual rate was {formatValue("cpi", prior.value)}.</>}
              {food?.period === price.period && <> Food prices were {formatValue("food", Math.abs(food.value))} {food.value < 0 ? "lower" : "higher"} than a year earlier.</>}
            </p>}
            {revision !== null && <Link className="research-citation" to={"/macro?period=" + prior.period + "#economy-data"}>
              {prior.label} · {revision === 0 ? "Finalized without a change" : changeText("cpi", revision) + " revision"} · See both releases
            </Link>}
            <Link className="econ-cta" to="/macro#economy-data">Explore the Economy <ArrowUpRight size={15} aria-hidden="true" /></Link>
          </article>
          <aside className="econ-evidence" aria-label="Sources and next release">
            <h4>What to watch</h4>
            {watch.length ? <ul className="econ-release-calendar research-citation">
              {watch.map(item => <li key={item.id}>
                <a href={item.href}>{item.label}</a>
                <small><time dateTime={item.date}>{formatDay(item.date)}</time> · {item.publisher}
                  {today > item.date && <> · New release not yet verified</>}
                </small>
              </li>)}
            </ul> : <p>No next release is recorded.</p>}
            {price && <div className="econ-evidence-source research-citation">
              <a href={price.release.url}>{price.release.publisher} · {price.release.title}</a>
              <small>Published {formatDay(price.release.publishedOn)} · {STATUS[price.status]}</small>
            </div>}
          </aside>
        </div>
      </> : <ResearchState status={status} dataset="official economic releases" emptyMessage="No verified releases are saved yet." onRetry={retry} />}
    </section>
  );
}
