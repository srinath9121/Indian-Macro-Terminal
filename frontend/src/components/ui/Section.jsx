import React from "react";

/**
 * Section — Calm Editorial System
 * Structured card with clear editorial header, subtitle, and action buttons.
 */
export default function Section({ title, subtitle, children, action, actionLabel = "View All", className = "", actionNode, style = {} }) {
  return (
    <div
      className={`terminal-surface p-4 ${className}`}
      style={{
        background: "var(--bg-card)",
        ...style,
      }}
    >
      <div className="mb-3 flex items-center justify-between border-b border-border-subtle pb-2.5">
        <div>
          <div className="terminal-section-title">
            {title}
          </div>
          {subtitle && (
            <div className="terminal-section-subtitle">
              {subtitle}
            </div>
          )}
        </div>
        {actionNode ? (
          actionNode
        ) : action ? (
          <button data-terminal-control="quiet" type="button"
            onClick={action}
          >
            {actionLabel}
          </button>
        ) : null}
      </div>
      {children}
    </div>
  );
}
