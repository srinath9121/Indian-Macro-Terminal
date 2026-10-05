import { useEffect, useRef, useState } from "react";

/**
 * useTickFlash — returns "tick-up" | "tick-down" | "" for ~700ms after a value changes.
 * The class re-triggers its CSS animation on every change by toggling a key.
 */
export function useTickFlash(value) {
  const prev = useRef(value);
  const [state, setState] = useState({ cls: "", key: 0 });

  useEffect(() => {
    const a = Number(prev.current);
    const b = Number(value);
    if (Number.isFinite(a) && Number.isFinite(b) && a !== b) {
      setState((s) => ({ cls: b > a ? "tick-up" : "tick-down", key: s.key + 1 }));
      const t = setTimeout(() => setState((s) => ({ ...s, cls: "" })), 720);
      prev.current = value;
      return () => clearTimeout(t);
    }
    prev.current = value;
  }, [value]);

  return state;
}

/**
 * TickValue — renders a number that flashes green/red briefly when it changes.
 * No count-up tweening: the new value is shown immediately and exactly.
 */
export default function TickValue({ value, format = (v) => v, style, className = "" }) {
  const { cls, key } = useTickFlash(value);
  return (
    <span
      key={key}
      className={`${cls} ${className}`}
      style={{ padding: "0 2px", margin: "0 -2px", borderRadius: 1, fontVariantNumeric: "tabular-nums", ...style }}
    >
      {format(value)}
    </span>
  );
}
