import { afterEach, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Markets from "../Markets";
import MarketBenchmarks from "../../components/MarketBenchmarks";
import { readBenchmarks } from "../../research/savedMarket.mjs";

vi.mock("../../components/layout/Layout", () => ({ default: ({ children }) => <main>{children}</main> }));
afterEach(() => vi.unstubAllGlobals());

function setup({ closed = false, official = "2026-12-15", value = 25900.6 } = {}) {
  const row = { symbol: "^NSEI", kind: "daily_bar", source: "Yahoo Finance", price: 25659, observed_on: "2026-12-17" };
  const responses = {
    "/api/market/latest-quotes": { market_state: closed ? "closed" : "open", expected_close_session: "2026-12-17", quotes: [row] },
    "/data/indices.json": {
      verification: "official_close",
      source: official === "2026-12-17"
        ? "https://www.niftyindices.com/Daily_Snapshot/ind_close_all_17122026.csv"
        : "https://www.niftyindices.com/Daily_Snapshot/ind_close_all_15122026.csv",
      data: [{ symbol: "^NSEI", session: official, value, pChange: -0.03 }],
    },
    "/api/health/pages": { pages: { home: { nifty_close: { status: "stale", expected_on: "2026-12-17", observed_on: "2026-12-15" } } } },
    "/data/sector-review.json": { version: 1, observations: [] },
  };
  vi.stubGlobal("fetch", vi.fn(async path => ({ ok: true, json: async () => responses[path] })));
}

it("keeps the Home close and labels its staleness instead of using a quote", async () => {
  setup();
  render(<MarketBenchmarks />);
  expect(await screen.findByText(/hasn’t been published here yet/)).toBeInTheDocument();
  expect(screen.getByText("25,900.6")).toBeInTheDocument();
  expect(screen.queryByText("25,659")).not.toBeInTheDocument();
});

it("labels a provider bar with its session but does not invent a time or call it a close", async () => {
  setup({ closed: true });
  render(<MemoryRouter><Markets /></MemoryRouter>);
  const section = within(await screen.findByRole("region", { name: "Latest available quotes" }));
  expect(await section.findByText("25,659")).toBeInTheDocument();
  expect(section.queryByText(/Quote time unavailable/)).not.toBeInTheDocument();
  expect(section.getByText(/Yahoo Finance · Daily bar/)).toBeInTheDocument();
  expect(section.getByText("17 Dec 2026")).toBeInTheDocument();
  expect(within(screen.getByRole("region", { name: "Benchmark closes" })).getByText("25,900.6")).toBeInTheDocument();
});

it("shows the saved close and withholds a same-session provider bar", async () => {
  setup({ closed: true, official: "2026-12-17", value: 25660.25 });
  render(<MemoryRouter><Markets /></MemoryRouter>);
  const section = within(screen.getByRole("region", { name: "Benchmark closes" }));
  expect(await section.findByText("25,660.25")).toBeInTheDocument();
  expect(section.getByRole("link", { name: /NSE’s official closing report/ })).toHaveAttribute("href", expect.stringContaining("17122026.csv"));
  expect(screen.queryByText("25,659")).not.toBeInTheDocument();
});

it("accepts only an exact dated official archive URL", () => {
  const source = "https://archives.nseindia.com/content/indices/ind_close_all_17122026.csv";
  const snapshot = { verification: "official_close", source,
    data: [{ symbol: "^NSEI", session: "2026-12-17", value: 25660.25 }] };
  expect(readBenchmarks(snapshot)).toEqual([{ ...snapshot.data[0], source }]);
  expect(readBenchmarks({ ...snapshot, source: source.replace("17122026", "15122026") })).toEqual([]);
  expect(readBenchmarks({ ...snapshot, source: source.replace("archives.nseindia.com", "example.com") })).toEqual([]);
});

it("shows a missing quote date rather than inventing today's timestamp", async () => {
  setup({ closed: true });
  const original = global.fetch;
  vi.stubGlobal("fetch", vi.fn(async path => {
    if (path === "/api/market/latest-quotes") return { ok: true, json: async () => ({
      market_state: "closed", expected_close_session: "2026-12-17",
      quotes: [{ symbol: "^NSEI", kind: "provider_snapshot", source: "NSE", price: 25659 }]
    }) };
    return original(path);
  }));
  render(<MemoryRouter><Markets /></MemoryRouter>);
  const region = within(await screen.findByRole("region", { name: "Latest available quotes" }));
  expect(await region.findByText(/Quote date unavailable/)).toBeInTheDocument();
});

it("does not replace newer saved closes with older provider bars", async () => {
  setup({ closed: false, official: "2026-12-17", value: 25660.25 });
  const original = global.fetch;
  vi.stubGlobal("fetch", vi.fn(async path => {
    if (path === "/api/market/latest-quotes") return { ok: true, json: async () => ({
      market_state: "open", expected_close_session: "2026-12-17",
      quotes: [{ symbol: "^NSEI", kind: "daily_bar", source: "Yahoo Finance",
        price: 25659, observed_on: "2026-12-16" }]
    }) };
    return original(path);
  }));
  render(<MemoryRouter><Markets /></MemoryRouter>);
  expect(await screen.findByText("25,660.25")).toBeInTheDocument();
  expect(screen.queryByText("25,659")).not.toBeInTheDocument();
});
