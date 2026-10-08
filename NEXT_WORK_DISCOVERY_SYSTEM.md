# INDIA INTELLIGENCE — NEXT-WORK DISCOVERY SYSTEM

This document defines the permanent **Continuous Research-and-Production Audit Loop** for India Intelligence (India Macro Terminal).

> **Core Principle:** We stop asking *"What should we build next?"* and start asking *"How do we know what deserves work?"*  
> **Rule:** Features are never invented arbitrarily. The system, empirical evidence, telemetry, source audits, and observed failures generate all future candidate tasks.

---

## 1. The Continuous Audit Loop

$$\text{OBSERVE} \longrightarrow \text{FIND A PROBLEM} \longrightarrow \text{VERIFY IT} \longrightarrow \text{MEASURE IMPACT} \longrightarrow \text{CLASSIFY} \longrightarrow \text{DECIDE} \longrightarrow \text{WORK ONLY IF JUSTIFIED}$$

```text
EVERY WEEK OPERATING LOOP:

1. Run system health checks (Production Audit)
2. Review provider freshness, coverage, and failures (Source Health Audit)
3. Review alert behavior (duplicate alerts, false triggers, alert spam)
4. Review AI Investigator failures, uncertainty, and citation entailment
5. Sample important Home claims for lineage and factual verification
6. Select ONE active research debt from FINAL_RESEARCH_DEBT_REGISTER.md
7. Form ONE tightly scoped Research Question using the standard template
8. Measure baseline vs proposed behavior empirically
9. Decide whether intervention is justified (ACCEPT, LIMITATION, REJECT)
10. Implement ONLY justified, scoped corrections
```

---

## 2. Research Debt Evaluation Paradigm

