# INDIA INTELLIGENCE — MASTER POST-CERTIFICATION CHECKLIST

This document serves as the permanent operating checklist for **every future change, experiment, dataset, provider, model, or UI modification** in India Intelligence (India Macro Terminal).

---

## 1. Before Any Change

### Understand
- What exactly is being changed?
- Why is it necessary?
- Which existing engine/API already handles it?
- Is this fixing a real problem or adding complexity?

### Scope
- Smallest correct change?
- Any duplicate business logic?
- Any regression risk?
- Does it affect existing yellow debt?

### Evidence
- What is the source?
- Primary or secondary?
- What is the timestamp?
- What could make the source wrong?

---

## 2. Data Integrity

For every important value:

$$\text{SOURCE} \rightarrow \text{RAW DATA} \rightarrow \text{TRANSFORM} \rightarrow \text{RESULT}$$

**Check:**
- Source identity
- Source authority
- Retrieval timestamp
- Market timestamp
- `known_at`
- Units
- Currency
- Frequency
- Missing values
- Adjustments
- Stale status
- Provider availability

**Strict Guards:**
- **Never:** `missing → 0`
- **Never:** `unknown → assumed`

---

## 3. Point-in-Time (PIT) Safety

For every historical analysis:

$$\text{known\_at} \le \text{cutoff}$$

**Check for leakage in:**
- Market data
- Fundamentals
- Macro
- News/events
- Evidence
- Anomaly calculations
- Transmission
- Reactions
- Investigator
- Alerts
- Home

**Any violation:** `PIT_REJECTED`

---

## 4. Statistical Integrity

For every important metric record:
- **Formula**
- **Window**
- **Parameters**
- **Minimum N**
- **Missing-data rule**
- **Interpretation**

**Ask:**
> *Is this actually validated, or merely a heuristic?*

**Never convert:**
- $2\sigma \rightarrow$ "95% probability"
- Correlation $\rightarrow$ Causation
- Anomaly $\rightarrow$ Manipulation
- OI $\rightarrow$ Conviction
- Historical association $\rightarrow$ Prediction
- Heuristic threshold $\rightarrow$ Statistical law

---

## 5. Economic / Causal Integrity

Always separate:

$$\text{OBSERVATION} \rightarrow \text{STATISTICAL FACT} \rightarrow \text{ASSOCIATION} \rightarrow \text{MECHANISM} \rightarrow \text{CAUSAL CLAIM} \rightarrow \text{PREDICTION}$$

**Use cautious language when evidence is incomplete:**
- *may reflect*
- *consistent with*
- *historically associated with*
- *possible transmission channel*
- *not established*

---

## 6. Provenance

Every consequential number/claim must answer:
> **Why do we believe this?**

**Trace:**

$$\text{CLAIM} \rightarrow \text{EVIDENCE} \rightarrow \text{RAW INPUT} \rightarrow \text{CALCULATION} \rightarrow \text{RESULT} \rightarrow \text{SOURCE} \rightarrow \text{METHOD} \rightarrow \text{TIME}$$

**Check epistemic state:**
`OBSERVED` / `CALCULATED` / `MODELLED` / `INFERRED` / `HYPOTHESIS` / `PREDICTION`

---

## 7. Synthetic / Seeded Data

This is a **hard gate**.

**Search for:**
- Hardcoded values
- Fixtures
- Demo data
- Synthetic options
- Seeded calculations
- Mocked responses

**Classify:**
`PRODUCTION` | `CALCULATED` | `FIXTURE` | `DEMO` | `SYNTHETIC_TEST_ONLY`

*Never allow test data to masquerade as production intelligence.*

---

## 8. AI Investigator

Every AI answer must satisfy:

$$\text{QUESTION} \rightarrow \text{TOOLS} \rightarrow \text{EVIDENCE} \rightarrow \text{PROVENANCE} \rightarrow \text{CONTRADICTIONS} \rightarrow \text{SYNTHESIS}$$

**Check:**
- Correct tool selection
- Bounded calls
- Citation validity
- Citation support
- PIT safety
- Unsupported claims
- Causal overclaim
- Missing-data handling

