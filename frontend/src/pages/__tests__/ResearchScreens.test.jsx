import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Macro from "../Macro";
import Markets from "../Markets";
import { latestSectorSession, readSectorRows, sectorIsStale } from "../../research/savedMarket.mjs";

vi.mock("../../components/layout/Layout", () => ({
  default: ({ children }) => <main>{children}</main>,
}));

const ledger = {
  version: 1,
  observations: [
    { session: "2026-12-10", name: "IT", symbol: "^CNXIT", observed: -1.85, close: 34495.1, recorded_at: "2026-12-11T07:18:00Z" },
    { session: "2026-12-10", name: "Auto", symbol: "^CNXAUTO", observed: -0.08, close: 24168.35, recorded_at: "2026-12-11T07:18:00Z" },
    { session: "2026-12-09", name: "IT", symbol: "^CNXIT", observed: 5 },
    { session: "2026-12-10", name: "IT", symbol: "^CNXIT", observed: 2, recorded_at: "2026-12-11T06:18:00Z" },
    { session: "2026-02-31", name: "Bad date", symbol: "BAD", observed: 9 },
  ],
};
const view = component => render(<MemoryRouter>{component}</MemoryRouter>);

describe("Research screens", () => {
  it("shows both historical return periods, values and expandable original sources on Macro", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ schemaVersion: 1, checkedOn: "2026-12-13", releases: [] }) })));
    view(<Macro />);
    const chart = within(screen.getByRole("figure", { name: "Change between closing prices" }));
    for (const label of ["Decision day", "Next five trading days"]) expect(chart.getByRole("heading", { name: label })).toBeInTheDocument();
    for (const value of ["−0.44%", "−0.18%", "−2.11%", "−2.68%"]) expect(chart.getByText(value)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See the market reaction" })).toHaveAttribute("href", "/macro#policy-replay");
    fireEvent.click(screen.getByText("Sources & calculation"));
    expect(screen.getAllByRole("link", { name: /NSE closing file/ })).toHaveLength(3);
    expect(screen.getByRole("link", { name: "RBI policy statement" })).toHaveAttribute("href", expect.stringContaining("59694"));
    await screen.findByText(/No verified prices releases/);
  });

  it("uses the latest observed session and ignores invalid dates or earlier duplicates", () => {
    const session = latestSectorSession(readSectorRows(ledger));
    expect(session.session).toBe("2026-12-10");
    expect(session.rows.map(row => [row.name, row.observed])).toEqual([["Auto", -0.08], ["IT", -1.85]]);
  });

  it("shows a loading state and updates the selected sector inspector without mixing sessions", async () => {
    vi.stubGlobal("fetch", vi.fn(async path => ({
      ok: true, json: async () => path.includes("indices") ? { data: [] } : ledger,
    })));
    view(<Markets />);
    expect(screen.getByText("Loading sector closes…")).toBeInTheDocument();
    const auto = await screen.findByRole("button", { name: /Auto/ });
    expect(screen.getByRole("button", { name: /IT/ })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(auto);
    expect(auto).toHaveAttribute("aria-pressed", "true");
    expect(within(screen.getByRole("complementary", { name: "Auto" })).getByText("24,168.35")).toBeInTheDocument();
    expect(screen.queryByText("Bad date")).not.toBeInTheDocument();
  });

  it("shows breadth and compares only against one official Nifty close from the sector session", async () => {
    const official = {
      verification: "official_close",
      source: "https://www.niftyindices.com/Daily_Snapshot/ind_close_all_10122026.csv",
      data: [{ symbol: "^NSEI", session: "2026-12-10", value: 25000, pChange: -0.5 }],
    };
    vi.stubGlobal("fetch", vi.fn(async path => ({
      ok: true, json: async () => path.includes("indices") ? official : ledger,
    })));
    view(<Markets />);
    expect(await screen.findByText("2 of 7 tracked sectors reported.")).toBeInTheDocument();
    expect(screen.getByText(/Missing: FMCG, Metal, Pharma, Realty, Energy/)).toBeInTheDocument();
    expect(within(screen.getByRole("button", { name: /Auto/ })).getByText("+0.42 pp")).toBeInTheDocument();
    expect(within(screen.getByRole("button", { name: /IT/ })).getByText("−1.35 pp")).toBeInTheDocument();
  });

  it.each(["wrong file date", "different session", "duplicate Nifty", "missing return"])(
    "does not substitute a benchmark when the saved close has %s", async (reason) => {
      const row = { symbol: "^NSEI", session: reason === "different session" ? "2026-12-09" : "2026-12-10",
        value: 25000, pChange: reason === "missing return" ? null : -0.5 };
      const snapshot = {
        verification: "official_close",
        source: `https://www.niftyindices.com/Daily_Snapshot/ind_close_all_${reason === "wrong file date" ? "09122026" : "10122026"}.csv`,
        data: reason === "duplicate Nifty" ? [row, { ...row }] : [row],
      };
      vi.stubGlobal("fetch", vi.fn(async path => ({
        ok: true, json: async () => path.includes("indices") ? snapshot : ledger,
      })));
      view(<Markets />);
      expect(await screen.findByText(/Nifty 50 comparison unavailable for this session/)).toBeInTheDocument();
      expect(screen.queryByText("+0.42 pp")).not.toBeInTheDocument();
    },
  );

  it("replaces the Markets benchmark strip with leadership for saved sessions only", async () => {
    vi.stubGlobal("fetch", vi.fn(async path => ({
      ok: true, json: async () => path.includes("indices") ? { data: [] } : ledger,
    })));
    view(<Markets />);
    const history = within(await screen.findByRole("table", { name: "Sector leadership" }));
    const sessions = history.getAllByRole("row").slice(1);
    expect(sessions).toHaveLength(2);
    expect(sessions[0]).toHaveTextContent(/10 Dec 2026.*Auto.*IT.*0 of 2 reported/);
    expect(sessions[1]).toHaveTextContent(/9 Dec 2026.*IT.*Only one sector reported.*1 of 1 reported/);
    expect(screen.queryByRole("heading", { name: "Benchmark closes" })).not.toBeInTheDocument();
  });

  it("warns when the latest sector file fails its completeness check", async () => {
    const sectors = { status: "incomplete", observed_on: "2026-12-10", expected_on: "2026-12-10" };
    vi.stubGlobal("fetch", vi.fn(async path => ({
      ok: true, json: async () => path.includes("health") ? {pages: {markets: {sectors}}} :
        path.includes("indices") ? {data: []} : ledger,
    })));
    view(<Markets />);
    expect(await screen.findByText(/Incomplete sector data for 10 Dec 2026/)).toBeInTheDocument();
  });

  it("explains when the sector ledger exists but has no observations", async () => {
    vi.stubGlobal("fetch", vi.fn(async path => ({
      ok: true, json: async () => path.includes("indices") ? { data: [] } : { version: 1, observations: [] },
    })));
    view(<Markets />);
    expect(await screen.findByText("No daily sector closes are saved yet.")).toBeInTheDocument();
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });

  it("switches the historical Macro chart and its source together", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ schemaVersion: 1, checkedOn: "2026-12-13", releases: [] }) })));
    view(<Macro />);
    await screen.findByText(/No verified prices releases/);
    expect(screen.getByText(/Historical snapshot/)).toBeInTheDocument();
    expect(screen.getByText("6.50%")).toBeInTheDocument();
    const cpi = screen.getByRole("button", { name: /CPI inflation/ });
    fireEvent.click(cpi);
    expect(cpi).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("6.21%")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "MoSPI consumer price release" })).toHaveAttribute("href", expect.stringContaining("mospi.gov.in"));
    fireEvent.click(screen.getByRole("button", { name: /Real GDP growth/ }));
    expect(screen.getByText("8.2%")).toBeInTheDocument();
    expect(screen.getByText(/not a final result/)).toBeInTheDocument();
  });
});

it("warns only when the stale receipt corresponds to the displayed sector date", () => {
  const receipt = { status: "stale", observed_on: "2026-12-10", expected_on: "2026-12-11" };
  expect(sectorIsStale(receipt, "2026-12-10")).toBe(true);
  expect(sectorIsStale(receipt, "2026-12-09")).toBe(false);
  expect(sectorIsStale({ ...receipt, status: "saved_research" }, "2026-12-10")).toBe(false);
});
