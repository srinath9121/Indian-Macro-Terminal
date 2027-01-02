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
    vi.stubEnv("VITE_PRIVATE_MCX_CLOSE", "");
    vi.setSystemTime(new Date("2026-12-12T16:00:00+05:30"));
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

  function openGlobal() {
    fireEvent.click(screen.getByRole("button", { name: "Global benchmarks" }));
  }

  it("shows eight commodity cards and a separate Indian crude basket; keeps global quotes separate", async () => {
    fetchApi.mockResolvedValue({
      commodities: [{ ...quote, id: "gold", benchmark: "COMEX GC=F front-month", usd_price: 3743.70, inr_price: 128376.38, unit: "INR/10g" }],
    });
    renderPage();
    expect(screen.getByRole("heading", { name: "Indian prices" })).toBeVisible();
    expect(screen.getAllByRole("article")).toHaveLength(9);
    expect(screen.getByRole("article", { name: "Electricity" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "How Indian prices will work" })).toBeVisible();
    expect(screen.getByText(/OroPocket gold and silver are connected/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Open MCX for Electricity" })).toHaveAttribute("href", "https://www.mcxindia.com/products/energy/electricity");
    expect(screen.queryByText("$3,743.70")).not.toBeInTheDocument();
    expect(fetchApi).not.toHaveBeenCalledWith("/commodities");
    const link = screen.getByRole("link", { name: "Open IBJA for Gold" });
    expect(link).toHaveAttribute("href", "https://www.ibjarates.com/");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");

    openGlobal();
    const gold = within(screen.getByRole("article", { name: "Gold Bullion" }));
    expect(await gold.findByText("$3,743.70")).toBeVisible();
    expect(gold.getByText("DAILY BAR")).toBeVisible();
    expect(gold.getByRole("link", { name: /Yahoo Finance/ })).toBeVisible();
    expect(gold.getByText("2026-12-11")).toBeVisible();
    fireEvent.click(gold.getByRole("button", { name: "Gold Bullion" }));
    expect(screen.getByRole("heading", { name: /Transmission channel · Gold Bullion/ })).toBeVisible();
    expect(screen.queryByRole("checkbox", { name: "Show INR conversions" })).not.toBeInTheDocument();
    expect(screen.queryByText(/1,28,376.38/)).not.toBeInTheDocument();
  });

  it("never displays sample Indian prices even when the old preview variable is set", () => {
    vi.stubEnv("VITE_INDIAN_COMMODITY_SAMPLE", JSON.stringify({
      gold: { price: 120000, asOf: "2026-12-17", note: "IBJA evening rate" },
      basket: { price: 91, asOf: "2026-12-17", note: "PPAC import benchmark" },
      zinc: { price: 0, asOf: "2026-12-18" },
    }));
    renderPage();
    expect(screen.queryByText(/local preview/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Other Indian benchmarks remain source links/i)).toBeVisible();
    expect(screen.queryByText(/1,20,000|17 Dec 2026|\$91\.00/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open IBJA for Gold" })).toBeVisible();
    expect(within(screen.getByRole("article", { name: "Indian crude basket" })).getByText(/USD as published/)).toBeVisible();
  });

  it("opens the internal calendar and keeps preview metadata out of price cards", () => {
    vi.stubEnv("VITE_PRIVATE_MCX_CLOSE", JSON.stringify({
      sessionLabel: "Test session (scheduled close: 11:55 PM IST)",
      quotes: { crude: { price: 50, change: -2, unit: "per barrel", expiry: "2026-12-31", source: "Test evidence", href: "https://example.com/" } },
    }));
    renderPage();
    const crude = within(screen.getByRole("article", { name: "Crude Oil" }));
    expect(crude.getByText(/50\.00/)).toBeVisible();
    expect(crude.getByText("-2.00%")).toBeVisible();
    expect(crude.queryByText(/per barrel|Expiry|Test evidence/)).not.toBeInTheDocument();
    expect(screen.getByText(/Test session/)).toBeVisible();
    expect(screen.getByText("Sources & contract details").closest("details")).not.toHaveAttribute("open");
    fireEvent.click(screen.getByRole("button", { name: /Commodities expiry calendar/ }));
    expect(screen.getByRole("heading", { name: "Commodities Expiry Calendar" })).toBeVisible();
    expect(fetchApi).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Indian prices" }));
    expect(screen.getByRole("heading", { name: "Indian prices" })).toBeVisible();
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

describe("Indian digital metal quotes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("VITE_PRIVATE_MCX_CLOSE", "");
    vi.setSystemTime(new Date("2027-01-02T09:50:00+05:30"));
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });
  const quotePair = {
    source: "OroPocket", status: "ready", quoted_at: "2027-01-02T04:15:21.562Z",
    quotes: {
      gold: { buy: 12929.72, sell: 12527.64, currency: "INR", unit: "gram", gst: 387.89 },
      silver: { buy: 155.79, sell: 147.07, currency: "INR", unit: "gram", gst: 4.67 },
    },
  };

  it("shows actual INR per gram buy and sell rates in the existing two cards", async () => {
    fetchApi.mockResolvedValue(quotePair);
    renderPage();
    const gold = within(screen.getByRole("article", { name: "Gold" }));
    expect(await gold.findByText("₹12,929.72")).toBeVisible();
    expect(gold.getByText(/Sell: ₹12,527.64/)).toBeVisible();
    expect(gold.getByText("Buy · per gram")).toBeVisible();
    expect(gold.getByRole("link", { name: "OroPocket quote for Gold" })).toBeVisible();
    const silver = within(screen.getByRole("article", { name: "Silver" }));
    expect(await silver.findByText("₹155.79")).toBeVisible();
    expect(silver.getByText(/Sell: ₹147.07/)).toBeVisible();
    expect(screen.getByText(/OroPocket quote time/)).toBeVisible();
    expect(screen.getByText(/Buy rates exclude GST/)).toBeVisible();
    expect(fetchApi).toHaveBeenCalledWith("/commodities/digital-metals", { timeout: 12000 });
  });

  it("does not display wrong-currency or future values", async () => {
    fetchApi.mockResolvedValue({ ...quotePair, quoted_at: "2027-01-03T04:15:21.562Z" });
    renderPage();
    const gold = within(screen.getByRole("article", { name: "Gold" }));
    expect(await gold.findByText("OroPocket quote unavailable")).toBeVisible();
    expect(gold.queryByText("₹12,929.72")).not.toBeInTheDocument();
  });

  it("labels an older saved quote stale rather than pretending it is fresh", async () => {
    fetchApi.mockResolvedValue({ ...quotePair, status: "stale" });
    renderPage();
    expect(await screen.findByText(/Saved quote · stale/)).toBeVisible();
    expect(within(screen.getByRole("article", { name: "Gold" })).getByText("₹12,929.72")).toBeVisible();
  });
});
