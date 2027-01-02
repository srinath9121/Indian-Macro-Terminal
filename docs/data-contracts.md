# Data contracts and pilot checks

Baseline reviewed against f2a2be5 on 1 January 2027. The table follows the real routes in frontend/src/App.jsx. It specifies what a reader can infer and the intended failure response. Monitoring coverage is narrower and listed below. Layout also connects to /ws/feed and polls /api/market, /api/macro, /api/adani, /api/signals and /api/alerts. Batch arrival and socket connectivity do not date individual observations. Paths below omit the /api prefix unless indicated.

| Route | Page data and origin | Time, failure and recovery contract |
|---|---|---|
| / | economy-releases.json, indices.json, sector-review.json, health/pages | Approved MoSPI and RBI periods with publication dates. Compare official closes and the sector ledger against their own expected session. Keep dated readings and show unavailable or stale independently. |
| /markets | market/latest-quotes, indices.json, sector-review.json, health/pages | Provider snapshots and saved closes can differ. Compare Nifty only on matching sessions. Require all seven sectors for a complete new session. Retry without inventing past pairs. |
| /events | events, events/clusters, events/diagnostics | Dated indexed reports and citations from event storage. Empty coverage cannot establish that no event occurred. Recheck source ingest before refreshing clusters. |
| /pulse | market, macro via shared store | Quote dates and observed official flows. An undated Brent snapshot has no reliable daily change. Preserve missing fields on retry. |
| /transmission | reactions/live, transmission/live | Evidence-linked hypotheses from observed inputs. No reaction or causal claim on missing evidence. Retry both inputs. |
| /exposure | Embedded company list and disclosure criteria | Unconnected filing data stays pending until a dated filing and units can be verified. |
| /commodities | commodities, commodities/digital-metals, provider caches | OroPocket digital gold/silver buy/sell in INR per gram; provider timestamp retained. MCX and IBJA numeric rates remain reference links. Yahoo futures retain their own dates, units and provider labels; global conversions cannot substitute for Indian quotes. |
| /macro | economy-releases.json, bundled RBI examples | End of IST day filter by publication. Keep the old CPI base separate. No interpolation. Retry the approved file after an error. Subsequent revisions belong outside historical exports. |
| /geo-map | Bundled oil replay and riskChannels | Fixed December 2026 oil-outlook example and conceptual connections. Keep available offline. No current alert inference. |
| /anomalies | No verified scan attached | Seeded inputs are ineligible. Remain unavailable until measured scan coverage is evidenced. |
| /adani-intel | adani via shared store | Dated provider daily bars only. Unconnected ownership and regulatory history stay unavailable. |
| /investigate | investigator/query | Indexed, unverified excerpts only. Abstain on missing sources or unsupported response. A search match cannot verify a claim. |
| /evidence | evidence/all, evidence/diagnostics, evidence/retrieve | SQLite FTS5/BM25 and TF-IDF. Respect known-at cutoff and citations. Rebuild missing indexes from retained evidence, never from assumed observations. |
| /alerts | alerts via shared store | Distinguish no dated scan from an empty scan of covered inputs. Retry the feed before inferring coverage. |
| /risk-radar | macro, market, alerts via shared store | Require dated supporting inputs for each factor. Treat unavailable coverage as unknown risk. |
| /backtest | /warning/api/backtest/hindenburg (root) | Dated Yahoo price and volume replay with fixed assumptions. Reject responses without methodology. No predictive validation. |

## Operational limits

The page endpoint observes five pages. The scheduled verdict checks the saved three-index snapshot, sector completeness, CPI, food, GDP and policy status. It independently compares the reported market session with the session at capture. A missing macro schedule needs review. A scheduled check later today is pending until the intake window. Historical replay and optional futures are recorded separately. A pass cannot certify the eleven other routes, source availability, redistribution rights or price accuracy. Review operational failures even if a later check recovers.

