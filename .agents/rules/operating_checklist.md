# Permanent Operating Standard & Post-Certification Checklist

Every code edit, data pipeline change, UI update, model tweak, or research experiment in India Intelligence MUST strictly comply with the **Master Post-Certification Checklist**:

1. **Before Any Change**: Clear scope, necessity, minimum change, and primary/secondary evidence verification.
2. **Data Integrity**: Full lineage `SOURCE → RAW DATA → TRANSFORM → RESULT`. Never convert missing to 0 or unknown to assumed.
3. **Point-in-Time (PIT) Safety**: Strict `known_at <= cutoff`. Zero forward-looking data leakage.
4. **Statistical & Economic Integrity**: Clear formulas, windows, minimum N, missing-data rules. Never confuse correlation with causation or heuristics with laws. Use cautious epistemic language (*may reflect*, *consistent with*, *not established*).
5. **Provenance**: Complete claim-to-source traceability and explicit epistemic classification (`OBSERVED`, `CALCULATED`, `MODELLED`, `INFERRED`, `HYPOTHESIS`, `PREDICTION`).
6. **Synthetic Isolation**: Hard gate against test/demo data in production intelligence.
7. **AI Investigator Boundedness**: LLM is the orchestrator, never the source of truth. Bounded tools, strict citations, PIT-safe tool calls.
8. **Alert & Home Integrity**: Informative, evidence-backed, contextualized, zero buy/sell/manipulation overclaims.
9. **Research Debts**: 13 research debts in `FINAL_RESEARCH_DEBT_REGISTER.md` remain permanently active until empirically validated.
10. **Pre-Release Verification**: Run complete test suite, build, API smoke, investigator smoke, PIT checks, synthetic isolation, and git diff review.
