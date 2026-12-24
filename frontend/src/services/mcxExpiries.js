// Selected contract dates from published exchange notices, not quotes or an API.
export const CHECKED_ON = "2026-12-24";
export const COMMODITY_GROUPS = ["Crude Oil", "Natural Gas", "Gold", "Silver", "Copper", "Aluminium", "Zinc", "Electricity", "Nickel"];
const base = "https://www.mcxindia.com/docs/default-source/options/";
const sources = {
  gold: base + "gold-option-december-2026-contract-onwards.pdf",
  goldMini: base + "gold-mini-(100-grams)-options-march-2026-contract-onwardsb02f614857fb64e3bdfdff00007acb35.pdf",
  silver: base + "silver-(30-kilograms)-options-december-2026-contract-onwards62c9b348-a503-41e3-af06-14233630f2c8.pdf",
  silverMini: base + "silver-mini-(5-kilograms)-options-december-2026-contract-onwards.pdf",
  dec: "https://www.mcxccl.com/docs/mcxccllibraries/circulars/english/2026/november/circular-245-2026.pdf",
  jan: "https://www.mcxccl.com/docs/mcxccllibraries/circulars/english/2026/december/circular-272-2026.pdf",
};
const options = [
  ["Gold", "Gold", "gold", ["2026-12-31", "2027-01-29", "2027-02-26", "2027-03-29"]],
  ["Gold Mini", "Gold", "goldMini", ["2026-12-29", "2027-01-29", "2027-02-26"]],
  ["Silver", "Silver", "silver", ["2026-12-28", "2027-01-25", "2027-02-26", "2027-03-25"]],
  ["Silver Mini", "Silver", "silverMini", ["2026-12-28"]],
].flatMap(([name, group, source, dates]) => dates.map(date => ({ name, group, date, type: "Options", source: sources[source] })));
const futures = [
  ["2026-12-04", ["Gold", "Gold Mini", "Silver"], "dec"],
  ["2026-12-16", ["Nickel"], "dec"],
  ["2026-12-18", ["Crude Oil", "Crude Oil Mini"], "dec"],
  ["2026-12-28", ["Natural Gas", "Natural Gas Mini"], "dec"],
  ["2026-12-31", ["Aluminium", "Copper", "Zinc"], "dec"],
  ["2027-01-05", ["Gold Mini"], "jan"],
  ["2027-01-19", ["Crude Oil", "Crude Oil Mini"], "jan"],
  ["2027-01-20", ["Nickel"], "jan"],
  ["2027-01-25", ["Natural Gas", "Natural Gas Mini"], "jan"],
  ["2027-01-29", ["Aluminium", "Copper", "Zinc"], "jan"],
].flatMap(([date, names, source]) => names.map(name => ({name, date, group: name.replace(/ Mini$/, ""), type: "Futures", source: sources[source]})));
export const MCX_EXPIRIES = [...options, ...futures];
