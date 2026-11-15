import React from "react";

/**
 * Institutional Terminal Panel - Calm Editorial System
 * Clean surface separation, 1px subtle neutral border, soft rounded-card radius, zero glassmorphism.
 */
export default function Card({ children, className = "", style = {}, alt = false }) {
  return (
    <div
      className={`bg-surface border border-border-subtle rounded-card p-4 shadow-card transition-colors duration-150 ${className}`}
      style={{
        background: alt ? "var(--bg-panel-alt)" : "var(--bg-card)",
        ...style,
      }}
    >
      {children}
    </div>
  );
}
