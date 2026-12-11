import ResearchPage from "../components/layout/ResearchPage";
import MarketBenchmarks from "../components/MarketBenchmarks";
import SectorSessionOverview from "./SectorSessionOverview";

export default function Markets() {
  return (
    <ResearchPage title="Markets" description="Compare sectors at the close and inspect the original records.">
      <SectorSessionOverview />
      <MarketBenchmarks />
    </ResearchPage>
  );
}
