import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { fetchApi } from "../../services/api";
import Commodities from "../Commodities";

vi.mock("../../components/layout/Layout", () => ({
  default: ({ children }) => <main>{children}</main>,
}));

vi.mock("../../services/api", () => ({ fetchApi: vi.fn() }));

const quote = { as_of: "2026-12-11", fx_as_of: "2026-12-11", fx_used: 92.746, freshness: "EOD" };

function renderPage() {
  return render(<MemoryRouter><Commodities /></MemoryRouter>);
}

describe("Commodity benchmark clarity", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("VITE_INDIAN_COMMODITY_SAMPLE", "");
    vi.setSystemTime(new Date("2026-12-12T16:00:00+05:30"));
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

  function openGlobal() {
    fireEvent.click(screen.getByRole("button", { name: "Global benchmarks" }));
  }

  it("shows the eight Indian source cards first and keeps global quotes separate", async () => {
    fetchApi.mockResolvedValue({
      commodities: [{ ...quote, id: "gold", benchmark: "COMEX GC=F front-month", usd_price: 3743.70, inr_price: 128376.38, unit: "INR/10g" }],
    });
    renderPage();
    expect(screen.getByRole("heading", { name: "Indian prices" })).toBeVisible();
    expect(screen.getAllByRole("article")).toHaveLength(8);
    expect(screen.queryByText("$3,743.70")).not.toBeInTheDocument();
    expect(fetchApi).not.toHaveBeenCalled();
    const link = screen.getByRole("link", { name: "Open IBJA for Gold" });
    expect(link).toHaveAttribute("href", "https://www.ibjarates.com/");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");

    openGlobal();
    const gold = within(screen.getByRole("article", { name: "Gold Bullion" }));
    expect(await gold.findByText("$3,743.70")).toBeVisible();
    expect(gold.getByText("DAILY BAR")).toBeVisible();
    expect(screen.queryByRole("checkbox", { name: "Show INR conversions" })).not.toBeInTheDocument();
    expect(screen.queryByText(/1,28,376.38/)).not.toBeInTheDocument();
  });

  it("shows dated local samples with original currencies and rejects invalid values", () => {
    vi.stubEnv("VITE_INDIAN_COMMODITY_SAMPLE", JSON.stringify({
      gold: { price: 120000, asOf: "2026-12-17", note: "IBJA evening rate" },
      basket: { price: 91, asOf: "2026-12-17", note: "PPAC import benchmark" },
      zinc: { price: 0, asOf: "2026-12-18" },
    }));
    renderPage();
    expect(screen.getByText(/local preview/i)).toBeVisible();
    const gold = within(screen.getByRole("article", { name: "Gold" }));
    expect(gold.getByText("₹1,20,000")).toBeVisible();
    expect(gold.getByText("17 Dec 2026")).toHaveAttribute("datetime", "2026-12-17");
    const basket = within(screen.getByRole("article", { name: "Indian crude basket" }));
    expect(basket.getByText("$91.00")).toBeVisible();
    expect(basket.getByText(/USD as published/)).toBeVisible();
    expect(within(screen.getByRole("article", { name: "Zinc" })).queryByText("₹0")).not.toBeInTheDocument();
  });

  it("still links Indian benchmarks when the quote feed fails", async () => {
    fetchApi.mockRejectedValue(new Error("offline"));
    renderPage();
    expect(screen.getByRole("link", { name: "Open PPAC for Indian crude basket" })).toBeVisible();
    expect(screen.getAllByRole("link", { name: /Open IBJA/ })).toHaveLength(2);
    openGlobal();
    expect(await screen.findByText("Quote feed unavailable")).toBeVisible();
    expect(screen.getAllByText("Quote unavailable")).toHaveLength(8);
    expect(screen.getByRole("button", { name: "Retry quotes" })).toBeVisible();
  });

  it("calculates a signed scenario cost from a user-entered volume only", async () => {
    fetchApi.mockResolvedValue({ commodities: [{ ...quote, id: "brent", usd_price: 85, benchmark: "ICE BZ=F front-month" }] });
    renderPage();
    openGlobal();
    const brent = within(screen.getByRole("article", { name: "Brent Crude" }));
    expect(await brent.findByText("$85.00")).toBeVisible();
    fireEvent.click(screen.getByText("Brent cost scenario"));
    fireEvent.change(screen.getByRole("slider"), { target: { value: "-10" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Volume (barrels)" }), { target: { value: "1000" } });
    expect(screen.getByText("-$10,000.00")).toBeVisible();
    expect(screen.queryByText(/fiscal subsidy strain/i)).not.toBeInTheDocument();
  });
});
