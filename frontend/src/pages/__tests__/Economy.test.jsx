import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Home from "../Home";
import App from "../../App";
import Macro from "../Macro";
import fixture from "../../../public/data/economy-releases.json";
import { revisionDelta, movement, readEconomyReleases, releaseHistory, seriesAt, STATUS, toCsv } from "../../research/economyReleases.mjs";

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
  it("compares releases of one period without leaking later data into the cutoff", () => {
    const earlier = releaseHistory(fixture, "2026-09-30").filter(r => r.series === "cpi" && r.period === "2026-08-31");
    expect(earlier.map(r => r.value)).toEqual([4.82]);
    const [first, final] = releaseHistory(fixture, "2026-10-12").filter(r => r.series === "cpi" && r.period === "2026-08-31");
    expect(revisionDelta(final, first)).toBe(0.01);
    expect(movement(final, first)).toBeNull();
    expect(revisionDelta(first, final)).toBeNull();
    expect(revisionDelta(final, undefined)).toBeNull();
    const [sep, settled] = releaseHistory(fixture, "2026-11-12").filter(r => r.series === "cpi" && r.period === "2026-09-30");
    expect(revisionDelta(settled, sep)).toBe(0);
    for (const bad of [{ series: "food" }, { period: "2026-09-30" }, { basis: "2012 = 100" },
      { release: { ...final.release, url: first.release.url + "&copy=1" } },
      { value: NaN }, { release: {} }, { release: { ...final.release, publishedOn: first.release.publishedOn } },
      { release: { ...final.release, url: first.release.url } }, { release: { ...final.release, id: first.release.id } }]) {
      expect(revisionDelta({ ...final, ...bad }, first)).toBeNull();
    }
  });

  it("handles a downward GDP revision from a distinct edition without changing the archive", () => {
    const original = seriesAt(releaseHistory(fixture, "2026-09-30"), "gdp")[0];
    const revised = { ...original, status: "final", value: 7.6, release: {
      ...original.release, id: "synthetic-edition", publishedOn: "2026-11-30", publishedAt: "2026-11-30T16:00:00+05:30",
      url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=9999999" } };
    expect(revisionDelta(revised, original)).toBe(-0.2);
    expect(original.value).toBe(7.8);
    expect(revisionDelta({ ...revised, basis: "2011–12" }, original)).toBeNull();
  });

  it("makes hindsight opt-in, with a separate citation and clean cutoff when the date changes", async () => {
    view(Macro, "/macro?asof=2026-09-30");
    const panel = await screen.findByRole("complementary", { name: "Selected period and source" });
    expect(panel).not.toHaveTextContent("4.83%");
    fireEvent.click(within(panel).getByRole("button", { name: "Compare with latest archive" }));
    expect(panel).toHaveTextContent("4.83%");
    expect(panel).toHaveTextContent("+0.01 pp");
    expect(within(panel).getByRole("link", { name: /12 Oct 2026.*Final.*4.83%/ })).toHaveAttribute("href", expect.stringContaining("2322244"));
    expect(screen.getByRole("img", { name: /Retail inflation and Food/ })).not.toHaveTextContent("4.83%");
    fireEvent.change(screen.getByLabelText("As known on (IST date)"), {target: {value: "2026-10-01"}});
    expect(screen.getByRole("complementary", { name: "Selected period and source" })).not.toHaveTextContent("4.83%");
  });

  it("distinguishes status-only finalization and a numerical revision", async () => {
    view(Macro);
    const period = await screen.findByLabelText("Read a period");
    fireEvent.change(period, { target: { value: "2026-08-31" } });
    const panel = screen.getByRole("complementary", { name: "Selected period and source" });
    expect(panel).toHaveTextContent("+0.01 pp");
    fireEvent.change(period, { target: { value: "2026-09-30" } });
    expect(panel).toHaveTextContent(/Finalized without a change/);
    expect(panel).not.toHaveTextContent("0.00 pp");
  });

  it("rejects inconsistent method, unit, date and receipt metadata", () => {
    for (const mutate of [
      r => { r.observations[0].basis = "2012"; },
      r => { r.observations[0].unit = "% MoM"; },
      r => { r.provenance = { checkedAt: "2026-11-12", documentSha256: "test" }; },
      r => { r.provenance = { checkedAt: "2026-10-12T12:00:00+05:30", documentSha256: "a".repeat(64) }; },
      r => { r.provenance = { checkedAt: "2026-12-18T12:00:00+05:30", documentSha256: "a".repeat(64) }; },
    ]) {
      const bad = structuredClone(fixture);
      mutate(bad.releases.find(r => r.id === "cpi-2026-10-12"));
      expect(() => readEconomyReleases(bad)).toThrow();
    }
  });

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

  it("opens a direct Macro Lab link without a timed overlay", async () => {
    window.history.replaceState({}, "", "/macro");
    try {
      render(<App />);
      expect(screen.queryByText("India Macro · Interface startup")).not.toBeInTheDocument();
      expect(await screen.findByRole("heading", {name: "Macro Lab"})).toBeInTheDocument();
    } finally {
      window.history.replaceState({}, "", "/");
    }
  });

  it("links the latest CPI finalization to its own period on Home", async () => {
    view(Home);
    expect(await screen.findByRole("link", { name: /Oct 2026 · Finalized without a change/ }))
      .toHaveAttribute("href", "/macro?period=2026-10-31#economy-data");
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
