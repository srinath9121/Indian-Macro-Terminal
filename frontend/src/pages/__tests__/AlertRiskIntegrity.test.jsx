import { afterEach, expect, it, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import Alerts from "../Alerts";
import RiskRadar from "../RiskRadar";

const fixture = vi.hoisted(() => ({ state: {} }));
vi.mock("../../store/useTerminalStore", () => ({
  useTerminalStore: () => fixture.state,
}));
vi.mock("../../components/layout/Layout", () => ({ default: ({ children }) => <main>{children}</main> }));

afterEach(cleanup);

const scan = {
  scan_status: "partial", scan_at: "2026-12-22T15:30:00+05:30",
  observed_stocks: 3, expected_stocks: 10, alerts: [],
};

it("does not present an unavailable alert response as a quiet scan", () => {
  fixture.state = { alertsData: null, isLoading: false };
  render(<Alerts />);
  expect(screen.getByText("Alert data unavailable")).toBeInTheDocument();
  expect(screen.queryByText(/No alerts reported in this scan/)).not.toBeInTheDocument();
  expect(screen.queryByText(/All risk thresholds within normal range/)).not.toBeInTheDocument();
  expect(screen.queryByText("CLEAR")).not.toBeInTheDocument();
});

it("requires actual observed inputs before counting an empty response", () => {
  fixture.state = { alertsData: { ...scan, observed_stocks: 0, scan_status: "unavailable" }, isLoading: false };
  const { rerender } = render(<Alerts />);
  expect(screen.getByText("Alert data unavailable")).toBeInTheDocument();
  fixture.state = { alertsData: scan, isLoading: false };
  rerender(<Alerts />);
  expect(screen.getByText("No alerts reported in this scan")).toBeInTheDocument();
  expect(screen.getByText(/Partial scan.*3\/10 stocks/)).toBeInTheDocument();
  expect(screen.getByText(/does not establish normal risk/)).toBeInTheDocument();
});

it("shows supplied alert detail and never synthesizes a time or frequency", () => {
  fixture.state = { isLoading: false, alertsData: { ...scan, alerts: [{
    id: "x", title: "ADANIENT.NS - Crossed threshold",
    description: "Crossed -1.5% alert threshold: Fell -2.40%",
    priority: "High", category: "Risk", timestamp: null, observed_on: "2026-12-22",
  }] } };
  render(<Alerts />);
  expect(screen.getByText("Crossed -1.5% alert threshold: Fell -2.40%")).toBeInTheDocument();
  expect(screen.getByText(/Recorded time unavailable/)).toBeInTheDocument();
  expect(screen.getByText("Observation: 2026-12-22")).toBeInTheDocument();
  expect(screen.queryByText(/5th decline|20:00:41/)).not.toBeInTheDocument();
});

it("withholds the overall risk and never uses seeded values when inputs are missing", () => {
  fixture.state = { macroData: null, marketData: null, alertsData: null };
  render(<RiskRadar />);
  expect(screen.getByText("NOT MEASURED")).toBeInTheDocument();
  expect(screen.getByText("Historical risk trend unavailable")).toBeInTheDocument();
  expect(screen.getByText(/0\/7 indicative factors available/)).toBeInTheDocument();
  expect(screen.getByText("Alert data unavailable.")).toBeInTheDocument();
  expect(screen.queryByText(/85\.12|14\.82|3,247|LOW RISK|LIVE|All macro thresholds/)).not.toBeInTheDocument();
});

it("uses dated finite inputs, preserves zero and refuses undated/stale data", () => {
  fixture.state = {
    macroData: { brent_crude: { price: 75.2, observed_on: "2026-12-22" },
      inflation: { value: 4.1, observation_period: "2026-11-30" },
      usd_inr: { price: 83.2 } },
    marketData: { vix: { price: 14.8, observed_on: "2026-12-22", freshness: "STALE" },
      fii_flows: { net_value: 0, date: "22-Dec-2026", provenance: "NSE Official Daily EOD" } },
    alertsData: scan,
  };
  render(<RiskRadar />);
  expect(screen.getByText("$75.20 / bbl")).toBeInTheDocument();
  expect(screen.getByText("₹0 Cr")).toBeInTheDocument();
  expect(screen.getByText(/3\/7 indicative factors available/)).toBeInTheDocument();
  expect(screen.getByText("No alerts reported in this scan; not proof of normal risk.")).toBeInTheDocument();
  expect(screen.queryByText("₹83.20")).not.toBeInTheDocument();
  expect(screen.queryByText("14.80")).not.toBeInTheDocument();
  expect(screen.getByText("NOT MEASURED")).toBeInTheDocument();
});
