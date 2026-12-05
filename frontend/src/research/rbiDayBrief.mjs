export const closes = [
  { date: "6 Feb 2025", file: "06022025", bank: 50382.10, market: 23603.35 },
  { date: "7 Feb 2025", file: "07022025", bank: 50158.85, market: 23559.95 },
  { date: "14 Feb 2025", file: "14022025", bank: 49099.45, market: 22929.25 },
];
export const periods = [
  ["Decision day", closes[0], closes[1]],
  ["Next five trading sessions", closes[1], closes[2]],
];
const change = (start, end) => 100 * (end / start - 1);

export function relativeReturns(start, end) {
  const bank = change(start.bank, end.bank);
  const market = change(start.market, end.market);
  return { bank, market, gap: bank - market };
}
