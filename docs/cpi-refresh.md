# CPI release intake

The intake reads MoSPI's current-base national price bulletin as published by PIB. It keeps data release dates separate from the months the figures measure. The archived 2012-base historical chart is unaffected.

## What runs

The workflow is prepared to check at 18:45 IST once it is on GitHub's default branch. Before the next date named by MoSPI, it skips the network. On and after that date it checks the [official PIB release list](https://www.pib.gov.in/AllRelease.aspx?reg=3&lang=1) for the expected month. You can also pass the original PIB URL for a manual replay or if the listing fails.

The parser matches the reported month, base year and posted timestamp, then reads the **Combined** columns for both headline CPI and food inflation. It checks the current readings against the release text, preserves the previous month’s final values, and accepts matching copies of a table only when they agree. Incomplete, contradictory, future-dated, or unexpectedly formatted releases are blocked. The existing archive is not edited by the job.

## Evidence and revisions

CPI and RBI receipts include matching passages from normalized source text. CPI receipts also compare final figures with the previous bulletin's provisional readings for the same period. Each comparison requires a distinct publication and a single matching earlier reading. Macro Lab compares editions separately from changes between periods. Its cutoff includes the full selected IST date. The later comparison is opt-in and is excluded from that date's chart and exports.

CPI, RBI and GDP candidates append a provenance record to the new release only. It contains the SHA-256 of the retrieved document, the check start time in IST and the mode. The check time is separate from the publisher's date or timestamp. Offline replays are labelled and fail the promotion check. Existing releases keep their original fields. Verify the document, date, series, base and values manually before approval. A hash alone cannot authenticate a source or restore a lost document.

The reviewed archive and its evidence metadata become durable when committed. The separate workflow receipts and passages expire after 14 days. A timeout or selected transient server error gets one retry. A denial, conflicting edition or invalid response requires review. Same-period GDP changes remain blocked at intake pending independent verification of the source and version.

## Reading a hosted check

The CPI and policy/growth workflows run independently of a desktop. Both produce review files with a separate artifact for each attempt. Their summaries distinguish the intake result from publication. A successful job can mean no release was due, no matching release yet within the existing grace period, a verified replay or a staged candidate. An overdue release, a missing calendar, changed identity or unresolved source failure needs review and a failed job. The previous public snapshot remains available throughout.

For scheduled runs, compare checkedAt with latestSlotIST and minutesSinceSlot in the receipt. This measures time since the most recent eligible cron slot. It can understate delay across multiple missed slots and includes runner setup. Check the Actions schedule history for skipped runs. Manual runs have no inferred slot. The next date in a bulletin is distinct from both timestamps.

## Run and verify locally

From the repository root:

    python -m pip install beautifulsoup4==4.14.3
    python -m unittest discover -s tests -p test_cpi_refresh.py
    python -m scripts.cpi_refresh

Force an official listing check or replay a published release:

    python -m scripts.cpi_refresh --scan-now
    python -m scripts.cpi_refresh --release-url "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2335416&lang=1&reg=3"

Read the receipt in outputs/cpi-refresh-receipt.json:

| Receipt | Meaning |
| --- | --- |
| not_due | We are before the scheduled date; no request was made. |
| awaiting_release | The official index hasn't listed the expected month. |
| already_verified | The official release agrees with the archived edition; no duplicate was added. |
| candidate_for_review | A new release passed the parser and an append-only candidate was written. |
| overdue or review_required | The source is late, unavailable, or no longer matches the parser's checks. Keep the existing number and investigate. |

## Review before updating Home

1. Compare the candidate with the linked PIB bulletin, including its base, both national figures and previous-month status. The receipt includes the source URL and a hash of the checked document.
2. Validate the reviewed candidate with the same production parser and retain the source archive for the append-only comparison:

       node frontend/checks/economy-releases.mjs --input outputs/cpi-candidate-YYYY-MM-DD.json --previous frontend/public/data/economy-releases.json

3. Only after review, copy the candidate to frontend/public/data/economy-releases.json, then run the Economy release checks and submit the update for your normal deployment review. Do not promote an offline replay or a failed run.

The GitHub job has no repository write permission. Downloading or verifying a candidate does not publish it. An archive may still lack older releases, and a late official release may need a one-time direct URL check. No API key or language model is needed.
