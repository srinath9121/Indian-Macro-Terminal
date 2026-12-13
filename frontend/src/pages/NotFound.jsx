import { Link, useLocation } from "react-router-dom";
import Layout from "../components/layout/Layout";

const ROUTES = [
  ["/", "Home", "See the research brief and saved market data."],
  ["/markets", "Markets", "Compare sector closes and inspect their sources."],
  ["/transmission", "Transmission", "Follow possible paths from global events into India."],
  ["/macro", "Macro & RBI", "Read dated policy, inflation and growth data."],
  ["/anomalies", "Anomalies", "Inspect unusual market moves."],
  ["/investigate", "AI Investigator", "Trace a question through evidence and calculations."],
];

export default function NotFound() {
  const { pathname } = useLocation();
  return (
    <Layout>
      <header className="terminal-page-heading">
        <h1>Page not found</h1>
        <p>There is no page at <code>{pathname}</code>. Try one of these sections.</p>
      </header>
      <ul className="terminal-recovery-list" aria-label="Suggested pages">
        {ROUTES.map(([path, title, description]) => (
          <li key={path}>
            <Link to={path}>
              <strong>{title}</strong>
              <span>{description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Layout>
  );
}
