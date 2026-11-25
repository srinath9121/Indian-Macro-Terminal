import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Home from "../Home";

const mockFetchApi = vi.fn();

vi.mock("../../services/api", () => ({
  fetchApi: (...args) => mockFetchApi(...args),
}));

vi.mock("../../components/layout/Layout", () => ({
  default: ({ children }) => <div data-testid="layout">{children}</div>,
}));

vi.mock("../../components/MacroChartWrapper", () => ({
  default: () => <div data-testid="macro-chart" />,
}));

function renderHome() {
  return render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>
  );
}

describe("Home Overview Edge Cases", () => {
  beforeEach(() => {
    mockFetchApi.mockReset();
  });

  it("renders CLOSED status without bullish live badge when market is closed", async () => {
    mockFetchApi.mockResolvedValue({
      market_state: {
        status: { status: "CLOSED", is_open: false, color: "grey" },
        volatility: { price: 17.7, pChange: -0.01, regime: "ELEVATED" },
        fx: { rate: 92.22, pChange: -0.75 },
        commodities: [{ id: "brent", price: 84.15, pct_change: -3.0 }],
      },
      dominant_story: { headline: "Test Macro Story", ranking_rationale: "MATERIALITY PRIORITY" },
    });

    renderHome();
    await waitFor(() => expect(screen.getByText("CLOSED")).toBeInTheDocument());
    expect(screen.queryByText("LIVE SURVEILLANCE")).not.toBeInTheDocument();
  });

  it("shows degraded banner when /home returns null without crashing", async () => {
    mockFetchApi.mockResolvedValue(null);
    renderHome();
    await waitFor(() =>
      expect(screen.getByText(/Live Home Snapshot unavailable/i)).toBeInTheDocument()
    );
  });

  it("renders consistent VIX HIGH badge and Vol Band Stress (>=20)", async () => {
    mockFetchApi.mockResolvedValue({
      market_state: {
        status: { status: "OPEN (120m rem)", is_open: true, color: "green" },
        volatility: { price: 24.5, pChange: 5.2, regime: "HIGH" },
        fx: { rate: 84.2, pChange: 0.1 },
        commodities: [{ id: "brent", price: 80.0, pct_change: 0.5 }],
      },
      dominant_story: { headline: "VIX Spike", ranking_rationale: "MATERIALITY PRIORITY" },
    });

    renderHome();
    await waitFor(() => expect(screen.getByText("HIGH REGIME")).toBeInTheDocument());
    expect(screen.getByText("Vol Band: Stress (>=20)")).toBeInTheDocument();
    expect(screen.queryByText(/Vol Band: Normal/i)).not.toBeInTheDocument();
  });

  it("normalizes MCX INR Brent price in Action vs Wait Barometer so low VIX stays TACTICAL ACCUMULATE", async () => {
    mockFetchApi.mockResolvedValue({
      market_state: {
        status: { status: "CLOSED", is_open: false, color: "grey" },
        volatility: { price: 12.5, pChange: -1.0, regime: "LOW" },
        fx: { rate: 84.0, pChange: 0.0 },
        commodities: [{ id: "brent", price: 6720.0, pct_change: -1.5 }], // 6720 / 84 = $80/bbl (< $85)
      },
      dominant_story: { headline: "Benign Crude", ranking_rationale: "MATERIALITY PRIORITY" },
    });

    renderHome();
    await waitFor(() => expect(screen.getByText("TACTICAL ACCUMULATE")).toBeInTheDocument());
    expect(screen.queryByText("DEFENSIVE CAPITAL PRESERVATION")).not.toBeInTheDocument();
  });
});
