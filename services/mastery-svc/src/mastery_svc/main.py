import os
import re
from contextlib import asynccontextmanager
from urllib.parse import urlparse

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from mastery_svc._observability import add_observability
from mastery_svc.api_docs import fastapi_docs_kwargs
from mastery_svc.error_envelopes import install_error_envelope_handlers

# shadow_estimates: CC-32 provenance ledger (never mastery); tables: the owner's ORM models.
from mastery_svc.models import (  # noqa: F401 — registers ORM models on Base.metadata
    shadow_estimates,
    tables,
)
from mastery_svc.models.database import Base, engine
from mastery_svc.routes import governance, health, kt_shadow, mastery, observations
from mastery_svc.services import kt_shadow_ledger


def _startup_tables() -> list:
    """Tables the service may create on an EMPTY standalone/test database.
    Drizzle-owned tables (``info["drizzle_owned"]`` — the CC-32 shadow
    ledger) are excluded: an ORM-created ``shadow_model_estimates`` would
    carry none of migration 0257's CHECKs / guard triggers / role and
    would then make 0257 itself fail. Ordering requirement: 0257 is
    journaled and applied BEFORE this service is deployed; until the
    ledger is proven at startup the shadow seam answers 503."""
    return [t for t in Base.metadata.sorted_tables if not t.info.get("drizzle_owned")]


@asynccontextmanager
async def lifespan(app: FastAPI):
    # No-op against the platform DB (Drizzle owns the tables); does real work for
    # standalone/test runs against an empty database — never for the shadow ledger.
    if engine is not None:
        Base.metadata.create_all(bind=engine, checkfirst=True, tables=_startup_tables())
        # CC-32: prove the ledger (read-only probe) before the seam opens; a
        # missing / unguarded ledger keeps every /api/mastery/shadow/kt route
        # closed (LEDGER_UNAVAILABLE) instead of being silently created here.
        ledger = kt_shadow_ledger.probe_and_install(engine)
        import logging

        logging.getLogger("mastery-svc").info(
            "kt shadow ledger %s (%s)",
            "available" if ledger.available else "unavailable",
            ledger.reason,
        )
    # P1 — load the latest trained DKT weights if configured (DKT_WEIGHTS_PATH). A missing file or a
    # torch-less deployment simply leaves DKT unavailable and BKT serves everything.
    from mastery_svc.services import dkt

    if dkt.service.load():
        import logging

        logging.getLogger("mastery-svc").info("DKT weights loaded (%s)", dkt.service.version)
    yield


app = FastAPI(
    # /docs, /redoc and /openapi.json only outside production (X11, api_docs.py).
    **fastapi_docs_kwargs(),
    title="AIVO Mastery Service",
    version="1.0.0",
    description="Local knowledge-tracing model (BKT) — drives the LLM's delivery level and "
    "closes the learning loop by ingesting graded answers.",
    lifespan=lifespan,
)

add_observability(app, "mastery-svc")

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
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(governance.router, tags=["Governance"])
app.include_router(health.router, tags=["Health"])
app.include_router(health.router, prefix="/api/mastery", tags=["Health"])
app.include_router(
    observations.router, prefix="/api/mastery/observations", tags=["Observation Intake"]
)
app.include_router(mastery.router, prefix="/api/mastery", tags=["Mastery"])
# CC-32: aivo-kt shadow-estimate seam — service identity only, kill switch
# AIVO_KT_SHADOW, provenance rows the deterministic owner ignores; no mastery write.
app.include_router(kt_shadow.router, prefix="/api/mastery/shadow/kt", tags=["KT Shadow"])
