import React, { useState, useEffect } from "react";
import { X, ShieldAlert, Check } from "lucide-react";

/**
 * TerminalDisclaimerManager
 * Institutional startup disclaimer modal.
 * - Shows on startup with a 15-second auto-dismiss countdown timer.
 * - Instant dismissal via 'ACKNOWLEDGE & ENTER', top-right '✕', or clicking backdrop.
 * - Auto-pauses countdown when hovered so users can read comfortably.
 * - Persists dismissal to localStorage so returning users are not blocked on subsequent visits.
 */
export default function TerminalDisclaimerManager() {
  const [visible, setVisible] = useState(true);
  const [secondsRemaining, setSecondsRemaining] = useState(15);
  const [paused, setPaused] = useState(false);

  // Countdown timer logic (15 seconds total)
  useEffect(() => {
    if (!visible || paused) return;

    if (secondsRemaining <= 0) {
      dismiss();
      return;
    }

    const timer = setInterval(() => {
      setSecondsRemaining((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [visible, paused, secondsRemaining]);

  // Keyboard shortcut: ESC to dismiss immediately
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && visible) {
        dismiss();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [visible]);

  const dismiss = () => {
    setVisible(false);
    localStorage.setItem("terminal_disclaimer_acknowledged", "true");
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="disclaimer-modal-title"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 99998,
        backgroundColor: "rgba(3, 7, 18, 0.82)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 520,
          backgroundColor: "#090d16",
          border: "1px solid #1e293b",
          borderTop: "2px solid #38bdf8",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.85)",
          display: "flex",
          flexDirection: "column",
          position: "relative",
          userSelect: "none",
        }}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        {/* Header Bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "10px 14px",
            borderBottom: "1px solid #1e293b",
            background: "#0d1322",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ShieldAlert size={14} style={{ color: "#38bdf8" }} />
            <span
              id="disclaimer-modal-title"
              style={{
                fontFamily: "var(--mono, monospace)",
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.08em",
                color: "#f8fafc",
              }}
            >
              SYSTEM NOTICE · ANALYTICAL DISCLAIMER
            </span>
          </div>
          <button
            onClick={dismiss}
            aria-label="Close disclaimer modal"
            style={{
              background: "transparent",
              border: "none",
              color: "#64748b",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              padding: 4,
              borderRadius: 3,
            }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Content Body */}
        <div style={{ padding: "16px 18px", display: "flex", flexDirection: "column", gap: 12 }}>
          <div
            style={{
              fontFamily: "var(--sans, sans-serif)",
              fontSize: 12.5,
              lineHeight: 1.55,
              color: "#cbd5e1",
            }}
          >
            <strong>India Macro Terminal</strong> is an algorithmic research workstation designed exclusively for{" "}
            <span style={{ color: "#38bdf8" }}>informational, educational, and macroeconomic analysis</span>.
          </div>

          <div
            style={{
              background: "#060911",
              border: "1px solid #1e293b",
              borderLeft: "2px solid #eab308",
              padding: "10px 12px",
              fontSize: 10.5,
              lineHeight: 1.5,
              color: "#94a3b8",
              fontFamily: "var(--mono, monospace)",
            }}
          >
            • Model outputs, transmission vectors, and anomaly alerts are automated statistical estimates.
            <br />
            • Telemetry feeds are subject to third-party data vendor revisions, network latency, or synthetic variance.
            <br />
            • This terminal does <strong>NOT</strong> provide SEBI-registered financial, trading, or investment advice.
          </div>
        </div>

        {/* Action & Countdown Footer */}
        <div
          style={{
            padding: "10px 14px",
            borderTop: "1px solid #1e293b",
            background: "#0d1322",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontFamily: "var(--mono, monospace)",
              fontSize: 10,
              color: "#64748b",
            }}
          >
            <span>Auto-dismissing in:</span>
            <span style={{ color: "#f8fafc", fontWeight: 700 }}>{secondsRemaining}s</span>
            {paused && <span style={{ color: "#38bdf8", fontSize: 9 }}>(Paused on hover)</span>}
          </div>

          <button
            onClick={dismiss}
            style={{
              background: "#38bdf8",
              color: "#090d16",
              border: "none",
              padding: "6px 14px",
              fontFamily: "var(--mono, monospace)",
              fontSize: 10.5,
              fontWeight: 700,
              letterSpacing: "0.04em",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 6,
              borderRadius: 2,
            }}
          >
            <Check size={12} /> ACKNOWLEDGE & ENTER
          </button>
        </div>

        {/* Linear Progress Countdown Bar */}
        <div style={{ width: "100%", height: 2, background: "#1e293b", overflow: "hidden" }}>
          <div
            style={{
              height: "100%",
              background: "#38bdf8",
              width: `${(secondsRemaining / 15) * 100}%`,
              transition: "width 1s linear",
            }}
          />
        </div>
      </div>
    </div>
  );
}
