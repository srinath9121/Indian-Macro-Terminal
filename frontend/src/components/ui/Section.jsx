import React from "react";

/**
 * Section — matches monolith: card with header row & action buttons
 */
export default function Section({ title, children, action, actionLabel = "View All", className = "", actionNode, style = {} }) {
  return (
    <div
      className={`border border-[var(--border-default)] ${className}`}
      style={{
        background: "var(--surface-l2-workspace)",
        borderRadius: "2px",
        padding: "12px 14px",
        transition: "border-color 100ms ease",
        ...style,
      }}
    >
      <div className="mb-3 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
        <div style={{ fontFamily: "var(--mono)", fontSize: 10, fontWeight: 700, letterSpacing: "0.06em", color: "var(--text-secondary)", textTransform: "uppercase" }}>
          {title}
        </div>
        {actionNode ? (
          actionNode
        ) : action ? (
          <button
            onClick={action}
            className="border-none bg-transparent font-mono text-[9.5px] text-[var(--accent-teal)] cursor-pointer hover:underline font-semibold rounded-[2px] px-1 py-0.5 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--border-focus)]"
          >
            {actionLabel}
          </button>
        ) : null}
      </div>
      {children}
    </div>
  );
}
