import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Home from "../Home";
import Macro from "../Macro";
import fixture from "../../../public/data/economy-releases.json";
import { movement, readEconomyReleases, releaseHistory, seriesAt, STATUS, toCsv } from "../../research/economyReleases.mjs";

vi.mock("../../components/layout/Layout", () => ({ default: ({ children }) => <main>{children}</main> }));
function view(Component, url = "/") {
  return render(<MemoryRouter initialEntries={[url]}><Routes><Route path="*" element={<Component />} /></Routes></MemoryRouter>);
}
function mockResponse(payload) { return { ok: true, json: async () => payload }; }
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async path => mockResponse(path.includes("economy-releases") ? fixture : { data: [], version: 1, observations: [] })));
});
afterEach(() => vi.unstubAllGlobals());

describe("Verified economy releases", () => {
  it("renders source archive values in all three charts and keeps the correct scale", async () => {
    view(Macro);
    const prices = await screen.findByRole("img", { name: /Retail inflation and Food inflation/ });
    expect(prices.querySelectorAll('circle')).toHaveLength(10);
    expect(prices.querySelector('[data-period="2026-11-30"][data-value="9.04"]')).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Growth" }));
    const growth = screen.getByRole("img", { name: /Real GDP growth, % YoY/ });
    expect(growth.querySelectorAll(".econ-bar")).toHaveLength(2);
    expect(growth.querySelector(".econ-bar").getAttribute("height")).not.toBe("0");
    expect(growth).toHaveTextContent("7.9%");
    fireEvent.click(screen.getByRole("button", { name: "Rates" }));
    const rates = screen.getByRole("img", { name: /RBI repo rate, %/ });
    expect(rates).toHaveTextContent("5.25%");
    expect(rates).toHaveTextContent("5.50%");
    expect(rates).toHaveTextContent("6.00%");
    expect(rates.querySelector("path").getAttribute("d")).toMatch(/ H .* V .* H .* V /);
    expect(rates.closest("figure").querySelector(".econ-chart-note")).toHaveTextContent(/Zoomed rate axis/);
  });

  it("retains original and revised readings for the same month without hindsight", () => {
    const data = readEconomyReleases(fixture);
    const reading = date => seriesAt(releaseHistory(data, date), "cpi").find(row => row.period === "2026-08-31");
    expect(reading("2026-09-13")).toBeUndefined();
    expect([reading("2026-09-30").value, reading("2026-09-30").status]).toEqual([4.82, "provisional"]);
    expect([reading("2026-10-13").value, reading("2026-10-13").status]).toEqual([4.83, "final"]);
    const sept = seriesAt(releaseHistory(data, "2026-10-13"), "cpi").at(-1);
    const septFinal = seriesAt(releaseHistory(data, "2026-11-12"), "cpi").at(-2);
    expect(sept.value).toBe(septFinal.value);
    expect(sept.status).toBe("provisional");
    expect(septFinal.status).toBe("final");
  });

  it("rejects bad dates, missing values, unofficial sources and duplicate vintages", () => {
    for (const mutate of [
      a => { a.releases[0].observations[0].value = null; },
      a => { a.releases[0].observations[0].period = "2026-02-30"; },
      a => { a.releases[0].url = "https://rbi.org.in.example.com/"; },
      a => { a.releases[0].publishedOn = "2026-12-14"; },
      a => { a.releases[0].observations.push(a.releases[0].observations[0]); },
    ]) {
      const bad = structuredClone(fixture);
      mutate(bad);
      expect(() => readEconomyReleases(bad)).toThrow();
    }
  });

  it("exports visible vintages with units and source dates rather than latest revisions", () => {
    const rows = seriesAt(releaseHistory(fixture, "2026-09-30"), "cpi");
    const csv = toCsv(rows, "2026-09-30");
    expect(csv).toContain("published_on,published_at_ist,source,as_of_ist");
    expect(csv).toContain('"4.82","% YoY"');
    expect(csv).toContain('"2026-09-14T16:00:00+05:30"');
    expect(csv).not.toContain('"4.83"');
    expect(csv).not.toContain('"6.09"');
    expect(movement(...seriesAt(releaseHistory(fixture, "2026-12-13"), "cpi").slice(-2).reverse())).toBe(0.55);
  });

  it("shows a sourced Home brief with a compact link to the replay", async () => {
    view(Home);
    expect(await screen.findByRole("heading", { name: "Retail inflation rose to 6.17% in Nov 2026" })).toBeInTheDocument();
    expect(screen.getByText("6.00%")).toBeInTheDocument();
    expect(screen.getByText("7.9%")).toBeInTheDocument();
    expect(screen.getByText("+50 bps")).toBeInTheDocument();
    const calendar = within(screen.getByRole("complementary", { name: "Sources and next release" }));
    expect(calendar.getByRole("link", { name: "February MPC meeting" })).toHaveAttribute("href", expect.stringContaining("64116"));
    expect(calendar.getByRole("link", { name: "Q3 GDP release" })).toHaveAttribute("href", expect.stringContaining("2343758"));
    expect(screen.getByRole("link", { name: /MoSPI · November 2026 CPI release/ })).toHaveAttribute("href", expect.stringContaining("2349348"));
    expect(screen.getByRole("link", { name: /See an RBI rate-cut example/ })).toHaveAttribute("href", "/macro#policy-replay");
    expect(screen.queryByRole("figure", { name: "Change between closing prices" })).not.toBeInTheDocument();
  });

  it("uses the cutoff date when switching from the latest chart to a vintage", async () => {
    view(Macro, "/macro?asof=2026-09-30");
    const reading = await screen.findByRole("complementary", { name: "Selected period and source" });
    expect(within(reading).getByText("4.82%", { selector: "dd" })).toBeInTheDocument();
    expect(within(reading).queryByText("4.83%")).not.toBeInTheDocument();
    expect(within(reading).queryByText("6.17%")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Latest releases" }));
    expect(within(reading).getByText("6.17%", { selector: "dd" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Read a period"), { target: { value: "2026-08-31" } });
    expect(within(reading).getByText("4.83%", { selector: "dd" })).toBeInTheDocument();
    expect(within(reading).getAllByText(/\(provisional\)/)).toHaveLength(2);
    fireEvent.click(screen.getByLabelText("Compare food inflation"));
    expect(screen.getByRole("img", { name: "Retail inflation, % YoY" })).toBeInTheDocument();
  });

  it("has a no-data state before the oldest release and a retry for failed loads", async () => {
    fetch.mockRejectedValueOnce(new Error("offline"));
    view(Macro, "/macro?asof=2025-12-01");
    expect(await screen.findByText("Could not load official economic releases.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/No verified prices releases/)).toBeInTheDocument();
    const replay = screen.getByRole("heading", { name: "What the RBI knew at the February rate cut" });
    expect(replay).toBeInTheDocument();
    expect(STATUS.estimate).toBe("Estimate");
  });

  it("creates a shareable SVG and CSV for the selected historical cutoff", async () => {
    view(Macro, "/macro?asof=2026-09-30");
    const csvButton = await screen.findByRole("button", { name: "CSV" });
    const blobs = [];
    const clicks = [];
    vi.stubGlobal("URL", class extends URL {
      static createObjectURL(blob) { blobs.push(blob); return "blob:local-export"; }
      static revokeObjectURL() {}
    });
    const download = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function () { clicks.push(this.download); });
    try {
      fireEvent.click(csvButton);
      fireEvent.click(screen.getByRole("button", { name: "SVG" }));
      expect(clicks).toEqual(["indian-macro-prices-2026-09-30.csv", "indian-macro-prices-2026-09-30.svg"]);
      const text = blob => new Promise((resolve, reject) => {
        const file = new FileReader();
        file.onload = () => resolve(file.result);
        file.onerror = reject;
        file.readAsText(blob);
      });
      expect(await text(blobs[0])).toContain('"4.82","% YoY"');
      const svg = await text(blobs[1]);
      const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
      expect(parsed.documentElement.localName).toBe("svg");
      expect(parsed.querySelector("title").textContent).toContain("2026-09-30");
      expect(parsed.querySelector("desc").textContent).toContain("2310058");
      expect(svg).not.toContain("4.83%");
    } finally {
      download.mockRestore();
    }
  });
});
