import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Home from "../Home";

vi.mock("../../components/layout/Layout", () => ({
  default: ({ children }) => <main>{children}</main>,
}));

import economy from "../../../public/data/economy-releases.json";

let indicesReplies;
const savedIndices = { verification: "official_close", source: "https://www.niftyindices.com/Daily_Snapshot/ind_close_all_10122026.csv", data: [{ symbol: "^NSEI", session: "2026-12-10", value: 25719.45, pChange: -0.94 }] };
function renderHome() { return render(<MemoryRouter><Home /></MemoryRouter>); }

describe("Dated Home research", () => {
  beforeEach(() => {
    indicesReplies = [];
    vi.stubGlobal("fetch", vi.fn(async path => {
      if (path.includes("indices") && indicesReplies[0] instanceof Error) throw indicesReplies.shift();
      return {
      ok: true, json: async () => path.includes("indices") ? (indicesReplies.shift() ?? savedIndices) : path.includes("economy-releases") ? economy : { version: 1, observations: [] },
      };
    }));
  });

  it("keeps each Home shortcut as an accessible section link", async () => {
    renderHome();
    await screen.findByText("25,719.45");
    expect(screen.getByRole("link", { name: "India Pulse", exact: true })).toHaveAttribute("href", "#india-pulse");
    expect(screen.getByRole("link", { name: "Benchmark closes", exact: true })).toHaveAttribute("href", "#market-context");
    expect(screen.getByRole("link", { name: "Sector research", exact: true })).toHaveAttribute("href", "#sector-research");
  });

  it("shows the dated live-page snapshot and links to the historical replay", async () => {
    renderHome();
    expect(screen.getByRole("link", { name: /See an RBI rate-cut example/ })).toHaveAttribute("href", "/macro#policy-replay");
    expect(screen.queryByRole("figure", { name: "Change between closing prices" })).not.toBeInTheDocument();
    expect(await screen.findByText("25,719.45")).toBeInTheDocument();
    expect(screen.getByText("10 Dec 2026")).toBeInTheDocument();
  });

  it("keeps the RBI replay link visible when saved benchmark data cannot load", async () => {
    indicesReplies.push(new Error("offline"));
    renderHome();
    expect(await screen.findByText("Could not load benchmark closes.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /See an RBI rate-cut example/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("25,719.45")).toBeInTheDocument();
  });

  it("does not turn missing closes into zero, live status or recommendations", async () => {
    indicesReplies.push({ data: savedIndices.data });
    renderHome();
    expect(await screen.findByText("Verified benchmark closes are unavailable.")).toBeInTheDocument();
    expect(screen.queryByText(/TACTICAL ACCUMULATE|NSE LIVE/)).not.toBeInTheDocument();
  });
});
