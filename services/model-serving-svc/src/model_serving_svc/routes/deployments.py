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
  * `approved_stock` — **the acquisition gate, then the serving-
    qualification gate (F01).** An unmodified upstream checkpoint never
    went through an AIVO training campaign, so it cannot carry (and is
    REFUSED if it carries) a training receipt — that would misrepresent it
    as AIVO-trained. Instead it must carry a complete `stockAcquisition`
    record (`contracts.validate_stock_acquisition`) proving the full
    candidate→metadata→terms-review→security-review→acquired→
    compatibility→evaluation lifecycle, plus the `certifiedTaskClasses` it
    may serve. The acquisition record is stored and digested in the SAME
    `receipt`/`receipt_digest`/`receipt_status` columns the derivative
    path uses (no schema change), tagged `identityKind: "approved_stock"`
    so a reader can tell the two apart — `receipt_status = 'verified'`
    means "this row's evidence column holds verified acquisition
    evidence", NEVER "this checkpoint is qualified to serve". Serving
    qualification is separate: a traffic stage additionally requires the
    MEASURED serving scorecard verified by
    `scorecard_authority.evaluate_stock_registration` (see below).

**The scorecard authority (CC-10 + F01).** A canary/production
registration additionally carries `scorecardDocument`;
`scorecard_authority.py` binds it to the binding, the stored evidence
digest, the frozen suite (through the SAME `qualification_blockers` rule
the campaign gate applies) and to the results dimension the caller cannot
author: for a derivative, the scorecard its campaign was QUALIFIED on
(`training_campaigns` by artifact + receipt digest); for approved stock,
the SIGNED stock serving-qualification record (`stock_qualification.py`
by artifact + acquisition digest). Digest-identical or refused, both
kinds. The verified record is written to `model_scorecards` in the same
transaction — there is no identity kind the ledger exempts.

**The signed serving ceiling (F01).** `serving_ceiling.py` encodes the
strictest applicable signed reviewer cap per model id (currently
internal_eval / synthetic-only for both ADR 0024 pools). A registration
above the cap is refused here with the full issue list before any
evidence is examined; serve time, rollback and readiness re-apply it. No
environment variable or registry readiness label can override it.

POST /internal/deployments/{id}/rollback — one-call rollback automation:
deactivates the binding and re-activates its rollback target.

POST /internal/kill-switch — engage/release the runtime kill-switch lever
for a model (kill_switch.py — registry-backed so EVERY replica converges;
a store failure answers 503 and never claims a cluster-wide stop);
GET /internal/kill-switch reads both levers and the store posture.

GET /deployments — the registry, honestly: rows straight from the table.

**Authorization (CC-05).** Every mutation is bound to its own workload-
identity scope (workload_identity.py) — a distinct audience per operation,
verified against the trust document's subject grants:

    binding.register  register at offline / shadow / staging
    promote           register at canary / production (a TRAFFIC stage)
    rollback          POST /internal/deployments/{id}/rollback
    kill-switch       POST /internal/kill-switch
    read              GET /deployments, GET /internal/kill-switch

