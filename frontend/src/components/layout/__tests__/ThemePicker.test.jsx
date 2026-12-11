import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ThemePicker from "../ThemePicker";
import { normalizeTheme } from "../../../hooks/useTheme";

afterEach(() => {
  cleanup();
  localStorage.removeItem("imt-theme");
  delete document.documentElement.dataset.theme;
  vi.restoreAllMocks();
});

describe("Terminal themes", () => {
  it("migrates legacy choices and handles unknown saved values", () => {
    expect(normalizeTheme("amber")).toBe("paper");
    expect(normalizeTheme("oled")).toBe("midnight");
    expect(normalizeTheme("light")).toBe("daylight");
    expect(normalizeTheme("unknown")).toBe("midnight");
  });

  it("lets someone choose an exact theme and retains it when the header remounts", () => {
    const view = render(<ThemePicker />);
    const trigger = screen.getByRole("button", { name: "Theme: Midnight" });
    fireEvent.click(trigger);
    const group = screen.getByRole("group", { name: "Choose a theme" });
    expect(group).toBeVisible();
    const active = screen.getByRole("button", { name: "Midnight" });
    expect(active).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Daylight" }));
    expect(localStorage.getItem("imt-theme")).toBe("daylight");
    expect(document.documentElement).toHaveAttribute("data-theme", "daylight");
    expect(screen.getByRole("button", { name: "Theme: Daylight" })).toHaveFocus();
    view.unmount();
    render(<ThemePicker />);
    expect(screen.getByRole("button", { name: "Theme: Daylight" })).toBeInTheDocument();
  });

  it("returns keyboard focus on Escape without changing the theme", () => {
    render(<ThemePicker />);
    const trigger = screen.getByRole("button", { name: "Theme: Midnight" });
    fireEvent.click(trigger);
    fireEvent.keyDown(document.activeElement, { key: "Escape" });
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("group", { name: "Choose a theme" })).not.toBeInTheDocument();
  });
});
