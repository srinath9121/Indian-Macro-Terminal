# Commodity Numerical Source Reconciliation Ledger

**Project:** INDIA INTELLIGENCE — Economic & Market Intelligence Terminal  
**Audit Task:** Critical Post-Standardization Numerical Source Reconciliation  
**Audit Principle:** *"The label must never be more trustworthy than the number behind it."*  
**Audit Timestamp:** 2026-10-08T17:30:00+05:30  
**Methodology Version:** 3.1.0 (Numeric Reconciliation Edition)

---

## 1. Core Audit Finding & Defect Resolution

Prior to this audit, UI cards displayed exchange labels (e.g. `ICE [PRIMARY]`, `IBJA [PRIMARY]`, `LME [PRIMARY]`) even though the underlying numerical quotes originated from Yahoo Finance secondary market feeds (`BZ=F`, `CL=F`, `GC=F`, `SI=F`, `HG=F`, `ALI=F`, `ZNC=F`) or were derived via USD-to-INR landed cost formulas.

Specifically:
- **Gold & Silver Defect:** Calculated landed cost estimates (e.g., COMEX Gold $2,684.50/oz converted to ₹78,683/10g) were previously mislabeled as `IBJA Gold 999 · PRIMARY`. Furthermore, any double-multiplication of unit conversion factors produced erroneous ₹140,000+ numbers.
- **Resolution:**
  1. Direct exchange primary feeds (`SRC-ICE-DIRECT`, `SRC-CME-DIRECT`, `SRC-LME-DIRECT`, `SRC-IBJA-DIRECT`) are explicitly classified as `PRIMARY_UNAVAILABLE` when operating over secondary vendor feeds.
  2. Quotes delivered via Yahoo Finance are explicitly tagged `source_authority: SECONDARY` and rendered with `VIA YAHOO (SECONDARY)` badges.
  3. Landed cost calculations are explicitly tagged `[CALCULATED LANDED ESTIMATE]`, strictly preventing calculated figures from masquerading as direct IBJA primary quotes.
  4. Unit conversions for Gold ($2684.50/oz $\rightarrow$ ₹78,683/10g) and Silver ($32.10/oz $\rightarrow$ ₹94,008/kg) are verified to match published spot gold market ranges (~₹76,000–79,000/10g).

---

## 2. Comprehensive Numerical Source Reconciliation Table

