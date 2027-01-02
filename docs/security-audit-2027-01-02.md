# Security and release assurance checkpoint — 2 January 2027

**Baseline**: `7331e302` (PR #75). **Scope**: public research application, repository and isolated local candidate. This is a technical audit, not an external penetration-test report or production certification. No production load testing, credential validation or destructive recovery was performed.

## Evidence and fixes

| Check | Before | Candidate result |
| --- | --- | --- |
| Frontend dependency advisories | npm audit: 41 affected dependency entries (6 critical, 15 high, 17 moderate, 3 low); production graph 10 entries | Zero known reports from npm audit after compatible React Router, Vite, Vitest, PostCSS and scoped transitive updates. React remains 18. |
| Python runtime dependencies | Python 3.11.0 configuration, unpinned requirements; pip-audit resolved 58 packages, 4 reported vulnerabilities in 2 packages | Python 3.11.18 tested; locked dependency resolution scanned (57 packages, zero known reports), installed isolated 3.11.18 environment scanned (61 packages including test tools, zero known reports). Unused LightGBM removed; patched Soup Sieve pinned. |
| Secrets | Checksum-verified Gitleaks 8.30.1 scanned reachable Git history (330 commits, about 9.2 MB); 4 flagged literals | Two test-fixture detections, two historical non-placeholder provider literals no longer present in current source; current candidate tree scan had zero findings. Credential validity/revocation is not verified. No secret values or detailed historical locations are reproduced here. |
| Legacy compatibility APIs | Unvalidated GST, power, monsoon, derivatives and max-pain output paths; two disabled TLS verification calls, estimated figures and inferred dates | The five legacy routes now return explicit UNAVAILABLE values, make no provider request and never treat estimates as live observations. Primary research routes remain functional. |
| Read/write authorization | Separate server-only admin header already enforced from PR #74 | Regression tests exercise fail-closed admin routes and redacted public telemetry. Public Investigator GET and Evidence retrieval now have per-client rate limits and bounded query inputs. |
| Rate limiting | Public audit route 20/minute | In-process test: first 20 accepted, 21st returned HTTP 429. Investigator GET is limited to 15/minute and excessive/malformed retrieval parameters are rejected before computation. |
| Local load smoke | No measured candidate baseline | 80 in-process health requests, 4 concurrent workers, 80 succeeded; p50 80.08 ms, p95 197.17 ms. TestClient overhead included; this is not a production capacity or SLA measurement. |
| Recovery | Reviewed snapshots in Git; runtime storage disposable | Independent restore matched SHA-256 for 3 published snapshot files (9 releases, 21 observations, 97 sector rows). Isolated SQLite online backup/restore passed integrity check and recovered a synthetic test row exactly. No production runtime data restored and no durable host storage implied. |
| Active UI scope | 16 routes, one disclosure desk with no verified values | Exposure archived from navigation and scenario shortcuts; 15 active desks, existing route/code retained for later evidence. |
| Reproducibility | Mutable runtime dependencies | `requirements.in` defines direct dependencies; `requirements.txt` pins the resolved graph for Python 3.11.18. Node lock retains resolved dependency updates; alternate Docker build uses npm ci and Node 22. Render configuration requests the security-patched Python release. Deployed Python version and Docker build need separate verification. |

## Reproduce

- [npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit): from `frontend`, run `npm ci`, `npm audit` and `npm audit --omit=dev`. Do not use `npm audit fix --force` blindly.
- [pip-audit](https://github.com/pypa/pip-audit): scan a dedicated environment built from the pinned requirements and audit the installed Python 3.11.18 distributions; no live credentials or production data are required.
- [Gitleaks](https://github.com/gitleaks/gitleaks): run the pinned scanner with full redaction on Git history and the current candidate tree. Never publish detected values. Review potential historical credentials with the account owner and rotate/revoke any real key at the issuing provider.
- Run `python -m pytest -q`, `npm test` and `npm run build`. Regression cases use synthetic data and local TestClient requests only.
- Rebuild reviewed snapshots from Git and compare file digests. Use SQLite's backup API for a consistent isolated database recovery exercise; never delete or attempt recovery against production as a test.

## Production gates still open

1. Confirm any real historical credentials have been revoked/rotated, not merely deleted from current source.
2. Confirm the security-patched runtime and locked dependencies are actually deployed. Inspect the deployment state and repeat read-only smoke checks. No third-party penetration test or production load test is claimed.
3. Public data reuse rights for all market series and the next genuine protected autonomous publication remain unverified. On-demand digital-metal quotes are not exchange quotes.
4. Actual durable runtime storage and a production recovery drill, independent evaluation and accessibility/performance checks require additional evidence.

Zero known dependency reports is a point-in-time scanner result, not zero risk. Keep production certification open until these gates are met. The bounded research application can be maintained without introducing unvalidated features.
