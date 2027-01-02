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
- RBI intake uses the [current official monetary policy statements index](https://rbi.org.in/functions/monetary-policy/monetary-policy-statements), not the classic ASPX listing. It validates the resolution link, meeting and publication dates, rate move and next meeting; classic links remain supported for explicit historical replay. A matching release ID is the same decision across both site formats. A source failure remains a failed intake, not a successful no-change check. [Hosted connectivity probe, 2 January 2027](https://github.com/srinath9121/Indian-Macro-Terminal/actions/runs/53252428128) verified the current index and December resolution against the saved rate without modifying the archive. This does not prove the next scheduled publication.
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

### Phase 1: shadow validation

The read-only `scripts/publication_candidate.py` accepts a proposed file and an existing base snapshot. It returns a JSON receipt to stdout with SHA-256 digests, expected/observed session, coverage, caller-supplied run identity and status: `validated_candidate`, `no_change`, or `rejected`. Benchmark candidates use the existing official-close validator and reject same-session revisions; sector candidates reuse the journal audit and protect frozen history.

Example (replace paths and identities with the actual candidate and base):

```powershell
python -m scripts.publication_candidate --kind benchmarks --base .\base.json --candidate .\candidate.json --as-of 2027-01-02T03:00:00+00:00 --base-commit "<full-git-sha>" --run-id "<run-id>" --run-attempt "<attempt>" --git-repo .
```

The optional `--git-repo` verifies the base file bytes against the supplied commit. Without it, the receipt explicitly marks base commit verification false. This is not independent authentication of the provider or GitHub run. The future publication gate must re-check against the current target revision, candidate bytes and verified source permissions, so concurrent updates cannot be overwritten. A receipt is content-addressed evidence, not an authorization token.

The new **Publication candidate shadow checks** workflow runs on relevant PRs or manual dispatch; it uses synthetic candidates only, has read-only permissions, performs no network data acquisition, and verifies the published data files did not change. No existing writer, cron, or live data is touched.

### Phase 2: isolated collector handoff

**Stage market candidates** is a read-only manual workflow, with synthetic verification on relevant PRs. Default `replay` mode copies the existing committed archive into temporary storage and verifies it without contacting any data provider. Its receipt distinguishes the staging run identity from the benchmark's original collection run. Opt-in `collect` mode uses the existing benchmark fetcher and the sector collector with an explicit temporary output path. A benchmark check outside the same-day close window reports `not_due`; a collector failure cannot produce a validated receipt.

Both modes retain only a content-hashed receipt, not new raw quote files. They cannot push, create a PR, or change published data. New-candidate acquisition and public redistribution rights still need independent verification before the production publication switch. The daily writer schedules remain unchanged during this shadow test.
