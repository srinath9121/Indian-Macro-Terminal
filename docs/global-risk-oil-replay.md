# Global Risk: February 2022 oil-shock replay

This feature is a dated research comparison, not a live feed, a trading signal, or a reconstruction of events on the globe. The original globe and its scenario controls remain available under **Explore map scenarios**. Selecting an arc switches from historical evidence to that arc's illustrative scenario.

| Observation date | Brent spot, USD/barrel | USD/INR, rupees per dollar |
| --- | ---: | ---: |
| 23 February 2022 (baseline) | 99.29 | 74.60 |
| 24 February 2022 | 101.29 | 75.61 |
| 25 February 2022 | 98.56 | 75.09 |

- [EIA Europe Brent spot series](https://www.eia.gov/dnav/pet/hist/rbrted.htm), row 21–25 February 2022. [EIA reuse policy](https://www.eia.gov/about/copyrights_reuse.php).
- [Federal Reserve H.10 release, 28 February 2022](https://www.federalreserve.gov/releases/h10/20220228/), India row, and [H.10 methodology](https://www.federalreserve.gov/releases/h10/about.htm). [Federal Reserve reuse disclaimer](https://www.federalreserve.gov/disclaimer.htm).
- [RBI April 2022 Monetary Policy Report](https://www.rbi.org.in/Scripts/BS_ViewBulletin.aspx?Id=20934) discusses broader commodity, inflation and external risks. It is later context, not evidence available on each replay day.

The two series have different observation conventions and are aligned by published date only, not time of day. Percentages are computed as (selected observation / same-series 23 February observation − 1) × 100. A higher USD/INR quote means a weaker rupee. No Indian crude quote, equity returns, implied landed cost or causal effect is reported.

## Current release desk

The default globe view is Today / Past 7 days, not the 2022 example. The historical replay and illustrative scenarios remain separate. There are no live incident markers.

1. Fetch the [Federal Reserve monetary policy RSS](https://www.federalreserve.gov/feeds/feeds.htm) and [EIA Today in Energy RSS](https://www.eia.gov/tools/rssfeeds/); accept HTTPS publisher links and dated releases only. The EIA keyword filter selects oil and internationally relevant gas topics. It is a narrow heuristic, not comprehensive global news coverage.
2. Normalize publication dates to IST. Today is one calendar day; the previous seven calendar days exclude today. Deduplicate by canonical publisher URL, retaining the first dated release in the rolling in-memory cache. A relisted article does not become a new story in that cache.
3. Show possible economic links separately from reported facts. For Fed releases, compare the Fed's [USD/INR series via FRED](https://fred.stlouisfed.org/series/DEXINUS); for relevant oil releases, compare [EIA Brent spot via FRED](https://fred.stlouisfed.org/series/DCOILBRENTEU). Both series are public domain, citation requested. Select the last non-missing reading strictly before the IST release date and first non-missing reading strictly after (within seven days). Skip the ambiguous same-day readings. The change is descriptive, never causal; gas without a matched series is not tested. Missing before/after values are not zero and are not substituted with current prices. The reference price series have publication lags.
4. Cache each publisher result and evidence series for one hour; failed publisher checks retain dated items still in the window and mark coverage partial/unavailable. The browser refreshes Today every 15 minutes and Week hourly independently. The GitHub read-only checks request Today at 08:20 IST daily, and Week at 08:35 IST on Mondays, and flag incomplete publisher coverage or unavailable evidence. GitHub scheduling can be delayed. They do not commit source data, and the Render cache is not durable across restarts. A failed FRED check does not hide releases. This is not a continuous live geopolitical feed or an immutable historical archive.
