"""Deployment-binding registry routes (Workstream A8/A9 + MTO Phase 7).

POST /internal/deployments — internal-token-gated registration. Validates
the full contract (contracts.validate_binding); a violating binding is
refused with the complete issue list. Registering an active binding
deactivates the previous active one for the same (modelId, stage) in the
SAME transaction and returns it as the natural rollback pointer.

**Two identity kinds, one ladder (Workstream 12A).** `identityKind`
(default `aivo_derivative`) selects which evidence gate registration
enforces — the shared stage ladder, traffic-stage real-data-scorecard
requirement, and rollback-target requirement apply identically either way:

  * `aivo_derivative` — **the receipt gate (ADR 0018), unchanged.**
    Registration requires the SIGNED training receipt for the artifact and
    consults `aivo_ml.receipts.evaluate_promotion(receipt, stage)` — the
    fail-closed gate the receipts module was built for. No receipt, an
    unverifiable signature, a mismatched artifact/model/version, a
    synthetic corpus at staging+, or a missing contamination scan at
    traffic stages all REFUSE the binding. Rows that predate the gate
    carry the explicit `unverified_legacy` status (migration 0215) —
    visible and barred from further promotion, never silently
    grandfathered.
  * `approved_stock` — **the acquisition gate.** An unmodified upstream
    checkpoint never went through an AIVO training campaign, so it cannot
    carry (and is REFUSED if it carries) a training receipt — that would
    misrepresent it as AIVO-trained. Instead it must carry a complete
    `stockAcquisition` record (`contracts.validate_stock_acquisition`)
    proving the full candidate→metadata→terms-review→security-review→
    acquired→compatibility→evaluation lifecycle, plus the
    `certifiedTaskClasses` it may serve. The acquisition record is stored
    and digested in the SAME `receipt`/`receipt_digest`/`receipt_status`
    columns the derivative path uses (no schema change), tagged
    `identityKind: "approved_stock"` so a reader can tell the two apart —
    `receipt_status = 'verified'` means "this row's evidence column holds
    verified evidence", not specifically "a verified training receipt".

POST /internal/deployments/{id}/rollback — one-call rollback automation:
deactivates the binding and re-activates its rollback target.

GET /deployments — the registry, honestly: rows straight from the table.
"""
from __future__ import annotations

import hashlib
import json
import os
from typing import Any

from fastapi import APIRouter, Body, Header, HTTPException
from sqlalchemy import text

from model_serving_svc.contracts import DEFAULT_BINDING_IDENTITY_KIND
from model_serving_svc.db import get_session

router = APIRouter()


