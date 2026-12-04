import assert from "node:assert/strict";
import { sectorFollowup } from "../src/research/sectorFollowup.mjs";

const row = (symbol, residual, excess, day = "2026-12-01") => ({
  symbol, residual, session: day, recorded_at: day + "T14:00:00Z",
  outcome: excess === undefined ? undefined : { excess },
});
const pending = row("A", -3);
const smaller = row("B", 1, -2);
assert.deepEqual(sectorFollowup([smaller, pending]), { settled: [], reversed: 0, pending: 1 });
const flat = row("A", -3, 0);
const reversal = row("C", 2, -1, "2026-12-02");
const tied = row("Z", 3, 2);
const late = { ...pending, residual: 99, recorded_at: "2026-12-01T20:00:00Z" };
const expected = { settled: [reversal, flat], reversed: 1, pending: 0 };
assert.deepEqual(sectorFollowup([late, tied, reversal, flat]), expected);
assert.deepEqual(sectorFollowup([flat, reversal, tied, late]), expected);