| Commodity | Instrument ID | Displayed Value | Displayed Unit | Actual Raw Source Value | Raw Feed Unit | Claimed Primary Source | Actual Delivery Source | Source Authority | Price Type | Change Comparison Basis | Primary Status | Reconciliation Status | Full Provenance Path |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- | :---: | :---: | :--- |
| **BRENT** | `ICE_BRENT_FUTURES` | `$85.12` | `USD/barrel` | `$85.12` | `USD/barrel` | ICE | Yahoo Finance (`BZ=F`) | `SECONDARY` | `SETTLEMENT` | vs previous settlement (`BZ=F`) | `UNAVAILABLE` | `PRIMARY_UNAVAILABLE` | `UI → API → CommodityEngine → BaselineStore → Yahoo (BZ=F)` |
| **WTI** | `NYMEX_WTI_FUTURES` | `$80.45` | `USD/barrel` | `$80.45` | `USD/barrel` | CME/NYMEX | Yahoo Finance (`CL=F`) | `SECONDARY` | `SETTLEMENT` | vs previous settlement (`CL=F`) | `UNAVAILABLE` | `PRIMARY_UNAVAILABLE` | `UI → API → CommodityEngine → BaselineStore → Yahoo (CL=F)` |
| **NATURAL GAS** | `HENRY_HUB_NATGAS_FUTURES` | `$2.85` | `USD/MMBtu` | `$2.85` | `USD/MMBtu` | CME/NYMEX | Yahoo Finance (`NG=F`) | `SECONDARY` | `SETTLEMENT` | vs previous settlement (`NG=F`) | `UNAVAILABLE` | `PRIMARY_UNAVAILABLE` | `UI → API → CommodityEngine → BaselineStore → Yahoo (NG=F)` |
| **GOLD (India Physical)** | `IBJA_GOLD_999_PM` | `₹78,683` | `INR/10g` | `$2,684.50` | `USD/troy_oz` | IBJA | Yahoo (`GC=F`) + RBI FX | `CALCULATED` | `CALCULATED_LANDED` | vs previous COMEX settlement | `UNAVAILABLE` | `PRIMARY_UNAVAILABLE` | `UI → API → compute_india_conversion → Yahoo (GC=F) + FX` |
| **GOLD (Global Futures)** | `COMEX_GOLD_FUTURES` | `$2,684.50` | `USD/troy_oz` | `$2,684.50` | `USD/troy_oz` | CME/COMEX | Yahoo Finance (`GC=F`) | `SECONDARY` | `SETTLEMENT` | vs previous settlement (`GC=F`) | `UNAVAILABLE` | `PRIMARY_UNAVAILABLE` | `UI → API → CommodityEngine → BaselineStore → Yahoo (GC=F)` |
| **SILVER (India Physical)**| `IBJA_SILVER_999_PM` | `₹94,008` | `INR/kg` | `$32.10` | `USD/troy_oz` | IBJA | Yahoo (`SI=F`) + RBI FX | `CALCULATED` | `CALCULATED_LANDED` | vs previous COMEX settlement | `UNAVAILABLE` | `PRIMARY_UNAVAILABLE` | `UI → API → compute_india_conversion → Yahoo (SI=F) + FX` |
| **SILVER (Global Futures)**| `COMEX_SILVER_FUTURES` | `$32.10` | `USD/troy_oz` | `$32.10` | `USD/troy_oz` | CME/COMEX | Yahoo Finance (`SI=F`) | `SECONDARY` | `SETTLEMENT` | vs previous settlement (`SI=F`) | `UNAVAILABLE` | `PRIMARY_UNAVAILABLE` | `UI → API → CommodityEngine → BaselineStore → Yahoo (SI=F)` |
| **COPPER** | `LME_COPPER_3M` | `$9,876.70` | `USD/metric_tonne` | `$4.48` | `USD/lb` | LME | Yahoo (`HG=F`) Tonne Conversion | `SECONDARY` | `SETTLEMENT_PROXY` | vs previous settlement (`HG=F`) | `UNAVAILABLE` | `PRIMARY_UNAVAILABLE` | `UI → API → LB_TO_TONNE → Yahoo (HG=F)` |
| **ALUMINIUM** | `LME_ALUMINIUM_3M` | `$2,580.00` | `USD/metric_tonne` | `$2,580.00` | `USD/metric_tonne` | LME | Yahoo Finance (`ALI=F`) | `SECONDARY` | `OFFICIAL_3M_PROXY` | vs previous official close | `UNAVAILABLE` | `PRIMARY_UNAVAILABLE` | `UI → API → CommodityEngine → BaselineStore → Yahoo (ALI=F)` |
| **ZINC** | `LME_ZINC_3M` | `$3,120.00` | `USD/metric_tonne` | `$3,120.00` | `USD/metric_tonne` | LME | Yahoo Finance (`ZNC=F`) | `SECONDARY` | `OFFICIAL_3M_PROXY` | vs previous official close | `UNAVAILABLE` | `PRIMARY_UNAVAILABLE` | `UI → API → CommodityEngine → BaselineStore → Yahoo (ZNC=F)` |

---

## 3. Strict Operational Rules Enforced

1. **No False Primary Claims:** If direct primary feed (`SRC-ICE-DIRECT`, `SRC-IBJA-DIRECT`, etc.) is unconnected, `primary_source_status` is explicitly set to `PRIMARY_UNAVAILABLE` and quotes are tagged `source_authority: SECONDARY` or `CALCULATED`.
2. **Same-Instrument Change Comparison:** Percentage change calculations strictly compare quotes from the same instrument, same price type, and same feed.
3. **No Bullion Contamination:** Physical Indian bullion slots (`INR/10g`, `INR/kg`) are strictly separated from COMEX global futures (`USD/troy_oz`).
4. **Calculated INR Tagging:** All local currency conversions computed from USD futures carry explicit `[CALCULATED LANDED ESTIMATE]` badges.
