"""Shadow evaluation routes (CC-35) — declare, compare, inspect, stop.

    POST /internal/shadow-evaluations              binding.register scope
    GET  /internal/shadow-evaluations/{id}         read scope
    POST /internal/shadow-evaluations/{id}/stop    kill-switch scope
    POST /v1/{model_id}/shadow-compare             invoke scope

Everything a campaign may do is verified against the SAME registry the
gateway serves from before it starts: the candidate must be an ACTIVE
``shadow`` binding with a VERIFIED receipt, the exact artifact digest and
model version the declaration names, and a rollback target that exists
for the same model. A declaration that cannot be checked (no registry) is
refused with the honest unavailable envelope — never accepted on trust.

``/v1/{model_id}/shadow-compare`` is the ONLY entry for shadow traffic and
it lives behind this gateway: the candidate runtime is addressed by
``AIVO_MODEL_SHADOW_RUNTIME_<MODEL>_URL`` under the egress policy, is
called with the SAME admission bounds as ``/invoke`` (body bytes, JSON
depth, token bounds, per-subject and global slots, total deadline, client
disconnect) AND the same signed serving ceiling (F01,
``serving_ceiling.invocation_issues``): a comparison still runs the capped
candidate on the forwarded prompt, so under an ``internal_eval`` ceiling
the inner request must declare ``trafficDataClass: synthetic`` — a
mirrored or real learner prompt, or no declaration, is refused with the
identical envelope and reason codes ``/invoke`` answers, before the
registry is consulted and before any runtime call. The response is a
receipt: the candidate's output is neither returned nor stored raw, and
nothing in this module writes learner, Brain, mastery or planner state.
"""

from __future__ import annotations

import json
import logging
import os
import time
from collections.abc import Mapping
from typing import Any

import httpx
from fastapi import APIRouter, Body, Depends, HTTPException
from fastapi.responses import JSONResponse, Response
from sqlalchemy import text
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool
from starlette.requests import Request

from model_serving_svc import (
    admission,
    guardrail_hook,
    kill_switch,
    observability,
    serving_ceiling,
    shadow_compare,
)
from model_serving_svc.contracts import AIVO_MODEL_FAMILY
from model_serving_svc.db import registry_query
from model_serving_svc.egress import EgressDenied, check_egress
from model_serving_svc.workload_identity import (
    WorkloadPrincipal,
    require_invoke,
    require_kill_switch,
    require_read,
    require_register_or_promote,
)

router = APIRouter()
logger = logging.getLogger("model-serving-svc.shadow_evaluation")

_CLIENT_CLOSED_REQUEST = 499
_BINDING_SQL = text(
    """SELECT deployment_id, model_id, model_version, artifact_digest, stage, active,
              receipt_status, rollback_deployment_id
         FROM model_deployment_bindings WHERE deployment_id = :did"""
)


def _unavailable(capability: str, reason_codes: list[str]) -> JSONResponse:
    return JSONResponse(
        status_code=503,
        content={
            "unavailable": {
                "state": "unavailable",
                "capabilityId": capability,
                "reasonCodes": reason_codes,
                "fallback": "none",
            }
        },
    )


# ── registry lookups (worker thread) ──────────────────────────────────────


def resolve_binding(deployment_id: str) -> tuple[str, dict[str, Any] | None]:
    """``("ok", row|None)`` or ``("registry-database-unconfigured", None)``.
    Module-level so a DB-less test can inject a local fake."""

    def query(session: Session) -> dict[str, Any] | None:
        row = session.execute(_BINDING_SQL, {"did": deployment_id}).mappings().first()
        return dict(row) if row is not None else None

    result = registry_query(query)
    if result is None and registry_query(lambda _s: "reachable") is None:
        return "registry-database-unconfigured", None
    return "ok", result


