import React from "react";

/**
 * Section — Calm Editorial System
 * Structured card with clear editorial header, subtitle, and action buttons.
 */
export default function Section({ title, subtitle, children, action, actionLabel = "View All", className = "", actionNode, style = {} }) {
  return (
    <div
      className={`bg-surface border border-border-subtle rounded-card p-4 shadow-card transition-colors duration-150 ${className}`}
      style={{
        background: "var(--bg-card)",
        ...style,
      }}
    >
      <div className="mb-3 flex items-center justify-between border-b border-border-subtle pb-2.5">
        <div>
          <div className="font-sans text-xs font-semibold tracking-wider text-text-primary uppercase">
            {title}
          </div>
          {subtitle && (
            <div className="text-[11px] text-text-muted mt-0.5">
              {subtitle}
            </div>
          )}
        </div>
        {actionNode ? (
          actionNode
        ) : action ? (
          <button
            onClick={action}
            className="border-none bg-transparent text-xs text-accent-teal hover:underline font-semibold cursor-pointer"
          >
            {actionLabel}
          </button>
        ) : null}
      </div>
      {children}
    </div>
  );
}
