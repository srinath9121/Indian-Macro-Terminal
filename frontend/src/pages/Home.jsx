import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import ResearchPage from "../components/layout/ResearchPage";
import IndiaPulse from "../components/economy/IndiaPulse";
import MarketBenchmarks from "../components/MarketBenchmarks";
import RbiDayBrief from "../components/RbiDayBrief";
import SectorReview from "../components/SectorReview";
import "./home-desk.css";

const shortcuts = [
  ["india-pulse", "India Pulse"],
  ["market-context", "Benchmark closes"],
  ["policy-replay", "RBI replay"],
  ["sector-research", "Sector research"],
];

export default function Home() {
  const { hash } = useLocation();
  useEffect(() => {
    document.getElementById(hash.slice(1))?.scrollIntoView?.();
  }, [hash]);

  return (
    <ResearchPage title="Indian Macro Terminal"
      description="Understand India. In Depth."
      shortcuts={shortcuts}>
      <IndiaPulse />
      <MarketBenchmarks />
      <RbiDayBrief />
      <SectorReview />
      <nav className="research-shortcuts research-footer-links" aria-label="Related research">
        <Link to="/macro">Explore the Economy</Link>
        <Link to="/markets">Compare sector closes</Link>
      </nav>
    </ResearchPage>
  );
}
