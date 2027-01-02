# Scheduling and publication contracts

Times below are **scheduled starts in IST**, not proof of a successful fetch, data publication, or deployment. GitHub may queue jobs. Inspect the Run Ledger and each source date.

| Workflow | Scheduled start (IST) | Purpose | Failure behaviour |
| --- | --- | --- | --- |
| EOD market sync | Mon–Fri 16:15 and 19:45 | Validate and publish the completed NSE close; separately fetch optional data | Previous official file retained if the required fetch/validation fails; optional failures do not invalidate it |
| Sector review | Mon–Fri 20:15; Tue–Sat 07:47 retry | Validate seven-sector session and mature historical outcomes | No new publication if validation fails |
| Page data health | Mon–Fri 11:00 and 20:37 | Inspect deployed data, missing writer runs, and save check history | Failure reported; check history artifact retained when recording succeeds |
| Sector history audit | Mon–Fri 23:00 | Audit the saved sector journal | Failure reported; no rewrite |
| CPI intake | Daily 18:45 | Stage a source-validated release candidate when due | Previous approved archive unchanged; receipt saved |
| RBI/GDP intake | Mon–Fri 18:55 | GDP due-date check and RBI monitoring including unscheduled decisions | Previous approved archive unchanged; receipt saved |
| Run Ledger | EOD sync completion; relevant PRs/manual | Reconcile run identity, expected session and snapshot | Failed verification reported |
| Economy release checks | Relevant PRs/manual | Validate append-only release history | Invalid archive blocked |

## Existing safeguards and remaining work

- Market close and sector jobs use the verified exchange calendar in `scripts/sector_review.py` and `scripts/run_ledger.py`. Keep trading sessions and macro announcement dates separate. Update the calendar from official notices; do not assume weekdays always trade. When a calendar is outside verified coverage, fail closed.
- CPI and quarterly GDP intake use the next date stored in the last verified release. Cross-check those dates against the [MoSPI Advance Release Calendar](https://www.mospi.gov.in/advance-release-calendar). Preserve different series/releases (e.g. advance annual estimates versus quarterly GDP) separately; a later release may revise an earlier period. RBI checks the next published meeting date but may also discover unscheduled decisions. A calendar mismatch needs review, not an invented release.
- Transient official economic-source requests have at most three attempts, with 1 s and 2 s backoff. Respect short numeric Retry-After hints up to 10 seconds; defer longer or unsupported hints, rate limits without instructions, and access denials. A successful HTTP request is not validation of the response body.
- Runtime market and news refresh occurs while the app is awake, sleeping about 3 minutes during ordinary trading hours and 15 minutes outside them after a cycle completes. Browser polling is not the arrival of new data. Static archive pages change after reviewed publication and deployment; research searches are on demand.
- Action runtimes and project runtimes are different. The read-only workflow Node 24 migration leaves the configured frontend Node version and Python version unchanged. EOD market sync and sector review retain their existing action references until the publication path is migrated.

## Publication migration (pending)

The current EOD and sector writers still commit validated snapshots to main. Run Ledger ties an EOD run to the exact published commit. Do not simply disable those writers or route them to a branch without a replacement publication gate.

Proposed staged rollout:

1. Produce an immutable candidate and receipt containing source URL, date, hash, coverage, base revision, run/attempt ID and validator outcome.
2. Use a staging branch or pull request with the same validation checks. Handle concurrent candidates, repeat runs, invalid data, and manual corrections explicitly.
3. Require the validated candidate identity at publication; update Run Ledger to trace that identity after merge, then verify the deployed snapshot independently.
4. Prove this end to end on a non-production candidate, including stale, no-change, rejected, and transient-error cases. Only then remove direct-main writing. Keep an explicit recovery path and do not require a human to approve ordinary validated market data every day.

The official publication, GitHub run, and deployment are three distinct events.
