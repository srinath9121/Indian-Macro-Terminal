import React from "react";

/**
 * Institutional Terminal Panel - Calm Editorial System
 * Clean surface separation, 1px subtle neutral border, soft rounded-card radius, zero glassmorphism.
 */
export default function Card({ children, className = "", style = {}, alt = false }) {
  return (
    <div
      className={`terminal-surface p-4 ${className}`}
      style={{
        background: alt ? "var(--bg-panel-alt)" : "var(--bg-card)",
        ...style,
      }}
    >
      {children}
    </div>
  );
}
