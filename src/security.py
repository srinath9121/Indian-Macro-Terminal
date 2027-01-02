"""
Institutional Security, Telemetry & Hardening Module for India Macro Terminal.

Provides:
1. Security Headers Middleware (OWASP recommended headers).
2. Configurable CORS with environment whitelisting and sensible local defaults.
3. API Key / Bearer Authentication with zero-friction development fallback.
4. Input validation and sanitization helpers for tickers, dates, and query limits.
5. WebSocket connection security & origin checking.
6. Continuous Security Audit Logger & Structured Request Telemetry.
7. Cloudflare / WAF-aware IP detection (CF-Connecting-IP, X-Forwarded-For).
"""

from __future__ import annotations

import os
import hmac
import re
import time
import json
import logging
from collections import deque
from typing import Optional, Set, Dict, Any, List
from fastapi import Request, HTTPException, Security, WebSocket, status
from fastapi.security.api_key import APIKeyHeader
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response

logger = logging.getLogger("terminal.security")
telemetry_logger = logging.getLogger("terminal.audit")

# ─────────────────────────────────────────────────────────────────────────────
# CONFIGURATION
# ─────────────────────────────────────────────────────────────────────────────
TERMINAL_API_KEY = os.getenv("TERMINAL_API_KEY", "").strip()
# Public research reads may remain open. Internal writes require a separate secret.
TERMINAL_ADMIN_KEY = os.getenv("TERMINAL_ADMIN_KEY", "").strip()
ALLOW_ALL_ORIGINS = os.getenv("ALLOW_ALL_ORIGINS", "false").lower() in ("true", "1")

# Default trusted origins for local and deployed preview terminals
DEFAULT_ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:8001",
    "http://127.0.0.1:8001",
]

# Read extra comma-separated origins from ALLOWED_ORIGINS env var
EXTRA_ORIGINS = [
    o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()
]
ALLOWED_ORIGIN_SET: Set[str] = set(DEFAULT_ALLOWED_ORIGINS + EXTRA_ORIGINS)

# Paths exempt from API key checks (public health, docs, market status, schema)
EXEMPT_PATHS = {
    "/",
    "/health",
    "/docs",
    "/redoc",
    "/openapi.json",
    "/api/market-status",
    "/api/security/audit",
    "/favicon.ico",
}


# ─────────────────────────────────────────────────────────────────────────────
# CONTINUOUS SECURITY AUDIT & TELEMETRY LEDGER
# ─────────────────────────────────────────────────────────────────────────────
class SecurityAuditLedger:
    """
    In-memory circular telemetry buffer tracking security incidents,
    WAF headers, status anomalies, and client latency.
    """

    def __init__(self, capacity: int = 500):
        self.capacity = capacity
        self.recent_events: deque = deque(maxlen=capacity)
        self.stats = {
            "total_requests": 0,
            "blocked_401": 0,
            "rate_limited_429": 0,
            "client_errors_400": 0,
            "server_errors_500": 0,
            "waf_cf_requests": 0,
            "start_time": time.time(),
        }

    def record_request(
        self,
        ip: str,
        method: str,
        path: str,
        status_code: int,
        duration_ms: float,
        cf_ray: Optional[str] = None,
        cf_country: Optional[str] = None,
        country: Optional[str] = None,
        user_agent: Optional[str] = None,
        **kwargs: Any,
    ):
        self.stats["total_requests"] += 1
        if cf_ray:
            self.stats["waf_cf_requests"] += 1

        is_incident = False
        incident_type = None

        if status_code == 401:
            self.stats["blocked_401"] += 1
            is_incident = True
            incident_type = "UNAUTHORIZED_ACCESS_ATTEMPT"
        elif status_code == 429:
            self.stats["rate_limited_429"] += 1
            is_incident = True
            incident_type = "RATE_LIMIT_EXCEEDED"
        elif status_code == 400:
            self.stats["client_errors_400"] += 1
            is_incident = True
            incident_type = "MALFORMED_INPUT"
        elif status_code >= 500:
            self.stats["server_errors_500"] += 1
            is_incident = True
            incident_type = "SERVER_FAULT"

        resolved_country = cf_country or country
        event = {
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "ip": ip,
            "method": method,
            "path": path,
            "status": status_code,
            "latency_ms": round(duration_ms, 2),
            "cf_ray": cf_ray,
            "country": resolved_country,
            "user_agent": user_agent[:120] if user_agent else None,
            "is_incident": is_incident,
            "incident_type": incident_type,
        }

        self.recent_events.append(event)

        # Output structured JSON log for external collectors (Axiom, BetterStack, CloudWatch)
        if is_incident or status_code >= 400:
            telemetry_logger.warning(json.dumps(event))

    def get_summary(self) -> Dict[str, Any]:
        uptime_sec = round(time.time() - self.stats["start_time"])
        incidents = [e for e in self.recent_events if e["is_incident"]]
        return {
            "telemetry_status": "ACTIVE",
            "uptime_seconds": uptime_sec,
            "metrics": self.stats,
            "recent_incident_count": len(incidents),
            # Public endpoint: never return request identifiers, paths or user agents.
            "latest_incidents": [
                {key: event[key] for key in ("timestamp", "status", "latency_ms", "incident_type")}
                for event in incidents[-20:]
            ],
        }


