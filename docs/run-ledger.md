# Run Ledger: Nifty 50 snapshot check

A successful sync, a recent file save, and a fresh market observation are three different things. This read-only job checks whether the published Nifty 50 snapshot contains the expected NSE session. It does not independently verify the exchange price or the full dashboard. The automatic receipt also checks the publication run identity and matching data commit.

## Reproduce one check

From the repository root with Python 3.11 or later:

```powershell
python -m scripts.run_ledger
python -m unittest discover -s tests -p test_run_ledger.py
```

Use `--expected-session YYYY-MM-DD` for a manual comparison when you have verified the reference date yourself. The receipt includes the expected date, the observed date, and the separate save timestamp. On a weekend or a verified holiday, the last completed session can be an earlier date.

## On GitHub

Once this workflow is on the default branch, **Actions → Run Ledger** runs after EOD Market Data Sync finishes. Its run summary links the exact snapshot it checked and the upstream run. This workflow does not fetch quotes, edit the repository or site, or call a model. It can also be started manually. A pull request touching market-close files runs tests and validates all three benchmarks before merging; the freshness preview is non-blocking. The daily sync uses the same structural check before committing.

The shared NSE calendar currently covers December 4, 2026 through December 31, 2027. An uncovered date shows a warning, not a freshness verdict. Verify the exchange circular and extend the shared coverage before relying on automatic results for later dates.

## Published page health and SQLite history

`GET /api/health/pages` reads the deployed data files and existing commodity cache. It reports status, source, observation period, expected period, and the recorded fetch/save timestamps when available. It does not probe providers, reclassify a cache as live, or independently verify an exchange close.

On weekdays GitHub checks at 11:00 a.m. and 8:30 p.m. IST. The workflow restores the latest main-branch history artifact, saves one row per actual attempt (including request failures), and deletes rows older than 30 calendar days. The artifact is renewed at each run and expires after seven days without renewal. Download `page-health.sqlite3` from the latest run before a long suspension if you need to keep the history. History begins with the first run; no historical checks or prices are backfilled.

```sql
SELECT c.captured_at, d.page, d.dataset, d.expected_on, d.observed_on,
       d.last_successful_fetch_at, d.source, d.access, d.status
FROM dataset_health AS d
JOIN health_checks AS c USING (run_id)
WHERE d.page = 'markets'
ORDER BY c.captured_at DESC;
```
