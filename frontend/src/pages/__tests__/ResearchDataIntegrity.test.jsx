import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Anomalies from "../Anomalies";
import Exposure from "../Exposure";
import AdaniIntel from "../AdaniIntel";
import { getAdaniStocks } from "../../services/adaniData";

const h = vi.hoisted(() => ({ state: { adaniStocks: [], isLoading: false }, fetchApi: vi.fn() }));
vi.mock("../../components/layout/Layout", () => ({ default: ({ children }) => <main>{children}</main> }));
vi.mock("../../store/useTerminalStore", () => ({ useTerminalStore: () => h.state }));
vi.mock("../../services/api", () => ({ fetchApi: h.fetchApi }));
beforeEach(() => {
  h.state = { adaniStocks: [], isLoading: false };
  h.fetchApi.mockReset();
});
afterEach(cleanup);

function view(component) { return render(<MemoryRouter>{component}</MemoryRouter>); }

it("does not expose seeded anomaly data in any view", () => {
  view(<Anomalies />);
  expect(screen.getByRole("status")).toHaveTextContent("No verified anomaly scan");
  for (const name of [/GENERALIZED ANOMALY MATRIX/, /CONGLOMERATE SURVEILLANCE/, /DERIVATIVES & OI VOLATILITY BURSTS/]) {
    fireEvent.click(screen.getByRole("button", { name }));
    expect(screen.getByText("No measured observations available.")).toBeInTheDocument();
    expect(screen.queryByText(/1,421.20|25.0% Base Rate|NSE:LIVE|HEALTHY/)).not.toBeInTheDocument();
  }
  fireEvent.click(screen.getByRole("button", { name: /MACRO TRANSMISSION CLUSTERS/ }));
  expect(screen.getByText("No measured cluster data available.")).toBeInTheDocument();
  expect(h.fetchApi).not.toHaveBeenCalled();
});

it("keeps corporate filing selection but hides all unverified numeric values", () => {
  view(<Exposure />);
  expect(screen.getByRole("status")).toHaveTextContent("BPCL: Verified financial statements are unavailable");
  expect(screen.getAllByText("Unavailable")).toHaveLength(6);
  expect(screen.getByRole("link", { name: /original NSE company filings/i })).toHaveAttribute("href", "https://data.nseindia.com/company-info-hub");
  fireEvent.click(screen.getByRole("button", { name: "RELIANCE" }));
  expect(screen.getByRole("status")).toHaveTextContent("RELIANCE: Verified financial statements are unavailable");
  expect(screen.queryByText(/0.0x|Adequate Solvency|Debt-Free|87.4%|AUDIT SAFE/)).not.toBeInTheDocument();
});

it("never substitutes fake Adani prices for unavailable or undated API data", async () => {
  h.fetchApi.mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ stocks: [{ symbol: "ADANIENT", price: 3142.25, decision: "BUY" }] });
  expect(await getAdaniStocks()).toEqual([]);
  expect(await getAdaniStocks()).toEqual([]);
  view(<AdaniIntel />);
  expect(screen.getByRole("status")).toHaveTextContent("No dated Adani provider quotes available");
  expect(screen.queryByText(/3,142.25|ACTIVE MONITORING|STABLE|Investigation order/)).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: /original SEBI orders/i })).toHaveAttribute("href", "https://www.sebi.gov.in/enforcement/orders.html");
});

it("shows only dated provider bars and marks older observations", async () => {
  const valid = { symbol: "ADANIENT", price: 1234.5, kind: "daily_bar", source: "Yahoo Finance", observed_on: "2026-12-21", pct_change: null, decision: "BUY", danger_score: 25 };
  h.fetchApi.mockResolvedValue({ expected_close_session: "2026-12-22", stocks: [
    valid, { ...valid, symbol: "BADPRICE", price: null }, { ...valid, symbol: "BADDAY", observed_on: "2026-02-31" },
  ] });
  h.state.adaniStocks = await getAdaniStocks();
  expect(h.state.adaniStocks).toHaveLength(1);
  expect(h.state.adaniStocks[0]).not.toHaveProperty("decision");
  expect(h.state.adaniStocks[0]).not.toHaveProperty("danger_score");
  view(<AdaniIntel />);
  expect(screen.getByText("₹1,234.50")).toBeInTheDocument();
  expect(screen.getByText("OLDER SESSION")).toBeInTheDocument();
  expect(screen.getByText(/Yahoo Finance · 21 Dec 2026 · Quote time unavailable/)).toBeInTheDocument();
  expect(screen.getByText("Daily change: Unavailable")).toBeInTheDocument();
  expect(screen.queryByText(/BUY|SELL|DANGER SCORE|25\/100/)).not.toBeInTheDocument();
});
