# Production readiness

Release gate for Indian Macro Terminal, not a claim of certification. Use this alongside the [operating checklist](../MASTER_POST_CERTIFICATION_CHECKLIST.md) and [data contracts](data-contracts.md).

For each release candidate, record the commit, deployment URL, UTC/IST verification time, check result, evidence link (test run, log, source document, or measurement), and any owner action. A green CI job does not prove that a fresh, correct dataset was published.

Allowed results: **PASS** (evidence recorded), **FAIL** (reproduced violation), **NOT TESTED** (no current evidence), **N/A** (explicit reason). A previous pass is not a pass for a changed candidate.

## Required release gates

| Area | Check | Required evidence |
| --- | --- | --- |
| Security | No committed secrets; production debug off; input validation, parameterized SQL, rate limits, safe CORS and response headers | Secret/dependency scan and API security regression, deployed header check |
| Data provenance | Source, observation period, publication date, retrieval time, units and freshness visible where applicable; redistribution permitted | Source register and actual payload/UI inspection |
| Data integrity | No missing-to-zero conversion, fabricated values, duplicate alerts or false freshness | Regression fixtures, live API checks and repeat scan |
| Historical integrity | Original releases and revisions retained; known-at cutoff prevents future-data leakage | Archive validation, prior-version comparison and cutoff tests |
| Ingestion | Scheduled PC-off intake validates and atomically publishes only complete, permitted data | Actual scheduled run, publication commit and matching served snapshot |
| Availability | Partial/blocked feeds are explicitly labelled; no unsupported overall health claim | Failure-path tests and all 16 route/API coverage review |
| Persistence | Reviewed data survives restart; restoration is tested; ephemeral runtime data explicitly identified | Before/after restart comparison and restore exercise |
| Evaluation | Retrieval rejects irrelevant/unanswerable questions; analytical scores are not shown as measured risk or predictions without evidence | Representative independent evaluation and negative controls |
| Performance | Measure cold and warm API latency, frontend bundle, memory and responsive layout on real device/browser | Recorded baseline and comparison; define acceptable budget before declaring pass |
| Testing | Python and frontend regressions, integration checks and build all pass | Exact candidate CI run and targeted user-flow verification |
| Deployment | Prior verified version restorable; rollback trigger and steps documented | Deployment result, post-deploy smoke checks and restore/rollback exercise |
| Monitoring | Failed source updates, completeness and stale observations are detectable; retain failure history | Run Ledger, page-data health and post-deploy observation |

## Current known blockers (2 January 2027 review)

- **FAIL:** repeated daily price alerts were reproduced on production; verify the regression fix after deployment.
- **FAIL:** RBI source access probe failed; Events coverage unavailable. Do not describe absent reports as no events.
- **NOT TESTED:** all 16 pages' semantic data-health contracts (route rendering does not establish freshness).
- **NOT TESTED:** public redistribution permissions for all displayed market/provider series.
- **NOT TESTED:** runtime alert history durability across restart; Render Free memory and local disk are not durable storage.
- **NOT TESTED:** representative verified-document retrieval evaluation and calibrated analytical risk estimates.
- **NOT TESTED:** candidate-specific security, performance, accessibility, full recovery and post-deployment checks.

## Release decision

- **GO:** all applicable required gates pass with candidate-specific evidence.
- **CONDITIONAL GO:** preview/research candidate only, with documented non-critical limitations, explicit degraded mode, and no production certification; no known data-integrity or security failure in exposed features.
- **NO-GO:** any required gate fails or is untested for the production scope. Retain the previous reviewed snapshot or disable the affected output rather than fabricate a result.

Before deploying, record what changed and the last known-good commit. After deploying, compare the served observation dates and counts to the expected published snapshot, check critical routes and logs, and monitor subsequent scheduled runs. Roll back if a regression misstates data, exposes sensitive information, corrupts history, or breaks a critical workflow.

## Attribution

Adapted in structure from [Production Ready Checklist](https://github.com/PrekshaShah2509/production-ready-checklist) by Preksha Shah (MIT, Copyright (c) 2025 Preksha Shah). This project-specific gate is intentionally scoped to a solo, low-budget public research application; enterprise-only requirements are not presumed applicable.