audit_ledger = SecurityAuditLedger(capacity=1000)


def extract_client_ip(request: Request) -> str:
    """
    Extracts real client IP prioritizing trusted WAF / reverse proxy headers:
    1. CF-Connecting-IP (Cloudflare)
    2. True-Client-IP (Cloudflare Enterprise / Akamai)
    3. X-Forwarded-For (standard proxy)
    4. Client host
    """
    cf_ip = request.headers.get("cf-connecting-ip")
    if cf_ip:
        return cf_ip.strip()

    true_ip = request.headers.get("true-client-ip")
    if true_ip:
        return true_ip.strip()

    x_forwarded = request.headers.get("x-forwarded-for")
    if x_forwarded:
        return x_forwarded.split(",")[0].strip()

    if request.client:
        return request.client.host
    return "unknown"


# ─────────────────────────────────────────────────────────────────────────────
# 1. SECURITY HEADERS & TELEMETRY MIDDLEWARE
# ─────────────────────────────────────────────────────────────────────────────
class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """
    Applies strict institutional defense headers to all HTTP responses
    and logs request performance & security incidents into the audit ledger.
    """

    async def dispatch(self, request: Request, call_next) -> Response:
        t0 = time.time()
        client_ip = extract_client_ip(request)
        cf_ray = request.headers.get("cf-ray")
        cf_country = request.headers.get("cf-ipcountry")
        user_agent = request.headers.get("user-agent")

        try:
            response: Response = await call_next(request)
        except Exception as exc:
            duration = (time.time() - t0) * 1000
            try:
                audit_ledger.record_request(
                    ip=client_ip,
                    method=request.method,
                    path=request.url.path,
                    status_code=500,
                    duration_ms=duration,
                    cf_ray=cf_ray,
                    cf_country=cf_country,
                    country=cf_country,
                    user_agent=user_agent,
                )
            except Exception as audit_err:
                logger.debug("Audit ledger logging error on exception: %s", audit_err)
            raise exc

        duration = (time.time() - t0) * 1000

        # Protect against MIME sniffing
        response.headers["X-Content-Type-Options"] = "nosniff"

        # Clickjacking mitigation
        response.headers["X-Frame-Options"] = "DENY"

        # Legacy XSS protection for older agents
        response.headers["X-XSS-Protection"] = "1; mode=block"

        # Referrer privacy
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"

        # Restrict dangerous device permissions
        response.headers["Permissions-Policy"] = (
            "geolocation=(), camera=(), microphone=(), payment=(), usb=()"
        )

        # Basic Content Security Policy
        if "content-security-policy" not in response.headers:
            response.headers["Content-Security-Policy"] = (
                "default-src 'self'; "
                "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
                "font-src 'self' https://fonts.gstatic.com data:; "
                "img-src 'self' data: https:; "
                "connect-src 'self' wss: https:; "
                "frame-ancestors 'none';"
            )

        # Log into continuous audit telemetry (safeguarded)
        try:
            audit_ledger.record_request(
                ip=client_ip,
                method=request.method,
                path=request.url.path,
                status_code=response.status_code,
                duration_ms=duration,
                cf_ray=cf_ray,
                cf_country=cf_country,
                country=cf_country,
                user_agent=user_agent,
            )
        except Exception as audit_err:
            logger.debug("Audit ledger logging error: %s", audit_err)

        return response


# ─────────────────────────────────────────────────────────────────────────────
# 2. API KEY AUTHENTICATION
# ─────────────────────────────────────────────────────────────────────────────
api_key_header_scheme = APIKeyHeader(name="X-API-KEY", auto_error=False)


