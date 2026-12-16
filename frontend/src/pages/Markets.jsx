import ResearchPage from "../components/layout/ResearchPage";
import useSavedDataset from "../hooks/useSavedDataset";
import { readBenchmarks } from "../research/savedMarket.mjs";
import SectorSessionOverview from "./SectorSessionOverview";

export default function Markets() {
  const benchmarkSnapshot = useSavedDataset("/data/indices.json", readBenchmarks);
  return (
    <ResearchPage title="Markets" description="Compare sectors at the close and inspect the original records.">
      <SectorSessionOverview benchmarks={benchmarkSnapshot.data} />
    </ResearchPage>
  );
}
