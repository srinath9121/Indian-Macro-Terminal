import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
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

  it("filters the national indicators without duplicating revised periods in charts", async () => {
    renderHome();
    const search = await screen.findByRole("searchbox", { name: "Search indicators" });
    const trend = await screen.findByRole("img", { name: /Retail inflation.*Jul 2026.*4.45%/ });
    expect(trend).toHaveAccessibleName(/Aug 2026.*4.83%/);
    expect(trend).not.toHaveAccessibleName(/4.82%/);
    expect(screen.getByRole("link", { name: "Food inflation" })).toHaveAttribute("href", "/macro?view=prices#economy-data");
    fireEvent.change(search, { target: { value: "gDp" } });
    expect(screen.getByRole("link", { name: "Real GDP growth" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Retail inflation" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Recent releases" })).toBeInTheDocument();
    fireEvent.change(search, { target: { value: "nifty" } });
    expect(screen.getByRole("link", { name: "View saved benchmark closes" })).toHaveAttribute("href", "#market-context");
    fireEvent.change(search, { target: { value: "commodities" } });
    expect(screen.getByRole("link", { name: "Open commodity benchmarks and sources" })).toHaveAttribute("href", "/commodities");
    fireEvent.change(search, { target: { value: "unlisted" } });
    expect(screen.getByText("No matching indicators.")).toBeInTheDocument();
  });

  it("presents the latest movement with its dated evidence and visible trend range", async () => {
    renderHome();
    const change = await screen.findByRole("group", { name: "Latest change and evidence" });
    expect(change).toHaveTextContent(/Oct 2026.*6.09%/);
    expect(change).toHaveTextContent(/Nov 2026.*6.17%/);
    expect(change).toHaveTextContent("+0.08 pp");
    expect(within(change).getByRole("link", { name: /MoSPI · November 2026 CPI release/ }))
      .toHaveAttribute("href", expect.stringContaining("2349348"));
    const trend = await screen.findByRole("img", { name: /Retail inflation/ });
    const caption = trend.closest(".econ-trend-wrap");
    expect(caption).toHaveTextContent(/Jul.*Nov.*26/);
    expect(caption).toHaveTextContent("4.45–6.17%");
  });

  it("shows only the published records and withholds trends with a single observation", async () => {
    const archive = { ...economy, releases: [economy.releases[0]] };
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => archive })));
    renderHome();
    expect(await screen.findByText("5.25%")).toBeInTheDocument();
    const plot = screen.getByRole("img", { name: /RBI repo rate/ });
    expect(plot.querySelectorAll("circle")).toHaveLength(1);
    expect(plot.querySelector("path")).toBeNull();
    expect(screen.getByText(/Meeting date passed/)).toBeInTheDocument();
    expect(screen.getAllByText("Not available").length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText("6.17%")).not.toBeInTheDocument();
    expect(screen.queryByText(/vs previous decision/)).not.toBeInTheDocument();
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
