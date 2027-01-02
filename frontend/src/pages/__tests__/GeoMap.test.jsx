import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import GeoMap from "../GeoMap";

vi.mock("../../components/layout/Layout", () => ({
  default: ({ children }) => <main>{children}</main>,
}));

vi.mock("../../components/MainGlobe", () => ({
  default: ({ connections, selectedId, rotationPaused, onSelect }) => (
    <>
    <span data-testid="map-canvas">{connections.length} connections; {selectedId} {rotationPaused ? "(paused)" : ""}</span>
    <button type="button" onClick={() => onSelect("energy-trade")}>
      Select energy arc ({connections.length} routes)
    </button>
    </>
  ),
}));

const item = {
  title: "Oil supply example", url: "https://www.eia.gov/todayinenergy/detail.php?id=111",
  published_on: "2026-12-30", topic: "Energy", source_id: "eia", source: "US Energy Information Administration",
  india_note: "Energy prices → import costs", evidence: { status: "awaiting", series: "DCOILBRENTEU", latest_on: "2026-12-29" },
};
const today = { window: "today", start_on: "2027-01-02", end_on: "2027-01-02", status: "ready", items: [], sources: [] };
const week = { window: "week", start_on: "2026-12-26", end_on: "2027-01-01", status: "ready", items: [item], sources: [] };

function openRisk(wide = false, dailyPayload = today, weekPayload = week) {
  vi.stubGlobal("fetch", vi.fn(async url => ({ ok: true, json: async () => url.endsWith("/today") ? dailyPayload : weekPayload })));
  vi.stubGlobal("matchMedia", vi.fn(query => ({ matches: query.includes("min-width") && wide })));
  return render(<MemoryRouter><GeoMap /></MemoryRouter>);
}

afterEach(() => vi.unstubAllGlobals());