> **The LLM is the orchestrator, not the source of truth.**

---

## 9. Alerts

Every alert must answer:
- **What changed?**
- **Compared with what?**
- **How unusual is it?**
- **Is the data fresh?**
- **What evidence supports it?**

**Check:**
- Duplicate alerts
- Alert spam
- Stale data
- Synthetic data
- Persistence
- Severity
- Provenance
- Contradiction

*Never turn an intelligence alert into:* **BUY / SELL / MANIPULATION DETECTED**

---

## 10. Home

Home must continue answering:
> **What matters right now?**

**Verify:**
- Dominant story is heuristic
- Important numbers have lineage
- Freshness is visible
- Contradictions are visible
- Uncertainty is visible
- Research leads are visible
- No dashboard clutter replaces analysis

---

## 11. External Facts

For important factual claims:

$$\text{CLAIM} \rightarrow \text{SOURCE} \rightarrow \text{RAW FACT}$$

**Classify:**
`VERIFIED` | `PARTIALLY_VERIFIED` | `CALCULATED` | `MODELLED` | `INFERRED` | `HYPOTHESIS` | `UNVERIFIED` | `NOT_MEASURED` | `CONTRADICTED`

*A source ID alone does NOT equal verification.*

---

## 12. Existing Yellow Debt

These remain permanently active until genuinely resolved:

### Data
- Provider coverage / access
- Secondary-source dependence
- Refinery parity / margin squeeze
- Freshness differences

### Statistics
- Heuristic thresholds
- Fat tails
- Multiple testing / FDR
- Limited deep-regime validation

### Econometrics
- Calibrated transmission elasticities
- Limited OOS evidence

### Causality
- Event co-movement $\neq$ causal identification

### Corporate
- Exposure verification
- Source authenticity

### AI
- Scoped benchmark
- Citation entailment
- Limited adversarial testing
- Generalization

### Provenance
- Lineage $\neq$ truth

### Alerts
- Heuristic severity $\neq$ predictive power

### Home
- Heuristic dominant-story ranking
- Exposure metric taxonomy

### Operations
- WebSocket scale
- Provider outages
- Production runtime variation

---

## 13. Before Claiming "Verified"

Use this gate:

$$\text{Tested?} \rightarrow \text{Measured?} \rightarrow \text{Sourced?} \rightarrow \text{Reproducible?} \rightarrow \text{PIT Safe?} \rightarrow \text{Limitations Visible?}$$

Only then use strong language.

---

## 14. Before Every Release

Run:
```text
pytest
frontend build
API smoke
critical endpoint checks
investigator smoke
PIT checks
provenance checks
synthetic-data isolation
security scan
runtime check
git diff review
```

Then inspect:
- **What changed?**
- **What could have broken?**
- **What remains unknown?**

---

## 15. Research Workflow

For any new research claim:

$$\text{HYPOTHESIS} \rightarrow \text{DATA} \rightarrow \text{METHOD} \rightarrow \text{BASELINE} \rightarrow \text{TEST} \rightarrow \text{RESULT} \rightarrow \text{OOS TEST} \rightarrow \text{LIMITATIONS}$$

*Never start with:* "The model says..."  
*Start with:* **"What question are we testing?"**

---

## 16. Final Decision Rule

Before accepting any future work:

- 🟢 **ACCEPT**: Correct, tested, reproducible, appropriately scoped.
- 🟡 **ACCEPT WITH LIMITATION**: Engineering works, but evidence/research/coverage is incomplete.
- 🔴 **REJECT**: Fabrication, leakage, serious statistical error, security issue, or misleading presentation.

---

## Quick Verification Checklist

```text
SOURCE?
TIME?
KNOWN_AT?
RAW DATA?
FORMULA?
SAMPLE?
PIT SAFE?
PROVENANCE?
EPISTEMIC STATE?
CONTRADICTION?
UNCERTAINTY?
REPRODUCIBLE?
TESTED?
REAL OR SYNTHETIC?
WHAT DO WE STILL NOT KNOW?
```
