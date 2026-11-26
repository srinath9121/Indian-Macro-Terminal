import React, { useEffect, useRef, useCallback, forwardRef, useImperativeHandle } from "react";

export const SakugaInput = forwardRef(function SakugaInput({
  id,
  label = "",
  placeholder = "",
  type = "text",
  value = "",
  name,
  onChange,
  onInput,
  onKeyDown,
  style,
  className = "",
}, forwardedRef) {
  const ref = useRef(null);

  useImperativeHandle(forwardedRef, () => ({
    focus: () => {
      const inner = ref.current?.shadowRoot?.querySelector("input");
      if (inner) inner.focus();
      else ref.current?.focus?.();
    },
    get value() { return ref.current?.value ?? ""; },
    set value(v) { if (ref.current) ref.current.value = v; },
  }), []);

  useEffect(() => {
    if (ref.current && ref.current.value !== value) {
      ref.current.value = value ?? "";
    }
  }, [value]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const handleInput = () => {
      const val = el.value ?? "";
      onInput?.(val);
      onChange?.(val);
    };
    const handleChange = () => {
      onChange?.(el.value ?? "");
    };
    const handleKeyDown = (e) => {
      onKeyDown?.(e);
    };
    el.addEventListener("input", handleInput);
    el.addEventListener("change", handleChange);
    el.addEventListener("keydown", handleKeyDown);
    return () => {
      el.removeEventListener("input", handleInput);
      el.removeEventListener("change", handleChange);
      el.removeEventListener("keydown", handleKeyDown);
    };
  }, [onInput, onChange, onKeyDown]);

  return (
    <sakuga-input
      ref={ref}
      id={id}
      label={label}
      placeholder={placeholder}
      type={type}
      name={name}
      class={className}
      style={style}
    />
  );
});

export function SakugaProgress({ label = "Loading", progress = 0, onDone, className = "" }) {
  const ref = useRef(null);

  useEffect(() => {
    if (ref.current && typeof ref.current.set === "function") {
      ref.current.set(progress);
    }
  }, [progress]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !onDone) return;
    const handler = () => onDone();
    el.addEventListener("sakuga:done", handler);
    return () => el.removeEventListener("sakuga:done", handler);
  }, [onDone]);

  const reset = useCallback(() => {
    if (ref.current && typeof ref.current.reset === "function") {
      ref.current.reset();
    }
  }, []);

  return (
    <sakuga-progress ref={ref} label={label} class={className} />
  );
}

export function SakugaTabs({ label = "Tabs", value, options = [], onChange, className = "" }) {
  const ref = useRef(null);
  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));

  useEffect(() => {
    const sync = () => {
      if (ref.current && ref.current.selected !== selectedIndex) {
        ref.current.selected = selectedIndex;
      }
    };
    sync();
    const raf = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(raf);
  }, [selectedIndex]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !onChange) return;
    const handler = (e) => {
      const val = e.detail?.value;
      if (val !== undefined) onChange(val, e);
    };
    el.addEventListener("change", handler);
    return () => el.removeEventListener("change", handler);
  }, [onChange]);

  return (
    <sakuga-tabs ref={ref} label={label} selected={selectedIndex} class={className}>
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </sakuga-tabs>
  );
}

export function SakugaButton({ children, onClick, disabled = false, variant = "default", className = "", title }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !onClick) return;
    const handler = (e) => {
      if (!disabled) onClick(e);
    };
    el.addEventListener("click", handler);
    return () => el.removeEventListener("click", handler);
  }, [onClick, disabled]);

  return (
    <sakuga-button
      ref={ref}
      variant={variant}
      disabled={disabled ? "" : undefined}
      class={className}
      title={title}
    >
      {children}
    </sakuga-button>
  );
}

export function SakugaSwitch({ checked = false, onChange, disabled = false, children, className = "" }) {
  const ref = useRef(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.checked = Boolean(checked);
    }
  }, [checked]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !onChange) return;
    const handler = (e) => onChange(Boolean(e.detail?.checked), e);
    el.addEventListener("change", handler);
    return () => el.removeEventListener("change", handler);
  }, [onChange]);

  return (
    <sakuga-switch
      ref={ref}
      checked={checked ? "" : undefined}
      disabled={disabled ? "" : undefined}
      class={className}
    >
      {children}
    </sakuga-switch>
  );
}

export function SakugaSlider({ value = 0, min = 0, max = 100, step = 1, onChange, onInput, className = "" }) {
  const ref = useRef(null);

  useEffect(() => {
    if (ref.current && Number(ref.current.value) !== Number(value)) {
      ref.current.value = value;
    }
  }, [value]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const handleInput = (e) => onInput?.(Number(e.detail?.value ?? el.value), e);
    const handleChange = (e) => onChange?.(Number(e.detail?.value ?? el.value), e);
    el.addEventListener("input", handleInput);
    el.addEventListener("change", handleChange);
    return () => {
      el.removeEventListener("input", handleInput);
      el.removeEventListener("change", handleChange);
    };
  }, [onInput, onChange]);

  return (
    <sakuga-slider
      ref={ref}
      value={value}
      min={min}
      max={max}
      step={step}
      class={className}
    />
  );
}
