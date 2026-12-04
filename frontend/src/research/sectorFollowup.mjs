// Select from all same-day observations before looking at any outcomes.
const indiaDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
});

export function sectorFollowup(rows) {
  const leaders = new Map();
  for (const row of rows) {
    const stamp = Date.parse(row.recorded_at);
    if (!Number.isFinite(stamp) || indiaDay.format(stamp) !== row.session ||
        !Number.isFinite(row.residual) || row.residual === 0) continue;
    const current = leaders.get(row.session);
    const size = Math.abs(row.residual);
    if (!current || size > Math.abs(current.residual) ||
        (size === Math.abs(current.residual) && row.symbol < current.symbol)) {
      leaders.set(row.session, row);
    }
  }
  const selected = [...leaders.values()].sort((a, b) => b.session.localeCompare(a.session));
  const settled = selected.filter(row => Number.isFinite(row.outcome?.excess));
  const reversed = settled.filter(row => Math.sign(row.residual) * row.outcome.excess < 0).length;
  return { settled, reversed, pending: selected.length - settled.length };
}
