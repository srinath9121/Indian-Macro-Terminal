import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import ResearchPage from "../components/layout/ResearchPage";
import IndiaPulse from "../components/economy/IndiaPulse";
import MarketBenchmarks from "../components/MarketBenchmarks";
import SectorReview from "../components/SectorReview";
import "./home-desk.css";

const shortcuts = [
  ["india-pulse", "India Pulse"],
  ["market-context", "Benchmark closes"],
  ["sector-research", "Sector research"],
];

export default function Home() {
  const { hash } = useLocation();
  useEffect(() => {
    document.getElementById(hash.slice(1))?.scrollIntoView?.();
  }, [hash]);

  return (
    <ResearchPage title="Indian Macro Terminal"
      description="Official releases, policy decisions and market closes"
      shortcuts={shortcuts} className="home-page">
      <IndiaPulse />
      <MarketBenchmarks />
      <SectorReview />
      <section id="policy-replay" className="research-section home-replay-link" aria-label="Historical RBI example">
        <span>From the archive · <time dateTime="2025-02-07">7 February 2025</time></span>
        <Link to="/macro#policy-replay">See an RBI rate-cut example <span aria-hidden="true">→</span></Link>
      </section>
      <nav className="research-shortcuts research-footer-links" aria-label="Related research">
        <Link to="/macro">Explore the Economy</Link>
        <Link to="/markets">Compare sector closes</Link>
      </nav>
    </ResearchPage>
  );
}
