import React from "react";

/**
 * Tiny Terminal Badge - Calm Editorial System
 * Theme-aware high-visibility badge matching institutional editorial terminals.
 * Muted semantic market palette with soft tints.
 */
const TONE_CLASSES = {
  green:     "text-market-bullish bg-market-bullish-bg border-market-bullish/20",
  bullish:   "text-market-bullish bg-market-bullish-bg border-market-bullish/20",
  red:       "text-market-bearish bg-market-bearish-bg border-market-bearish/20",
  bearish:   "text-market-bearish bg-market-bearish-bg border-market-bearish/20",
  defensive: "text-market-bearish bg-market-bearish-bg border-market-bearish/20",
  yellow:    "text-market-neutral bg-market-neutral-bg border-market-neutral/20",
  amber:     "text-market-neutral bg-market-neutral-bg border-market-neutral/20",
  neutral:   "text-market-neutral bg-market-neutral-bg border-market-neutral/20",
  watch:     "text-market-neutral bg-market-neutral-bg border-market-neutral/20",
  blue:      "text-accent-blue bg-blue-500/10 border-blue-500/20",
  teal:      "text-accent-teal bg-teal-500/10 border-teal-500/20",
  purple:    "text-accent-purple bg-purple-500/10 border-purple-500/20",
  grey:      "text-text-muted bg-surface-inset border-border-subtle",
  muted:     "text-text-muted bg-surface-inset border-border-subtle",
};

export default function Badge({ children, tone = "green", color, className = "" }) {
  const key = (color || tone || "green").toLowerCase();
  const toneClass = TONE_CLASSES[key] || TONE_CLASSES.green;

  return (
    <span
      className={`inline-flex items-center justify-center rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider border transition-colors ${toneClass} ${className}`}
    >
      {children}
    </span>
  );
}
