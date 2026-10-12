import React from "react";

/**
 * Institutional Terminal Panel
 * Strict charcoal background, 1px subtle border, sharp 2px radius, zero glassmorphism.
 */
export default function Card({ children, className = "", style = {}, alt = false, inset = false }) {
  const bg = inset
    ? "var(--surface-l3-inset)"
    : alt
    ? "var(--bg-panel-alt)"
    : "var(--surface-l2-workspace)";

  return (
    <div
      className={`border border-[var(--border-default)] ${className}`}
      style={{
        background: bg,
        borderRadius: "2px",
        padding: "12px 14px",
        transition: "border-color 100ms ease, background-color 100ms ease",
        ...style,
      }}
    >
      {children}
    </div>
  );
}
