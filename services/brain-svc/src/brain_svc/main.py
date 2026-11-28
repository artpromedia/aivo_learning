import logging
import os
import re
from contextlib import asynccontextmanager
from urllib.parse import urlparse

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from brain_svc._observability import add_observability
from brain_svc.api_docs import fastapi_docs_kwargs
from brain_svc.error_envelopes import install_error_envelope_handlers
from brain_svc.models.database import Base, engine
from brain_svc.routes import (
    adaptation,
    analysis,
    brain,
    curriculum,
    curriculum_context,
    curriculum_entities,
    governance,
    health,
    inbox,
    pacing,
    planning_summary,
    playground,
    recommendations,
    snapshots,
)
from brain_svc.services import ai_svc_client

_EXPECTED_404_RE = re.compile(
    r'"GET /api/brain/[0-9a-fA-F-]+(?:/review|/pre-clone-data|/next-action)? HTTP/[\d.]+" 404'
)


class _ExpectedNotFoundFilter(logging.Filter):
    """Suppress uvicorn access-log noise for the by-design 404 the frontend
    uses to detect that a learner's brain has not been cloned yet."""

    def filter(self, record: logging.LogRecord) -> bool:
        msg = record.getMessage()
        return not _EXPECTED_404_RE.search(msg)


logging.getLogger("uvicorn.access").addFilter(_ExpectedNotFoundFilter())


@asynccontextmanager
async def lifespan(app: FastAPI):
    if engine is not None:
        Base.metadata.create_all(bind=engine)
    # ADR 0011 Phase 8: fleet-safe adaptive-outbox drain (regression-signal
    # delivery to recommendation-svc with service auth + bounded retry).
    drain_task = None
    clone_worker_task = None
    pacing_repair_task = None
    pacing_receipt_task = None
    if engine is not None and os.environ.get("NODE_ENV") != "test":
        import asyncio

        from brain_svc.models.database import SessionLocal
        from brain_svc.services.outbox import run_outbox_drain_loop

        drain_task = asyncio.create_task(run_outbox_drain_loop(SessionLocal))

        # AIVO-P1-09: the durable consumer of the brain_clone_jobs outbox rows
        # that assessment-svc's baseline finalize commits transactionally.
        # Fleet-safe (advisory-lock election) like the outbox drain above.
        # BRAIN_CLONE_WORKER_ENABLED=false is the operational kill switch.
        if os.environ.get("BRAIN_CLONE_WORKER_ENABLED", "true").lower() != "false":
            from brain_svc.services.clone_job_worker import run_clone_job_worker_loop

            clone_worker_task = asyncio.create_task(run_clone_job_worker_loop(SessionLocal))

        # BX08 item 1: nightly, fleet-safe (advisory-lock elected) pacing
        # repair — creates missing plans for school-bound learners with a
        # term calendar and re-lays stale ones. Deterministic, no model
        # calls. BRAIN_PACING_REPAIR_ENABLED=false is the kill switch.
        from brain_svc.services.pacing_refresh import repair_enabled, run_pacing_repair_loop

        if repair_enabled():
            pacing_repair_task = asyncio.create_task(run_pacing_repair_loop(SessionLocal))

        # SG11: durable resumption of unfinished pacing fan-outs. A publish
        # event's fan-out is recorded on a receipt; this loop finishes the
        # ones a restart, a failed refresh or a future effective date left
        # open (per-receipt lease — fleet-safe). Kill switch:
        # BRAIN_PACING_RECEIPT_RECONCILE_ENABLED=false.
        from brain_svc.services.pacing_receipts import (
            reconcile_enabled,
            run_receipt_reconcile_loop,
        )
        from brain_svc.services.pacing_refresh import refresh_learners_pacing

        if reconcile_enabled():
            pacing_receipt_task = asyncio.create_task(
                run_receipt_reconcile_loop(SessionLocal, refresh=refresh_learners_pacing)
            )
    try:
        yield
    finally:
        if drain_task is not None:
            drain_task.cancel()
        if clone_worker_task is not None:
            clone_worker_task.cancel()
        if pacing_repair_task is not None:
            pacing_repair_task.cancel()
        if pacing_receipt_task is not None:
            pacing_receipt_task.cancel()


app = FastAPI(
    # /docs, /redoc and /openapi.json only outside production (X11, api_docs.py).
    **fastapi_docs_kwargs(),
    title="AIVO Brain Service",
    version="1.0.0",
    description="Brain clone pipeline, state management, and versioned snapshots",
    lifespan=lifespan,
)

# Structured request logging + /metrics for Prometheus scrape (Supp A).
add_observability(app, "brain-svc")

# Ad-hoc error paths answer the frozen ApiErrorEnvelope contract (GL-A9-3).
install_error_envelope_handlers(app)

# CC-07: brain-svc owns NO provider SDK/credential — every completion goes
# through ai-svc's governed Brain generation route. Production/staging without
# AI_SVC_URL + INTERNAL_AI_TOKEN is loud at boot (error log; hard refusal with
# AIVO_BRAIN_GENERATION_REQUIRED=1) and every generation call refuses.
ai_svc_client.assert_boot_configuration()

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
    """Parse the ``CORS_ORIGINS`` env var into an explicit allow-list.

    Mirrors the shared @aivo/security CORS policy (packages/security/src/
    cors-origins.ts). In production/staging an explicit list is required
    (unset ⇒ deny-all) and wildcard/localhost/non-https/path-bearing entries
    raise at startup; in development we default to the local web/marketing
    origins so the dev workflow keeps working without extra env wiring.
    """
    raw = os.environ.get("CORS_ORIGINS", "").strip()
    configured = [s.strip().rstrip("/") for s in raw.split(",") if s.strip()] if raw else []
    if _is_production_like():
        # Fail closed — no wildcard fallback in production/staging.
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
app.include_router(health.router, prefix="/api/brain", tags=["Health"])
app.include_router(brain.router, prefix="/api/brain", tags=["Brain"])
app.include_router(snapshots.router, prefix="/api/brain/snapshots", tags=["Snapshots"])
app.include_router(
    recommendations.router, prefix="/api/brain/recommendations", tags=["Recommendations"]
)
app.include_router(analysis.router, prefix="/api/brain/analysis", tags=["AI Analysis"])
app.include_router(curriculum.router, prefix="/api/brain/curriculum", tags=["Curriculum"])
app.include_router(pacing.router, prefix="/api/brain/pacing", tags=["Pacing"])
app.include_router(planning_summary.router, prefix="/api/brain", tags=["Planning Summary"])
app.include_router(curriculum_context.router, prefix="/api/brain", tags=["Curriculum Context"])
app.include_router(
    curriculum_entities.router,
    prefix="/api/brain/curriculum-entities",
    tags=["Curriculum Entities"],
)
app.include_router(adaptation.router, prefix="/api/brain", tags=["Tutor Adaptation"])
app.include_router(playground.router, prefix="/api/brain/playground", tags=["Playground"])
app.include_router(inbox.router, prefix="/api/brain/inbox", tags=["Brain Inbox"])
