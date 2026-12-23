import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Transmission from "../Transmission";
import { fetchApi } from "../../services/api";

vi.mock("../../components/layout/Layout", () => ({
  default: ({ children }) => <main>{children}</main>,
}));
vi.mock("../../services/api", () => ({ fetchApi: vi.fn() }));

describe("Transmission data integrity", () => {
  beforeEach(() => { fetchApi.mockReset(); });

  it("does not turn unavailable measurements into scores, values or live badges", async () => {
    fetchApi.mockResolvedValue(null);
    render(<Transmission />);
    expect(await screen.findByText("ESTIMATED RISK: UNAVAILABLE")).toBeInTheDocument();
    expect(await screen.findByText("Transmission evidence unavailable.")).toBeInTheDocument();
    expect(screen.getByText("NET ANNUAL BILL: UNAVAILABLE")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /SOVEREIGN & SECTOR EXPOSURE MATRIX/ }));
    expect(screen.getByText("BETA NOT VERIFIED")).toBeInTheDocument();
    expect(screen.queryByText("$85.12/bbl")).not.toBeInTheDocument();
    expect(screen.queryByText("-0.84")).not.toBeInTheDocument();
  });

  it("labels a heuristic score partial and hides bundled node values", async () => {
    fetchApi.mockImplementation(async endpoint => endpoint === "/transmission/live"
      ? { assessment_type: "HEURISTIC", coverage: "PARTIAL", overall_transmission_risk: 70, status: "ELEVATED" }
      : endpoint === "/reactions/live" ? { reports: [{}] }
      : endpoint.startsWith("/transmission/chain/") ? {
        status: "COMPLETE", node_count: 1, edge_count: 0,
        nodes: [{ node_id: "RES_BRENT", node_type: "RESOURCE", name: "Brent", current_value: 88.42, evidence_state: "OBSERVED", source: "Named provider", timestamp: "2026-10-01" }], edges: [],
      } : null);
    render(<Transmission />);
    expect(await screen.findByText("ESTIMATED RISK: 70/100 (PARTIAL INPUTS; ELEVATED)")).toBeInTheDocument();
    expect(await screen.findByText("Declared source: Named provider · Date: 2026-10-01")).toBeInTheDocument();
    expect(screen.queryByText("88.42")).not.toBeInTheDocument();
    expect(screen.getByText("REPORTS")).toBeInTheDocument();
    expect(screen.queryByText("LIVE")).not.toBeInTheDocument();
  });

  it("does not present a missing reaction study as normal or zero confounders", async () => {
    fetchApi.mockResolvedValue(null);
    render(<Transmission />);
    fireEvent.click(screen.getByRole("button", { name: /EVENT.*MARKET REACTION DIVERGENCE/ }));
    await waitFor(() => expect(screen.getByText("Overlap has not been measured")).toBeInTheDocument());
    expect(screen.queryByText("NORMAL")).not.toBeInTheDocument();
    expect(screen.queryByText(/0 EVENTS IN/)).not.toBeInTheDocument();
  });
});
