import { afterEach, expect, it, vi } from "vitest";
import { render, screen, act } from "@testing-library/react";
import TerminalBootScreen from "../ui/TerminalBootScreen";
import ResearchDesk from "../intel/ResearchDesk";
import { fetchApi } from "../../services/api";
vi.mock("../../services/api", () => ({ fetchApi: vi.fn() }));
afterEach(() => { vi.useRealTimers(); vi.resetAllMocks(); });

it("animates interface startup without inventing feed success", () => {
  vi.useFakeTimers();
  render(<TerminalBootScreen />);
  act(() => vi.advanceTimersByTime(10000));
  expect(screen.getByText("Interface ready")).toBeInTheDocument();
  expect(screen.queryByText(/200 OK|All subsystems nominal|feed connected|Last sync|TLS 1.3/)).not.toBeInTheDocument();
});

it("does not count an old insufficient-data record as robust", async () => {
  const record = { evaluation_id:"empty", target_name:"No samples", target_type:"ANOMALY_INTELLIGENCE",
    research_verdict:"INSUFFICIENT_DATA", evidence_state:"INSUFFICIENT_DATA", sample_size_in_sample:0,
    sample_size_out_of_sample:0, robustness_result:"ROBUST", factual_verification_status:"PARTIALLY_VERIFIED",
    effect_size:null, p_value:null, p_value_adjusted:null, in_sample_metrics:{}, out_of_sample_metrics:{},
    risk_results:{}, regime_results:{}, train_period:{}, test_period:{}, limitations:[] };
  fetchApi.mockImplementation(async path => path.endsWith("/summary") ?
    { total_evaluations:1, hypotheses_tested_count:0, robust_count:1, regime_dependent_count:0, nominally_significant_count:0, fdr_adjusted_significant_count:0, verdict_breakdown:{INSUFFICIENT_DATA:1} } :
    path.endsWith("/evaluations") ? { evaluations:[record] } : null);
  render(<ResearchDesk />);
  expect(await screen.findByText("0 robust · 1 insufficient")).toBeInTheDocument();
  expect(screen.getByText("No empirical finding measured.")).toBeInTheDocument();
  expect(screen.queryByText("PARTIALLY_VERIFIED")).not.toBeInTheDocument();
});
