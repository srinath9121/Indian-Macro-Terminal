import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import GeoMap from "../GeoMap";

vi.mock("../../components/layout/Layout", () => ({
  default: ({ children }) => <main>{children}</main>,
}));

vi.mock("../../components/MainGlobe", () => ({
  default: ({ connections, selectedId, rotationPaused }) => <span data-testid="map-canvas">{connections.length} connections; {selectedId} {rotationPaused ? "(paused)" : ""}</span>,
}));

const openPage = (desktop = false) => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: desktop })));
  render(<MemoryRouter><GeoMap /></MemoryRouter>);
};

afterEach(() => vi.unstubAllGlobals());

describe("Global Risk scenarios", () => {
  it("labels scenarios as non-live and keeps examples free of a made-up score", () => {
    openPage();
    expect(screen.getByRole("heading", { name: "Global Risk" })).toBeInTheDocument();
    expect(screen.getByText(/not a live feed/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /sustained rise in crude/ })).toBeInTheDocument();
    expect(screen.queryByText(/51\.2|MODERATE EXPOSURE/)).not.toBeInTheDocument();
  });

  it("lets readers change the scenario without loading the globe on a phone", () => {
    openPage();
    expect(screen.queryByTestId("map-canvas")).not.toBeInTheDocument();
    const rates = screen.getByRole("button", { name: /US interest rates/ });
    fireEvent.click(rates);
    expect(rates).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("heading", { name: /rupee move after a US policy/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Macro & RBI" })).toHaveAttribute("href", "/macro");
  });

  it("lets readers pause or resume rotation without hiding the map", async () => {
    openPage(true);
    const map = await screen.findByTestId("map-canvas");
    fireEvent.click(screen.getByRole("button", { name: "Pause rotation" }));
    expect(map).toHaveTextContent("(paused)");
    fireEvent.click(screen.getByRole("button", { name: "Resume rotation" }));
    expect(map).not.toHaveTextContent("(paused)");
  });

  it("isolates the chosen scenario and resets the view to every connection", async () => {
    openPage(true);
    expect(await screen.findByTestId("map-canvas")).toHaveTextContent("5 connections");
    fireEvent.click(screen.getByRole("button", { name: /Industrial inputs/ }));
    expect(screen.getByTestId("map-canvas")).toHaveTextContent("1 connections; metals");
    fireEvent.click(screen.getByRole("button", { name: /Industrial inputs/ }));
    expect(screen.getByTestId("map-canvas")).toHaveTextContent("5 connections");
    fireEvent.click(screen.getByRole("button", { name: /Oil supply/ }));
    expect(screen.getByTestId("map-canvas")).toHaveTextContent("1 connections; oil");
    fireEvent.click(screen.getByRole("button", { name: "Reset view" }));
    expect(screen.getByTestId("map-canvas")).toHaveTextContent("5 connections");
    fireEvent.click(screen.getByRole("button", { name: /Industrial inputs/ }));
    fireEvent.click(screen.getByRole("button", { name: "Hide globe" }));
    expect(screen.queryByTestId("map-canvas")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /global metal prices/ })).toBeInTheDocument();
  });
});