def _canonical_digest(payload: Any) -> str:
    """Key-order-independent sha256, matching aivo_ml.receipts.canonicalize
    (duplicated here in miniature — approved-stock acquisition records are
    not training receipts and deliberately do not import the ml package's
    receipt module)."""
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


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
                "scorecard, gateway_route, activated_at, rollback_deployment_id, active, "
                "receipt_status, receipt_digest "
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
    identity_kind = body.get("identityKind", DEFAULT_BINDING_IDENTITY_KIND)
    receipt_raw = body.pop("receipt", None)
    issues = validate_binding(body)
    if issues:
        raise HTTPException(
            status_code=422,
            detail={"error": "binding_rejected", "issues": issues},
        )

    if identity_kind == "approved_stock":
        # ── The acquisition gate (Workstream 12A): no training campaign
        # produced this artifact, so a training receipt here would be a
        # false claim — refuse it rather than silently ignore it.
        if isinstance(receipt_raw, dict) and receipt_raw:
            raise HTTPException(
                status_code=422,
                detail={
                    "error": "binding_rejected",
                    "issues": [
                        "identityKind:approved_stock — a training receipt is "
                        "forbidden; it would misrepresent an unmodified "
                        "upstream checkpoint as AIVO-trained"
                    ],
                },
            )
        # validate_binding already confirmed stockAcquisition/
        # certifiedTaskClasses are well-formed and complete — every
        # lifecycle checkpoint captured, both reviews decided `approved`.
        receipt_payload_to_store = {
            "identityKind": "approved_stock",
            "certifiedTaskClasses": body["certifiedTaskClasses"],
            "stockAcquisition": body["stockAcquisition"],
        }
        receipt_digest = _canonical_digest(receipt_payload_to_store)
    else:
        from aivo_ml.receipts import TrainingReceipt, evaluate_promotion, keyring_from_env

        # ── The receipt gate (ADR 0018): fail closed, no exceptions. ──
        if not isinstance(receipt_raw, dict) or not receipt_raw:
            raise HTTPException(
                status_code=422,
                detail={
                    "error": "binding_rejected",
                    "issues": ["receipt:required — registration without a signed "
                               "training receipt is not accepted (ADR 0018)"],
                },
            )
        try:
            receipt = TrainingReceipt.from_dict(receipt_raw)
        except (TypeError, ValueError) as exc:
            raise HTTPException(
                status_code=422,
                detail={"error": "binding_rejected", "issues": [f"receipt:unparseable:{exc}"]},
            ) from None
        decision = evaluate_promotion(receipt, body["stage"], keyring_from_env())
        gate_issues = [f"receipt:{blocker}" for blocker in decision.blockers]
        if receipt.artifact_digest != body["artifactDigest"]:
            gate_issues.append("receipt:artifact-digest-mismatch")
        if receipt.model_id != body["modelId"]:
            gate_issues.append(f"receipt:model-id-mismatch:{receipt.model_id}")
        if receipt.model_version != body["modelVersion"]:
            gate_issues.append(f"receipt:model-version-mismatch:{receipt.model_version}")
        if gate_issues:
            raise HTTPException(
                status_code=422,
                detail={"error": "binding_rejected", "issues": gate_issues},
            )
        from aivo_ml.receipts import payload_sha256

        receipt_digest = "sha256:" + payload_sha256(receipt.payload())
        receipt_payload_to_store = receipt.to_dict()
        # Additive tag — the frozen TrainingReceipt shape is unchanged on
        # the wire and unchanged in what was signed/verified above; this
        # only marks the STORED copy so a reader can tell kinds apart
        # without re-parsing shapes. certifiedTaskClasses is optional here
        # (a derivative is unrestricted/general by default).
        receipt_payload_to_store["identityKind"] = "aivo_derivative"
        if body.get("certifiedTaskClasses") is not None:
            receipt_payload_to_store["certifiedTaskClasses"] = body["certifiedTaskClasses"]

    session = get_session()
    if session is None:
        raise _registry_unavailable()
    try:
        # GL-A8-5: enforce the promotion ladder. This (modelId, modelVersion)
        # must already have been registered at the predecessor stage — a model
        # can never jump straight to a traffic stage. Workstream 12A scopes
        # this to the SAME identity kind: an approved-stock candidate climbs
        # its own ladder rather than inheriting rungs an unrelated AIVO
        # derivative happened to register under the same (id, version).
        predecessor = required_predecessor_stage(body["stage"])
        if predecessor is not None:
            # ADR 0018: an unverified_legacy predecessor cannot justify a
            # promotion — the ladder only climbs on verified rungs.
            prior = session.execute(
                text(
                    """SELECT 1 FROM model_deployment_bindings
                       WHERE model_id = :mid AND model_version = :mv AND stage = :stage
                         AND receipt_status = 'verified'
                         AND COALESCE(receipt ->> 'identityKind', 'aivo_derivative') = :kind
                       LIMIT 1"""
                ),
                {
                    "mid": body["modelId"],
                    "mv": body["modelVersion"],
                    "stage": predecessor,
                    "kind": identity_kind,
                },
            ).first()
            if prior is None:
                raise HTTPException(
                    status_code=422,
                    detail={
                        "error": "binding_rejected",
                        "issues": [
                            f"stage-progression-violation:{body['stage']}"
                            f"-requires-prior-verified-{predecessor}"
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
                     scorecard, gateway_route, activated_at, rollback_deployment_id,
                     active, receipt, receipt_digest, receipt_status)
                   VALUES (:did, :mid, :mv, :digest, :stage, :scorecard, :route,
                           COALESCE(CAST(:activated AS timestamp), now()), :rollback,
                           true, CAST(:receipt AS jsonb), :receipt_digest, 'verified')"""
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
                "receipt": json.dumps(receipt_payload_to_store),
                "receipt_digest": receipt_digest,
            },
        )
        session.commit()
        # Confirmed durable state — the row exists WITH its evidence.
        return {
            "registered": True,
            "deploymentId": body["deploymentId"],
            "identityKind": identity_kind,
            "deactivatedPrevious": previous[0] if previous else None,
            "receiptDigest": receipt_digest,
            "receiptStatus": "verified",
        }
    finally:
        session.close()


@router.post("/internal/deployments/{deployment_id}/rollback")
def rollback_deployment(
    deployment_id: str,
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> dict[str, Any]:
    """One-call rollback: deactivate this binding, re-activate its
    rollback target. Fail closed — no rollback pointer, no rollback."""
    _require_internal_token(x_service_token)
    session = get_session()
    if session is None:
        raise _registry_unavailable()
    try:
        row = session.execute(
            text(
                """SELECT model_id, stage, rollback_deployment_id, active
                   FROM model_deployment_bindings WHERE deployment_id = :did
                   FOR UPDATE"""
            ),
            {"did": deployment_id},
        ).first()
        if row is None:
            raise HTTPException(status_code=404, detail="unknown deployment")
        model_id, stage, rollback_target, active = row[0], row[1], row[2], row[3]
        if not active:
            raise HTTPException(
                status_code=409,
                detail={"error": "rollback_rejected", "issues": ["binding-not-active"]},
            )
        if not rollback_target:
            raise HTTPException(
                status_code=409,
                detail={"error": "rollback_rejected", "issues": ["no-rollback-target"]},
            )
        target = session.execute(
            text(
                """SELECT model_id, stage FROM model_deployment_bindings
                   WHERE deployment_id = :did FOR UPDATE"""
            ),
            {"did": rollback_target},
        ).first()
        if target is None:
            raise HTTPException(
                status_code=409,
                detail={
                    "error": "rollback_rejected",
                    "issues": [f"rollback-target-missing:{rollback_target}"],
                },
            )
        if target[0] != model_id or target[1] != stage:
            raise HTTPException(
                status_code=409,
                detail={
                    "error": "rollback_rejected",
                    "issues": [
                        f"rollback-target-mismatch:{target[0]}/{target[1]}"
                        f"!={model_id}/{stage}"
                    ],
                },
            )
        session.execute(
            text(
                """UPDATE model_deployment_bindings SET active = false
                   WHERE deployment_id = :did"""
            ),
            {"did": deployment_id},
        )
        session.execute(
            text(
                """UPDATE model_deployment_bindings SET active = true
                   WHERE deployment_id = :did"""
            ),
            {"did": rollback_target},
        )
        session.commit()
        return {
            "rolledBack": True,
            "deactivated": deployment_id,
            "activated": rollback_target,
        }
    finally:
        session.close()
