import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Macro from "../Macro";
import Markets from "../Markets";
import { latestSectorSession, readSectorRows } from "../../research/savedMarket.mjs";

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
