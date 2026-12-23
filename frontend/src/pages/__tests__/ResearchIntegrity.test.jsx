import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Investigate from "../Investigate";
import Evidence from "../Evidence";
import Backtest from "../Backtest";
import { fetchApi } from "../../services/api";

vi.mock("../../components/layout/Layout", () => ({ default: ({ children }) => <main>{children}</main> }));
vi.mock("../../components/common/SakugaControls", () => ({
  SakugaInput: ({ label, value, onChange, onKeyDown }) =>
    <input aria-label={label} value={value} onChange={e => onChange(e.target.value)} onKeyDown={onKeyDown} />,
}));
vi.mock("../../services/api", () => ({ fetchApi: vi.fn() }));
vi.mock("../../components/intel/ResearchDesk", () => ({ default: () => <div>Research desk</div> }));
vi.mock("recharts", () => ({
  Area: () => null, XAxis: () => null, YAxis: () => null, Tooltip: () => null,
  ResponsiveContainer: ({ children }) => <div>{children}</div>,
  ComposedChart: ({ children }) => <svg>{children}</svg>, Line: () => null,
  CartesianGrid: () => null, ReferenceLine: () => null,
}));

const view = component => render(<MemoryRouter>{component}</MemoryRouter>);
const result = {
  citation_id: "CIT-one-01", id: "CIT-one-01",
  source: "Attributed source", source_name: "Attributed source",
  text: "Recorded excerpt alpha", excerpt: "Recorded excerpt alpha", grade: "UNVERIFIED",
  relevance: 0.4, title: "Stored document alpha", known_at: "2026-11-15",
};
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe("Research data integrity", () => {
  it("replaces the prior investigation with a fresh unanswerable result", async () => {
    fetchApi.mockResolvedValueOnce({
      status: "INSUFFICIENT_EVIDENCE", question: "first", evidence: [result],
    }).mockResolvedValueOnce({ status: "INSUFFICIENT_EVIDENCE", question: "unanswerable", evidence: [] });
    view(<Investigate />);
    expect(screen.queryByText(/8.42 Cr/)).not.toBeInTheDocument();
    const field = screen.getByRole("textbox", { name: "Investigation question" });
    fireEvent.change(field, { target: { value: "first" } });
    fireEvent.click(screen.getByRole("button", { name: "Run investigation" }));
    expect(await screen.findByText("Recorded excerpt alpha")).toBeInTheDocument();
    fireEvent.change(field, { target: { value: "unanswerable" } });
    fireEvent.click(screen.getByRole("button", { name: "Run investigation" }));
    expect(await screen.findByText("Insufficient evidence: no relevant indexed references returned.")).toBeInTheDocument();
    expect(screen.queryByText("Recorded excerpt alpha")).not.toBeInTheDocument();
  });

  it("rejects an older API's seeded assessment", async () => {
    fetchApi.mockResolvedValue({ status: "ASSESSED", question: "another", assessment: "unverified invented verdict" });
    view(<Investigate />);
    fireEvent.change(screen.getByRole("textbox", { name: "Investigation question" }), { target: { value: "another" } });
    fireEvent.click(screen.getByRole("button", { name: "Run investigation" }));
    expect(await screen.findByText("Verified investigation result unavailable.")).toBeInTheDocument();
    expect(screen.queryByText("unverified invented verdict")).not.toBeInTheDocument();
  });

  it("clears previous evidence on retrieval failure and has no verified sample fallback", async () => {
    fetchApi.mockImplementation((path) => {
      if (path === "/evidence/all") return Promise.resolve(null);
      if (path === "/evidence/diagnostics") return Promise.resolve({ evaluation_metrics: {} });
      return Promise.resolve({ results: [result] });
    });
    view(<Evidence />);
    expect(await screen.findByText("Recorded excerpt alpha")).toBeInTheDocument();
    expect(screen.queryByText("100%")).not.toBeInTheDocument();
    fetchApi.mockResolvedValue(null);
    fireEvent.change(screen.getByRole("textbox", { name: "Evidence question" }), { target: { value: "unavailable" } });
    fireEvent.click(screen.getByRole("button", { name: "Find evidence" }));
    expect(await screen.findByText(/Retrieval unavailable/)).toBeInTheDocument();
    expect(screen.queryByText("Recorded excerpt alpha")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Browse sources" }));
    expect(await screen.findByText("Source records unavailable.")).toBeInTheDocument();
    expect(screen.queryByText(/AIS Chokepoint/)).not.toBeInTheDocument();
  });

  it("labels returned bundled API records unverified even if legacy API asserts verified", async () => {
    fetchApi.mockImplementation(path => Promise.resolve(path === "/evidence/all"
      ? { evidence: [{ id: "EV-101", title: "Stored claim", source: "Provider", observation: "not checked", verified: true, admissibility: "A1" }] }
      : { results: [] }));
    view(<Evidence />);
    fireEvent.click(screen.getByRole("button", { name: "Browse sources" }));
    expect(await screen.findByText("Bundled Source Records (Unverified)")).toBeInTheDocument();
    expect(await screen.findByText("not checked")).toBeInTheDocument();
    expect(screen.queryByText("VERIFIED")).not.toBeInTheDocument();
    expect(screen.queryByText("A1")).not.toBeInTheDocument();
  });

  it("shows a dated historical scenario, not live inference", async () => {
    fetchApi.mockResolvedValue({ methodology: "fixed assumptions", as_of: "2026-12-21", source: "Yahoo Finance",
      data: [{ raw_date: "2026-12-21", date: "21 Dec 2026", price: 100, danger_score: 12, flags: [] }],
      events: [],
    });
    view(<Backtest />);
    fireEvent.click(await screen.findByRole("button", { name: /ADANI CRASH & FORENSIC REPLAY/ }));
    expect(screen.getByText("HISTORICAL SCENARIO")).toBeInTheDocument();
    expect(screen.getByText((_, element) => element?.tagName === "SPAN" && element.textContent.includes("through 2026-12-21"))).toBeInTheDocument();
    expect(screen.queryByText("LIVE INFERENCE")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "LAST OBSERVATION" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /HINDENBURG/ })).toBeDisabled();
  });
});
