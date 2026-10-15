import React from "react";

/**
 * Section — matches monolith: card with header row & action buttons
 */
export default function Section({ title, children, action, actionLabel = "View All", className = "", actionNode, style = {} }) {
  return (
    <div
      className={`border border-[var(--border-default)] transition-colors duration-150 ${className}`}
      style={{
        background: "var(--bg-card)",
        borderRadius: "2px",
        padding: "12px 14px",
        ...style,
      }}
    >
      <div className="mb-3 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
        <div style={{ fontFamily: "var(--sans)", fontSize: 10.5, fontWeight: 650, letterSpacing: "0.04em", color: "var(--text-secondary)", textTransform: "uppercase" }}>
          {title}
        </div>
        {actionNode ? (
          actionNode
        ) : action ? (
          <button
            onClick={action}
            style={{ fontFamily: "var(--sans)" }}
            className="border-none bg-transparent text-[10px] text-[var(--accent-teal)] cursor-pointer hover:underline font-semibold"
          >
            {actionLabel}
          </button>
        ) : null}
      </div>
      {children}
    </div>
  );
}
