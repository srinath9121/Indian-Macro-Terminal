import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import ResearchPage from "../components/layout/ResearchPage";
import EconomyExplorer from "../components/economy/EconomyExplorer";
import MacroPolicySnapshot from "./MacroPolicySnapshot";
import RbiDayBrief from "../components/RbiDayBrief";
import "./macro-desk.css";

const shortcuts = [["economy-data", "Macro Lab"], ["macro-brief-title", "February 2025 policy context"], ["policy-replay", "Market reaction"]];

export default function Macro() {
  const { hash } = useLocation();
  useEffect(() => {
    document.getElementById(hash.slice(1))?.scrollIntoView?.();
  }, [hash]);

  return (
    <ResearchPage title="Economy" description="Follow prices, economic growth and RBI rates using dated official releases." shortcuts={shortcuts}>
      <EconomyExplorer />
      <MacroPolicySnapshot />
      <RbiDayBrief />
    </ResearchPage>
  );
}
