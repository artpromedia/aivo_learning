"""GET /model-registry — the governed model registry as the gateway sees it
(ADR 0024).

One row per registered pool model (ml/model-registry/<model>.json,
validated by aivo_ml.model_registry) joined to what THIS service owns:

  * ``readinessStatus`` — DERIVED from the acquisition registry and the
    signed approval ladder (never the value written in the record);
  * ``recordIssues`` — every validation issue, so a tampered or drifted
    record is shown with its problems instead of vanishing;
  * ``serving`` — the active traffic binding the invoke route would use and
    the readiness plane's live worker state (``live`` only when the
    runtime's self-reported digest matches the binding), i.e. the
    admin-visible model health;
  * ``healthStatus`` — that live state; the file's value is always
    ``unknown`` by contract (health is never written to a file).

Nothing here is asserted: an unreadable registry answers 503 with a reason
code, a missing database answers rows whose serving state is honestly
``unavailable``.
"""

from __future__ import annotations

import os
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from fastapi.concurrency import run_in_threadpool

from model_serving_svc import metrics
from model_serving_svc.contracts import AIVO_MODEL_FAMILY
from model_serving_svc.db import get_session
from model_serving_svc.routes.readiness import (
    LEDGER_UNAVAILABLE,
    _fetch_active_traffic_bindings,
    _resolve_worker_state,
)
from model_serving_svc.workload_identity import WorkloadPrincipal, require_read

router = APIRouter()

#: Container overrides (the ml package may be installed away from the checkout).
CANDIDATES_DIR_ENV = "AIVO_ACQUISITION_CANDIDATES_DIR"
APPROVALS_DIR_ENV = "AIVO_APPROVALS_DIR"


def _dir(env_name: str) -> Path | None:
    value = os.environ.get(env_name, "").strip()
    return Path(value) if value else None


def _load_registry_rows() -> list[dict[str, Any]]:
    """The validated registry view (file reads; runs in the threadpool)."""
    try:
        from aivo_ml.model_registry import registry_dir, registry_view
    except ImportError as exc:  # the ml package is a declared dependency
        raise HTTPException(
            status_code=503,
            detail={"code": "model-registry-unavailable", "reason": f"import:{type(exc).__name__}"},
        ) from exc
    root = registry_dir()
    if not root.is_dir():
        raise HTTPException(
            status_code=503,
            detail={"code": "model-registry-unavailable", "reason": f"registry-dir-missing:{root}"},
        )
    try:
        return registry_view(root, _dir(CANDIDATES_DIR_ENV), _dir(APPROVALS_DIR_ENV))
    except (OSError, ValueError) as exc:
        raise HTTPException(
            status_code=503,
            detail={
                "code": "model-registry-unavailable",
                "reason": f"unreadable:{type(exc).__name__}",
            },
        ) from exc


def _active_bindings() -> tuple[dict[str, dict[str, Any]], str | None]:
    session = get_session()
    if session is None:
        return {}, "registry-not-configured"
    try:
        return _fetch_active_traffic_bindings(session), None
    except Exception as exc:  # the ledger's failure is reported, never raised into a 500
        return {}, f"{LEDGER_UNAVAILABLE}:{type(exc).__name__}"
    finally:
        session.close()


@router.get("/model-registry")
async def model_registry(
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    rows = await run_in_threadpool(_load_registry_rows)
    active, ledger_error = await run_in_threadpool(_active_bindings)
    observed_at = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    models: list[dict[str, Any]] = []
    for row in rows:
        model_id = str(row.get("modelId") or "")
        binding = active.get(model_id) if model_id in AIVO_MODEL_FAMILY else None
        if ledger_error is not None:
            state, reasons = "unavailable", [ledger_error]
        else:
            state, reasons = await _resolve_worker_state(model_id, binding)
        metrics.record_serving_state(model_id, state)
        models.append(
            {
                **row,
                "healthStatus": state,
                "serving": {
                    "state": state,
                    "reasonCodes": reasons,
                    "activeTrafficBinding": (
                        {
                            "deploymentId": binding.get("deployment_id"),
                            "stage": binding.get("stage"),
                            "modelVersion": binding.get("model_version"),
                            "artifactDigest": binding.get("artifact_digest"),
                        }
                        if binding
                        else None
                    ),
                },
            }
        )
    return {
        "observedAt": observed_at,
        "source": "ml/model-registry + model-serving-svc.model_deployment_bindings",
        "models": models,
    }