def candidate_binding_active(campaign: shadow_compare.ShadowCampaign) -> bool | None:
    """True/False from the registry; None when it cannot be consulted."""
    outcome, row = resolve_binding(campaign.candidate_deployment_id)
    if outcome != "ok":
        return None
    if row is None:
        return False
    return bool(
        row.get("active")
        and row.get("stage") == "shadow"
        and row.get("receipt_status") == "verified"
        and row.get("artifact_digest") == campaign.candidate_artifact_digest
    )


def _declaration_issues(
    campaign: shadow_compare.ShadowCampaign,
    candidate: dict[str, Any] | None,
    rollback: dict[str, Any] | None,
) -> list[str]:
    issues = campaign.validate()
    if candidate is None:
        issues.append(f"candidate-binding-unknown:{campaign.candidate_deployment_id}")
        return issues
    if candidate.get("model_id") != campaign.model_id:
        issues.append("candidate-model-id-mismatch")
    if candidate.get("stage") != "shadow":
        issues.append(f"candidate-not-at-shadow-stage:{candidate.get('stage')}")
    if not candidate.get("active"):
        issues.append("candidate-binding-inactive")
    if candidate.get("receipt_status") != "verified":
        issues.append(f"candidate-receipt-not-verified:{candidate.get('receipt_status')}")
    if candidate.get("artifact_digest") != campaign.candidate_artifact_digest:
        issues.append("candidate-artifact-digest-mismatch")
    if candidate.get("model_version") != campaign.candidate_model_version:
        issues.append("candidate-model-version-mismatch")
    bound_rollback = candidate.get("rollback_deployment_id")
    if bound_rollback and bound_rollback != campaign.rollback_deployment_id:
        issues.append("rollback-target-not-the-bindings")
    if rollback is None:
        issues.append(f"rollback-target-unknown:{campaign.rollback_deployment_id}")
    elif rollback.get("model_id") != campaign.model_id:
        issues.append("rollback-target-model-mismatch")
    elif rollback.get("receipt_status") != "verified":
        issues.append("rollback-target-receipt-not-verified")
    return issues


# ── declare / inspect / stop ──────────────────────────────────────────────


@router.post("/internal/shadow-evaluations")
async def declare_shadow_evaluation(
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_register_or_promote),
) -> Any:
    if not principal.has_scope("binding.register"):
        raise HTTPException(
            status_code=403,
            detail={
                "error": "forbidden",
                "reason": "scope-not-granted",
                "message": "declaring a shadow evaluation requires the binding.register scope",
            },
        )
    actor = f"{principal.subject} ({principal.auth_mode}; request {principal.request_id})"
    campaign = shadow_compare.ShadowCampaign.from_dict(
        body, started_at=shadow_compare._now(), declared_by=actor
    )
    if campaign.validate():
        raise HTTPException(
            status_code=422,
            detail={"error": "shadow_evaluation_rejected", "issues": campaign.validate()},
        )
    outcome, candidate = await run_in_threadpool(resolve_binding, campaign.candidate_deployment_id)
    if outcome != "ok":
        return _unavailable("model-serving.shadow-evaluation", [outcome])
    _, rollback = await run_in_threadpool(resolve_binding, campaign.rollback_deployment_id)
    issues = _declaration_issues(campaign, candidate, rollback)
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "shadow_evaluation_rejected", "issues": issues}
        )
    try:
        evaluation = shadow_compare.register_campaign(campaign)
    except shadow_compare.ShadowRefused as exc:
        raise HTTPException(
            status_code=409,
            detail={
                "error": "shadow_evaluation_rejected",
                "issues": [f"{exc.reason}:{exc.detail}"],
            },
        ) from None
    declaration = shadow_compare.persist_declaration(campaign)
    logger.info(
        json.dumps(
            {
                "event": "shadow_evaluation_declared",
                "campaignId": campaign.campaign_id,
                "modelId": campaign.model_id,
                "candidateDeploymentId": campaign.candidate_deployment_id,
                "sampleTarget": campaign.sample_target,
                "maxDurationSeconds": campaign.max_duration_seconds,
                "ledger": evaluation.ledger.identity(),
                "declarationPersisted": declaration is not None,
                "actor": principal.audit(),
            }
        )
    )
    return {
        "declared": True,
        "campaignId": campaign.campaign_id,
        "ledger": evaluation.ledger.identity(),
        "declarationPersisted": declaration is not None,
        "snapshot": evaluation.snapshot(),
    }


