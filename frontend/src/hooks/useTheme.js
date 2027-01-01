import { useEffect, useState } from "react";

export const THEMES = [
  { id: "midnight", label: "Midnight", description: "Deep slate for evening research", isDark: true },
  { id: "daylight", label: "Daylight", description: "Cool grey with a restrained blue accent", isDark: false },
  { id: "paper", label: "Paper", description: "Warm off-white for long reads", isDark: false },
];

const storageKey = "imt-theme";
const defaultTheme = "daylight";
const legacy = new Map([["dark", "midnight"], ["light", "daylight"], ["amber", "paper"], ["oled", "midnight"]]);
const known = new Set(THEMES.map(({ id }) => id));

export function normalizeTheme(value) {
  return known.has(value) ? value : legacy.get(value) ?? defaultTheme;
}

export function loadTheme() {
  try { return normalizeTheme(localStorage.getItem(storageKey)); }
  catch { return defaultTheme; }
}

export function applyTheme(value) {
  const theme = normalizeTheme(value);
  const root = document.documentElement;
  root.dataset.theme = theme;
  const color = getComputedStyle(root).getPropertyValue("--bg-base").trim();
  if (color) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
  return theme;
}

export function useTheme() {
  const [theme, setValue] = useState(loadTheme);

  useEffect(() => {
    const selected = applyTheme(theme);
    try { localStorage.setItem(storageKey, selected); } catch {}
    window.SakugaFX?.syncPalette?.();
  }, [theme]);

  return {
    theme,
    setTheme: value => setValue(normalizeTheme(value)),
    themes: THEMES,
  };
}
