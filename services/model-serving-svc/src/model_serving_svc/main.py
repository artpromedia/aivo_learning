"""model-serving-svc — the authenticated internal model gateway (A8).

Charter: one gateway, isolated deployments, application code never calls
raw model runtimes. This service is the registry + routing half; runtimes
(vLLM/ONNX/triton) attach per model via AIVO_MODEL_RUNTIME_<MODEL>_URL.
Until a real deployment binding AND runtime exist for a model, every invoke
answers the truthful UnavailableStateEnvelope — no mock inference exists in
this codebase.
"""

from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, PlainTextResponse
from sqlalchemy.exc import SQLAlchemyError

from model_serving_svc.routes import (
    dataset_releases,
    deployments,
    invoke,
    model_program,
    model_registry,
    operator_status,
    readiness,
    serving_gate,
    shadow_evaluation,
    source_cards,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Fail closed at boot (P0): in production, an unsafe model-plane
    configuration — a hosted endpoint on the self-hosted plane, an unpinned
    revision, remote code, dynamic LoRA, or a per-learner adapter — stops the
    process rather than serving in a compromised posture. Outside production
    the same violations are logged as warnings. Only the ENVIRONMENT is
    checked here (registry bindings are checked by the preflight CLI /
    readiness surface, since the DB may not be reachable at import)."""
    from model_serving_svc.config_validator import assert_production_safe, is_production

    violations = assert_production_safe()  # raises in production on any violation
    if violations and not is_production():
        logger = logging.getLogger("model-serving-svc.config_validator")
        for v in violations:
            logger.warning("model-plane config violation [%s]: %s %s", v.code, v.message, v.detail)
    yield


app = FastAPI(
    title="AIVO Model Serving Gateway",
    version="1.0.0",
    description="The one authenticated internal gateway for self-hosted AIVO model inference. "
    "Serves only from registered, contract-validated deployment bindings; honest unavailable "
    "states otherwise.",
    lifespan=lifespan,
)

app.include_router(deployments.router, prefix="/api/model-serving", tags=["deployments"])
app.include_router(invoke.router, prefix="/api/model-serving", tags=["inference"])
app.include_router(readiness.router, prefix="/api/model-serving", tags=["readiness"])
app.include_router(model_program.router, prefix="/api/model-serving", tags=["model-program"])
app.include_router(source_cards.router, prefix="/api/model-serving", tags=["model-program"])
app.include_router(dataset_releases.router, prefix="/api/model-serving", tags=["model-program"])
# CC-35: shadow evaluation — declare / compare / inspect / stop. The compare
# route is the ONLY shadow-traffic entry and answers receipts, never outputs.
app.include_router(shadow_evaluation.router, prefix="/api/model-serving", tags=["shadow"])
# ADR 0024: the governed model registry as the gateway sees it (derived
# readiness + live serving state per pool model).
app.include_router(model_registry.router, prefix="/api/model-serving", tags=["model-registry"])
# C13: versioned operator status read model — campaigns / candidates /
# base models / deployments (with rollback target) / four-result readiness.
# Read scope only; documents built by operator_status.py over registry rows.
app.include_router(operator_status.router, prefix="/api/model-serving", tags=["operator-status"])
# P03: the post-rollout serving gate's read half — required pools, ceilings,
# kill switch and ACCEPTED runtime identities (read scope; no inference).
app.include_router(serving_gate.router, prefix="/api/model-serving", tags=["readiness"])

#: The reads the Model Production Readiness Audit makes
#: (scripts/ci/model-production-readiness.mjs ENDPOINTS + the serving gate's
#: read half). Each runs under ONE registry time budget (db.request_budget):
#: per-statement bounds alone let a slow-but-alive registry keep a read with
#: several statements running past the audit's 10 s per-request deadline.
AUDITED_READ_PATHS: frozenset[str] = frozenset(
    {
        "/api/model-serving/health",
        "/api/model-serving/model-program/status/readiness",
        "/api/model-serving/readiness",
        "/api/model-serving/model-program/dataset-releases",
        "/api/model-serving/serving-gate",
    }
)


class AuditedReadBudget:
    """Pure ASGI middleware: an audited GET's registry waits share one
    budget. The ContextVar set here follows the request into the worker
    thread its sync route (or run_in_threadpool) runs on."""

    def __init__(self, app: Any) -> None:
        self.app = app

    async def __call__(self, scope: Any, receive: Any, send: Any) -> None:
        if (
            scope.get("type") == "http"
            and scope.get("method") == "GET"
            and scope.get("path") in AUDITED_READ_PATHS
        ):
            from model_serving_svc.db import request_budget

            with request_budget():
                await self.app(scope, receive, send)
            return
        await self.app(scope, receive, send)


app.add_middleware(AuditedReadBudget)

#: Registry failures that mean "the dependency cannot answer right now" (as
#: opposed to a data/integrity error a write path must surface as itself).
_REGISTRY_AVAILABILITY_REASONS = frozenset(
    {
        "registry-database-unreachable",
        "registry-database-auth-failed",
        "registry-database-missing",
        "registry-schema-missing",
        "registry-permission-denied",
        "registry-query-timeout",
        "registry-pool-exhausted",
    }
)


@app.exception_handler(SQLAlchemyError)
async def registry_unavailable_handler(request: Request, exc: SQLAlchemyError) -> JSONResponse:
    """Safety net for every route that does not type its own registry
    failures: an unavailable registry answers the typed 503 envelope with a
    correlation id (db.report_registry_failure logs class + SQLSTATE only),
    never an unhandled 500 — whose traceback would carry SQL text and bound
    values into the log, and after which uvicorn drops the connection. The
    audited reads (readiness, operator readiness, dataset releases) type
    their failures in-route; anything that is not an availability failure
    (integrity/data errors, SQL defects) stays an error."""
    from model_serving_svc.db import (
        classify_registry_error,
        report_registry_failure,
        unavailable_envelope,
    )

    if classify_registry_error(exc) not in _REGISTRY_AVAILABILITY_REASONS:
        raise exc
    reason, correlation_id = report_registry_failure(
        exc, route=f"{request.method} {request.url.path}"
    )
    return JSONResponse(
        status_code=503,
        content={"detail": unavailable_envelope("model-serving.registry", reason, correlation_id)},
    )


def _health_payload() -> dict:
    from model_serving_svc import kill_switch
    from model_serving_svc.db import get_engine
    from model_serving_svc.workload_identity import auth_mode, get_state

    kill = kill_switch.snapshot()
    return {
        "status": "ok",
        "service": "model-serving-svc",
        "registryConfigured": get_engine() is not None,
        # Both kill-switch levers (env + runtime), see kill_switch.py.
        "killSwitch": kill["engagedModels"],
        "authMode": auth_mode(dict(os.environ)),
        # Where cross-replica state lives (CC-05). `process-local` means the
        # runtime kill switch and single-use replay tracking are per process —
        # honest for a local run, refused in production at boot.
        "sharedState": {
            "replayStore": get_state().replay.kind,
            "killSwitchStore": kill["store"],
            "killSwitchStoreStatus": kill["storeStatus"],
            "replicaLocal": kill["replicaLocal"],
        },
    }


@app.get("/api/model-serving/health")
def health() -> dict:
    return _health_payload()


# ALSO mounted at root (no prefix, no auth) so k8s liveness/readiness probes
# and ci/components.json's smoke check can hit /health without a service
# token — the same dual-mount convention curriculum-svc/brain-svc/ai-svc use
# (routes/health.py: root_router alongside the prefixed router).
@app.get("/health", include_in_schema=False)
def root_health() -> dict:
    return _health_payload()


@app.get("/healthz", include_in_schema=False)
def root_healthz() -> dict:
    return _health_payload()


# P03 — probes split by what they prove (staging audit 35845416553 saw 2/2
# Ready on the shallow health route while the registry reads answered 500).
#
# LIVENESS / STARTUP: the process answers. No registry, no JWKS, no runtime —
# a dependency outage must never restart healthy pods (the kill-switch
# refresh inside /health IS a registry read, so /health is not shallow).
_LIVENESS = {"status": "alive", "service": "model-serving-svc"}


@app.get("/livez", include_in_schema=False)
def root_livez() -> dict:
    return dict(_LIVENESS)


@app.get("/api/model-serving/livez", include_in_schema=False)
def livez() -> dict:
    return dict(_LIVENESS)


# READINESS: the bounded dependency check (dependency_readiness.py) —
# registry connectivity, the invoke path's relations/columns and the
# cross-replica shared state. 503 takes the replica out of the Service.
# Unauthenticated and non-sensitive (kubelet probes carry no credential);
# it never depends on a model being qualified, so a management plane with
# nothing servable stays reachable for remediation (serving is the SEPARATE
# gate: GET /api/model-serving/serving-gate + serving_gate.py).
def _readiness_response() -> JSONResponse:
    from model_serving_svc import dependency_readiness

    document = dependency_readiness.evaluate()
    return JSONResponse(
        status_code=200 if document["status"] == "ready" else 503,
        content=document,
        headers={"cache-control": "no-store"},
    )


@app.get("/readyz", include_in_schema=False)
def root_readyz() -> JSONResponse:
    return _readiness_response()


@app.get("/api/model-serving/readyz", include_in_schema=False)
def readyz() -> JSONResponse:
    return _readiness_response()


# ADR 0024 / CC-10 HOLD closed: the Prometheus text exposition of the
# gateway's own counters and gauges (metrics.py). Every label set is checked
# against the closed vocabulary at render time; no identifier, no content.
# Unauthenticated like every other service's /metrics — the scrape peer is
# pinned by NetworkPolicy, and the series carry aggregates only.
@app.get("/metrics", include_in_schema=False)
def root_metrics() -> PlainTextResponse:
    from model_serving_svc.metrics import render_metrics

    return PlainTextResponse(render_metrics(), media_type="text/plain; version=0.0.4")
