# Indian Macro flagship foundation

## What this release delivers

- **Home:** India Pulse leads with three dated readings, a CPI briefing, upcoming CPI, RBI and GDP dates, and links to original publications. Existing benchmark, RBI replay, and sector research remain.
- **Economy:** Macro Lab compares headline and food inflation on the same axis, or explores GDP or policy rates separately. Browse individual periods and their sources, or export the filtered data (CSV) and chart (SVG).
- **Time Machine:** An end-of-day IST cutoff hides later releases, including revisions for earlier periods. This is a deliberately small archive, not a claim that every official vintage is indexed.
- **Data ownership:** The national release file is approved snapshot data. Home and Economy read it directly even when the market API is down. The historical 2012-base CPI example remains separate from the 2024-base current archive. Neither the WebSocket nor a model can overwrite these figures.

## Data contract

`frontend/public/data/economy-releases.json` keeps observation periods separate from publication dates. An observation contains a series identifier, period end, value, and release status. The release holds its original source, title, publication day, time if verified, and the next published schedule when available. `checkedOn` describes the archive's last source review, not the age of an observation. These are release snapshots, not a streaming feed.

On 30 Sep 2026 the August headline CPI available in this archive is 4.82% (provisional, 14 Sep). On 13 Oct it is 4.83% (final, 12 Oct). September's headline CPI was not numerically revised on 12 Nov, but that release changed its status to final. Both vintages are kept. Quarterly GDP changes on Home compare two **year-on-year** rates, not growth from one quarter to the next.

To update, add a new release entry from the official bulletin and rerun:
```sh
cd frontend
node checks/economy-releases.mjs
npm test
npm run build
```

The proposed GitHub workflow checks format, publication order, duplicate vintages and whether an earlier release was changed. It is read-only and does not publish data or claim to verify the publisher's figures. The [CPI intake](cpi-refresh.md) can now retrieve and check a candidate. Publishing the candidate still needs review.

## Existing system audit

| Part | Decision |
| --- | --- |
| Routes and visual shell | Keep Daylight, Sakura, the globe and existing URLs. Home and Economy change; keep other screens out of this release. |
| API and background feeds | FastAPI, polling, and static fallbacks are present. The legacy MacroFetcher has estimates and fallback constants, including estimated power-demand fields alongside an `is_live` flag. Keep those out of the flagship archive; separately audit consumers before changing legacy responses. |
| Data storage | SQLite supports existing baselines, evidence and research. The new flat release archive does not write to that database, making past versions reviewable with Git and the browser cutoff. |
| Pipelines | EOD market sync and Run Ledger cover market snapshots, not macroeconomic releases. Make source-specific intake and verification a separate job. Preserve the last verified reading on publication delays and parser failures. |
| Evidence | Verify the source and base before displaying a series. Do not use aggregate health scores, estimate current values, or infer causes from correlated releases. |
| Performance | The archive is a small static read. The chart uses SVG and is loaded with the existing lazy Economy route. Check responsive controls and refresh behavior with the backend unavailable. |

## What comes next

1. Verify the next new releases through the CPI and [RBI/GDP intake](policy-and-growth-intake.md). Expand national history only as editions are verified.
2. Apply the same observed-data and source-date rules to Global Risk and Commodities. Do not confuse global prices converted to rupees with Indian benchmarks.
3. Build India Atlas once one state indicator has a verified, consistent series across states. Defer arbitrary correlations, custom dashboards, watchlists and alerts until the underlying archive and first workflows are reliable.
