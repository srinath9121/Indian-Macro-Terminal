const DAY = 86400000;

export function percentAxis(values, zoom) {
  const smallest = Math.min(...values);
  const largest = Math.max(...values);
  const span = zoom ? largest - smallest : Math.max(0, largest) - Math.min(0, smallest);
  const step = zoom ? Math.max(0.25, Math.ceil(span / 5 / 0.25) * 0.25) : Math.max(1, Math.ceil(span / 5));
  const lo = Math.floor((zoom ? smallest : Math.min(0, smallest)) / step) - (zoom ? 1 : 0);
  const hi = Math.max(lo + 1, Math.ceil((zoom ? largest : Math.max(0, largest)) / step) + (zoom ? 1 : 0));
  const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => (lo + i) * step);
  return { low: ticks[0], high: ticks.at(-1), ticks };
}

export function spacedLabels(periods, x, minimum = 86) {
  if (periods.length < 3) return periods;
  const kept = [periods[0]];
  const last = periods.at(-1);
  for (const next of periods.slice(1, -1)) {
    if (x(next[0]) - x(kept.at(-1)[0]) >= minimum && x(last[0]) - x(next[0]) >= minimum) kept.push(next);
  }
  return [...kept, last];
}

export function dayNumber(day) { return Date.parse(day) / DAY; }
const monthNumber = day => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7));

export function plottedPath(rows, kind, x, y) {
  return rows.map((row, i) => {
    const point = x(row.period) + " " + y(row.value);
    if (!i || (kind === "line" && monthNumber(row.period) - monthNumber(rows[i - 1].period) !== 1)) return "M " + point;
    return kind === "step" ? "H " + x(row.period) + " V " + y(row.value) : "L " + point;
  }).join(" ");
}
