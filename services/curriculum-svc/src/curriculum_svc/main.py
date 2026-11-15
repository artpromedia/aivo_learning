"""
curriculum-svc — read-only curriculum lookup over the bundled
skill-graphs / content-pack snapshot. See README.md for scope.
"""

from __future__ import annotations

import os
import re
from urllib.parse import urlparse

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from curriculum_svc.api_docs import fastapi_docs_kwargs
from curriculum_svc.auth import verify_auth_config_or_raise
from curriculum_svc.error_envelopes import install_error_envelope_handlers
from curriculum_svc.grounding_references import verify_grounding_sources_or_raise
from curriculum_svc.routes import (
    authoring,
    crosswalks,
    grounding,
    health,
    jurisdictions,
    lookup,
    validate,
)

# Fail closed at boot: in production the service refuses to start unless a
# real credential mechanism (INTERNAL_SERVICE_TOKEN or JWT_PUBLIC_KEY) is
# configured. See curriculum_svc.auth for the rationale.
verify_auth_config_or_raise()
# ...and unless the grounding reference registry, its pinned source files and
# the coverage matrix load (curriculum_svc.grounding_references).
verify_grounding_sources_or_raise()

app = FastAPI(
    # /docs, /redoc and /openapi.json only outside production (X11, api_docs.py).
    **fastapi_docs_kwargs(),
    title="AIVO Curriculum Service",
    version="0.1.0",
    description="Read-only curriculum lookup over the AIVO skill-graphs and content-pack catalogue.",
)

# Ad-hoc error paths answer the frozen ApiErrorEnvelope contract (GL-A9-3).
install_error_envelope_handlers(app)


_PRODUCTION_LIKE_ENVS = {"production", "staging"}

_LOCAL_ORIGIN_RE = re.compile(
    r"^https?://(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|[^/]+\.local)(:\d+)?$",
    re.IGNORECASE,
)


def _is_production_like() -> bool:
    return (
        os.environ.get("NODE_ENV") in _PRODUCTION_LIKE_ENVS
        or os.environ.get("ENV") in _PRODUCTION_LIKE_ENVS
    )


def _assert_production_origin(origin: str) -> None:
    """Mirror @aivo/security assertProductionOrigin (packages/security/src/
    cors-origins.ts): wildcard, localhost/dev, non-TLS, and path-bearing
    entries are configuration ERRORS in production/staging — refuse to boot."""
    if origin in ("*", "null") or "*" in origin:
        raise RuntimeError(
            f'CORS_ORIGINS entry "{origin}" contains a wildcard — production requires explicit origins'
        )
    if _LOCAL_ORIGIN_RE.match(origin):
        raise RuntimeError(
            f'CORS_ORIGINS entry "{origin}" is a localhost/dev origin — not allowed in production'
        )
    parsed = urlparse(origin)
    if not parsed.scheme or not parsed.netloc:
        raise RuntimeError(f'CORS_ORIGINS entry "{origin}" is not a valid absolute origin')
    if parsed.scheme != "https":
        raise RuntimeError(
            f'CORS_ORIGINS entry "{origin}" is not https — credentialed production origins must be TLS'
        )
    if parsed.path not in ("", "/") or parsed.query or parsed.fragment:
        raise RuntimeError(
            f'CORS_ORIGINS entry "{origin}" must be a bare origin (scheme://host[:port]) with no path'
        )


def _parse_cors_origins() -> list[str]:
    """Parse ``CORS_ORIGINS``; production/staging fail closed (unset ⇒ deny-all)
    and reject wildcard/localhost/non-https/path-bearing entries at startup,
    mirroring the shared @aivo/security CORS policy."""
    raw = os.environ.get("CORS_ORIGINS", "").strip()
    configured = [s.strip().rstrip("/") for s in raw.split(",") if s.strip()] if raw else []
    if _is_production_like():
        for origin in configured:
            _assert_production_origin(origin)
        return configured
    if configured:
        return configured
    return [
        "http://localhost:3000",
        "http://localhost:5000",
        "http://localhost:5173",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5000",
    ]


app.add_middleware(
    CORSMiddleware,
    allow_origins=_parse_cors_origins(),
    allow_credentials=True,
    allow_methods=["GET"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/api/curriculum", tags=["health"])
app.include_router(health.root_router, tags=["health"])
app.include_router(lookup.router, prefix="/api/curriculum", tags=["curriculum"])
app.include_router(jurisdictions.router, prefix="/api/curriculum", tags=["curriculum"])
app.include_router(validate.router, prefix="/api/curriculum", tags=["curriculum"])
app.include_router(authoring.router, prefix="/api/curriculum", tags=["authoring"])
app.include_router(crosswalks.router, prefix="/api/curriculum", tags=["crosswalks"])
# Service-to-service only; deliberately outside the /api/curriculum prefix.
app.include_router(grounding.router, tags=["internal"])
