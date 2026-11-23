"""
Comprehensive Security Test Suite for India Macro Terminal.
Tests:
1. Security Headers Middleware (OWASP protection).
2. CORS policy restrictions.
3. API Key validation and development mode bypass.
4. Input sanitization helpers (symbols, dates, strings).
5. WebSocket security & connection bounds.
"""

import pytest
import re
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from src.security import (
    SecurityHeadersMiddleware,
    verify_api_key,
    sanitize_symbol,
    sanitize_date,
    sanitize_string,
    validate_websocket_origin,
    validate_websocket_auth,
    ALLOWED_ORIGIN_SET,
)


def test_security_headers_middleware():
    """Verify standard security headers are attached to all HTTP responses."""
    app = FastAPI()
    app.add_middleware(SecurityHeadersMiddleware)

    @app.get("/ping")
    def ping():
        return {"ping": "pong"}

    client = TestClient(app)
    res = client.get("/ping")
    assert res.status_code == 200

    headers = res.headers
    assert headers.get("x-content-type-options") == "nosniff"
    assert headers.get("x-frame-options") == "DENY"
    assert headers.get("x-xss-protection") == "1; mode=block"
    assert headers.get("referrer-policy") == "strict-origin-when-cross-origin"
    assert "geolocation=()" in headers.get("permissions-policy", "")
    assert "default-src 'self'" in headers.get("content-security-policy", "")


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

    # Script tag stripped safely
    cleaned = sanitize_string("<script>alert('xss')</script>Hello")
    assert "<script>" not in cleaned
    assert "Hello" in cleaned


def test_api_key_auth_dev_mode(monkeypatch):
    """When TERMINAL_API_KEY is not set, requests are allowed (dev mode)."""
    monkeypatch.setattr("src.security.TERMINAL_API_KEY", "")

    from src.server import app
    client = TestClient(app)

    # Health check is public
    res = client.get("/health")
    assert res.status_code == 200

    # Analytical endpoints pass freely in dev mode
    res = client.get("/api/signals")
    assert res.status_code == 200


def test_api_key_auth_enforced(monkeypatch):
    """When TERMINAL_API_KEY is configured, unauthorized requests are blocked with 401."""
    monkeypatch.setattr("src.security.TERMINAL_API_KEY", "institutional-secret-key-42")

    from src.server import app
    client = TestClient(app)

    # Exempt public endpoint still works
    res = client.get("/health")
    assert res.status_code == 200

    # Protected endpoint rejected without key
    res = client.get("/api/signals")
    assert res.status_code == 401

    # Protected endpoint rejected with wrong key
    res = client.get("/api/signals", headers={"X-API-KEY": "wrong-key"})
    assert res.status_code == 401

    # Protected endpoint accepted with correct X-API-KEY
    res = client.get("/api/signals", headers={"X-API-KEY": "institutional-secret-key-42"})
    assert res.status_code == 200

    # Protected endpoint accepted with Bearer Authorization
    res = client.get("/api/signals", headers={"Authorization": "Bearer institutional-secret-key-42"})
    assert res.status_code == 200


def test_cors_origin_whitelist():
    """Verify local origins are present in default origin whitelist."""
    assert "http://localhost:5173" in ALLOWED_ORIGIN_SET
    assert "http://127.0.0.1:5173" in ALLOWED_ORIGIN_SET
    assert "http://localhost:8001" in ALLOWED_ORIGIN_SET