Every yellow item in [`FINAL_RESEARCH_DEBT_REGISTER.md`](file:///c:/Users/VF/indian-macro-terminal/FINAL_RESEARCH_DEBT_REGISTER.md) is a **research question**, not automatically a coding task.

Before modifying engines or code for a yellow debt:
1. **Formulate the Hypothesis:** Is the current heuristic or threshold actually causing real-world degradation?
2. **Gather Historical Data:** Use empirical observations.
3. **Establish Baseline:** Compare against current rules (e.g., $2.5\sigma$ z-score rule).
4. **Measure Impact:** Quantify false trigger rates, base rates, or out-of-sample error.
5. **Decide:** Keep / Modify / Retire.

---

## 3. Real-World Discrepancy Triggers

The most valuable source of task discovery is observed divergence between the terminal and reality:

- **Provider Conflict:** Provider A vs Provider B divergence.
- **Unexplained Volatility:** Terminal reports "normal state" during an extreme market move.
- **Exposure Misalignment:** Terminal signals "high corporate exposure" but recent filings do not support it.
- **Alert Spam:** Duplicate alerts fired for essentially identical conditions.
- **Analyst Preference Divergence:** Home ranks a story as dominant, but analyst investigations repeatedly focus on another.
- **Citation Entailment Gap:** AI Investigator cites a document, but the text does not logically support the claim.

---

## 4. Source Health Audit Matrix

Regularly evaluate providers beyond simple HTTP `200 OK` status codes:

| Source | Freshness | Coverage | Failure Rate | Authority Level | Required Action |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **NSE (EOD / F&O)** | Sub-daily | Broad cash/F&O | Monitored | Primary | Audit provider execution path |
| **RBI (WSS / Rates)** | Weekly / Daily | Sovereign benchmarks | Monitored | Primary | Verify gazette release timestamps |
| **GDELT (Geopolitical)** | 15-min feed | Global risk events | Monitored | Secondary | Monitor event deduplication & Goldstein noise |
| **Yahoo Finance (FX/Global)**| Real-time proxy | Multi-asset indices | Monitored | Secondary | Monitor rate-limit fallbacks & latency |
| **Broker / Custom Aggregators**| Daily | Secondary flows | Monitored | Secondary | Verify secondary pass-through lineage |

---

## 5. Production Telemetry Indicators

Monitor operational metrics to discover unexpected behavior:
- API latency & tail distribution ($p_{95}, p_{99}$)
- Provider data freshness & stale-data frequency
- Unhandled provider failure count
- Alert frequency & duplicate rate
- AI Investigator tool-call counts & tool-selection failures
- Evidence retrieval misses
- Point-In-Time (PIT) safety rejections (`PIT_REJECTED`)
- Provenance chain incompleteness
- Home fallback activation count
- WebSocket connection drop & reconnect rates

---

## 6. Prioritization Tiers for Active Research Debts

Prioritize candidate tasks based on institutional trust impact:

### Tier 1 — Trust-Critical (Highest Priority)
- Point-in-Time (PIT) safety & leakage elimination
- Provenance lineage & epistemic classification
- Primary source authority & raw data quality
- External factual verification

### Tier 2 — Statistical & Causal Validity
- Anomaly threshold empirical validation vs fat tails
- False Discovery Rate (FDR) / Multiple testing corrections
- Macro transmission elasticity calibration
- Event reaction attribution & window AR models
- Scenario engine tail-risk calibration

### Tier 3 — AI Investigator Reliability
- Citation entailment & groundedness verification
- Adversarial prompt robustness & tool-call bounding
- Multi-tool synthesis generalization

### Tier 4 — Operational & User Experience
- Alert deduplication & severity ranking
- Home dominant-story heuristic optimization
- WebSocket concurrency & telemetry streaming

---

## 7. Mandatory Research Question Template

Every proposed task MUST begin with this mandatory evaluation specification before writing code:

```text
PROBLEM:
What appears wrong, uncertain, unmeasured, or unverified?

EVIDENCE:
What empirical observations, logs, or discrepancies show this is a real problem?

HYPOTHESIS:
What specific mechanism explains the issue?

DATA:
What historical dataset or telemetry will test this hypothesis?

METHOD:
How will we evaluate baseline vs proposed correction?

BASELINE:
What current rule, engine, or threshold are we measuring against?

RESULT:
What did the quantitative measurement demonstrate?

DECISION:
[ ] KEEP BASELINE   [ ] MODIFY ENGINE   [ ] RETIRE RULE   [ ] DEFER

IMPACT:
Why does this change matter to terminal institutional decision-support?
```

---

## 8. Priority Scoring Heuristic

Rank candidate tasks using:

$$\text{Priority Score} = \text{Impact} \times \text{Evidence Gap} \times \text{Frequency} \times \text{Feasibility}$$

| Candidate Issue | Impact | Evidence Gap | Frequency | Feasibility | Decision Gate |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **PIT Leakage** | Very High | High | Medium | Medium | 🔴 High Priority |
| **Source Freshness Discrepancy** | High | High | High | High | 🔴 High Priority |
| **Anomaly Threshold Validation** | High | High | High | Medium | 🔴 High Priority |
| **UI Polish / Aesthetic Tweak** | Low | Low | Low | High | 🟢 Low Priority |
| **Unjustified New Feature** | Low | None | None | High | ❌ REJECT |

---

## 9. The Three Core Audits

$$\text{PRODUCTION AUDIT} + \text{RESEARCH AUDIT} + \text{EVIDENCE AUDIT} \longrightarrow \text{JUSTIFIED CANDIDATE TASK}$$

1. **Production Audit:** Is the system operating cleanly? (Runtime, latency, providers, freshness, fallback health, alert volume).
2. **Research Audit:** Are analytical methods empirically justified? (Statistics, baselines, out-of-sample performance, fat tails, causal identification).
3. **Evidence Audit:** Can every claim be defended? (Primary sources, raw input lineage, PIT cutoff safety, citation entailment, conflict preservation).

---

## 10. When NOT to Work (Hard Gate)

Do **NOTHING** when there is:
- ❌ No observed empirical problem
- ❌ No verified evidence gap
- ❌ No measurable analytical improvement
- ❌ No reproducible defect

> **Rule:** *"What is currently wrong, uncertain, unmeasured, or unverified?"* — This question replaces *"What should we build next?"* forever.
