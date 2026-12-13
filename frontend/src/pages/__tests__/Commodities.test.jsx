import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { fetchApi } from "../../services/api";
import Commodities from "../Commodities";

vi.mock("../../components/layout/Layout", () => ({
  default: ({ children }) => <main>{children}</main>,
}));

vi.mock("../../services/api", () => ({ fetchApi: vi.fn() }));

const quote = { as_of: "2026-12-11", fx_used: 92.746, freshness: "EOD" };

function renderPage() {
  return render(<MemoryRouter><Commodities /></MemoryRouter>);
}

describe("Indian bullion benchmarks", () => {
  beforeEach(() => vi.resetAllMocks());

  it("separates the converted INR estimates from the official domestic rate links", async () => {
    fetchApi.mockResolvedValue({
      commodities: [
        { ...quote, id: "gold", benchmark: "COMEX GC=F front-month", usd_price: 3743.70, inr_price: 128376.38, unit: "₹/10g" },
        { ...quote, id: "silver", benchmark: "COMEX SI=F front-month", usd_price: 43.29, inr_price: 148453.95, unit: "₹/kg" },
      ],
    });
    renderPage();
    const gold = within(screen.getByRole("article", { name: "Gold Bullion" }));
    const silver = within(screen.getByRole("article", { name: "Silver" }));
    expect(await gold.findByText("$3,743.70")).toBeVisible();
    expect(silver.getByText("$43.29")).toBeVisible();
    for (const [card, metal, units, estimate] of [
      [gold, "Gold", "₹/10g", "₹1,28,376.38"],
      [silver, "Silver", "₹/kg", "₹1,48,453.95"],
    ]) {
      expect(card.getByText("INR estimate · ex-GST")).toBeVisible();
      expect(card.getByText(estimate + " " + units)).toBeVisible();
      expect(card.getByText(units + " · before GST and making charges")).toBeVisible();
      const link = card.getByRole("link", { name: "IBJA " + metal + " 999 PM rate" });
      expect(link).toHaveAttribute("href", "https://www.ibjarates.com/");
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    expect(screen.getAllByText("Indian benchmark")).toHaveLength(2);
  });

  it("keeps source links available without inventing prices when the quote feed fails", async () => {
    fetchApi.mockRejectedValue(new Error("offline"));
    renderPage();
    expect(await screen.findByText("Quote feed unavailable")).toBeVisible();
    expect(screen.getAllByRole("link", { name: /IBJA (Gold|Silver) 999 PM rate/ })).toHaveLength(2);
    expect(screen.queryByText("INR estimate · ex-GST")).not.toBeInTheDocument();
    expect(screen.getAllByText("Quote unavailable")).toHaveLength(8);
  });
});
