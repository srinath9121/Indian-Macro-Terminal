import React from "react";

/**
 * Institutional Terminal Panel
 * Strict charcoal background, 1px subtle border, sharp 2px radius, zero glassmorphism.
 */
export default function Card({ children, className = "", style = {}, alt = false }) {
  return (
    <div
      className={`border border-[var(--border-default)] transition-colors duration-150 ${className}`}
      style={{
        background: alt ? "var(--card-alt)" : "var(--card)",
        borderRadius: "2px",
        padding: "12px 14px",
        ...style,
      }}
    >
      {children}
    </div>
  );
}
