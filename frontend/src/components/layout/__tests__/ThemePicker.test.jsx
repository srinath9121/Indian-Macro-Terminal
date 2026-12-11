import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ThemePicker from "../ThemePicker";
import { loadTheme, normalizeTheme } from "../../../hooks/useTheme";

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
    expect(normalizeTheme("unknown")).toBe("daylight");
  });

  it("applies Daylight on a fresh visit", () => {
    expect(loadTheme()).toBe("daylight");
    render(<ThemePicker />);
    expect(screen.getByRole("button", { name: "Theme: Daylight" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("data-theme", "daylight");
  });

  it("keeps a saved Paper preference on upgrade", () => {
    localStorage.setItem("imt-theme", "paper");
    render(<ThemePicker />);
    expect(screen.getByRole("button", { name: "Theme: Paper" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("data-theme", "paper");
  });

  it("defaults to Daylight when stored preferences are inaccessible", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("Storage blocked"); });
    expect(loadTheme()).toBe("daylight");
  });

  it("lets someone choose an exact theme and retains it when the header remounts", () => {
    const view = render(<ThemePicker />);
    const trigger = screen.getByRole("button", { name: "Theme: Daylight" });
    fireEvent.click(trigger);
    const group = screen.getByRole("group", { name: "Choose a theme" });
    expect(group).toBeVisible();
    const active = screen.getByRole("button", { name: "Daylight" });
    expect(active).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Midnight" }));
    expect(localStorage.getItem("imt-theme")).toBe("midnight");
    expect(document.documentElement).toHaveAttribute("data-theme", "midnight");
    expect(screen.getByRole("button", { name: "Theme: Midnight" })).toHaveFocus();
    view.unmount();
    render(<ThemePicker />);
    expect(screen.getByRole("button", { name: "Theme: Midnight" })).toBeInTheDocument();
  });

  it("returns keyboard focus on Escape without changing the theme", () => {
    render(<ThemePicker />);
    const trigger = screen.getByRole("button", { name: "Theme: Daylight" });
    fireEvent.click(trigger);
    fireEvent.keyDown(document.activeElement, { key: "Escape" });
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("group", { name: "Choose a theme" })).not.toBeInTheDocument();
  });
});
