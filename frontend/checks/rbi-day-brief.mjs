import assert from "node:assert/strict";
import { periods, relativeReturns } from "../src/research/rbiDayBrief.mjs";

assert.deepEqual(periods.map(([, start, end]) => [start.file, end.file]),
  [["06022025", "07022025"], ["07022025", "14022025"]]);
assert.deepEqual(periods.map(([, start, end]) => {
  const { bank, market, gap } = relativeReturns(start, end);
  return [bank, market, gap].map(value => value.toFixed(2));
}), [["-0.44", "-0.18", "-0.26"], ["-2.11", "-2.68", "0.56"]]);
assert.deepEqual(relativeReturns({ bank: 100, market: 100 }, { bank: 100, market: 100 }),
  { bank: 0, market: 0, gap: 0 });
