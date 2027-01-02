# Cloudflare Web Application Firewall (WAF) & Monitoring Configuration
# India Macro Terminal Institutional Defense Specification

This document defines the recommended Edge Protection and Telemetry architecture.

---

## 1. Cloudflare WAF Configuration (Edge Perimeter)

When pointing your custom domain (e.g. `api.terminal.yourdomain.com` or `terminal.yourdomain.com`) through Cloudflare:

### A. SSL/TLS Encryption
- **SSL/TLS Mode**: `Full (Strict)`
- **Minimum TLS Version**: `TLS 1.2`
- **Opportunistic Encryption**: `On`
- **HSTS (HTTP Strict Transport Security)**:
  - Max-Age: `6 months (15552000)`
  - Include subdomains: `On`
  - Preload: `On`

### B. WAF Managed Rulesets
Enable in **Security > WAF > Managed Rules**:
1. **Cloudflare Managed Ruleset**: Default sensitivity (`High`).
2. **Cloudflare OWASP Core Ruleset**: Paranoia Level 2 (blocks SQLi, XSS, RCE, Remote File Inclusion).
3. **Cloudflare Bot Management**:
   - Turn on **Bot Fight Mode** (challenges malicious automated scrapers).
   - Exempt verified search engine crawlers if indexing public pages.

### C. Custom Rate Limiting Rules
Configure under **Security > WAF > Rate Limiting Rules**:

| Rule Name | Target Path | Threshold | Action | Duration |
|:---|:---|:---|:---|:---|
| **AI Investigator Rate Limit** | `starts_with(http.request.uri.path, "/api/investigator")` | 10 requests / 10s | Block (429) | 60 seconds |
| **Scenario Shock Rate Limit** | `starts_with(http.request.uri.path, "/api/scenarios")` | 15 requests / 10s | Managed Challenge | 60 seconds |
| **Global API Burst Protection** | `starts_with(http.request.uri.path, "/api/")` | 120 requests / 10s | Block (429) | 30 seconds |

### D. IP Geolocation & Threat Intelligence Headers
The backend [`src/security.py`](../src/security.py) automatically reads the following Cloudflare headers:
- `CF-Connecting-IP`: Extracted as real client IP for rate limiting and audit ledger.
- `CF-Ray`: Logged for end-to-end tracing across edge and origin.
- `CF-IPCountry`: Tracked in incident logs to monitor cross-border attack vectors.

---

## 2. Continuous Monitoring & Alerting (Observability)

### A. Real-Time Telemetry Endpoint
The terminal exposes an audit endpoint:
```http
GET /api/security/audit
```
Returns:
- `metrics.total_requests`: Total served HTTP requests.
- `metrics.blocked_401`: Total unauthorized probe attempts.
- `metrics.rate_limited_429`: Requests exceeding rate limits.
- `metrics.client_errors_400`: Potential injection attempts or malformed inputs.
- `metrics.waf_cf_requests`: Traffic confirmed arriving through Cloudflare WAF proxy.
- `latest_incidents`: Redacted incident timestamps, status codes, latency and incident type. IPs, request paths, user agents and WAF identifiers are not returned publicly.

Administrative writes (`POST /api/fundamentals/restatement`, `POST /api/baselines/eod-update`, `POST /api/historical/compute`) are disabled unless the server operator sets a separate `TERMINAL_ADMIN_KEY`. Send it only in the `X-Terminal-Admin-Key` request header from a trusted client, never in a URL or browser bundle. The public research reads remain available without an admin key.

### B. Free Log Drain Setup (Axiom / Better Stack)
1. In your cloud deployment (Render / Docker / Fly.io / AWS):
   - Set log output stream to stdout.
   - Attach a log drain to **Axiom** or **Better Stack (Logtail)**.
2. In Axiom / Better Stack:
   - Filter query: `level == "warning" or status >= 400`
   - Set up an alert: If `blocked_401` > 20 in 5 minutes, send notification to Slack/Telegram.

### C. Uptime Heartbeat Monitoring
Use **UptimeRobot** or **Better Stack Uptime** (Free):
- Target URL: `https://your-domain.com/health`
- Interval: Every 60 seconds.
- Expect HTTP status: `200 OK`.
- Alert channel: Email, SMS, or Telegram bot on status failure.
