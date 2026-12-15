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
    vi.setSystemTime(new Date("2026-12-12T16:00:00+05:30"));
  });
  afterEach(() => vi.useRealTimers());

  it("puts Indian sources first and makes currency conversion optional", async () => {
    fetchApi.mockResolvedValue({
      commodities: [
        { ...quote, id: "gold", benchmark: "COMEX GC=F front-month", usd_price: 3743.70, inr_price: 128376.38, unit: "₹/10g" },
        { ...quote, id: "silver", benchmark: "COMEX SI=F front-month", usd_price: 43.29, inr_price: 148453.95, unit: "₹/kg" },
      ],
    });
    renderPage();
    const headings = screen.getAllByRole("heading", { level: 2 });
    expect(headings[0]).toHaveTextContent("Indian benchmarks");
    expect(headings[1]).toHaveTextContent("Global futures");
    const gold = within(screen.getByRole("article", { name: "Gold Bullion" }));
    expect(await gold.findByText("$3,743.70")).toBeVisible();
    expect(gold.getByText("DAILY BAR")).toBeVisible();
    expect(gold.queryByText(/INR conversion only/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Show INR conversions" }));
    expect(gold.getByText("INR conversion only · no taxes or duties")).toBeVisible();
    expect(gold.getByText(/USD\/INR 92.746 on 2026-12-11/)).toBeVisible();
    expect(gold.queryByText(/1,28,376.38/)).not.toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Open IBJA gold rate" });
    expect(link).toHaveAttribute("href", "https://www.ibjarates.com/");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("still links Indian benchmarks when the quote feed fails", async () => {
    fetchApi.mockRejectedValue(new Error("offline"));
    renderPage();
    expect(await screen.findByText("Quote feed unavailable")).toBeVisible();
    expect(screen.getByRole("link", { name: "Open PPAC gas prices" })).toBeVisible();
    expect(screen.getAllByRole("link", { name: /Open IBJA/ })).toHaveLength(2);
    expect(screen.getAllByText("Quote unavailable")).toHaveLength(8);
    expect(screen.getByRole("button", { name: "Retry quotes" })).toBeVisible();
  });

  it("calculates a signed scenario cost from a user-entered volume only", async () => {
    fetchApi.mockResolvedValue({ commodities: [{ ...quote, id: "brent", usd_price: 85, benchmark: "ICE BZ=F front-month" }] });
    renderPage();
    const brent = within(screen.getByRole("article", { name: "Brent Crude" }));
    expect(await brent.findByText("$85.00")).toBeVisible();
    fireEvent.click(screen.getByText("Brent cost scenario"));
    fireEvent.change(screen.getByRole("slider"), { target: { value: "-10" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Volume (barrels)" }), { target: { value: "1000" } });
    expect(screen.getByText("-$10,000.00")).toBeVisible();
    expect(screen.queryByText(/fiscal subsidy strain/i)).not.toBeInTheDocument();
  });
});