The January 1 evening probe saw a December 31 benchmark file and December 24 sectors. The NSE regular calendar excludes December 25 but includes December 28–31 and January 1. See [2026](https://nsearchives.nseindia.in/content/circulars/CMTR71775.pdf) and [2027](https://nsearchives.nseindia.in/content/circulars/CMTR78111.pdf). Check the special October 29 session separately when timings are available. Never extrapolate beyond calendar coverage.

A late run uses the actual latest completed trading session. The Tuesday–Saturday 07:47 IST retry is best effort. The independent published-history audit fails when the latest saved batch is not the current completed exchange session or lacks any of the seven required sector symbols; it does not wait seven calendar days to flag staleness. A missed window remains a gap. Separate collection time, original session, prospective comparisons and delayed outcomes. Never create historical picks after the fact. The archive fallback remains disabled. Public use of each market dataset requires a separate rights review.

GDELT's DOC and GEO endpoints share a single per-process request budget. The provider returned HTTP 429 with a five-second minimum interval on January 1. Use the official HTTPS endpoints, serialize requests at that interval, and honor cooldowns across all server paths. On an empty or degraded feed, report coverage as unknown; do not infer no events. Atomic snapshot replacement preserves the prior valid file if writing fails. The local GDELT JSON snapshot is a disposable runtime cache on Render Free, not a durable event archive. Recovery of event coverage still requires an actual successful provider response.

## Publication permission gate

The [NSE research-data list](https://nsearchives.nseindia.com/web/sites/default/files/inline-files/Data%20list%20under%20NSE%20Data%20Sharing%20Policy%20for%20Research%20and%20Analysis_20250728.pdf) identifies historical index and other data as available for research; it does not establish blanket permission to republish every dataset in a public application. [yfinance](https://ranaroussi.github.io/yfinance/index.html) documents personal-use limitations for Yahoo Finance data. [PIB's copyright policy](https://www.pib.gov.in/ContentPage.aspx?lang=2&menuid=754&reg=48) allows reproduction of its own material with attribution, but excludes third-party material. Verify the exact dataset and source terms before public reuse. An available URL, valid source hash or passing CI does not resolve rights. Domestic trading quote feeds without confirmed permission remain reference-only. No licence or permission is asserted for the current third-party market series.

Approved small JSON releases belong in reviewed Git history. Rebuild dist from the approved commit. Treat Render local SQLite, memory and dist mutations as disposable. Workflow receipts are expiring review aids. Restore an independent backup and compare the saved release IDs, hashes and dates during a recovery drill. No externally hosted backup or Render restart is asserted here.

## Thirty-day pilot

For CPI and RBI log every scheduled window, actual check, source outcome, review decision, archive commit and deployed observation separately. Measure delays from a verified publication time only. Record date-only accuracy otherwise. Count missing runs, false alarms, rejected conflicts, corrections, retries and recovery minutes. Check whether readers can find the change, evidence and next date within 60 seconds. Ask what decision changed and compare effort with reading the original releases. Leave user outcomes blank until observed.


## Domestic digital-metal provider

[OroPocket documentation](https://blog.oropocket.com/free-gold-silver-price-api-india/) explicitly supports free display of its provider-specific digital-metal quotes in INR per gram, with attribution and correct labels. The [public endpoint](https://api.oropocket.com/public/prices) supplies buy and sell rates for both gold and silver in one response, with a provider timestamp; buy excludes GST. These are not exchange closes, spot prices, IBJA rates or neutral market benchmarks.

The backend checks currency, unit, a complete numeric pair and the actual timestamp; it rejects future timestamps and conflicting revisions. One shared in-memory check per hour, even after errors, bounds upstream requests. An old quote (over two hours) or failed refresh is marked stale; a missing quote is unavailable. Health reads the cache without contacting the provider, and separately reports the digital-metal source timestamp. The Indian prices tab refreshes hourly while open. Render may sleep or restart when idle; this is on-demand caching, not guaranteed background hourly collection or durable history. Other domestic numeric quotes remain unavailable pending separately authorised access.
