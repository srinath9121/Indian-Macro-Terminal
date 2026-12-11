import ResearchPage from "../components/layout/ResearchPage";
import MacroPolicySnapshot from "./MacroPolicySnapshot";
import "./macro-desk.css";

export default function Macro() {
  return (
    <ResearchPage title="Macro & RBI" description="Compare rates, inflation and growth as they were reported at a policy decision.">
      <MacroPolicySnapshot />
    </ResearchPage>
  );
}
