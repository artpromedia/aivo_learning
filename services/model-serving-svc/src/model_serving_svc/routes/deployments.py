"""Deployment-binding registry routes (Workstream A8/A9).

POST /internal/deployments — internal-token-gated registration. Validates
the full contract (contracts.validate_binding); a violating binding is
refused with the complete issue list. Registering an active binding
deactivates the previous active one for the same (modelId, stage) in the
SAME transaction and returns it as the natural rollback pointer.

GET /deployments — the registry, honestly: rows straight from the table.
"""
from __future__ import annotations

import json
import os
from typing import Any

from fastapi import APIRouter, Body, Header, HTTPException
from sqlalchemy import text

from model_serving_svc.db import get_session

router = APIRouter()


def _require_internal_token(x_service_token: str | None) -> None:
    token = os.environ.get("INTERNAL_SERVICE_TOKEN", "")
    if not token:
        raise HTTPException(
            status_code=503,
            detail="INTERNAL_SERVICE_TOKEN is not configured; registration disabled",
        )
    if x_service_token != token:
        raise HTTPException(status_code=401, detail="service token required")


def _registry_unavailable() -> HTTPException:
    return HTTPException(
        status_code=503,
        detail={
            "unavailable": {
                "state": "unavailable",
                "capabilityId": "model-serving.registry",
                "reasonCodes": ["registry-database-unconfigured"],
                "fallback": "none",
            }
        },
    )


@router.get("/deployments")
def list_deployments(modelId: str | None = None, active: bool | None = None) -> dict[str, Any]:
    session = get_session()
    if session is None:
        raise _registry_unavailable()
    try:
        clauses = []
        params: dict[str, Any] = {}
        if modelId:
            clauses.append("model_id = :mid")
            params["mid"] = modelId
        if active is not None:
            clauses.append("active = :active")
            params["active"] = active
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        rows = session.execute(
            text(
                "SELECT deployment_id, model_id, model_version, artifact_digest, stage, "  # noqa: S608 — clauses are literals above; values bound
                "scorecard, gateway_route, activated_at, rollback_deployment_id, active "
                f"FROM model_deployment_bindings {where} ORDER BY activated_at DESC"
            ),
            params,
        ).mappings().all()
        return {"deployments": [dict(r) for r in rows]}
    finally:
        session.close()


@router.post("/internal/deployments")
def register_deployment(
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> dict[str, Any]:
    from model_serving_svc.contracts import required_predecessor_stage, validate_binding

    _require_internal_token(x_service_token)
    issues = validate_binding(body)
    if issues:
        raise HTTPException(
            status_code=422,
            detail={"error": "binding_rejected", "issues": issues},
        )

    session = get_session()
    if session is None:
        raise _registry_unavailable()
    try:
        # GL-A8-5: enforce the promotion ladder. This (modelId, modelVersion)
        # must already have been registered at the predecessor stage — a model
        # can never jump straight to a traffic stage.
        predecessor = required_predecessor_stage(body["stage"])
        if predecessor is not None:
            prior = session.execute(
                text(
                    """SELECT 1 FROM model_deployment_bindings
                       WHERE model_id = :mid AND model_version = :mv AND stage = :stage
                       LIMIT 1"""
                ),
                {"mid": body["modelId"], "mv": body["modelVersion"], "stage": predecessor},
            ).first()
            if prior is None:
                raise HTTPException(
                    status_code=422,
                    detail={
                        "error": "binding_rejected",
                        "issues": [
                            f"stage-progression-violation:{body['stage']}"
                            f"-requires-prior-{predecessor}"
                        ],
                    },
                )
        previous = session.execute(
            text(
                """SELECT deployment_id FROM model_deployment_bindings
                   WHERE model_id = :mid AND stage = :stage AND active = true
                   LIMIT 1"""
            ),
            {"mid": body["modelId"], "stage": body["stage"]},
        ).first()
        if previous:
            session.execute(
                text(
                    """UPDATE model_deployment_bindings SET active = false
                       WHERE deployment_id = :did"""
                ),
                {"did": previous[0]},
            )
        session.execute(
            text(
                """INSERT INTO model_deployment_bindings
                    (deployment_id, model_id, model_version, artifact_digest, stage,
                     scorecard, gateway_route, activated_at, rollback_deployment_id, active)
                   VALUES (:did, :mid, :mv, :digest, :stage, :scorecard, :route,
                           COALESCE(CAST(:activated AS timestamp), now()), :rollback, true)"""
            ),
            {
                "did": body["deploymentId"],
                "mid": body["modelId"],
                "mv": body["modelVersion"],
                "digest": body["artifactDigest"],
                "stage": body["stage"],
                "scorecard": json.dumps(body["scorecard"]),
                "route": body["gatewayRoute"],
                "activated": body.get("activatedAt"),
                "rollback": body.get("rollbackDeploymentId"),
            },
        )
        session.commit()
        # Confirmed durable state — the receipt exists because the row does.
        return {
            "registered": True,
            "deploymentId": body["deploymentId"],
            "deactivatedPrevious": previous[0] if previous else None,
        }
    finally:
        session.close()
