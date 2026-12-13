import { useState } from "react";
import { oilShock, describeOilObservation, oilChangeFromBaseline } from "../research/oilShock.mjs";

export default function OilShockReplay() {
  const [selectedIndex, setSelectedIndex] = useState(1);
  const baseline = oilShock.observations[0];
  const observation = oilShock.observations[selectedIndex];

  return (
    <article className="risk-replay" aria-labelledby="oil-replay-title">
      <div className="risk-replay-header">
        <h3 id="oil-replay-title">February 2022 oil shock</h3>
        <p>Brent and the rupee during the Russia–Ukraine war</p>
      </div>
      <div className="risk-replay-dates" role="group" aria-label="Choose an observation date">
        {oilShock.observations.map((day, index) => (
          <button type="button" key={day.date} aria-pressed={index === selectedIndex}
            aria-controls="oil-replay-reading" onClick={() => setSelectedIndex(index)}>
            <time dateTime={day.date}>{day.label}</time>
            <span>{day.stage}</span>
          </button>
        ))}
      </div>
      <div id="oil-replay-reading" className="risk-replay-reading" aria-live="polite">
        <p className="risk-replay-change-label">{selectedIndex === 0
          ? "Baseline for both comparisons" : "Change from 23 Feb baseline"}</p>
        <dl className="risk-replay-metrics">
          {oilShock.series.map(series => {
            const change = oilChangeFromBaseline(observation[series.key], baseline[series.key]);
            return (
              <div key={series.key}>
                <dt>{series.label}</dt>
                <dd className="risk-replay-value">
                  {series.prefix}{observation[series.key].toFixed(2)}
                  <small>{series.unit}</small>
                </dd>
                <dd className="risk-replay-delta">
                  {selectedIndex === 0 ? "Baseline" : change}
                </dd>
              </div>
            );
          })}
        </dl>
        <p>{describeOilObservation(observation, baseline)}</p>
      </div>
      <div className="risk-replay-context">
        <h4>Why it mattered for India</h4>
        <p>Costlier oil and a weaker rupee can both raise what India pays for oil imports.</p>
      </div>
      <details className="risk-replay-sources">
        <summary>Sources &amp; limits</summary>
        <p>Brent is a global spot benchmark, not India’s crude basket. The rupee reading is the New York noon rate, not the Indian market close. The quotes are not synchronized.</p>
        <p>Changes are calculated from 23 Feb: (selected price ÷ baseline − 1) × 100. This comparison does not measure India’s import bill or prove what caused either move.</p>
        <ul>
          {oilShock.sources.map(source => (
            <li key={source.href}><a href={source.href} target="_blank" rel="noopener noreferrer">{source.label}</a></li>
          ))}
        </ul>
      </details>
    </article>
  );
}
