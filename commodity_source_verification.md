# Commodity Data Integrity & Source Verification Ledger

**Project:** INDIA INTELLIGENCE — Economic & Market Intelligence Terminal  
**Audit Purpose:** Standardize instrument identity, primary source authority, display unit, price type, timestamp, change comparison basis, and provenance lineage across all 8 core terminal commodities.  
**Audit Timestamp:** 2026-10-08T17:15:00+05:30  
**Methodology Version:** 3.0.0 (Data-Integrity Standardization)

---

## 1. Primary Benchmark Verification Matrix

| Commodity | Instrument | Primary Source | Secondary Source | Unit | Currency | Price Type | Change Basis | Fallback Active | Verification Status | Limitations |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- | :---: | :---: | :--- |
| **BRENT** | `ICE_BRENT_FUTURES` | ICE | Yahoo Finance | `USD/barrel` | USD | `SETTLEMENT` | vs previous settlement | No | `PARTIALLY_VERIFIED` | Secondary delivery vendor (Yahoo) utilized for front-month contract feed. |
| **WTI** | `NYMEX_WTI_FUTURES` | CME/NYMEX | Yahoo Finance | `USD/barrel` | USD | `SETTLEMENT` | vs previous settlement | No | `PARTIALLY_VERIFIED` | Secondary delivery vendor (Yahoo) utilized for front-month contract feed. |
| **NATURAL GAS** | `HENRY_HUB_NATGAS_FUTURES` | CME/NYMEX | Yahoo Finance | `USD/MMBtu` | USD | `SETTLEMENT` | vs previous settlement | No | `PARTIALLY_VERIFIED` | Spot LNG cargo premiums over Henry Hub baseline are NOT_MEASURED. |
| **GOLD (India Physical)** | `IBJA_GOLD_999_PM` | IBJA | COMEX Proxy | `INR/10g` | INR | `PM_FIX` | vs previous IBJA PM | No | `VERIFIED` | Ex-GST IBJA benchmark; retail local jeweller premiums are NOT_MEASURED. |
| **GOLD (Global Futures)** | `COMEX_GOLD_FUTURES` | CME/COMEX | Yahoo Finance | `USD/troy_oz` | USD | `SETTLEMENT` | vs previous settlement | No | `PARTIALLY_VERIFIED` | Secondary delivery vendor (Yahoo) utilized for COMEX front-month feed. |
| **SILVER (India Physical)**| `IBJA_SILVER_999_PM` | IBJA | COMEX Proxy | `INR/kg` | INR | `PM_FIX` | vs previous IBJA PM | No | `VERIFIED` | Ex-GST IBJA benchmark; industrial fabrication charges are NOT_MEASURED. |
| **SILVER (Global Futures)**| `COMEX_SILVER_FUTURES` | CME/COMEX | Yahoo Finance | `USD/troy_oz` | USD | `SETTLEMENT` | vs previous settlement | No | `PARTIALLY_VERIFIED` | Secondary delivery vendor (Yahoo) utilized for COMEX front-month feed. |
| **COPPER** | `LME_COPPER_3M` | LME | COMEX Proxy | `USD/metric_tonne` | USD | `OFFICIAL_3M` | vs previous official 3-month close | No | `PARTIALLY_VERIFIED` | LME Cash vs 3-Month spread (backwardation/contango) is NOT_MEASURED. |
| **ALUMINIUM** | `LME_ALUMINIUM_3M` | LME | Yahoo Finance | `USD/metric_tonne` | USD | `OFFICIAL_3M` | vs previous official 3-month close | No | `PARTIALLY_VERIFIED` | LME official 3M closing prices converted from secondary COMEX/Yahoo proxy. |
| **ZINC** | `LME_ZINC_3M` | LME | Yahoo Finance | `USD/metric_tonne` | USD | `OFFICIAL_3M` | vs previous official 3-month close | No | `PARTIALLY_VERIFIED` | Smelter treatment/refining charges (TC/RC) are NOT_MEASURED. |

---

## 2. Calculated Local Currency (Landed Cost Parity) Ledger

Every INR price display for global USD-denominated benchmarks (`BRENT`, `WTI`, `NATGAS`, `COPPER`, `ALUMINIUM`, `ZINC`) is explicitly tagged as **`CALCULATED`** and resolved through the Phase 14 provenance pipeline:

$$\text{Landed Cost (INR)} = \left( \text{Price}_{\text{USD}} \times \text{FX}_{\text{USD/INR}} \right) \times \left( 1 + \text{BCD}_{\%} \right) \times \left( 1 + \text{GST}_{\%} \right)$$

| Commodity | Native Unit | Landed Unit | BCD (%) | GST (%) | Currency Transformation | Epistemic Classification |
| :--- | :--- | :--- | :---: | :---: | :--- | :---: |
| **BRENT** | `USD/barrel` | `₹/barrel` | 0.0% | 0.0% | `Price * USDINR` | `CALCULATED` |
| **WTI** | `USD/barrel` | `₹/barrel` | 0.0% | 0.0% | `Price * USDINR` | `CALCULATED` |
| **NATURAL GAS** | `USD/MMBtu` | `₹/MMBtu` | 5.0% | 0.0% | `Price * USDINR * 1.05` | `CALCULATED` |
| **GOLD (Global)** | `USD/troy_oz` | `₹/10g` | 6.0% | 3.0% | `(Price / 31.1035) * 10 * USDINR * 1.06 * 1.03` | `CALCULATED` |
| **SILVER (Global)** | `USD/troy_oz` | `₹/kg` | 6.0% | 3.0% | `(Price / 31.1035) * 1000 * USDINR * 1.06 * 1.03` | `CALCULATED` |
| **COPPER** | `USD/metric_tonne`| `₹/kg` | 5.0% | 18.0% | `(Price / 1000) * USDINR * 1.05 * 1.18` | `CALCULATED` |
| **ALUMINIUM** | `USD/metric_tonne`| `₹/kg` | 7.5% | 18.0% | `(Price / 1000) * USDINR * 1.075 * 1.18` | `CALCULATED` |
| **ZINC** | `USD/metric_tonne`| `₹/kg` | 0.0% | 18.0% | `(Price / 1000) * USDINR * 1.00 * 1.18` | `CALCULATED` |

---

## 3. Strict Epistemic & Provenance Rules Applied

1. **No Unlabeled Tickers:** Yahoo Finance / COMEX proxies are explicitly identified as secondary delivery providers. Benchmark authority remains assigned to ICE, CME, LME, or IBJA.
2. **Bullion Separation:** Physical IBJA 999 INR quotes (`INR/10g`, `INR/kg`) are strictly separated from COMEX futures USD quotes (`USD/troy_oz`).
3. **No Unstated Percentage Change:** Every change percentage move explicitly identifies its comparison baseline (`vs previous settlement`, `vs previous IBJA PM`, `vs previous official 3-month close`).
4. **Preservation of Non-Measured Reality:** Domestic OMC retail price ceilings, refinery margin squeezes, and LME cash-to-3M contango/backwardation spreads remain documented as `NOT_MEASURED`.
