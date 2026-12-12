import { useEffect, useId, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import { useTheme } from "../../hooks/useTheme";
import "./theme-picker.css";

export default function ThemePicker() {
  const { theme, setTheme, themes } = useTheme();
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const active = useRef(null);
  const panelId = useId();
  const current = themes.find(option => option.id === theme);
  const changed = useRef(false);

  useEffect(() => {
    if (!open) return;
    active.current?.focus();
    const dismiss = event => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  useEffect(() => {
    if (!changed.current) return;
    changed.current = false;
    const fx = window.SakugaFX;
    if (!fx || !trigger.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const { x, y } = fx.at(trigger.current);
    fx.ticks(x, y, { n: 4, r: 12, len: 7, life: 0.28 });
  }, [theme]);

  function closeAndFocus() {
    setOpen(false);
    trigger.current?.focus();
  }

  function select(id) {
    changed.current = id !== theme;
    setTheme(id);
    closeAndFocus();
  }

  return (
    <div className="theme-chooser" ref={root}
      onKeyDown={event => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          closeAndFocus();
        }
      }}
      onBlur={event => {
        if (open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}>
      <button ref={trigger} type="button" className="terminal-nav-button theme-chooser-trigger"
        aria-label={`Theme: ${current.label}`} title={`Theme: ${current.label}`}
        aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => setOpen(value => !value)}>
        <Palette size={16} strokeWidth={1.75} aria-hidden="true" />
        <span>Theme</span>
      </button>
      {open && (
        <div className="theme-chooser-panel" id={panelId} role="group" aria-label="Choose a theme">
          {themes.map(option => {
            const selected = option.id === theme;
            return <button data-terminal-control="result" key={option.id} type="button" className="theme-chooser-option"
              ref={selected ? active : undefined} aria-label={option.label} aria-describedby={`${panelId}-${option.id}-description`} aria-pressed={selected} onClick={() => select(option.id)}>
              <span className="theme-swatch" data-theme={option.id} aria-hidden="true" />
              <span className="theme-chooser-copy"><strong>{option.label}</strong><small id={`${panelId}-${option.id}-description`}>{option.description}</small></span>
              {selected && <Check size={16} className="theme-chooser-check" aria-hidden="true" />}
            </button>;
          })}
        </div>
      )}
    </div>
  );
}
