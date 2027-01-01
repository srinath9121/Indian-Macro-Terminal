import { afterEach, expect, it, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Pulse from "../Pulse";
import Events from "../Events";
import { useTerminalStore } from "../../store/useTerminalStore";

vi.mock("../../components/layout/Layout", () => ({ default: ({ children }) => <main>{children}</main> }));
const view = (component) => render(<MemoryRouter>{component}</MemoryRouter>);
afterEach(() => {
  cleanup();
  useTerminalStore.setState({ marketData: null, macroData: null });
  vi.unstubAllGlobals();
});

it("does not show seeded prices, risk numbers, fabricated ranges or illustrative ledger rows", () => {
  useTerminalStore.setState({ marketData: null, macroData: null });
  view(<Pulse />);
  expect(screen.getByText("0 of 6 quotes available")).toBeInTheDocument();
  expect(screen.queryByText(/24,117\.65|34\.2|14\.20|2,407|TX-2026/)).not.toBeInTheDocument();
  expect(screen.getByText(/No verified historical ledger records available/)).toBeInTheDocument();
});

it("shows valid provider values without inherited sample high/low and history", () => {
  useTerminalStore.setState({ marketData: {
    timestamp: "2026-12-17T12:00:00Z",
    nifty: { price: 25660.25, change: 1, pct_change: 0.1, observation_at: "2026-12-17T09:00:00Z" },
    bank_nifty: { price: 0, freshness: "UNAVAILABLE" },
    vix: { price: 13.38, observation_at: "2026-12-17T09:00:00Z" },
  }, macroData: { brent_crude: { price: 85.12, change: 0, pct_change: 0 } } });
  view(<Pulse />);
  expect(screen.getByText("2 of 6 quotes available")).toBeInTheDocument();
  expect(screen.getByText("25,660.25")).toBeInTheDocument();
  expect(screen.getByText("13.38")).toBeInTheDocument();
  expect(screen.getByText("85.12")).toBeInTheDocument();
  expect(screen.getByText("Quote time unavailable")).toBeInTheDocument();
  expect(screen.queryByText(/24,185|23,980|0.00%/)).not.toBeInTheDocument();
});

it("shows only individually validated dated institutional flows", () => {
  useTerminalStore.setState({ marketData: {
    fii_flows: { status: "observed", provenance: "NSE Official Daily EOD", net_value: -123.45, date: "2026-12-17" },
    dii_flows: { status: "unavailable", provenance: "NSE Official Daily EOD", net_value: 0, date: "2026-12-17" },
  } });
  view(<Pulse />);
  expect(screen.getByText("FII: -123.45 Cr")).toBeInTheDocument();
  expect(screen.getByText("DII: Unavailable")).toBeInTheDocument();
  expect(screen.queryByText("DII: 0 Cr")).not.toBeInTheDocument();
});

function mockEvents(events, { fail = false, diagnostics = null } = {}) {
  const fetcher = vi.fn(async (url) => {
    const payload = url === "/api/events/clusters" ? { clusters: [] } : url === "/api/events/diagnostics" ? diagnostics : { events, freshness: "LIVE" };
    return { ok: !fail || url === "/api/events/clusters" || url === "/api/events/diagnostics", json: async () => payload };
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

it("shows actual report dates including missing dates without calling reports LIVE", async () => {
  const event = { event_id: "dated", title: "Dated report", event_timestamp: "2026-12-17T10:30:00Z", sources: [] };
  const undated = { event_id: "undated", title: "Undated report", event_timestamp: "", sources: [] };
  const fetcher = mockEvents([event, undated]);
  view(<Events />);
  expect(await screen.findByText("Cached report snapshot")).toBeInTheDocument();
  expect(screen.getByText("2026-12-17 10:30 UTC")).toBeInTheDocument();
  expect(screen.getByText("Date unavailable")).toBeInTheDocument();
  expect(screen.queryByText(/LIVE INGESTION|RECENT SNAPSHOT/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Refresh feed" }));
  expect(fetcher).toHaveBeenCalledWith("/api/events?refresh=true");
  expect(await screen.findByText("Cached report snapshot")).toBeInTheDocument();
});

it("distinguishes unavailable feed from an empty filtered list", async () => {
  mockEvents([], { fail: true });
  view(<Events />);
  expect(await screen.findByText("Event feed unavailable.")).toBeInTheDocument();
  expect(screen.queryByText("No events match current filter.")).not.toBeInTheDocument();
});


it("does not turn zero stored reports into normal news intensity", async () => {
  mockEvents([], { diagnostics: { total_events: 0, india_relevant_count: 0, intensity_status: "NORMAL" } });
  view(<Events />);
  expect(await screen.findByText("Not measured")).toBeInTheDocument();
  expect(screen.queryByText("NORMAL")).not.toBeInTheDocument();
  expect(await screen.findByText(/No reports returned; current coverage is unknown/)).toBeInTheDocument();
});


it("withholds proxy market context and seeded anomaly scores from old event responses", async () => {
  mockEvents([{
    event_id: "seeded", title: "Seeded report", sources: [],
    market_context: { temporal_co_movement_note: "Observed Brent +1.85%" },
    anomaly_context: { asset: "GENERAL", composite_score: 1.25, severity: "WATCH" }
  }]);
  view(<Events />);
  fireEvent.click(await screen.findByRole("button", { name: "Why it matters" }));
  expect(screen.getByText("Anomaly context: Not measured")).toBeInTheDocument();
  expect(screen.getByText("Market context: Not measured")).toBeInTheDocument();
  expect(screen.queryByText(/Composite 1\.25|Observed Brent/)).not.toBeInTheDocument();
});

it("shows a provider cooldown even when an event request is waiting", async () => {
  vi.stubGlobal("fetch", vi.fn((url) => {
    if (url === "/api/events/diagnostics") {
      return Promise.resolve({ ok: true, json: async () => ({
        provider_status: "DEGRADED_CIRCUIT_OPEN", freshness_state: "ERROR",
        provider_message: "Rate limited (HTTP 429). Circuit open for 60s.",
      }) });
    }
    if (url === "/api/events/clusters") {
      return Promise.resolve({ ok: true, json: async () => ({ clusters: [] }) });
    }
    return new Promise(() => {});
  }));
  view(<Events />);
  expect(await screen.findByText("News source temporarily unavailable; coverage is unknown.")).toBeInTheDocument();
  expect(screen.getByText(/Rate limited \(HTTP 429\)/)).toBeInTheDocument();
});