@router.get("/internal/shadow-evaluations/{campaign_id}")
def shadow_evaluation_snapshot(
    campaign_id: str,
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    evaluation = shadow_compare.campaign_by_id(campaign_id)
    if evaluation is None:
        evaluation = shadow_compare.load_campaign_from_ledger_dir(campaign_id)
    if evaluation is None:
        raise HTTPException(status_code=404, detail="unknown shadow evaluation")
    return evaluation.snapshot()


@router.post("/internal/shadow-evaluations/{campaign_id}/stop")
def stop_shadow_evaluation(
    campaign_id: str,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_kill_switch),
) -> dict[str, Any]:
    """The operator kill switch for ONE campaign (a stopped campaign never
    restarts; a new candidate declares a new campaign). ``trigger`` is
    ``manual_stop`` (default) or ``candidate_revoked`` — the artifact /
    source revocation path, which also marks the candidate revoked."""
    reason = body.get("reason")
    trigger = body.get("trigger", "manual_stop")
    issues: list[str] = []
    if not isinstance(reason, str) or not reason.strip():
        issues.append("reason:required")
    if trigger not in ("manual_stop", "candidate_revoked"):
        issues.append(f"trigger:unknown:{trigger!r}")
    if issues:
        raise HTTPException(status_code=422, detail={"error": "stop_rejected", "issues": issues})
    assert isinstance(reason, str)  # narrowed above
    evaluation = shadow_compare.campaign_by_id(campaign_id)
    if evaluation is None:
        evaluation = shadow_compare.load_campaign_from_ledger_dir(campaign_id)
    if evaluation is None:
        raise HTTPException(status_code=404, detail="unknown shadow evaluation")
    actor = f"{principal.subject} ({principal.auth_mode}; request {principal.request_id})"
    record = evaluation.stop([str(trigger)], actor=actor, reason=reason.strip())
    return {"stopped": True, "stop": record, "snapshot": evaluation.snapshot()}


# ── the ONLY shadow traffic entry ─────────────────────────────────────────


def _shadow_runtime_url(model_id: str) -> str | None:
    key = "AIVO_MODEL_SHADOW_RUNTIME_" + model_id.upper().replace("-", "_") + "_URL"
    return os.environ.get(key) or None


def _runtime_timeout_seconds() -> float:
    raw = os.environ.get("AIVO_MODEL_RUNTIME_TIMEOUT_SECONDS", "").strip()
    try:
        parsed = float(raw)
        if parsed > 0:
            return parsed
    except ValueError:
        pass
    return 30.0


async def _post_candidate(url: str, body: Mapping[str, Any], timeout: float) -> dict[str, Any]:
    async with httpx.AsyncClient(timeout=timeout) as client:
        resp = await client.post(f"{url.rstrip('/')}/invoke", json=dict(body))
    if resp.status_code != 200:
        raise shadow_compare.ShadowRefused("candidate-runtime-error", f"http_{resp.status_code}")
    payload = resp.json()
    if not isinstance(payload, dict):
        raise shadow_compare.ShadowRefused("candidate-runtime-error", "non-object")
    return payload


