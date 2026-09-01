"""Model-plane readiness read model (C2C-004's sibling — C2C-003).

The platform-admin console needs "which AIVO models exist, at what stage,
justified by what evidence, rollback-able to where" WITHOUT inventing
metrics. This endpoint composes that view from the registry the gateway
already enforces — the same `model_deployment_bindings` rows that gate
serving — so the console reads the truth the runtime obeys, not a copy.

The honesty rules the payload encodes:

  * **unknown stays distinct from zero.** A model family member with no
    bindings at all reports `observed: null` with reason `never-deployed`
    — never an empty-looking row that renders as "0 deployments, fine".
  * every observation carries `observedAt` (the query time) and the
    version refs it was derived from, so a stale console is detectably
    stale rather than silently wrong.
  * the serve posture is DERIVED from binding rows, never asserted: a
    model is `servable` only when an active canary/production binding
    exists — the exact condition the invoke route enforces.
  * scorecard evidence rides along with its `dataOrigin`, so a console can
    show that a stage was earned on real data (invariant 19) — or that it
    was not.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text

from model_serving_svc.contracts import AIVO_MODEL_FAMILY, DEPLOYMENT_STAGES, TRAFFIC_STAGES
from model_serving_svc.db import get_session
from model_serving_svc.workload_identity import WorkloadPrincipal, require_read

router = APIRouter()


def _registry_unavailable() -> HTTPException:
    return HTTPException(
        status_code=503,
        detail={
            "unavailable": {
                "state": "unavailable",
                "capabilityId": "model-serving.readiness",
                "reasonCodes": ["registry-database-unconfigured"],
                "fallback": "none",
            }
        },
    )


@router.get("/readiness")
def readiness_matrix(
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    """One row per AIVO model family member, composed from real bindings.

    Read access (CC-05): open in `static`/`dual` mode as before; in
    `identity` mode the console proxy must present a `model-serving:read`
    workload assertion."""
    session = get_session()
    if session is None:
        raise _registry_unavailable()
    observed_at = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    try:
        rows = (
            session.execute(
                text(
                    "SELECT deployment_id, model_id, model_version, artifact_digest, "
                    "stage, scorecard, activated_at, rollback_deployment_id, active "
                    "FROM model_deployment_bindings ORDER BY activated_at DESC"
                )
            )
            .mappings()
            .all()
        )
    finally:
        session.close()

    by_model: dict[str, list[dict[str, Any]]] = {}
    for row in rows:
        by_model.setdefault(row["model_id"], []).append(dict(row))

    models: list[dict[str, Any]] = []
    for model_id in AIVO_MODEL_FAMILY:
        bindings = by_model.get(model_id, [])
        if not bindings:
            # Unknown is not zero: this family member has NEVER been
            # deployed, and the row says exactly that.
            models.append(
                {
                    "modelId": model_id,
                    "observed": None,
                    "observedAt": observed_at,
                    "reasonCodes": ["never-deployed"],
                    "servable": False,
                }
            )
            continue

        stages_present = sorted(
            {b["stage"] for b in bindings},
            key=lambda s: DEPLOYMENT_STAGES.index(s) if s in DEPLOYMENT_STAGES else 99,
        )
        active_traffic = [b for b in bindings if b["active"] and b["stage"] in TRAFFIC_STAGES]
        serving = active_traffic[0] if active_traffic else None
        scorecard = (serving or bindings[0]).get("scorecard") or {}
        models.append(
            {
                "modelId": model_id,
                "observed": {
                    "stagesPresent": stages_present,
                    "totalBindings": len(bindings),
                    "activeTraffic": (
                        {
                            "deploymentId": serving["deployment_id"],
                            "modelVersion": serving["model_version"],
                            "stage": serving["stage"],
                            "artifactDigest": serving["artifact_digest"],
                            "activatedAt": (
                                serving["activated_at"].isoformat()
                                if serving["activated_at"] is not None
                                else None
                            ),
                            "rollbackDeploymentId": serving["rollback_deployment_id"],
                        }
                        if serving
                        else None
                    ),
                    "latestScorecard": {
                        "dataOrigin": scorecard.get("dataOrigin"),
                        "evaluatedAt": scorecard.get("evaluatedAt"),
                        "modelVersion": scorecard.get("modelVersion"),
                    }
                    if scorecard
                    else None,
                },
                "observedAt": observed_at,
                "reasonCodes": [] if serving else ["no-active-traffic-deployment"],
                # The exact condition the invoke route enforces — derived,
                # never asserted.
                "servable": serving is not None,
            }
        )

    return {
        "observedAt": observed_at,
        "source": "model-serving-svc.model_deployment_bindings",
        "models": models,
    }
