import { useState, useEffect } from 'react';

export const THEMES = [
  { id: 'midnight', label: 'Midnight Focus', code: 'MID', icon: '☾' },
  { id: 'amber',    label: 'Bloomberg Amber', code: 'AMB', icon: '◈' },
  { id: 'oled',     label: 'OLED Obsidian',  code: 'OLD', icon: '◼' },
];

export function useTheme() {
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('imt-theme');
    // Map legacy 'dark' or 'light' to midnight
    if (!saved || saved === 'dark' || saved === 'light') {
      return 'midnight';
    }
    return saved;
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('imt-theme', theme);
  }, [theme]);

  const cycleTheme = () => {
    setTheme((prev) => {
      const idx = THEMES.findIndex((t) => t.id === prev);
      const nextIdx = (idx + 1) % THEMES.length;
      return THEMES[nextIdx].id;
    });
  };

  const currentThemeConfig = THEMES.find((t) => t.id === theme) || THEMES[0];

  return {
    theme,
    setTheme,
    cycleTheme,
    currentThemeConfig,
    themes: THEMES,
    isDark: true,
  };
}
