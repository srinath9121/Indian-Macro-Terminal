# v1 research release checkpoint

**Scope freeze: 2 January 2027.** Keep the existing 16 routes, existing design, and reviewed economic archive. Do not add more pages, predictive scores, paid APIs, or new infrastructure merely to finish v1. This is a dated research terminal, not a trading terminal or a production certification.

Baseline checked: [cf2940b](https://github.com/srinath9121/Indian-Macro-Terminal/commit/cf2940bdcb40a20dab354a73cca9e11fba131c43), [deployed service](https://india-macro-terminal.onrender.com/), 2 Jan 2027 approximately 09:34 IST. All 16 routes returned HTTP 200 with the SPA shell. This is an **HTTP smoke test**, not a browser rendering, accessibility, or accuracy certificate. The public [page health endpoint](https://india-macro-terminal.onrender.com/api/health/pages) reported the last completed session (Jan 1) for all three saved benchmarks and seven distinct sectors. It independently covers five page groups, not all 16.

## Page-by-page observed state

| Desk | Baseline observation | Release boundary |
| --- | --- | --- |
| Home | Saved official-release archive; Jan 1 benchmark and seven-sector files match expected session | Dated saved data; no live quote claim |
| Markets | Same Jan 1 stored benchmark/sector session; runtime secondary Bank Nifty and VIX were Dec 31 | Display dates independently; runtime feeds are not the canonical saved closes |
| Events | GET timed out after 35 s; diagnostics: source rate limited, 0 stored reports | Read saved reports first; bounded refresh; missing coverage is unknown |
| Pulse | Saved benchmark file and dated runtime quotes; Jan 1 reported FII/DII flows | Separate series' dates; no assumption that overall timestamp dates every value |
| Transmission | 3 active chains out of 5, partial coverage; 2 missing inputs | Heuristic only; no verified causal or predictive estimate |
| Exposure | 8 embedded company records; no verified live filings feed attached | Filing evidence remains pending |
| Commodities | 11 global provider snapshots dated Dec 31; domestic numeric benchmarks unavailable | Global snapshots/conversions are not Indian market quotes; rights not verified |
| Economy | 9 saved releases, 21 observations; Nov 2026 CPI, Sep quarter GDP, Dec 4 policy; next dates retained | Show official period and release date, retain vintages |
| Global Risk | Historical Feb 2022 oil example, existing globe with map key (PR #73) | Historical and illustrative; no live crisis markers |
| Anomalies | Live scan reports UNAVAILABLE with zero measured anomalies; seeded inputs explicitly excluded | Do not substitute seeded measurements |
| Adani Intel | 9 provider daily bars, Dec 31; not the Jan 1 session | Dated secondary prices, not live closes or a verified corporate audit |
| Investigator | Live relevant RBI-rate and unrelated Mars questions both abstained; 4 and 0 indexed matches respectively | Two spot checks, not independent real-world accuracy evaluation |
| Evidence | 7 returned evidence records; diagnostic index reports 8 documents/16 chunks | Indexed references are not independently verified evidence |
| Alerts | 4 alerts, 4 unique IDs; partial input coverage (9/10 stocks) | Do not infer a full scan or durable history |
| Risk Radar | Composite IRS unavailable; partial inputs | Unknown is not low risk; no predictive validation |
| Backtest | No data or events returned by historical endpoint | No performance claim |

### Approved final commodity follow-up

OroPocket digital gold and silver provider quotes were already approved and are now wired into the existing Indian Commodities cards. Buy and sell values are a distinct INR/gram quote with real source time, not MCX or IBJA. The [provider contract](data-contracts.md#domestic-digital-metal-provider) documents the hourly on-demand cache, failure path and reuse scope. No other page changes.

### Production scope adjustment

The Exposure Desk is archived (not in primary navigation or scenario shortcuts); the route and code remain for future verified filings. Fifteen desks remain in the active navigation. This avoids a page of unverified or unavailable corporate measures, without deleting the research history.

## Final hardening

- Public read requests must not invoke internal baseline updates, manual financial restatements or feature rebuilds. These routes require the server-only `TERMINAL_ADMIN_KEY` via `X-Terminal-Admin-Key` and are disabled when it is unset.
- Public security summaries preserve aggregate counts and redacted incident information, not raw request identifiers. Unknown API routes return actual HTTP 404; the SPA fallback only serves resolved files within its build directory.
- Opening Events reads existing records immediately. Explicit refresh is bounded (10-second budget, one in-flight request, 60-second cooldown); failures keep existing records and never create fake events. GDELT coverage remains incomplete.
- Source terms are not blanket permission: see [NSE data sharing policy](https://nsearchives.nseindia.com/web/sites/default/files/inline-files/NSE_DataUsageandSharingPolicy.pdf), [Yahoo-data limitations in yfinance](https://ranaroussi.github.io/yfinance/index.html), [RBI website disclaimer](https://rbi.org.in/disclaimer), and the [publication permission gate](data-contracts.md#publication-permission-gate). A successful fetch or a source registry label does not establish the right to redistribute data.
- Production operating limitations remain: scheduled GitHub jobs can be delayed or skipped, local Render state is disposable, and read-only staging must not be confused with a protected production publication. The latest Jan 1 saved data and the staged no-change replay do not prove the next session.

## Stop rules and handoff

The research release is scoped to the existing pages, with limitations documented above. Security regression, data-contract regression, full build and post-deploy smoke results must be checked for the final commit. Keep the prior reviewed state if any of these regress. Do not label the project production-certified until source rights, actual new scheduled publication and recovery, independent evaluation and security/accessibility/performance gates have evidence. Use the [production readiness gate](production-readiness.md) and [data contracts](data-contracts.md).

V2 candidates only when warranted: authorized market data, durable runtime archive, new verified-document intake and evaluation, validation with actual users. No further cosmetic redesign or model additions are required for the v1 research scope.