An inference identity (`invoke`) can call none of these; a deployment
identity cannot invoke learner traffic unless separately granted `invoke`.
The legacy static `x-service-token` is accepted only in `static`
(local/test) mode or during the timed `dual` window.
"""

from __future__ import annotations

import hashlib
import json
import logging
from typing import Any

from fastapi import APIRouter, Body, Depends, HTTPException
from sqlalchemy import bindparam, text
from sqlalchemy.exc import IntegrityError, ProgrammingError

from model_serving_svc import (
    kill_switch,
    operator_status,
    scorecard_authority,
    serving_ceiling,
    stock_qualification,
)
from model_serving_svc.contracts import (
    AIVO_MODEL_FAMILY,
    DEFAULT_BINDING_IDENTITY_KIND,
    TRAFFIC_STAGES,
)
from model_serving_svc.db import get_session
from model_serving_svc.workload_identity import (
    WorkloadPrincipal,
    require_kill_switch,
    require_read,
    require_register_or_promote,
    require_rollback,
)

router = APIRouter()
logger = logging.getLogger("model-serving-svc.deployments")


def _canonical_digest(payload: Any) -> str:
    """Key-order-independent sha256, matching aivo_ml.receipts.canonicalize
    (duplicated here in miniature — approved-stock acquisition records are
    not training receipts and deliberately do not import the ml package's
    receipt module)."""
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def stock_receipt_payload(body: dict[str, Any]) -> dict[str, Any]:
    """The acquisition evidence a stock binding stores in the receipt
    column. Its `_canonical_digest` is the row's `receipt_digest` AND the
    pin a measured serving scorecard must carry as `receiptDigest`
    (scorecard_authority.evaluate_stock_registration) — one payload, one
    digest, so registration, the ledger and the qualification store can
    never bind three different scopes."""
    return {
        "identityKind": "approved_stock",
        "certifiedTaskClasses": body["certifiedTaskClasses"],
        "stockAcquisition": body["stockAcquisition"],
    }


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
def list_deployments(
    modelId: str | None = None,
    active: bool | None = None,
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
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
        rows = (
            session.execute(
                text(
                    "SELECT deployment_id, model_id, model_version, artifact_digest, stage, "  # noqa: S608 — clauses are literals above; values bound
                    "scorecard, gateway_route, activated_at, rollback_deployment_id, active, "
                    "receipt_status, receipt_digest "
                    f"FROM model_deployment_bindings {where} ORDER BY activated_at DESC"
                ),
                params,
            )
            .mappings()
            .all()
        )
        out = [dict(r) for r in rows]
        # C13 (additive; every snake_case key above is kept): the rollback
        # pointer in camelCase plus the target's identity, so a consumer can
        # never drop `rollback_deployment_id` by reading the wrong key. A
        # target outside this result set is fetched by id — an id the
        # console cannot resolve is not a rollback target it can show.
        by_id: dict[str, dict[str, Any]] = {str(r["deployment_id"]): r for r in out}
        missing = sorted(
            {
                str(r["rollback_deployment_id"])
                for r in out
                if r.get("rollback_deployment_id") and str(r["rollback_deployment_id"]) not in by_id
            }
        )
        if missing:
            stmt = text(
                "SELECT deployment_id, model_id, model_version, stage, active, artifact_digest "
                "FROM model_deployment_bindings WHERE deployment_id IN :ids"
            ).bindparams(bindparam("ids", expanding=True))
            for target in session.execute(stmt, {"ids": missing}).mappings().all():
                by_id[str(target["deployment_id"])] = dict(target)
        for r in out:
            view = operator_status.rollback_view(r, by_id)
            r["rollbackDeploymentId"] = view["rollbackDeploymentId"]
            r["rollbackAvailable"] = view["rollbackAvailable"]
            r["rollbackTarget"] = view["rollbackTarget"]
        return {"deployments": out}
    finally:
        session.close()


@router.post("/internal/deployments")
def register_deployment(
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_register_or_promote),
) -> dict[str, Any]:
    from model_serving_svc.contracts import required_predecessor_stage, validate_binding

    # CC-05 separation of duties, decided BEFORE any validation detail is
    # revealed: a traffic stage is a promotion and needs `promote`; anything
    # below traffic needs `binding.register`. The dependency above admitted a
    # caller holding at least one of the two; this pins the right one.
    stage = body.get("stage")
    needed = "promote" if stage in TRAFFIC_STAGES else "binding.register"
    if not principal.has_scope(needed):
        raise HTTPException(
            status_code=403,
            detail={
                "error": "forbidden",
                "reason": "scope-not-granted",
                "message": f"registering at stage {stage!r} requires the {needed} scope; "
                f"the caller holds {sorted(principal.scopes)}",
            },
        )
    identity_kind = body.get("identityKind", DEFAULT_BINDING_IDENTITY_KIND)
    receipt_raw = body.pop("receipt", None)
    # CC-10: the full pinned scorecard document (aivo_ml.evals.ModelScorecard
    # shape) — REQUIRED at canary/production, verified by the ONE promotion
    # authority (scorecard_authority.py) against this binding and the receipt.
    document_raw = body.pop("scorecardDocument", None)
    issues = validate_binding(body)
    # F01: the signed serving ceiling is checked before any evidence is even
    # examined — a stage above a reviewer's cap is refusable with no database
    # and cannot be argued past with a perfect scorecard.
    issues.extend(serving_ceiling.stage_issues(body.get("modelId"), stage))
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
        receipt_payload_to_store = stock_receipt_payload(body)
        receipt_digest = _canonical_digest(receipt_payload_to_store)
    else:
        from aivo_ml.receipts import TrainingReceipt, evaluate_promotion, keyring_from_env

        # ── The receipt gate (ADR 0018): fail closed, no exceptions. ──
        if not isinstance(receipt_raw, dict) or not receipt_raw:
            raise HTTPException(
                status_code=422,
                detail={
                    "error": "binding_rejected",
                    "issues": [
                        "receipt:required — registration without a signed "
                        "training receipt is not accepted (ADR 0018)"
                    ],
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
        # ── The scorecard authority (CC-10 + F01): fail closed, no
        # exceptions. A traffic stage needs the pinned document; every pin
        # must match the binding (exact artifact digest), the stored evidence
        # digest, the frozen eval suite (the campaign gate's own
        # qualification rule), the manifests the ref names AND the results
        # dimension the caller cannot author — the qualified campaign's
        # scorecard for a derivative, the SIGNED stock serving-qualification
        # record for approved stock (digest-identical either way). Drift
        # anywhere refuses the binding. Acquisition provenance above proved
        # WHERE a stock checkpoint came from; only MEASURED serving evidence
        # earns it a traffic stage, and its verified row lands in the same
        # model_scorecards ledger the serve-time gate re-resolves.
        try:
            if identity_kind == "approved_stock":
                verdict = scorecard_authority.evaluate_stock_registration(
                    body,
                    document_raw,
                    receipt_digest,
                    resolve_manifest_digest=scorecard_authority.manifest_digest_resolver(session),
                    resolve_stock_qualification=stock_qualification.resolver_from_env(),
                )
            else:
                verdict = scorecard_authority.evaluate_registration(
                    body,
                    document_raw,
                    receipt.to_dict(),
                    receipt_digest,
                    resolve_manifest_digest=scorecard_authority.manifest_digest_resolver(session),
                    resolve_campaign=scorecard_authority.campaign_resolver(session),
                )
        except (
            scorecard_authority.ManifestRegistryUnavailable,
            scorecard_authority.CampaignRegistryUnavailable,
            scorecard_authority.StockQualificationRegistryUnavailable,
            scorecard_authority.ScorecardAuthorityUnavailable,
        ) as exc:
            reason = {
                scorecard_authority.ManifestRegistryUnavailable: ("manifest-registry-unavailable"),
                scorecard_authority.CampaignRegistryUnavailable: ("campaign-registry-unavailable"),
                scorecard_authority.StockQualificationRegistryUnavailable: (
                    "stock-qualification-registry-unavailable"
                ),
            }.get(type(exc), "scorecard-authority-unavailable")
            logger.error("scorecard authority cannot decide (%s): %s", reason, exc)
            raise HTTPException(
                status_code=503,
                detail={
                    "unavailable": {
                        "state": "unavailable",
                        "capabilityId": "model-serving.registry",
                        "reasonCodes": [reason],
                        "fallback": "none",
                    }
                },
            ) from None
        if verdict.issues:
            raise HTTPException(
                status_code=422,
                detail={
                    "error": "binding_rejected",
                    "issues": [f"scorecard:{issue}" for issue in verdict.issues],
                },
            )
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
        # The verified scorecard record lands in the SAME transaction as the
        # binding (model_scorecards, migration 0249) — the row the serve-time
        # and rollback checks re-resolve. Same id + different content = tamper.
        # The ledger INSERT executes immediately, so a unique-index race on
        # (scorecard_id, stage) between two concurrent registrations surfaces
        # HERE, not only at commit: both are the 409 conflict envelope.
        ledger_outcome: str | None = None
        try:
            if verdict.ledger_row is not None:
                ledger_outcome = scorecard_authority.record_verified_scorecard(
                    session, verdict.ledger_row
                )
            session.commit()
        except scorecard_authority.ScorecardTamper:
            session.rollback()
            raise HTTPException(
                status_code=422,
                detail={"error": "binding_rejected", "issues": ["scorecard:ledger-tamper"]},
            ) from None
        except scorecard_authority.ScorecardLedgerUnavailable:
            session.rollback()
            raise HTTPException(
                status_code=503,
                detail={
                    "unavailable": {
                        "state": "unavailable",
                        "capabilityId": "model-serving.registry",
                        "reasonCodes": ["scorecard-ledger-unavailable"],
                        "fallback": "none",
                    }
                },
            ) from None
        except IntegrityError:
            session.rollback()
            raise HTTPException(
                status_code=409,
                detail={"error": "binding_rejected", "issues": ["scorecard:ledger-conflict"]},
            ) from None
        logger.info(
            json.dumps(
                {
                    "event": "deployment_registered",
                    "deploymentId": body["deploymentId"],
                    "modelId": body["modelId"],
                    "stage": body["stage"],
                    "deactivatedPrevious": previous[0] if previous else None,
                    "scorecardVerification": "verified" if verdict.ledger_row else None,
                    "scorecardPassed": verdict.passed,
                    "scorecardCampaignId": verdict.campaign_id,
                    "scorecardStockQualificationId": verdict.qualification_id,
                    "actor": principal.audit(),
                }
            )
        )
        # Confirmed durable state — the row exists WITH its evidence.
        return {
            "registered": True,
            "deploymentId": body["deploymentId"],
            "identityKind": identity_kind,
            "deactivatedPrevious": previous[0] if previous else None,
            "receiptDigest": receipt_digest,
            "receiptStatus": "verified",
            "scorecardVerification": "verified" if verdict.ledger_row else None,
            "scorecardPassed": verdict.passed,
            "scorecardLedger": ledger_outcome,
            "scorecardCampaignId": verdict.campaign_id,
            "scorecardStockQualificationId": verdict.qualification_id,
        }
    finally:
        session.close()


@router.post("/internal/deployments/{deployment_id}/rollback")
def rollback_deployment(
    deployment_id: str,
    principal: WorkloadPrincipal = Depends(require_rollback),
) -> dict[str, Any]:
    """One-call rollback: deactivate this binding, re-activate its
    rollback target. Fail closed — no rollback pointer, no rollback."""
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
                        f"rollback-target-mismatch:{target[0]}/{target[1]}!={model_id}/{stage}"
                    ],
                },
            )
        if stage in TRAFFIC_STAGES:
            # CC-10: re-activating a TRAFFIC binding is a promotion. The
            # target's scorecard must resolve in the ledger as verified,
            # real, passed and pin-for-pin identical — an unverified_legacy
            # or drifted target cannot come back into traffic by rollback.
            try:
                target_row = (
                    session.execute(
                        text(
                            scorecard_authority.TRAFFIC_BINDING_SQL
                            + " WHERE b.deployment_id = :did"
                        ),
                        {"did": rollback_target},
                    )
                    .mappings()
                    .first()
                )
            except ProgrammingError:
                session.rollback()
                raise HTTPException(
                    status_code=503,
                    detail={
                        "unavailable": {
                            "state": "unavailable",
                            "capabilityId": "model-serving.registry",
                            "reasonCodes": ["scorecard-ledger-unavailable"],
                            "fallback": "none",
                        }
                    },
                ) from None
            target_issues = (
                scorecard_authority.traffic_binding_issues(dict(target_row))
                if target_row is not None
                else ["rollback-target-missing"]
            )
            if target_issues:
                raise HTTPException(
                    status_code=409,
                    detail={
                        "error": "rollback_rejected",
                        "issues": [f"rollback-target-scorecard:{i}" for i in target_issues],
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
        logger.info(
            json.dumps(
                {
                    "event": "deployment_rolled_back",
                    "deactivated": deployment_id,
                    "activated": rollback_target,
                    "modelId": model_id,
                    "stage": stage,
                    "actor": principal.audit(),
                }
            )
        )
        return {
            "rolledBack": True,
            "deactivated": deployment_id,
            "activated": rollback_target,
        }
    finally:
        session.close()


@router.get("/internal/kill-switch")
def kill_switch_state(
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    """Both kill-switch levers (durable env list + runtime switch)."""
    return kill_switch.snapshot()


@router.post("/internal/kill-switch")
def set_kill_switch(
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_kill_switch),
) -> dict[str, Any]:
    """Engage or release the RUNTIME kill-switch lever for one model.

    Requires the `kill-switch` scope — an inference or deployment identity
    cannot trip it. The lever lives in the registry so every replica stops
    within `convergenceSeconds`; the response carries `propagation`
    (`all-replicas` / `this-process-only` without a registry) and
    `replicaLocal` so an operator is never told a cluster-wide stop happened
    when it did not — a failed registry write answers 503 (the lever is
    engaged on this replica only, best effort, and the body says so). The
    env lever (`AIVO_MODEL_KILL_SWITCH`) is not releasable here and the
    response says when it still applies. Every change is audited with the
    actor subject and the mandatory reason."""
    model_id = body.get("modelId")
    engaged = body.get("engaged")
    reason = body.get("reason")
    issues: list[str] = []
    if not isinstance(model_id, str) or model_id not in AIVO_MODEL_FAMILY:
        issues.append(f"unknown-model-id:{model_id!r}")
    if not isinstance(engaged, bool):
        issues.append("engaged:must-be-boolean")
    if not isinstance(reason, str) or not reason.strip():
        issues.append("reason:required")
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "kill_switch_rejected", "issues": issues}
        )
    assert isinstance(model_id, str) and isinstance(reason, str)  # narrowed above
    actor = f"{principal.subject} ({principal.auth_mode}; request {principal.request_id})"
    try:
        if engaged:
            record = kill_switch.engage(model_id, actor=actor, reason=reason.strip())
        else:
            record = kill_switch.release(model_id, actor=actor, reason=reason.strip())
    except kill_switch.KillSwitchStoreError as exc:
        raise HTTPException(
            status_code=503,
            detail={
                "error": "kill_switch_store_unavailable",
                "reason": f"kill-switch-store-{exc.status}",
                "message": (
                    "the shared kill-switch store could not be written; the lever is engaged "
                    "on THIS replica only (best effort) — use the durable env lever "
                    "AIVO_MODEL_KILL_SWITCH or retry"
                    if engaged
                    else "the shared kill-switch store could not be written; nothing was released"
                ),
                "killSwitch": exc.record,
            },
        ) from None
    return {"killSwitch": record, "state": kill_switch.snapshot()}
