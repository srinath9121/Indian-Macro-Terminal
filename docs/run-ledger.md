# Run Ledger: Nifty 50 snapshot check

A successful sync, a recent file save, and a fresh market observation are three different things. This read-only job checks whether the published Nifty 50 snapshot contains the expected NSE session. It does not verify the price independently, the full dashboard, or which run originally wrote the file.

## Reproduce one check

From the repository root with Python 3.11 or later:

```powershell
python -m scripts.run_ledger
python -m unittest discover -s tests -p test_run_ledger.py
```

Use `--expected-session YYYY-MM-DD` for a manual comparison when you have verified the reference date yourself. The receipt includes the expected date, the observed date, and the separate save timestamp. On a weekend or a verified holiday, the last completed session can be an earlier date.

## On GitHub

Once this workflow is on the default branch, **Actions → Run Ledger** runs after EOD Market Data Sync finishes. Its run summary links the exact snapshot it checked and the upstream run. This workflow does not fetch quotes, edit the repository or site, or call a model. It can also be started manually. The pull request runs the tests and shows a non-blocking data preview.

The shared NSE calendar currently covers December 4–31, 2026. An uncovered date shows a warning, not a freshness verdict. Verify the exchange circular and extend the shared coverage before relying on automatic results for later dates.
