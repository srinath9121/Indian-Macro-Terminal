// Fixed, published date observations. The February 2022 replay remains in Git and the archive note.
export const oilShock = {
  title: "December 2026 oil outlook",
  subtitle: "EIA December outlook: Brent and the rupee",
  observations: [
    { date: "2026-12-07", label: "7 Dec", stage: "Baseline", brent: 95.19, usdInr: 92.73 },
    { date: "2026-12-08", label: "8 Dec", stage: "Release day", brent: 101.36, usdInr: 92.54 },
    { date: "2026-12-10", label: "10 Dec", stage: "2 days later", brent: 90.83, usdInr: 92.67 },
  ],
  series: [
    { key: "brent", label: "Brent spot", prefix: "$", unit: "/ barrel" },
    { key: "usdInr", label: "USD / INR", prefix: "₹", unit: "/ $1" },
  ],
  sources: [
    { label: "EIA · December oil outlook (8 Dec)", href: "https://www.eia.gov/pressroom/releases/press595.php" },
    { label: "EIA · daily Brent spot series", href: "https://www.eia.gov/dnav/pet/hist/rbrted.htm" },
    { label: "Federal Reserve · H.10, 14 Dec 2026", href: "https://www.federalreserve.gov/releases/h10/20261214/" },
    { label: "Federal Reserve · policy statement (9 Dec)", href: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm" },
  ],
};

export function oilChangeFromBaseline(value, baseline) {
  const change = Number(((value / baseline - 1) * 100).toFixed(2));
  return new Intl.NumberFormat("en-IN", {
    signDisplay: "exceptZero", minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(change) + "%";
}

export function describeOilObservation(day, baseline) {
  if (day.date === baseline.date) return "Both later dates are compared with these readings.";
  const brent = day.brent > baseline.brent ? "Brent rose above the baseline." :
    day.brent < baseline.brent ? "Brent fell below the baseline." : "Brent was unchanged.";
  const rupee = day.usdInr > baseline.usdInr ? "The rupee weakened against the dollar." :
    day.usdInr < baseline.usdInr ? "The rupee strengthened against the dollar." : "The rupee was unchanged.";
  return brent + " " + rupee;
}
