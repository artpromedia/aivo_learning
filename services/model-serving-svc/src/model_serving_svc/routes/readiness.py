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
    exists AND the scorecard authority's serve-time verdict for it is
    empty (CC-10: `scorecard_authority.traffic_binding_issues` over the
    binding joined to its verified-scorecard ledger row, the same join the
    invoke route resolves) — the exact condition the invoke route
    enforces. A binding the authority refuses (no ledger row,
    `unverified_legacy`, a tampered pin) is reported `servable: false`
    with `scorecard-authority-refused:<issue>` reason codes, never as a
    healthy row; an unprovisioned ledger makes nothing servable
    (`scorecard-ledger-unavailable`), exactly as it makes nothing served.
  * scorecard evidence rides along with its `dataOrigin` and the ledger's
    `verificationState`, so a console can show that a stage was earned on
    real, verified data (invariant 19) — or that it was not.
"""

from __future__ import annotations

from collections.abc import Mapping
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import ProgrammingError

from model_serving_svc.contracts import AIVO_MODEL_FAMILY, DEPLOYMENT_STAGES, TRAFFIC_STAGES
from model_serving_svc.db import get_session
from model_serving_svc.scorecard_authority import (
    TRAFFIC_BINDING_ORDER_SQL,
    TRAFFIC_BINDING_SQL,
    traffic_binding_issues,
)
from model_serving_svc.workload_identity import WorkloadPrincipal, require_read

router = APIRouter()

#: Every active traffic binding joined to its ledger row, in the invoke
#: route's own order (newest activation first, production before canary at
#: the same instant — TRAFFIC_BINDING_ORDER_SQL) without the per-model
#: filter and LIMIT: the first row per model IS the binding invoke serves.
ACTIVE_TRAFFIC_SQL = (
    TRAFFIC_BINDING_SQL
    + " WHERE b.active = true AND b.stage IN ('canary', 'production')"
    + TRAFFIC_BINDING_ORDER_SQL
)
LEDGER_UNAVAILABLE = "scorecard-ledger-unavailable"
NO_ACTIVE_TRAFFIC = "no-active-traffic-deployment"


def serve_posture(serving: Mapping[str, Any] | None) -> tuple[bool, list[str]]:
    """``(servable, reasonCodes)`` for the newest active traffic binding
    joined to its ledger row (TRAFFIC_BINDING_SQL columns) — the invoke
    route's own verdict, derived, never asserted. ``None`` means no active
    traffic binding exists at all."""
    if serving is None:
        return False, [NO_ACTIVE_TRAFFIC]
    issues = traffic_binding_issues(serving)
    if issues:
        return False, [f"scorecard-authority-refused:{issue}" for issue in issues]
    return True, []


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
    ledger_state = "ok"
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
        try:
            traffic_rows = session.execute(text(ACTIVE_TRAFFIC_SQL)).mappings().all()
        except ProgrammingError:
            # 0176/0249 not provisioned: the authority cannot answer, so
            # nothing is servable — the invoke route fails closed the same way.
            session.rollback()
            traffic_rows = []
            ledger_state = LEDGER_UNAVAILABLE
    finally:
        session.close()

    by_model: dict[str, list[dict[str, Any]]] = {}
    by_deployment: dict[str, dict[str, Any]] = {}
    for row in rows:
        binding = dict(row)
        by_model.setdefault(binding["model_id"], []).append(binding)
        by_deployment[binding["deployment_id"]] = binding
    # The authority's view: per model, the newest active traffic binding
    # joined to its ledger row (the query is newest-first).
    authority_view: dict[str, dict[str, Any]] = {}
    for row in traffic_rows:
        authority_view.setdefault(row["model_id"], dict(row))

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
        serving: dict[str, Any] | None
        if ledger_state == "ok":
            serving = authority_view.get(model_id)
            servable, reason_codes = serve_posture(serving)
        else:
            active_traffic = [b for b in bindings if b["active"] and b["stage"] in TRAFFIC_STAGES]
            serving = active_traffic[0] if active_traffic else None
            servable = False
            reason_codes = [ledger_state] if serving else [NO_ACTIVE_TRAFFIC]
        # Activation time and rollback target come from the binding row
        # itself (the authority join carries the serving pins only).
        display = by_deployment.get(serving["deployment_id"], serving) if serving else None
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
                                display["activated_at"].isoformat()
                                if display is not None and display.get("activated_at") is not None
                                else None
                            ),
                            "rollbackDeploymentId": (
                                display.get("rollback_deployment_id")
                                if display is not None
                                else None
                            ),
                            # The authority's serve-time verdict for THIS
                            # binding — what the invoke route would answer.
                            "scorecardAuthority": {
                                "verdict": "serve" if servable else "refuse",
                                "issues": list(reason_codes),
                                "verificationState": serving.get("sc_state"),
                            },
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
                "reasonCodes": reason_codes,
                # The exact condition the invoke route enforces — derived
                # from the binding AND the authority's ledger, never asserted.
                "servable": servable,
            }
        )

    return {
        "observedAt": observed_at,
        "source": "model-serving-svc.model_deployment_bindings",
        "models": models,
    }
