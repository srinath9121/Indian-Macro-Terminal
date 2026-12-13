import { readFileSync } from "node:fs";
import { isDay, readEconomyReleases, todayInIndia } from "../src/research/economyReleases.mjs";


const args = process.argv.slice(2);
const base = args.indexOf("--previous");
const input = args.indexOf("--input");
if (input !== -1 && !args[input + 1]) throw new Error("--input expects a candidate JSON archive");
const file = input === -1 ? new URL("../public/data/economy-releases.json", import.meta.url) : args[input + 1];
const today = todayInIndia();
const archive = readEconomyReleases(JSON.parse(readFileSync(file, "utf8")));
if (archive.checkedOn > today || !isDay(today)) throw new Error("Archive claims a source check in the future.");
if (!archive.releases.length) throw new Error("Archive has no official releases.");

if (base !== -1) {
  if (!args[base + 1]) throw new Error("--previous expects the earlier JSON archive");
  const previous = readEconomyReleases(JSON.parse(readFileSync(args[base + 1], "utf8")));
  const current = new Map(archive.releases.map(release => [release.id, release]));
  const sortKeys = (_, value) => value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value;
  for (const row of previous.releases) {
    if (JSON.stringify(current.get(row.id), sortKeys) !== JSON.stringify(row, sortKeys)) {
      throw new Error("Historical release " + row.id + " was edited or removed. Add a new release instead.");
    }
  }
  if (archive.checkedOn < previous.checkedOn) throw new Error("Source verification date moved backwards.");
}
const observations = archive.releases.reduce((sum, release) => sum + release.observations.length, 0);
console.log(archive.releases.length + " official releases; " + observations + " observations including revisions. Source check: " + archive.checkedOn + " IST.");
