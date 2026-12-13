# RBI and GDP intake

## Where the numbers come from

- **RBI repo rate:** the [official monetary policy index](https://www.rbi.org.in/scripts/Annualpolicy.aspx) links to an MPC resolution. Read the policy repo decision, not the deposit, bank or marginal lending rate. The decision and publication days must agree. For a new decision, its stated basis-point move must reconcile to the previous verified policy rate.
- **Quarterly real GDP:** the [PIB release index](https://www.pib.gov.in/AllRelease.aspx?reg=3&lang=1) points to MoSPI’s quarterly estimates. Require the 2022–23 constant-price base, confirm the corresponding quarter last year, and check the reported growth against the published levels including rounding. Never substitute nominal growth or a forecast.

Home’s What to watch panel uses only next dates named in the last verified releases. An MPC meeting entry shows the start of a meeting, not the promised publication date. A past schedule with no new verified reading is labeled as such. Home and Economy still use the saved archive, so a site outage or parser failure does not erase their last figures.

## Run from the project root

    python -m pip install beautifulsoup4==4.14.3
    python -m unittest discover -s tests -p test_macro_refresh.py
    python -m scripts.macro_refresh rbi
    python -m scripts.macro_refresh gdp

For a known official bulletin, append --release-url followed by the complete source link. If the next GDP release is not due, the regular run skips the listing; --scan-now overrides the wait for diagnostics. The RBI check reads the index even before a scheduled meeting to look for an additional published decision. If there are multiple newer RBI decisions, it starts with the oldest so the stated change can be reconciled.

The GitHub workflow is prepared to run at 18:55 IST on weekdays once merged to the default branch. Both commands emit receipts to outputs/. The job uses read-only repository permissions. A candidate is not a publish: the workflow verifies that it fits Home’s schema and preserves the old archive, then uploads it separately for a human to compare with the official release. If several candidates were generated from the same archive, rebuild or reconcile them against the latest approved archive before promoting them; never copy one over a newly approved release.

Unsupported bulletin formats, changed base years, missing quarters and revisions to already archived GDP periods require review. Time Machine only claims the releases actually in the archive; it does not reconstruct missing vintages.
