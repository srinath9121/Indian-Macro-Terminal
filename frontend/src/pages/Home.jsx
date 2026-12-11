import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import ResearchPage from "../components/layout/ResearchPage";
import MarketBenchmarks from "../components/MarketBenchmarks";
import RbiDayBrief from "../components/RbiDayBrief";
import SectorReview from "../components/SectorReview";
import "./home-desk.css";

const shortcuts = [
  ["policy-replay", "RBI decision"],
  ["market-context", "Benchmark closes"],
  ["sector-research", "Sector research"],
];

export default function Home() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === "#policy-replay") document.getElementById("policy-replay")?.scrollIntoView();
  }, [hash]);

  return (
    <ResearchPage title="Indian Macro Terminal"
      description="Trace economic events into Indian markets. Check the moves against their sources."
      shortcuts={shortcuts}>
      <RbiDayBrief />
      <MarketBenchmarks />
      <SectorReview />
      <nav className="research-shortcuts research-footer-links" aria-label="Related research">
        <Link to="/markets">Compare sector closes</Link>
        <Link to="/macro">Review the RBI decision</Link>
      </nav>
    </ResearchPage>
  );
}
