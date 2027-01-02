import ResearchPage from "../components/layout/ResearchPage";
import useSavedDataset from "../hooks/useSavedDataset";
import { readBenchmarks } from "../research/savedMarket.mjs";
import SectorSessionOverview from "./SectorSessionOverview";
import LatestQuotes from "../components/LatestQuotes";
import { SavedMarketBenchmarks } from "../components/MarketBenchmarks";

export default function Markets() {
  const benchmarkSnapshot = useSavedDataset("/data/indices.json", readBenchmarks);
  return (
    <ResearchPage title="Markets" description="Compare sectors at the close and inspect the original records.">
      <SavedMarketBenchmarks snapshot={benchmarkSnapshot} />
      <LatestQuotes benchmarks={benchmarkSnapshot.data} benchmarkStatus={benchmarkSnapshot.status} />
      <SectorSessionOverview benchmarks={benchmarkSnapshot.data} />
    </ResearchPage>
  );
}
