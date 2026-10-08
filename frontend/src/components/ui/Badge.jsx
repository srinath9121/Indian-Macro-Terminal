import React from "react";

/**
 * Tiny Terminal Badge
 * Theme-aware high-visibility badge matching institutional terminals.
 */
const TONE_CLASSES = {
  green:     "text-[#10b981] bg-[#10b981]/10 border-[#10b981]/25",
  bullish:   "text-[#10b981] bg-[#10b981]/10 border-[#10b981]/25",
  red:       "text-[#f43f5e] bg-[#f43f5e]/10 border-[#f43f5e]/25",
  defensive: "text-[#f43f5e] bg-[#f43f5e]/10 border-[#f43f5e]/25",
  yellow:    "text-[#f59e0b] bg-[#f59e0b]/10 border-[#f59e0b]/25",
  amber:     "text-[#f59e0b] bg-[#f59e0b]/10 border-[#f59e0b]/25",
  neutral:   "text-[#f59e0b] bg-[#f59e0b]/10 border-[#f59e0b]/25",
  blue:      "text-[#38bdf8] bg-[#38bdf8]/10 border-[#38bdf8]/25",
  teal:      "text-[#0ea5e9] bg-[#0ea5e9]/10 border-[#0ea5e9]/25",
  purple:    "text-[#94a3b8] bg-[#94a3b8]/10 border-[#94a3b8]/25",
  grey:      "text-[#64748b] bg-[#64748b]/10 border-[#64748b]/20",
  muted:     "text-[#64748b] bg-[#64748b]/10 border-[#64748b]/20",
};

export default function Badge({ children, tone = "green", color, className = "" }) {
  const key = (color || tone || "green").toLowerCase();
  const toneClass = TONE_CLASSES[key] || TONE_CLASSES.green;

  return (
    <span
      className={`inline-flex items-center justify-center rounded-[2px] border px-[6px] py-[1.5px] font-mono text-[9px] font-bold uppercase tracking-[0.08em] transition-colors ${toneClass} ${className}`}
    >
      {children}
    </span>
  );
}