@router.post("/v1/{model_id}/shadow-compare")
async def shadow_compare_route(
    model_id: str,
    request: Request,
    principal: WorkloadPrincipal = Depends(require_invoke),
) -> Any:
    """Asynchronous candidate-vs-served comparison for ONE interaction the
    learner already received. Body::

        {"request": {...the bounded request the learner path used...},
         "servedOutput": "<the text the learner actually received>",
         "context": {consent, purpose, tenantBoundaryHash, tutor, slice, ...}}

    Answers a RECEIPT — never the candidate output. A refusal is a 200
    receipt with ``outcome: refused`` (the learner path is unaffected and
    the caller only counts it); bounds and admission answer as ``/invoke``.
    """
    if model_id not in AIVO_MODEL_FAMILY:
        raise HTTPException(status_code=404, detail=f"unknown model id: {model_id}")
    evaluation = shadow_compare.campaign_for_model(model_id)
    if evaluation is None:
        raise HTTPException(
            status_code=404,
            detail={"error": "no-shadow-campaign", "modelId": model_id},
        )
    kill_reason = kill_switch.blocking_reason(model_id)
    if kill_reason is None and shadow_compare.shadow_kill_switch_engaged(model_id):
        kill_reason = "shadow-kill-switch"

    # ── the same bounds and admission as /invoke, on the SAME gate ───────
    started = time.monotonic()
    try:
        gate = admission.gate()
    except admission.GatewayMisconfigured as exc:
        logger.error("gateway bounds misconfigured; refusing shadow traffic: %s", exc)
        return _unavailable(
            f"model-serving.shadow-compare.{model_id}", ["gateway-bounds-misconfigured"]
        )
    limits = gate.limits
    try:
        raw = await admission.read_bounded_body(request, limits.max_request_bytes)
        body = admission.parse_body(raw, limits)
        inner = body.get("request")
        if not isinstance(inner, dict):
            raise admission.RequestRejected(422, ["shadow-request-missing"])
        served = body.get("servedOutput")
        if not isinstance(served, str):
            raise admission.RequestRejected(422, ["shadow-served-output-missing"])
        measure = admission.measure_body(raw, inner, limits)
        structural = admission.structural_rejection(measure)
        if structural is not None:
            raise structural
    except admission.RequestRejected as exc:
        observability.record_admission(model_id, "rejected", exc.reasons[0])
        return JSONResponse(status_code=exc.status, content=exc.envelope(model_id))
    except admission.ClientGone:
        observability.record_admission(model_id, "cancelled")
        return Response(status_code=_CLIENT_CLOSED_REQUEST)
    try:
        context = shadow_compare.ShadowContext.from_dict(body.get("context"))
    except shadow_compare.ShadowRefused as exc:
        evaluation.record_refusal(f"context:{exc.reason}")
        return JSONResponse(
            status_code=422,
            content={"error": "shadow_refused", "reason": exc.reason, "detail": exc.detail},
        )
    boundary = admission.boundary_key(principal.subject)
    shape = admission.request_shape(measure, inner, limits)
    try:
        lease = await gate.acquire(boundary, model_id, shape)
    except admission.AdmissionRefused as exc:
        if not admission.is_overload_status(exc.status):
            # A shape ceiling (tokens, media, schema): the REQUEST is out of
            # bounds — the same envelope /invoke answers.
            observability.record_admission(model_id, "rejected", exc.reason)
            rejected = admission.RequestRejected(exc.status, [exc.reason], exc.detail)
            return JSONResponse(status_code=exc.status, content=rejected.envelope(model_id))
        observability.record_admission(model_id, "shed", exc.reason)
        return JSONResponse(
            status_code=exc.status, content=exc.envelope(model_id), headers=exc.headers()
        )
    observability.record_admission(model_id, "admitted")
    deadline_at = started + limits.total_deadline_seconds
    runtime_failed = False
    try:
        # F01: the signed serving ceiling binds EVERY runtime-invocation
        # lane, this one included — a comparison still runs the capped
        # candidate on the forwarded prompt. The INNER request (what
        # ``runtime_call`` forwards; ``bounded_forward_body`` only injects
        # an output cap) must declare a permitted traffic class exactly as
        # /invoke and /shadow-invoke require: under ``internal_eval`` only
        # ``synthetic`` passes, and ``mirrored_learner`` — this route's
        # namesake payload — or an undeclared class is refused with the
        # identical reason codes, before the registry is even consulted.
        # The refusal is also on the campaign ledger, so a capped campaign
        # whose comparisons never land is visibly refused, not silent.
        ceiling_issues = serving_ceiling.invocation_issues(model_id, inner)
        if ceiling_issues:
            for issue in ceiling_issues:
                evaluation.record_refusal(f"serving-ceiling-refused:{issue}")
            return _unavailable(
                f"model-serving.shadow-compare.{model_id}",
                [f"serving-ceiling-refused:{issue}" for issue in ceiling_issues],
            )

        active = await run_in_threadpool(candidate_binding_active, evaluation.campaign)
        refusal = evaluation.admission_refusal(
            context, kill_switch_reason=kill_reason, candidate_binding_active=active
        )
        if refusal is not None:
            evaluation.record_refusal(refusal)
            if refusal.startswith("kill-switch:"):
                evaluation.stop(["kill_switch"], actor="gateway", reason=refusal)
            elif refusal == "candidate-binding-inactive":
                evaluation.stop(
                    ["candidate_binding_inactive"],
                    actor="gateway",
                    reason="candidate binding deactivated or rolled back",
                )
            return shadow_compare._receipt(
                evaluation, "refused", refusal, kill_reason is not None, bool(active)
            )
        url = _shadow_runtime_url(model_id)
        if url is None:
            evaluation.record_refusal("candidate-runtime-unconfigured")
            return shadow_compare._receipt(
                evaluation, "refused", "candidate-runtime-unconfigured", False, True
            )
        try:
            check_egress(url)
        except EgressDenied as exc:
            evaluation.record_refusal("egress-policy-denied")
            return shadow_compare._receipt(
                evaluation, "refused", f"egress-policy-denied:{exc.reason}", False, True
            )
        forward = admission.bounded_forward_body(inner, measure, limits)
        # C11: the SAME request-side guardrails as /invoke run before the
        # candidate sees the prompt; a refusal is recorded on the receipt
        # (never a candidate call), and the candidate's output passes the
        # response-side scan so a leaking candidate is "unavailable" for the
        # comparison rather than carried into the record.
        forward, pre = guardrail_hook.pre_invoke(
            model_id, forward, admission.boundary_key(principal.subject)
        )
        if pre.refused:
            evaluation.record_refusal("guardrail-refused")
            return shadow_compare._receipt(
                evaluation,
                "refused",
                "guardrail-refused:" + ",".join(pre.reason_codes),
                False,
                True,
            )

        async def disconnected() -> bool:
            return await request.is_disconnected()

        async def runtime_call(payload: dict[str, Any]) -> dict[str, Any] | None:
            remaining = deadline_at - time.monotonic()
            candidate = await admission.run_bounded(
                lambda: _post_candidate(url, payload, min(_runtime_timeout_seconds(), remaining)),
                deadline_seconds=remaining,
                disconnected=disconnected,
            )
            if candidate is None:
                return None
            scanned, post = guardrail_hook.post_invoke(model_id, payload, candidate, pre)
            return None if post.refused else scanned

        try:
            receipt = await shadow_compare.run_shadow_comparison(
                evaluation,
                context,
                forward,
                served,
                runtime_call=runtime_call,
                kill_switch_engaged=kill_reason is not None,
                candidate_binding_active=bool(active),
            )
        except admission.ClientGone:
            observability.record_admission(model_id, "cancelled")
            return Response(status_code=_CLIENT_CLOSED_REQUEST)
        runtime_failed = receipt.get("outcome") == "refused" and str(
            receipt.get("refusal") or ""
        ).startswith("candidate-runtime-error")
        return receipt
    finally:
        lease.release(ok=not runtime_failed)