describe("Global Risk historical replay", () => {
  it("starts with verified shock-day readings and recalculates against the same baseline", () => {
    openRisk();
    fireEvent.click(screen.getByRole("button", { name: "Historical replay" }));
    const replay = screen.getByRole("article", { name: "February 2022 oil shock" });
    expect(within(replay).getByText(/101\.29/)).toBeInTheDocument();
    expect(within(replay).getByText(/75\.61/)).toBeInTheDocument();
    expect(within(replay).getByText("+2.01%")).toBeInTheDocument();
    expect(within(replay).getByText("+1.35%")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /25 Feb/ }));
    expect(screen.getByRole("button", { name: /25 Feb/ })).toHaveAttribute("aria-pressed", "true");
    expect(within(replay).getByText(/98\.56/)).toBeInTheDocument();
    expect(within(replay).getByText("-0.74%")).toBeInTheDocument();
    expect(within(replay).getByText("+0.66%")).toBeInTheDocument();
    expect(within(replay).getByText(/rupee was still weaker/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show globe" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /23 Feb/ }));
    expect(within(replay).getByText(/99\.29/)).toBeInTheDocument();
    expect(within(replay).queryByText("+0.00%")).not.toBeInTheDocument();
  });

  it("shows publisher links and explains why the two readings are not synchronized", () => {
    openRisk();
    fireEvent.click(screen.getByRole("button", { name: "Historical replay" }));
    fireEvent.click(screen.getByText("Sources & limits"));
    expect(screen.getByRole("link", { name: /daily Brent spot/ })).toHaveAttribute("href", "https://www.eia.gov/dnav/pet/hist/rbrted.htm");
    expect(screen.getByRole("link", { name: /Federal Reserve/ })).toHaveAttribute("href", "https://www.federalreserve.gov/releases/h10/20220228/");
    expect(screen.getByRole("link", { name: /Monetary Policy Report/ })).toHaveAttribute("href", expect.stringContaining("rbi.org.in"));
    expect(screen.getByText(/quotes are not synchronized/)).toBeVisible();
  });

  it("keeps the globe controls and opens the selected scenario when an arc is clicked", async () => {
    openRisk(true);
    expect(screen.getByRole("button", { name: "Pause rotation" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pause rotation" }));
    expect(await screen.findByTestId("map-canvas")).toHaveTextContent("(paused)");
    fireEvent.click(screen.getByRole("button", { name: "Resume rotation" }));
    expect(screen.getByTestId("map-canvas")).not.toHaveTextContent("(paused)");
    expect(screen.getByTestId("map-canvas")).toHaveTextContent("0 connections");
    fireEvent.click(screen.getByRole("button", { name: "Map scenarios" }));
    fireEvent.click(await screen.findByRole("button", { name: "Select energy arc (5 routes)" }));
    expect(screen.getByRole("button", { name: "Historical replay" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Energy trade/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Select energy arc (1 routes)" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reset view" }));
    expect(screen.getByRole("button", { name: "Select energy arc (5 routes)" })).toBeInTheDocument();
  });

  it("keeps scenario research labeled and selectable without opening the globe", () => {
    openRisk();
    fireEvent.click(screen.getByRole("button", { name: "Map scenarios" }));
    expect(screen.getByText(/not a live feed/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /sustained rise in crude/ })).toBeInTheDocument();
    expect(screen.queryByText(/51\.2|MODERATE EXPOSURE/)).not.toBeInTheDocument();
    expect(screen.queryByTestId("map-canvas")).not.toBeInTheDocument();
    const rates = screen.getByRole("button", { name: /US interest rates/ });
    fireEvent.click(rates);
    expect(rates).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("heading", { name: /rupee move after a US policy/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Macro & RBI" })).toHaveAttribute("href", "/macro");
    fireEvent.click(screen.getByRole("button", { name: "Historical replay" }));
    expect(screen.getByRole("heading", { name: "February 2022 oil shock" })).toBeInTheDocument();
  });

  it("keeps a selected scenario readable after the globe is hidden", async () => {
    openRisk(true);
    await screen.findByTestId("map-canvas");
    fireEvent.click(screen.getByRole("button", { name: "Map scenarios" }));
    const metals = screen.getByRole("button", { name: /Industrial inputs/ });
    fireEvent.click(metals);
    expect(screen.getByTestId("map-canvas")).toHaveTextContent("1 connections; metals");
    fireEvent.click(metals);
    expect(screen.getByTestId("map-canvas")).toHaveTextContent("5 connections");
    fireEvent.click(metals);
    fireEvent.click(screen.getByRole("button", { name: "Hide globe" }));
    expect(screen.queryByTestId("map-canvas")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /global metal prices/ })).toBeInTheDocument();
  });
});

describe("Daily and weekly desk", () => {
  it("opens recent releases first without showing the historical shock or invented map links", async () => {
    openRisk(true);
    expect(await screen.findByTestId("map-canvas")).toHaveTextContent("0 connections");
    expect(await screen.findByText("No new releases from these sources today.")).toBeVisible();
    expect(await screen.findByRole("link", { name: "Oil supply example" })).toHaveAttribute("href", item.url);
    expect(screen.getByText("Brent spot: Awaiting data")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "February 2022 oil shock" })).not.toBeInTheDocument();
  });

  it("keeps the weekly panel available when today cannot be loaded", async () => {
    openRisk(false, null);
    expect(await screen.findByText("Updates unavailable. Coverage is incomplete.")).toBeVisible();
    expect(await screen.findByRole("link", { name: "Oil supply example" })).toBeVisible();
  });

  it("shows an observed change with dated before and after readings", async () => {
    const observed = { ...item, evidence: { status: "observed", series: "DCOILBRENTEU",
      before: { date: "2026-12-29", value: 90 }, after: { date: "2026-12-31", value: 88 },
      change_pct: -2.22 } };
    openRisk(false, today, { ...week, items: [observed] });
    const summary = await screen.findByText(/Brent spot: −2.22%/);
    fireEvent.click(summary);
    expect(screen.getByText(/not proof of cause/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /EIA via FRED/ })).toHaveAttribute("href", "https://fred.stlouisfed.org/series/DCOILBRENTEU");
  });

  it("rejects a spoofed publisher link instead of displaying unverified news", async () => {
    openRisk(false, today, { ...week, items: [{ ...item, url: "https://www.eia.gov.evil.test/" }] });
    expect(await screen.findByText("Updates unavailable. Coverage is incomplete.")).toBeVisible();
    expect(screen.queryByText("Oil supply example")).not.toBeInTheDocument();
  });
});
