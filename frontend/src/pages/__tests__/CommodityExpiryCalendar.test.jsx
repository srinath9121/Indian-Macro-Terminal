import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import CommodityExpiryCalendar from "../CommodityExpiryCalendar";
import { MCX_EXPIRIES, COMMODITY_GROUPS } from "../../services/mcxExpiries";
const Icon = () => <svg aria-hidden="true" />;
describe("MCX expiry calendar", () => {
  beforeEach(() => vi.setSystemTime(new Date("2026-12-24T21:30:00+05:30")));
  afterEach(() => vi.useRealTimers());
  it("shows published option dates and labels missing coverage", () => {
    render(<CommodityExpiryCalendar Symbol={Icon} />);
    const agenda = screen.getByRole("complementary", {name:"Expiry dates"});
    expect(within(agenda).getByRole("link", {name:"Silver"})).toHaveAttribute("href", expect.stringContaining("mcxindia.com/docs/"));
    expect(within(agenda).getByRole("link", {name:"Gold Mini"})).toBeVisible();
    expect(within(agenda).getByText(/No recorded expiries/)).toBeVisible();
    expect(screen.getByText(/Missing dates do not mean no expiry/)).toBeVisible();
    expect(screen.getByRole("button", {name:/28 December 2026, 2 recorded expiries/})).toBeVisible();
  });
  it("switches futures, month, filters and reset", () => {
    render(<CommodityExpiryCalendar Symbol={Icon} />);
    const agenda = screen.getByRole("complementary", {name:"Expiry dates"});
    fireEvent.change(screen.getByRole("combobox", {name:"Contract type"}), {target:{value:"Futures"}});
    expect(within(agenda).getByRole("link", {name:"Natural Gas"})).toBeVisible();
    fireEvent.click(screen.getByRole("button", {name:"Next month"}));
    expect(within(agenda).getByRole("link", {name:"Crude Oil"})).toBeVisible();
    fireEvent.click(screen.getByRole("button", {name:"All Commodities"}));
    fireEvent.click(screen.getByRole("button", {name:"Clear all"}));
    fireEvent.click(screen.getByRole("checkbox", {name:"Gold"}));
    fireEvent.click(screen.getByRole("button", {name:"Apply"}));
    expect(within(agenda).queryByRole("link", {name:"Crude Oil"})).not.toBeInTheDocument();
    expect(within(agenda).getByRole("link", {name:"Gold Mini"})).toBeVisible();
    fireEvent.click(screen.getByRole("button", {name:/5 January 2027, 1 recorded expiry/}));
    expect(within(agenda).getByText(/January 2027/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", {name:"Reset"}));
    expect(screen.getByRole("combobox", {name:"Contract type"})).toHaveValue("Options");
    expect(within(agenda).getByRole("link", {name:"Silver"})).toBeVisible();
  });
  it("contains unique dates and official documentary sources, no prices", () => {
    expect(new Set(MCX_EXPIRIES.map(e => e.type + e.date + e.name)).size).toBe(MCX_EXPIRIES.length);
    for (const e of MCX_EXPIRIES) {
      expect(COMMODITY_GROUPS).toContain(e.group);
      expect(e.source).toMatch(/^https:\/\/www\.(mcxindia|mcxccl)\.com\/docs\//);
      expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e).not.toHaveProperty("price");
    }
  });
});
