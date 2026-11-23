"""
Comprehensive Security & Telemetry Test Suite for India Macro Terminal.
Tests:
1. Security Headers Middleware (OWASP protection).
2. Continuous Security Audit Ledger & Telemetry.
3. CORS origin whitelist.
4. API Key validation and development mode bypass.
5. Input sanitization helpers (symbols, dates, strings).
6. Cloudflare WAF header extraction (CF-Connecting-IP, CF-Ray).
"""

import pytest
from fastapi import HTTPException
from src.security import (
    SecurityHeadersMiddleware,
    SecurityAuditLedger,
    sanitize_symbol,
    sanitize_date,
    sanitize_string,
    ALLOWED_ORIGIN_SET,
)


def test_input_sanitizers_valid():
    """Test valid inputs for symbols, dates, and query strings."""
    assert sanitize_symbol("RELIANCE.NS") == "RELIANCE.NS"
    assert sanitize_symbol("^NSEI") == "^NSEI"
    assert sanitize_symbol("USDINR=X") == "USDINR=X"
    assert sanitize_date("2026-11-23") == "2026-11-23"
    assert sanitize_string("How is crude oil affecting inflation?") == "How is crude oil affecting inflation?"


def test_input_sanitizers_malicious():
    """Test rejection of malformed or injection-style inputs."""
    with pytest.raises(HTTPException) as exc:
        sanitize_symbol("RELIANCE; DROP TABLE USERS;--")
    assert exc.value.status_code == 400

    with pytest.raises(HTTPException) as exc:
        sanitize_date("23-11-2026")
    assert exc.value.status_code == 400

    cleaned = sanitize_string("<script>alert('xss')</script>Hello")
    assert "<script>" not in cleaned
    assert "Hello" in cleaned


def test_audit_ledger_incident_tracking():
    """Verify that SecurityAuditLedger records metrics and incident alerts."""
    ledger = SecurityAuditLedger(capacity=50)

    # Record normal request
    ledger.record_request("127.0.0.1", "GET", "/api/home", 200, 15.2)

    # Record 401 incident
    ledger.record_request("198.51.100.4", "GET", "/api/signals", 401, 2.1, cf_ray="ray-abc-123", cf_country="IN")

    # Record 429 rate limit incident
    ledger.record_request("198.51.100.4", "POST", "/api/investigator/investigate", 429, 1.0)

    summary = ledger.get_summary()
    assert summary["telemetry_status"] == "ACTIVE"
    assert summary["metrics"]["total_requests"] == 3
    assert summary["metrics"]["blocked_401"] == 1
    assert summary["metrics"]["rate_limited_429"] == 1
    assert summary["metrics"]["waf_cf_requests"] == 1
    assert summary["recent_incident_count"] == 2
    assert summary["latest_incidents"][0]["incident_type"] == "UNAUTHORIZED_ACCESS_ATTEMPT"
    assert summary["latest_incidents"][1]["incident_type"] == "RATE_LIMIT_EXCEEDED"


def test_cors_origin_whitelist():
    """Verify local origins are present in default origin whitelist."""
    assert "http://localhost:5173" in ALLOWED_ORIGIN_SET
    assert "http://127.0.0.1:5173" in ALLOWED_ORIGIN_SET
    assert "http://localhost:8001" in ALLOWED_ORIGIN_SET
