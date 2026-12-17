import ResearchPage from "../components/layout/ResearchPage";
import useSavedDataset from "../hooks/useSavedDataset";
import { readBenchmarks } from "../research/savedMarket.mjs";
import SectorSessionOverview from "./SectorSessionOverview";
import LatestQuotes from "../components/LatestQuotes";

export default function Markets() {
  const benchmarkSnapshot = useSavedDataset("/data/indices.json", readBenchmarks);
  return (
    <ResearchPage title="Markets" description="Compare sectors at the close and inspect the original records.">
      <LatestQuotes benchmarks={benchmarkSnapshot.data} />
      <SectorSessionOverview benchmarks={benchmarkSnapshot.data} />
    </ResearchPage>
  );
}