async def verify_api_key(
    request: Request,
    api_key_header: Optional[str] = Security(api_key_header_scheme)
) -> Optional[str]:
    """
    Validates API key if configured.
    If TERMINAL_API_KEY is unset or empty, auth is in development mode (open).
    Supports either 'X-API-KEY' header or 'Authorization: Bearer <key>'.
    """
    if not TERMINAL_API_KEY:
        return None  # Dev mode / open access

    # Check exemption list
    if request.url.path in EXEMPT_PATHS:
        return None

    # Check X-API-KEY header
    key = api_key_header

    # Check Authorization: Bearer <token>
    if not key:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            key = auth_header.split(" ", 1)[1].strip()

    # Also accept query param ?api_key= for direct browser/inspection tools
    if not key:
        key = request.query_params.get("api_key")

    if not isinstance(key, str) or not hmac.compare_digest(key.encode("utf-8"), TERMINAL_API_KEY.encode("utf-8")):
        client_ip = extract_client_ip(request)
        logger.warning(
            f"Unauthorized request to {request.url.path} from {client_ip}"
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Institutional Terminal: Invalid or missing API key (X-API-KEY or Bearer)",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return key


async def require_admin_key(request: Request) -> None:
    """Fail closed for internal data writes, even when the public API is open."""
    if not TERMINAL_ADMIN_KEY:
        raise HTTPException(status_code=403, detail="Administrative operations are disabled.")
    key = request.headers.get("X-Terminal-Admin-Key", "")
    if not key or not hmac.compare_digest(key.encode("utf-8"), TERMINAL_ADMIN_KEY.encode("utf-8")):
        raise HTTPException(status_code=401, detail="Administrative authorization required.")


# ─────────────────────────────────────────────────────────────────────────────
# 3. WEBSOCKET SECURITY & ORIGIN VALIDATION
# ─────────────────────────────────────────────────────────────────────────────
def validate_websocket_origin(websocket: WebSocket) -> bool:
    """
    Validates WebSocket origin header against the allowed origins set.
    Allows connections with missing Origin in dev mode.
    """
    if ALLOW_ALL_ORIGINS or not TERMINAL_API_KEY:
        return True

    origin = websocket.headers.get("origin")
    if not origin:
        return True  # Direct non-browser clients permitted

    if origin in ALLOWED_ORIGIN_SET or any(
        origin.endswith(".vercel.app") or origin.endswith(".pages.dev")
        for _ in [1]
    ):
        return True

    logger.warning(f"Rejected untrusted WebSocket connection from origin: {origin}")
    return False


def validate_websocket_auth(websocket: WebSocket) -> bool:
    """
    Validates WebSocket authentication if TERMINAL_API_KEY is configured.
    Token can be passed via ?token=, ?api_key= or Sec-WebSocket-Protocol.
    """
    if not TERMINAL_API_KEY:
        return True

    token = websocket.query_params.get("token") or websocket.query_params.get("api_key")
    if not token:
        proto = websocket.headers.get("sec-websocket-protocol", "")
        if proto:
            parts = [p.strip() for p in proto.split(",")]
            if len(parts) >= 2 and parts[0] == "bearer":
                token = parts[1]

    if token == TERMINAL_API_KEY:
        return True

    logger.warning("Rejected unauthenticated WebSocket handshake")
    return False


# ─────────────────────────────────────────────────────────────────────────────
# 4. INPUT VALIDATION & SANITIZATION HELPERS
# ─────────────────────────────────────────────────────────────────────────────
_SYMBOL_REGEX = re.compile(r"^[A-Za-z0-9\.\^=_\-]{1,24}$")
_DATE_REGEX = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def sanitize_symbol(symbol: str) -> str:
    """Sanitizes asset ticker symbols to alphanumeric, dots, carets, and hyphens."""
    if not symbol or not _SYMBOL_REGEX.match(symbol):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid ticker symbol format: '{symbol}'. Must match alphanumeric pattern.",
        )
    return symbol.upper()


def sanitize_date(date_str: Optional[str]) -> Optional[str]:
    """Validates ISO date format YYYY-MM-DD."""
    if not date_str:
        return None
    if not _DATE_REGEX.match(date_str):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid date format: '{date_str}'. Expected YYYY-MM-DD.",
        )
    return date_str


def sanitize_string(text: Optional[str], max_len: int = 500) -> Optional[str]:
    """Bounds query text to prevent memory/regex attacks."""
    if text is None:
        return None
    cleaned = text.strip()
    if len(cleaned) > max_len:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Query string exceeds maximum length of {max_len} characters.",
        )
    return re.sub(r"[<>]", "", cleaned)
