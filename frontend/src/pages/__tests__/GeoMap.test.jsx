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

function openRisk(wide = false) {
  vi.stubGlobal("matchMedia", vi.fn(query => ({ matches: query.includes("min-width") && wide })));
  return render(<MemoryRouter><GeoMap /></MemoryRouter>);
}

afterEach(() => vi.unstubAllGlobals());

describe("Global Risk historical replay", () => {
  it("starts with verified shock-day readings and recalculates against the same baseline", () => {
    openRisk();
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
    fireEvent.click(await screen.findByRole("button", { name: "Select energy arc (5 routes)" }));
    expect(screen.getByRole("button", { name: "Back to replay" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Energy trade/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Select energy arc (1 routes)" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reset view" }));
    expect(screen.getByRole("button", { name: "Select energy arc (5 routes)" })).toBeInTheDocument();
  });

  it("keeps scenario research labeled and selectable without opening the globe", () => {
    openRisk();
    fireEvent.click(screen.getByRole("button", { name: "Explore map scenarios" }));
    expect(screen.getByText(/not a live feed/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /sustained rise in crude/ })).toBeInTheDocument();
    expect(screen.queryByText(/51\.2|MODERATE EXPOSURE/)).not.toBeInTheDocument();
    expect(screen.queryByTestId("map-canvas")).not.toBeInTheDocument();
    const rates = screen.getByRole("button", { name: /US interest rates/ });
    fireEvent.click(rates);
    expect(rates).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("heading", { name: /rupee move after a US policy/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Macro & RBI" })).toHaveAttribute("href", "/macro");
    fireEvent.click(screen.getByRole("button", { name: "Back to replay" }));
    expect(screen.getByRole("heading", { name: "February 2022 oil shock" })).toBeInTheDocument();
  });

  it("keeps a selected scenario readable after the globe is hidden", async () => {
    openRisk(true);
    await screen.findByTestId("map-canvas");
    fireEvent.click(screen.getByRole("button", { name: "Explore map scenarios" }));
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

describe("Map colour legend", () => {
  it("explains the existing links without treating colour as warning severity", async () => {
    openRisk(true);
    await screen.findByTestId("map-canvas");
    const legend = screen.getByRole("group", { name: "Map colour legend" });
    expect(within(legend).getByText("Oil supply / Industrial inputs")).toBeVisible();
    expect(within(legend).getByText("Shipping costs")).toBeVisible();
    expect(within(legend).getByText("US interest rates")).toBeVisible();
    expect(within(legend).getByText("Energy trade")).toBeVisible();
    expect(within(legend).getByText("India")).toBeVisible();
    expect(within(legend).getByText("Selected link")).toBeVisible();
    expect(within(legend).getByText("Link types, not risk levels.")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Hide globe" }));
    expect(screen.queryByRole("group", { name: "Map colour legend" })).not.toBeInTheDocument();
  });
});
