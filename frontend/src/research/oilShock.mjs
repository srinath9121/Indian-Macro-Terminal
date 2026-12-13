// Fixed, dated observations for this historical replay. No live or simulated quotes.
export const oilShock = {
  observations: [
    { date: "2022-02-23", label: "23 Feb", stage: "Baseline", brent: 99.29, usdInr: 74.60 },
    { date: "2022-02-24", label: "24 Feb", stage: "Shock day", brent: 101.29, usdInr: 75.61 },
    { date: "2022-02-25", label: "25 Feb", stage: "Next day", brent: 98.56, usdInr: 75.09 },
  ],
  series: [
    { key: "brent", label: "Brent spot", prefix: "$", unit: "/ barrel" },
    { key: "usdInr", label: "USD / INR", prefix: "₹", unit: "/ $1" },
  ],
  sources: [
    { label: "EIA · daily Brent spot series", href: "https://www.eia.gov/dnav/pet/hist/rbrted.htm" },
    { label: "Federal Reserve · H.10, 28 Feb 2022", href: "https://www.federalreserve.gov/releases/h10/20220228/" },
    { label: "RBI · April 2022 Monetary Policy Report", href: "https://www.rbi.org.in/Scripts/BS_ViewBulletin.aspx?Id=20934" },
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
  if (day.brent > baseline.brent && day.usdInr > baseline.usdInr) {
    return "Brent rose and the rupee weakened against the dollar.";
  }
  if (day.brent < baseline.brent && day.usdInr > baseline.usdInr) {
    return "Brent fell below its 23 Feb level. The rupee was still weaker against the dollar.";
  }
  return "";
}
