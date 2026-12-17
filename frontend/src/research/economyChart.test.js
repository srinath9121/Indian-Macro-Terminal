import { expect, it } from "vitest";
import { dayNumber, percentAxis, plottedPath, spacedLabels } from "./economyChart.mjs";

it("keeps the zoomed rate labels at exact quarter-point intervals and all values within the axis", () => {
  const axis = percentAxis([5.25, 5.5, 6], true);
  expect(axis).toEqual({ low: 5, high: 6.25, ticks: [5, 5.25, 5.5, 5.75, 6, 6.25] });
  expect(percentAxis([0], true).ticks).toHaveLength(3);
});

it("preserves zero for quarterly bars and mixed-sign inflation", () => {
  expect(percentAxis([7.8, 7.9], false).low).toBe(0);
  expect(percentAxis([-0.3, 9.04], false).ticks).toContain(0);
});

it("retains boundary labels while omitting middle labels that would overlap", () => {
  const items = [["a", "a"], ["b", "b"], ["c", "c"], ["d", "d"]];
  const x = d => ({ a: 40, b: 105, c: 190, d: 280 })[d];
  expect(spacedLabels(items, x, 92).map(([d]) => d)).toEqual(["a", "d"]);
  expect(spacedLabels(items, x, 86).map(([d]) => d)).toEqual(["a", "c", "d"]);
});

it("does not draw missing months, but keeps repo rates flat between decisions", () => {
  const rows = [{ period: "2026-01-31", value: 5 }, { period: "2026-03-31", value: 6 },
    { period: "2026-04-30", value: 7 }];
  const x = (date) => dayNumber(date) - dayNumber(rows[0].period);
  expect(plottedPath(rows, "line", x, Number)).toBe("M 0 5 M 59 6 L 89 7");
  expect(plottedPath(rows, "step", x, Number)).toBe("M 0 5 H 59 V 6 H 89 V 7");
});
