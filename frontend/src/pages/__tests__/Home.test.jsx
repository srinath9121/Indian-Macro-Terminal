import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Home from "../Home";

vi.mock("../../components/layout/Layout", () => ({
  default: ({ children }) => <main>{children}</main>,
}));

const savedIndices = { data: [{ symbol: "^NSEI", session: "2026-12-10", value: 25719.45, pChange: -0.94 }] };
function renderHome() { return render(<MemoryRouter><Home /></MemoryRouter>); }

describe("Dated Home research", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async path => ({
      ok: true, json: async () => path.includes("indices") ? savedIndices : { version: 1, observations: [] },
    })));
  });

  it("shows dated closing returns with links to the original releases", async () => {
    renderHome();
    expect(screen.getByRole("heading", { name: "Bank Nifty fell more on rate-cut day" })).toBeInTheDocument();
    expect(screen.getByText("-0.26 pp")).toBeInTheDocument();
    expect(screen.getByText("+0.56 pp")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /NSE closing file/ })).toHaveLength(3);
    expect(screen.getByRole("link", { name: "RBI policy statement" })).toHaveAttribute("href", expect.stringContaining("prid=59694"));
    fireEvent.click(screen.getByText("Prices and calculation"));
    expect(screen.getByText(/ending close/)).toBeVisible();
    expect(await screen.findByText("25,719.45")).toBeInTheDocument();
    expect(screen.getByText("10 Dec 2026")).toBeInTheDocument();
  });

  it("keeps the RBI replay visible when saved benchmark data cannot load", async () => {
    fetch.mockRejectedValueOnce(new Error("offline"));
    renderHome();
    expect(await screen.findByText("Could not load benchmark closes.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Bank Nifty fell more on rate-cut day" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("25,719.45")).toBeInTheDocument();
  });

  it("does not turn missing closes into zero, live status or recommendations", async () => {
    fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ data: [] }) });
    renderHome();
    expect(await screen.findByText("No dated benchmark closes are saved yet.")).toBeInTheDocument();
    expect(screen.queryByText(/TACTICAL ACCUMULATE|NSE LIVE/)).not.toBeInTheDocument();
  });
});
