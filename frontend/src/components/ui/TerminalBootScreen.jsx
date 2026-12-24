import React, { useState, useEffect, useRef } from "react";

/** Interface transition only. Feed status is reported by the live layout. */
const BOOT_STAGES = [
  { key: "prepare", label: "Preparing interface", weight: 0.10 },
  { key: "display", label: "Loading navigation", weight: 0.30 },
  { key: "charts", label: "Preparing charts", weight: 0.25 },
  { key: "research", label: "Opening research tools", weight: 0.20 },
  { key: "render", label: "Displaying workspace", weight: 0.10 },
  { key: "ready", label: "Interface ready", weight: 0.05 },
];

const LOG_LINES = [
  "India Macro Terminal",
  "Economic releases and market research",
  "Dated sources and saved observations",
  "Data availability is shown on each page",
  "Opening your workspace",
];

export default function TerminalBootScreen({ onReady }) {
  const [progress, setProgress] = useState(0);
  const [stageIdx, setStageIdx] = useState(0);
  const [logIdx, setLogIdx] = useState(0);
  const [fading, setFading] = useState(false);
  const [done, setDone] = useState(false);
  const progressRef = useRef(null);
  const timerRef = useRef(null);

  // Animate interface progress; no API status is inferred.
  useEffect(() => {
    let cumulative = 0;
    let stage = 0;
    const advance = () => {
      if (stage >= BOOT_STAGES.length) return;
      cumulative += BOOT_STAGES[stage].weight;
      setProgress(Math.min(cumulative, 1));
      setStageIdx(stage);
      stage++;
      if (stage < BOOT_STAGES.length) {
        const delay = 400 + Math.random() * 600;
        timerRef.current = setTimeout(advance, delay);
      }
    };
    // Start after a short delay for the initial render
    timerRef.current = setTimeout(advance, 300);
    return () => clearTimeout(timerRef.current);
  }, []);

  // Tick log lines with staggered timing
  useEffect(() => {
    if (logIdx >= LOG_LINES.length) return;
    const delay = 180 + Math.random() * 250;
    const t = setTimeout(() => setLogIdx((i) => i + 1), delay);
    return () => clearTimeout(t);
  }, [logIdx]);

  // Set progress on the sakuga element
  useEffect(() => {
    if (progressRef.current && typeof progressRef.current.set === "function") {
      progressRef.current.set(progress);
    }
  }, [progress]);

  // Listen for sakuga:done
  useEffect(() => {
    const el = progressRef.current;
    if (!el) return;
    const handler = () => {
      setFading(true);
      setTimeout(() => {
        setDone(true);
        onReady?.();
      }, 600);
    };
    el.addEventListener("sakuga:done", handler);
    return () => el.removeEventListener("sakuga:done", handler);
  }, [onReady]);

  // Safety timeout — force ready after 12s even if APIs fail
  useEffect(() => {
    const t = setTimeout(() => {
      if (!done) {
        setProgress(1);
        if (progressRef.current?.set) progressRef.current.set(1, true);
      }
    }, 12000);
    return () => clearTimeout(t);
  }, [done]);

  if (done) return null;

  const now = new Date();
  const timeStr = now.toLocaleTimeString("en-IN", { hour12: false, timeZone: "Asia/Kolkata" });
  const dateStr = now.toLocaleDateString("en-IN", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Kolkata" });
  const currentStage = BOOT_STAGES[stageIdx];

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "#06080c",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "'JetBrains Mono', ui-monospace, monospace",
        opacity: fading ? 0 : 1,
        transition: "opacity 0.5s ease-out",
      }}
    >
      {/* Top status bar */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "space-between",
          padding: "12px 20px",
          fontSize: 9,
          letterSpacing: "0.14em",
          color: "#3a4a5c",
          textTransform: "uppercase",
        }}
      >
        <span>INDIA MACRO INTELLIGENCE TERMINAL</span>
        <span>{dateStr} · {timeStr} IST</span>
      </div>

      {/* Scrolling log */}
      <div
        style={{
          width: 420,
          maxWidth: "90vw",
          marginBottom: 32,
          height: 180,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
        }}
      >
        {LOG_LINES.slice(0, logIdx).map((line, i) => {
          const isLatest = i === logIdx - 1;
          return (
            <div
              key={i}
              style={{
                fontSize: 12,
                lineHeight: "21px",
                color: isLatest ? "#62c9b6" : "#81919e",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {line}
            </div>
          );
        })}
      </div>

      {/* Sakuga progress bar */}
      <sakuga-progress
        ref={progressRef}
        label="Opening Indian Macro interface"
        style={{ "--sk-progress-width": "320px" }}
      />

      {/* Stage label */}
      <div
        style={{
          marginTop: 24,
          fontSize: 10,
          letterSpacing: "0.18em",
          color: currentStage.key === "ready" ? "#14b8a6" : "#4a5568",
          textTransform: "uppercase",
          textAlign: "center",
        }}
      >
        {currentStage.label}
      </div>

      {/* Bottom version line */}
      <div
        style={{
          position: "absolute",
          bottom: 16,
          fontSize: 8,
          letterSpacing: "0.1em",
          color: "#1a2430",
          textAlign: "center",
        }}
      >
        India Macro · Interface startup
      </div>
    </div>
  );
}
