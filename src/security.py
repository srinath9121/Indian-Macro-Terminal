"""
Institutional Security & Hardening Module for India Macro Terminal.

Provides:
1. Security Headers Middleware (OWASP recommended headers).
2. Configurable CORS with environment whitelisting and sensible local defaults.
3. API Key / Bearer Authentication with zero-friction development fallback.
4. Input validation and sanitization helpers for tickers, dates, and query limits.
5. WebSocket connection security & origin checking.
"""

from __future__ import annotations

import os
import re
import logging
from typing import Optional, Set
from fastapi import Request, HTTPException, Security, WebSocket, status
from fastapi.security.api_key import APIKeyHeader
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response

logger = logging.getLogger("terminal.security")

# ─────────────────────────────────────────────────────────────────────────────
# CONFIGURATION
# ─────────────────────────────────────────────────────────────────────────────
TERMINAL_API_KEY = os.getenv("TERMINAL_API_KEY", "").strip()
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
    "/favicon.ico",
}


# ─────────────────────────────────────────────────────────────────────────────
# 1. SECURITY HEADERS MIDDLEWARE
# ─────────────────────────────────────────────────────────────────────────────
class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """
    Applies strict institutional defense headers to all HTTP responses.
    Mitigates Clickjacking, MIME sniffing, XSS, and unapproved framing.
    """

    async def dispatch(self, request: Request, call_next) -> Response:
        response: Response = await call_next(request)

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

        # Basic Content Security Policy for API JSON payloads and terminal safety
        if "content-security-policy" not in response.headers:
            response.headers["Content-Security-Policy"] = (
                "default-src 'self'; frame-ancestors 'none';"
            )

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

    if not key or key != TERMINAL_API_KEY:
        logger.warning(
            f"Unauthorized request to {request.url.path} from {request.client.host if request.client else 'unknown'}"
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Institutional Terminal: Invalid or missing API key (X-API-KEY or Bearer)",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return key


# ─────────────────────────────────────────────────────────────────────────────
# 3. WEBSOCKET SECURITY & ORIGIN VALIDATION
# ─────────────────────────────────────────────────────────────────────────────
def validate_websocket_origin(websocket: WebSocket) -> bool:
    """
    Validates WebSocket origin header against the allowed origins set.
    Allows connections with missing Origin (e.g. native apps/cli/scripts) in dev mode.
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
        # Check subprotocols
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
    # Strip dangerous HTML/control characters for terminal safety
    return re.sub(r"[<>]", "", cleaned)
