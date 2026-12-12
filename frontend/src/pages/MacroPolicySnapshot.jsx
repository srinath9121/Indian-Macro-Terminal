import { useState } from "react";
import { Link } from "react-router-dom";

const RBI = "https://rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=59694";
const CPI = "https://mospi.gov.in/uploads/documents/CPI/Press/PR%20December%202024.pdf";

const indicators = [
  {
    id: "repo", label: "RBI repo rate", value: "6.25%", period: "7 Feb 2025 · decision",
    title: "RBI lowered the policy rate", note: "The committee cut by 25 basis points and kept its stance neutral.",
    units: "Policy interest rate (%)", source: "RBI Governor’s statement", published: "7 Feb 2025", date: "2025-02-07", href: RBI,
    rows: [["Before the decision", 6.50, "6.50%"], ["After the decision", 6.25, "6.25%"]],
  },
  {
    id: "cpi", label: "CPI inflation", value: "5.22%", period: "Dec 2024 · provisional",
    title: "Inflation eased from its October peak", note: "December was preliminary when released. All three readings use the same national CPI series (2012 = 100).",
    units: "Year-over-year inflation (%)", source: "MoSPI consumer price release", published: "13 Jan 2025", date: "2025-01-13", href: CPI,
    rows: [["Oct 2024", 6.21, "6.21%"], ["Nov 2024", 5.48, "5.48%"], ["Dec 2024 · provisional", 5.22, "5.22%"]],
  },
  {
    id: "gdp", label: "Real GDP growth", value: "6.4%", period: "FY 2024–25 · first estimate",
    title: "Growth was expected to slow", note: "These are the figures cited by the RBI that day. The 2024–25 reading is a first advance estimate, not a final result.",
    units: "Annual real GDP growth (%)", source: "RBI Governor’s statement", published: "7 Feb 2025", date: "2025-02-07", href: RBI,
    rows: [["FY 2023–24 · as cited", 8.2, "8.2%"], ["FY 2024–25 · first estimate", 6.4, "6.4%"]],
  },
];

export default function MacroPolicySnapshot() {
  const [selected, setSelected] = useState(indicators[0].id);
  const indicator = indicators.find(({ id }) => id === selected);

  return (
    <section className="research-section" aria-labelledby="macro-brief-title">
      <header className="research-section-heading">
        <h2 id="macro-brief-title">What the RBI knew at the February rate cut</h2>
        <span>Historical snapshot · <time dateTime="2025-02-07">7 February 2025</time></span>
      </header>

      <div className="macro-indicators" role="group" aria-label="Choose an indicator">
        {indicators.map(({ id, label, value, period }) => (
          <button data-terminal-control="data" key={id} type="button" aria-controls="macro-reading" aria-pressed={id === selected} onClick={() => setSelected(id)}>
            <span>{label}</span>
            <strong>{value}</strong>
            <small>{period}</small>
          </button>
        ))}
      </div>

      <div className="macro-reading" id="macro-reading" aria-live="polite">
        <figure className="macro-comparison">
          <figcaption>
            <h3>{indicator.title}</h3>
            <p>{indicator.units}</p>
          </figcaption>
          <dl className="macro-bar-list">
            {indicator.rows.map(([label, value, display], position) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{display}</dd>
                <span className="macro-bar-track" aria-hidden="true">
                  <span style={{ width: `${value * 10}%` }} data-emphasis={position === indicator.rows.length - 1} />
                </span>
              </div>
            ))}
          </dl>
          <div className="macro-axis" aria-hidden="true"><span>0%</span><span>5%</span><span>10%</span></div>
        </figure>

        <aside className="macro-reading-context research-citation" aria-label="Reading notes and source">
          <h3>Context and source</h3>
          <p>{indicator.note}</p>
          <div className="macro-citation research-citation">
            <a href={indicator.href}>{indicator.source}</a>
            <time dateTime={indicator.date}>Published {indicator.published}</time>
          </div>
          <Link to="/#policy-replay">See the market reaction on Home</Link>
        </aside>
      </div>
    </section>
  );
}
