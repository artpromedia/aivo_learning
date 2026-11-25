"""The ONE authenticated internal inference gateway (Workstream A8).

Application code never calls raw model runtimes — it calls
POST /v1/{model_id}/invoke here. The gateway serves ONLY when a real,
active, traffic-stage deployment binding exists AND its runtime is
configured and reachable; every other condition answers the truthful
UnavailableStateEnvelope (contracts package shape). There is no mock
inference and no fabricated output anywhere in this service — an
unavailable model is unavailable, visibly.

Runtime resolution: the binding's gatewayRoute names THIS gateway's route;
the actual backing runtime (vLLM/ONNX/triton…) is addressed per model via
`AIVO_MODEL_RUNTIME_<MODEL-ID>_URL` (e.g. AIVO_MODEL_RUNTIME_AIVO_KT_URL).
Kill switch: `AIVO_MODEL_KILL_SWITCH` (env) or the registry-backed runtime
lever engaged through the `kill-switch` scope on ANY replica — see
kill_switch.py. When the shared lever cannot be read and the last-known
state is too old, the gateway fails CLOSED (`kill-switch-state-unavailable`).

Authorization (CC-05): both routes require the `invoke` scope — a
workload assertion whose audience is `model-serving:invoke` from a subject
granted `invoke` in the trust document (workload_identity.py). The invoke
identity can NEVER register, promote, roll back or kill-switch a
deployment: those routes demand different audiences. The legacy static
`x-service-token` is accepted only in `static` (local/test) mode or during
the timed `dual` window, never in production after cutover.

Hard limits (CC-10, admission.py) — the order is the point, every bound is
enforced BEFORE the registry is consulted and BEFORE any runtime call:

  1. auth → known model id → kill switch;
  2. body bytes (Content-Length, then the stream itself) → JSON depth →
     server-side token-bound / media / schema measurement (413/422; the
     token bound is the UTF-8 byte count of every string the runtime would
     see, a ``data:`` URL in a prompt or chat message included — no
     byte-level tokenizer emits more than one token per byte, so there is
     no estimator to game; nothing a client declares is trusted, a missing
     output cap is injected);
  3. per-boundary (the authenticated workload subject) + global admission:
     rate, quota, breaker, bounded queue wait, bounded concurrency
     (429/503 + Retry-After) — overload fails here, so GPU memory is never
     reached by an over-admitted request;
  4. registry lookup (worker thread) + the scorecard authority's serve-time
     verdict (scorecard_authority.py): an active traffic binding serves only
     while its scorecard is verified, real, passed and pin-for-pin identical;
  5. the runtime call under the remaining total deadline, cancelled the
     moment the client disconnects (504 / 499), slots released in every path.
"""

from __future__ import annotations

import logging
import os
import time
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse, Response
from sqlalchemy import text
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool
from starlette.requests import Request

from model_serving_svc import (
    admission,
    canary,
    canary_context,
    config_validator,
    guardrail_hook,
    kill_switch,
    observability,
    serving_ceiling,
)
from model_serving_svc.contracts import AIVO_MODEL_FAMILY
from model_serving_svc.db import registry_query, schema_absent
from model_serving_svc.egress import EgressDenied, check_egress, is_egress_allowed
from model_serving_svc.runtime_identity import digest_matches, runtime_headers, stage_rank
from model_serving_svc.scorecard_authority import (
    TRAFFIC_BINDING_ORDER_SQL,
    TRAFFIC_BINDING_SQL,
    traffic_binding_issues,
)
from model_serving_svc.workload_identity import WorkloadPrincipal, require_invoke

router = APIRouter()
logger = logging.getLogger("model-serving-svc.invoke")

_TRAFFIC_STAGES = ("canary", "production")
#: nginx's convention for "client closed the request"; the body is never
#: delivered (the client is gone) — it exists so the handler returns.
_CLIENT_CLOSED_REQUEST = 499


def _unavailable(
    model_id: str,
    reason_codes: list[str],
    *,
    status: int = 503,
    retry_after_seconds: float | None = None,
) -> JSONResponse:
    envelope: dict[str, Any] = {
        "state": "unavailable",
        "capabilityId": f"model-serving.invoke.{model_id}",
        "reasonCodes": reason_codes,
        "fallback": "none",
    }
    headers: dict[str, str] = {}
    if retry_after_seconds is not None:
        envelope["retryAfterSeconds"] = retry_after_seconds
        headers["Retry-After"] = str(max(1, int(retry_after_seconds + 0.999)))
    return JSONResponse(status_code=status, content={"unavailable": envelope}, headers=headers)


def _kill_switch_block(model_id: str) -> str | None:
    """Either lever — the durable env list or the shared runtime switch —
    wins; an unreadable shared lever fails closed (kill_switch.py).

    The workforce ``modelOversight`` hold (packages/db 0446) is a third,
    registry-backed lever with the SAME posture kill_switch.py documents for
    the shared runtime lever: no registry at all (local/test — production
    boot refuses that posture, config_validator PROD-AUTH-SHARED-STATE) or a
    table the migrations have not created HERE is a DEFINITE empty answer —
    the workforce lever does not exist yet, and the levers above remain the
    authority. Only a CONFIGURED, provisioned policy store that cannot be
    read is an unknown safety-lever state, and that fails closed
    (``workforce-policy-unavailable``) — never assumed to be off."""
    prior = kill_switch.blocking_reason(model_id)
    if prior:
        return prior

    def held(session: Session) -> bool:
        return bool(session.execute(text(
            "SELECT EXISTS(SELECT 1 FROM workforce_runtime_policy "
            "WHERE kind='modelOversight' AND target=:target AND held "
            "AND (CAST(:env AS text) IS NULL OR environment=:env))"
        ), {"target": model_id, "env": os.getenv("AIVO_DEPLOYMENT_ENV")}).scalar_one())

    try:
        result = registry_query(held)
    except Exception as exc:
        if schema_absent(exc):
            # Migration 0446 not applied here: like the kill switch's
            # "unprovisioned" shared table, a missing relation is a definite
            # (empty) answer — there is no workforce lever to consult.
            return None
        return "workforce-policy-unavailable"
    if result is None:
        # No registry engine (DATABASE_URL unset, local/test only): the
        # workforce lever has no store, mirroring kill_switch.py's
        # process-local posture rather than failing every invoke closed.
        return None
    return "workforce-model-hold" if result else None


def _runtime_url(model_id: str) -> str | None:
    env_key = "AIVO_MODEL_RUNTIME_" + model_id.upper().replace("-", "_") + "_URL"
    return os.environ.get(env_key) or None


def _runtime_url_for_stage(model_id: str, stage: str | None) -> str | None:
    if stage == "canary":
        canary_key = "AIVO_MODEL_CANARY_RUNTIME_" + model_id.upper().replace("-", "_") + "_URL"
        canary_url = os.environ.get(canary_key)
        if canary_url:
            return canary_url
    return _runtime_url(model_id)


def _runtime_timeout_seconds() -> float:
    raw = os.environ.get("AIVO_MODEL_RUNTIME_TIMEOUT_SECONDS", "").strip()
    try:
        parsed = float(raw)
        if parsed > 0:
            return parsed
    except ValueError:
        pass
    return 30.0


async def _post_to_runtime(url: str, body: dict[str, Any], timeout: float) -> tuple[int, Any]:
    """The ONLY place a runtime is called. Returns (status, decoded body or
    None); raises httpx.HTTPError on transport failure. Cancelling the
    awaiting task tears the connection down. C09: the hop carries the
    correlation id, the remaining deadline (``x-aivo-deadline-ms``) and the
    runtime token configured for THIS url (``AIVO_MODEL_RUNTIME_<ID>_TOKEN``
    / the shadow twin) as ``x-aivo-runtime-token``."""
    async with httpx.AsyncClient(timeout=timeout) as client:
        resp = await client.post(
            f"{url.rstrip('/')}/invoke",
            json=body,
            headers=runtime_headers(url, timeout_seconds=timeout),
        )
    if resp.status_code != 200:
        # A saturation refusal from the runtime balancer (SG-1: no-headroom,
        # queue-full, no-capacity…) carries a small structured body and a
        # Retry-After; keep both so the caller gets an HONEST busy envelope
        # instead of a generic runtime error. Anything else stays None.
        error_body: Any = None
        if resp.status_code in (429, 503) and len(resp.content) <= 8192:
            try:
                decoded = resp.json()
            except ValueError:
                decoded = None
            if isinstance(decoded, dict):
                error_body = decoded
                retry_after = _retry_after_seconds(resp.headers.get("retry-after"))
                if retry_after is not None:
                    error_body = {**decoded, "retryAfterSeconds": retry_after}
        return resp.status_code, error_body
    try:
        return resp.status_code, resp.json()
    except ValueError:
        # A malformed completed HTTP response is a finished runtime failure,
        # not an unconfirmed call that should retain a shared capacity lease.
        return 502, None


def _retry_after_seconds(raw: Any) -> float | None:
    if not isinstance(raw, str) or not raw.strip().isdigit():
        return None
    value = float(raw.strip())
    return min(value, 60.0) if value > 0 else None


#: The balancer's bounded saturation refusals (SG-1). "Busy" means ready,
#: identity-verified capacity exists and its measured headroom is spent —
#: the honest recovery is a SHORT retry with preserved work, never a wait
#: through a cold start. "No capacity" means no eligible worker at all.
_RUNTIME_BUSY_REASONS = frozenset({"no-headroom", "queue-full", "queue-wait"})
_RUNTIME_NO_CAPACITY_REASONS = frozenset({"no-capacity", "mixed-identity"})


def _runtime_saturation_envelope(
    model_id: str, status_code: int, output: Any
) -> JSONResponse | None:
    """The typed busy/unavailable answer for a runtime saturation refusal,
    with the upstream's own retry hint (bounded) — or None when the failure
    is not a recognized saturation shape."""
    if status_code not in (429, 503) or not isinstance(output, dict):
        return None
    reason = output.get("reason")
    retry = output.get("retryAfterSeconds")
    retry = (
        float(retry) if isinstance(retry, (int, float)) and not isinstance(retry, bool) else None
    )
    if reason in _RUNTIME_BUSY_REASONS:
        return _unavailable(
            model_id,
            [f"runtime-busy:{reason}"],
            retry_after_seconds=retry if retry is not None else 1.0,
        )
    if reason in _RUNTIME_NO_CAPACITY_REASONS:
        return _unavailable(
            model_id,
            [f"runtime-no-capacity:{reason}"],
            retry_after_seconds=retry if retry is not None else 5.0,
        )
    return None


async def _client_disconnected(request: Request) -> bool:
    return await request.is_disconnected()


def _served_identity_issue(binding: dict[str, Any], output: Any) -> tuple[str | None, str | None]:
    """F07-A — the runtime identity guard's verdict on one runtime response.

    Returns ``(issue, reported_digest)``. ``issue`` is None ONLY when the
    runtime itself claimed the exact artifact the binding registered
    (``digest_matches``: absence of a claim is never agreement with one).
    Every runtime this repo builds reports ``artifactDigest`` on every
    response (ml/src/aivo_ml/runtime.py, infra/runpod/serving/adapter.py),
    so a response without the claim is a misdeployed or unfronted runtime —
    unverified identity is refused, mirroring routes/readiness.py's
    fail-closed healthz probe, never attested as the registered artifact.
    """
    claims: dict[str, Any] = output if isinstance(output, dict) else {}
    reported = claims.get("artifactDigest")
    if not isinstance(reported, str) or not reported:
        return f"runtime-identity-unverified:{binding['model_id']}", None
    if not digest_matches(binding["artifact_digest"], reported):
        return f"runtime-identity-mismatch:{reported}!={binding['artifact_digest']}", reported
    # C09: the canonical ingress stamps the whole identity on every result;
    # a claimed field that disagrees with the binding is a misrouted or
    # misdeployed replica (a shadow replica answering a production route,
    # another version behind the same digest, a different bundle) and is
    # refused. A field the runtime does not claim is not compared here —
    # the digest above is the mandatory claim.
    claimed_model = claims.get("modelId")
    if claimed_model not in (None, "") and claimed_model != binding["model_id"]:
        return f"runtime-model-mismatch:{claimed_model}!={binding['model_id']}", reported
    claimed_version = claims.get("modelVersion")
    if claimed_version not in (None, "") and claimed_version != binding["model_version"]:
        return (
            f"runtime-version-mismatch:{claimed_version}!={binding['model_version']}",
            reported,
        )
    expected_bundle = binding.get("bundle_digest")
    claimed_bundle = claims.get("bundleDigest")
    if expected_bundle and claimed_bundle not in (None, "") and claimed_bundle != expected_bundle:
        return "runtime-bundle-mismatch", reported
    claimed_stage = claims.get("stage")
    if claimed_stage not in (None, ""):
        served_rank, binding_rank = stage_rank(claimed_stage), stage_rank(binding["stage"])
        if served_rank is None or binding_rank is None or served_rank < binding_rank:
            return f"runtime-stage-below-binding:{claimed_stage}<{binding['stage']}", reported
    return None, reported


# ── Bounds + admission (before the registry, before the runtime) ──────────


@dataclass
class _Admitted:
    request_body: dict[str, Any]
    forward_body: dict[str, Any]
    measure: admission.RequestMeasure
    lease: admission.AdmissionLease
    deadline_at: float


async def _admit(
    request: Request, model_id: str, principal: WorkloadPrincipal
) -> _Admitted | Response:
    """Everything a request must survive before a GPU second is spent.
    Returns the admitted request or the response that refuses it."""
    started = time.monotonic()
    try:
        gate = admission.gate()
    except admission.GatewayMisconfigured as exc:
        logger.error("gateway bounds misconfigured; refusing to serve: %s", exc)
        return _unavailable(model_id, ["gateway-bounds-misconfigured"])
    limits = gate.limits
    try:
        raw = await admission.read_bounded_body(request, limits.max_request_bytes)
        body = admission.parse_body(raw, limits)
        measure = admission.measure_body(raw, body, limits)
        structural = admission.structural_rejection(measure)
        if structural is not None:
            raise structural
    except admission.RequestRejected as exc:
        observability.record_admission(model_id, "rejected", exc.reasons[0])
        return JSONResponse(status_code=exc.status, content=exc.envelope(model_id))
    except admission.ClientGone:
        observability.record_admission(model_id, "cancelled")
        return Response(status_code=_CLIENT_CLOSED_REQUEST)
    # The quota/concurrency boundary is the AUTHENTICATED workload subject
    # (never a tenant id the body names — a caller cannot rotate its way out
    # of its own limits).
    boundary = admission.boundary_key(principal.subject)
    shape = admission.request_shape(measure, body, limits)
    try:
        lease = await gate.acquire(boundary, model_id, shape)
        if os.environ.get("AIVO_SHARED_CAPACITY", "off").lower() == "on":
            from model_serving_svc.capacity_context import verify_capacity_context
            from model_serving_svc.shared_capacity import acquire_shared_capacity

            try:
                tenant_boundary, work_class = verify_capacity_context(
                    request.headers.get("x-aivo-capacity-context", ""), principal, model_id, body
                )
                if request.url.path.endswith("/shadow-invoke"):
                    work_class = "background"
                lease.shared_lease = await acquire_shared_capacity(
                    tenant=tenant_boundary,
                    workload_class=work_class,
                    wait_seconds=max(
                        0.001,
                        min(
                            limits.max_queue_wait_seconds,
                            limits.total_deadline_seconds - (time.monotonic() - started),
                        ),
                    ),
                    max_runtime_seconds=limits.total_deadline_seconds,
                )
            except admission.AdmissionRefused:
                lease.release(ok=True)
                raise
            except BaseException as exc:
                lease.release(ok=True)
                if not isinstance(exc, Exception):
                    raise
                raise admission.AdmissionRefused(
                    503, "shared-capacity-context-unavailable", 2.0
                ) from None
    except admission.AdmissionRefused as exc:
        if not admission.is_overload_status(exc.status):
            # A shape ceiling the controller enforces (tokens, media, schema):
            # the REQUEST is out of bounds — same envelope as the parser's.
            observability.record_admission(model_id, "rejected", exc.reason)
            rejected = admission.RequestRejected(exc.status, [exc.reason], exc.detail)
            return JSONResponse(status_code=exc.status, content=rejected.envelope(model_id))
        observability.record_admission(model_id, "shed", exc.reason)
        return JSONResponse(
            status_code=exc.status, content=exc.envelope(model_id), headers=exc.headers()
        )
    observability.record_admission(model_id, "admitted")
    observability.record_queue_wait(model_id, lease.queue_wait_seconds)
    return _Admitted(
        request_body=body,
        forward_body=admission.bounded_forward_body(body, measure, limits),
        measure=measure,
        lease=lease,
        deadline_at=started + limits.total_deadline_seconds,
    )


# ── Registry lookups (worker thread) ──────────────────────────────────────


#: The serving binding for one model: its newest active traffic binding
#: joined to its ledger row, selected with the SAME tie-break the readiness
#: read model applies (scorecard_authority.TRAFFIC_BINDING_ORDER_SQL).
TRAFFIC_LOOKUP_SQL = (
    TRAFFIC_BINDING_SQL
    + " WHERE b.model_id = :mid AND b.active = true AND b.stage IN ('canary', 'production')"
    + TRAFFIC_BINDING_ORDER_SQL
    + " LIMIT 1"
)


#: C11 internal-eval lane: the newest active EVALUATION binding — shadow
#: admitted beside canary/production — for a synthetic-only qualification
#: run by a subject holding the `internal-eval` scope. Same join, same
#: tie-break; the authority re-checks every ledger fact with lane="internal-eval".
INTERNAL_EVAL_LOOKUP_SQL = (
    TRAFFIC_BINDING_SQL
    + " WHERE b.model_id = :mid AND b.active = true"
    + " AND b.stage IN ('shadow', 'canary', 'production')"
    + TRAFFIC_BINDING_ORDER_SQL
    + " LIMIT 1"
)

INTERNAL_EVAL_SCOPE = "internal-eval"


def binding_lane(principal: WorkloadPrincipal, body: Mapping[str, Any]) -> str:
    """``internal-eval`` ONLY when the caller holds the scope AND declares
    synthetic traffic; anything else is the learner-traffic lane. Pure."""
    declared = body.get(serving_ceiling.TRAFFIC_DATA_CLASS_FIELD)
    if principal.has_scope(INTERNAL_EVAL_SCOPE) and declared == "synthetic":
        return "internal-eval"
    return "traffic"


def _lookup_internal_eval_binding(model_id: str) -> tuple[str, dict[str, Any] | None]:
    """The internal-eval twin of :func:`_lookup_traffic_binding`."""

    def query(session: Session) -> tuple[str, dict[str, Any] | None]:
        try:
            row = (
                session.execute(text(INTERNAL_EVAL_LOOKUP_SQL), {"mid": model_id})
                .mappings()
                .first()
            )
        except ProgrammingError:
            return "scorecard-ledger-unavailable", None
        return "ok", dict(row) if row is not None else None

    result = registry_query(query)
    if result is None:
        return "registry-database-unconfigured", None
    return result


def _lookup_traffic_binding(model_id: str) -> tuple[str, dict[str, Any] | None]:
    """The newest active traffic binding JOINED to its verified-scorecard
    ledger row (scorecard_authority.TRAFFIC_BINDING_SQL). Outcomes:
    ``registry-database-unconfigured``, ``scorecard-ledger-unavailable``
    (0176/0249 not provisioned — fail closed), or ``ok`` with the row/None."""

    def query(session: Session) -> tuple[str, dict[str, Any] | None]:
        try:
            row = session.execute(text(TRAFFIC_LOOKUP_SQL), {"mid": model_id}).mappings().first()
        except ProgrammingError:
            return "scorecard-ledger-unavailable", None
        return "ok", dict(row) if row is not None else None

    result = registry_query(query)
    if result is None:
        return "registry-database-unconfigured", None
    return result


BASELINE_LOOKUP_SQL = (
    TRAFFIC_BINDING_SQL
    + " WHERE b.model_id = :mid AND b.active = true AND b.stage = 'production'"
    + TRAFFIC_BINDING_ORDER_SQL
    + " LIMIT 1"
)


def _lookup_baseline_binding(model_id: str) -> tuple[str, dict[str, Any] | None]:
    """The active production baseline binding used when a request is not
    admitted to an active canary binding (unauthenticated, withdrawn, outside
    cohort, or past the cumulative distinct-student cap)."""

    def query(session: Session) -> tuple[str, dict[str, Any] | None]:
        try:
            row = session.execute(text(BASELINE_LOOKUP_SQL), {"mid": model_id}).mappings().first()
        except ProgrammingError:
            return "scorecard-ledger-unavailable", None
        return "ok", dict(row) if row is not None else None

    result = registry_query(query)
    if result is None:
        return "registry-database-unconfigured", None
    return result


def _canary_enforcement_required(model_id: str, principal: WorkloadPrincipal) -> bool:
    """Enforce authenticated student-level canary admission on EVERY production
    or workload-identity request, whenever a CanaryController is registered for
    the model, or whenever AIVO_CANARY_ENFORCEMENT=on."""
    if principal.auth_mode == "identity":
        return True
    if config_validator.is_production():
        return True
    if canary.active_canary_for(model_id) is not None:
        return True
    return os.environ.get("AIVO_CANARY_ENFORCEMENT", "").strip().lower() == "on"


def _evaluate_canary_admission(
    model_id: str,
    binding: dict[str, Any],
    request: Request,
    principal: WorkloadPrincipal,
    request_body: dict[str, Any],
) -> tuple[str, dict[str, Any] | None, str | None]:
    """Return ``(decision, effective_binding, refusal_reason)`` for a traffic
    request whose newest active binding is at stage ``canary``.

    ``decision`` is:
      - ``"canary"``   — authenticated roster member admitted under the shared
                         cumulative student cap; serve ``binding``.
      - ``"baseline"`` — not admitted to canary (closed enrollment, missing or
                         invalid signed context, non-roster, withdrawn, or
                         cumulative cap reached); serve the active production
                         baseline binding instead.
      - ``"refused"``  — not admitted to canary AND no verified production
                         baseline binding exists; fail closed.
    """
    ctrl = canary.active_canary_for(model_id)
    reason: str | None = None
    if ctrl is None or ctrl.state != "running":
        reason = "canary-enrollment-closed"
    elif config_validator.is_production() and not ctrl.roster_store.is_durable_shared:
        reason = "canary-roster-store-not-shared"
    elif binding.get("deployment_id") != ctrl.candidate_deployment_id or not digest_matches(
        str(binding.get("artifact_digest") or ""), ctrl.candidate_artifact_digest
    ):
        reason = "canary-binding-mismatch"
    else:
        token = request.headers.get(canary_context.HEADER_NAME, "")
        try:
            ctx = canary_context.verify_canary_context(token, principal, model_id, request_body)
        except canary_context.CanaryContextRejected as exc:
            reason = f"canary-context-refused:{exc}"
        else:
            decision = ctrl.admit(
                ctx.tenant_boundary,
                student_boundary=ctx.student_boundary,
                roster_member=ctx.roster_member,
                synthetic_account=ctx.synthetic_account,
            )
            if decision == "canary":
                return "canary", binding, None
            reason = "canary-student-not-admitted-or-cap-reached"

    base_outcome, baseline = _lookup_baseline_binding(model_id)
    if base_outcome == "ok" and baseline is not None:
        return "baseline", baseline, reason
    return "refused", None, reason


def _active_binding(model_id: str, stages: tuple[str, ...]) -> dict[str, Any] | None:
    def query(session: Session) -> dict[str, Any] | None:
        placeholders = ", ".join(f"'{s}'" for s in stages)
        row = (
            session.execute(
                text(
                    "SELECT deployment_id, model_version, artifact_digest, stage "  # noqa: S608 — stages are literals from a fixed tuple
                    "FROM model_deployment_bindings "
                    f"WHERE model_id = :mid AND active = true AND stage IN ({placeholders}) "
                    "ORDER BY activated_at DESC LIMIT 1"
                ),
                {"mid": model_id},
            )
            .mappings()
            .first()
        )
        return dict(row) if row is not None else None

    return registry_query(query)


# ── Serving ───────────────────────────────────────────────────────────────


@router.post("/v1/{model_id}/invoke")
async def invoke(
    model_id: str,
    request: Request,
    principal: WorkloadPrincipal = Depends(require_invoke),
) -> Any:
    if model_id not in AIVO_MODEL_FAMILY:
        raise HTTPException(status_code=404, detail=f"unknown model id: {model_id}")
    blocked = await run_in_threadpool(_kill_switch_block, model_id)
    if blocked is not None:
        return _unavailable(model_id, [blocked])

    admitted = await _admit(request, model_id, principal)
    if isinstance(admitted, Response):
        return admitted
    lease = admitted.lease
    runtime_failed = False
    try:
        # F01: under a signed serving ceiling the request must DECLARE a
        # permitted traffic class (internal_eval means synthetic only — a
        # mirrored or real learner prompt, or no declaration, is refused
        # before the registry is even consulted).
        ceiling_issues = serving_ceiling.invocation_issues(model_id, admitted.forward_body)
        if ceiling_issues:
            return _unavailable(
                model_id, [f"serving-ceiling-refused:{issue}" for issue in ceiling_issues]
            )

        # C11: request-side guardrails (privacy/refusal, tool boundary, bounded
        # schema, authorized curriculum references) — before the registry.
        forward_body, pre = guardrail_hook.pre_invoke(
            model_id, admitted.forward_body, admission.boundary_key(principal.subject)
        )
        if pre.refused:
            return JSONResponse(status_code=pre.http_status, content=pre.envelope(model_id))

        # C11: the internal-eval lane (scope + synthetic declaration) resolves
        # the newest active EVALUATION binding so a shadow-capped pool can be
        # re-measured through this exact path; learner traffic never does.
        lane = binding_lane(principal, forward_body)
        lookup = (
            _lookup_internal_eval_binding if lane == "internal-eval" else _lookup_traffic_binding
        )
        outcome, binding = await run_in_threadpool(lookup, model_id)
        if outcome != "ok":
            return _unavailable(model_id, [outcome])
        if binding is None:
            missing = (
                "no-active-evaluation-deployment"
                if lane == "internal-eval"
                else ("no-active-traffic-deployment")
            )
            return _unavailable(model_id, [f"{missing}:{model_id}"])

        # R20: enforce authenticated roster membership and the shared, durable
        # cumulative student cap on the normal traffic path whenever a canary
        # binding is active. Non-admitted or over-cap students stay on baseline.
        canary_route_decision: str | None = None
        if (
            lane == "traffic"
            and binding.get("stage") == "canary"
            and _canary_enforcement_required(model_id, principal)
        ):
            decision, effective_binding, canary_reason = await run_in_threadpool(
                _evaluate_canary_admission,
                model_id,
                binding,
                request,
                principal,
                admitted.request_body,
            )
            if decision == "refused" or effective_binding is None:
                return _unavailable(
                    model_id,
                    [
                        "canary-admission-baseline-route",
                        canary_reason or "canary-not-admitted",
                        f"deployment:{binding['deployment_id']}",
                    ],
                )
            binding = effective_binding
            canary_route_decision = decision

        # The scorecard authority's serve-time verdict (CC-10): a binding
        # serves only while its scorecard is verified, real, passed and
        # pin-for-pin identical to what was registered.
        issues = traffic_binding_issues(binding, lane=lane)
        if issues:
            return _unavailable(
                model_id,
                [f"scorecard-authority-refused:{issue}" for issue in issues]
                + [f"deployment:{binding['deployment_id']}"],
            )

        runtime = _runtime_url_for_stage(model_id, binding.get("stage"))
        if runtime is None:
            return _unavailable(
                model_id,
                [f"runtime-unconfigured:{model_id}", f"deployment:{binding['deployment_id']}"],
            )

        # GL-A8-4 / invariant 13: refuse a runtime URL that egresses to a
        # hosted provider or off the allowlist — no inference call is even
        # attempted.
        try:
            check_egress(runtime)
        except EgressDenied as exc:
            return _unavailable(model_id, [f"egress-policy-denied:{exc.reason}"])

        remaining = admitted.deadline_at - time.monotonic()
        if remaining <= 0:
            return _unavailable(model_id, ["deadline-exceeded"], status=504)
        started = time.monotonic()
        try:
            if lease.shared_lease is not None:
                lease.shared_lease.begin_runtime()
            status_code, output = await admission.run_bounded(
                lambda: _post_to_runtime(
                    runtime, forward_body, min(_runtime_timeout_seconds(), remaining)
                ),
                deadline_seconds=remaining,
                disconnected=lambda: _client_disconnected(request),
            )
        except admission.DeadlineExceeded:
            runtime_failed = True
            observability.record_admission(model_id, "deadline")
            return _unavailable(model_id, ["deadline-exceeded"], status=504)
        except admission.ClientGone:
            observability.record_admission(model_id, "cancelled")
            return Response(status_code=_CLIENT_CLOSED_REQUEST)
        except httpx.HTTPError as exc:
            if lease.shared_lease is not None and isinstance(
                exc, (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout)
            ):
                # No runtime request was accepted; there is no inference to retain.
                lease.shared_lease.complete_runtime()
            runtime_failed = True
            return _unavailable(
                model_id,
                [f"runtime-unreachable:{model_id}", f"error:{type(exc).__name__}"],
            )
        if lease.shared_lease is not None:
            lease.shared_lease.complete_runtime()
        latency_ms = int((time.monotonic() - started) * 1000)
        if status_code != 200:
            runtime_failed = True
            saturated = _runtime_saturation_envelope(model_id, status_code, output)
            if saturated is not None:
                return saturated
            return _unavailable(model_id, [f"runtime-error:http_{status_code}"])

        # Workstream 12C / F07-A — the runtime identity guard, fail closed.
        # Every runtime this repo builds reports its own artifactDigest on
        # each response (ml/src/aivo_ml/runtime.py: "every response carries
        # the model identity and artifact digest"). The receipt below attests
        # a served identity, so the identity must be PROVEN by the runtime's
        # own claim: a mismatch is something running that is not the
        # registered artifact, and a missing claim is an unverifiable
        # runtime — both refuse (and feed the breaker) rather than stamp the
        # registry's expectation onto an unattributable result.
        identity_issue, reported_digest = _served_identity_issue(binding, output)
        if identity_issue is not None:
            runtime_failed = True
            return _unavailable(
                model_id,
                [identity_issue, f"deployment:{binding['deployment_id']}"],
            )

        # C11: response-side guardrails (leaked/invented identifiers, citations,
        # schema, tool proposals) — before anything reaches the caller.
        output, post = guardrail_hook.post_invoke(
            model_id,
            forward_body,
            output,
            pre,
            identity={"deploymentId": binding["deployment_id"], "artifactDigest": reported_digest},
        )
        if post.refused:
            return JSONResponse(status_code=post.http_status, content=post.envelope(model_id))

        # The receipt rides with every result: which deployment, which
        # artifact, which stage — output is version-attributable by
        # construction. `artifactDigest` is now guaranteed runtime-proven
        # (== the binding's); the explicit pair below keeps requested-vs-
        # served auditable in every downstream store.
        response_payload: dict[str, Any] = {
            "modelId": model_id,
            "deploymentId": binding["deployment_id"],
            "modelVersion": binding["model_version"],
            "artifactDigest": binding["artifact_digest"],
            "runtimeArtifactDigest": reported_digest,
            "identityVerified": True,
            "stage": binding["stage"],
            "lane": lane,
            "latencyMs": latency_ms,
            "output": output,
            "guardrail": post.receipt,
        }
        if canary_route_decision is not None:
            response_payload["canaryRouteDecision"] = canary_route_decision
        return response_payload
    finally:
        # Only a RUNTIME failure feeds the breaker; an honest unavailable
        # answer (no binding, no runtime configured) is not a runtime fault.
        lease.release(ok=not runtime_failed)


@router.post("/v1/{model_id}/shadow-invoke")
async def shadow_invoke(
    model_id: str,
    request: Request,
    principal: WorkloadPrincipal = Depends(require_invoke),
) -> Any:
    """Dark-launch evaluation (GL-A8-5): serve the PRODUCTION binding to the
    caller exactly as /invoke would, and — when an active shadow binding
    exists and its runtime answers — also compute the shadow's output and
    return a non-authoritative comparison alongside. The shadow result is
    NEVER served to the learner and a shadow failure never affects the
    response; this is how a candidate earns promotion out of `shadow`.

    The same bounds and admission apply (one lease covers both calls; both
    run under the same total deadline)."""
    if model_id not in AIVO_MODEL_FAMILY:
        raise HTTPException(status_code=404, detail=f"unknown model id: {model_id}")
    blocked = await run_in_threadpool(_kill_switch_block, model_id)
    if blocked is not None:
        return _unavailable(model_id, [blocked])

    admitted = await _admit(request, model_id, principal)
    if isinstance(admitted, Response):
        return admitted
    lease = admitted.lease
    runtime_failed = False
    try:
        # F01: the ceiling's traffic-class rule applies to the shadow path
        # too — a shadow comparison still runs the capped model on the
        # prompt, so a forbidden data class is refused the same way.
        ceiling_issues = serving_ceiling.invocation_issues(model_id, admitted.forward_body)
        if ceiling_issues:
            return _unavailable(
                model_id, [f"serving-ceiling-refused:{issue}" for issue in ceiling_issues]
            )

        # C11: the same request-side guardrails as /invoke.
        forward_body, pre = guardrail_hook.pre_invoke(
            model_id, admitted.forward_body, admission.boundary_key(principal.subject)
        )
        if pre.refused:
            return JSONResponse(status_code=pre.http_status, content=pre.envelope(model_id))

        # A shadow comparison needs a production control. Only the normal traffic
        # route is authorized to select a canary through student-level admission.
        outcome, production = await run_in_threadpool(_lookup_baseline_binding, model_id)
        if outcome != "ok":
            return _unavailable(model_id, [outcome])
        if production is None:
            return _unavailable(model_id, [f"no-active-traffic-deployment:{model_id}"])
        issues = traffic_binding_issues(production)
        if issues:
            return _unavailable(
                model_id,
                [f"scorecard-authority-refused:{issue}" for issue in issues]
                + [f"deployment:{production['deployment_id']}"],
            )

        async def disconnected() -> bool:
            return await _client_disconnected(request)

        served = await _call_runtime(
            model_id,
            forward_body,
            admitted.deadline_at,
            disconnected,
            shared_lease=lease.shared_lease,
        )
        if served is _GONE:
            observability.record_admission(model_id, "cancelled")
            return Response(status_code=_CLIENT_CLOSED_REQUEST)
        if served is None:
            runtime_failed = True
            return _unavailable(model_id, [f"runtime-unavailable:{model_id}"])

        # F07-A: the SERVED (production) output is gated by the same
        # fail-closed identity guard as /invoke — the receipt below attaches
        # the production identity, so it must be runtime-proven first. The
        # shadow candidate's output stays best-effort/diagnostic (never
        # served), so no identity gate applies there.
        identity_issue, reported_digest = _served_identity_issue(production, served)
        if identity_issue is not None:
            runtime_failed = True
            return _unavailable(
                model_id,
                [identity_issue, f"deployment:{production['deployment_id']}"],
            )

        # C11: response-side guardrails on the SERVED output.
        served, post = guardrail_hook.post_invoke(
            model_id,
            forward_body,
            served,
            pre,
            identity={
                "deploymentId": production["deployment_id"],
                "artifactDigest": reported_digest,
            },
        )
        if post.refused:
            return JSONResponse(status_code=post.http_status, content=post.envelope(model_id))

        shadow_binding = await run_in_threadpool(_active_binding, model_id, ("shadow",))
        shadow_block: dict[str, Any] | None = None
        if shadow_binding is not None:
            shadow_runtime_key = (
                "AIVO_MODEL_SHADOW_RUNTIME_" + model_id.upper().replace("-", "_") + "_URL"
            )
            shadow_url = os.environ.get(shadow_runtime_key)
            shadow_output: Any = None
            if shadow_url and is_egress_allowed(shadow_url):
                shadow_output = await _call_runtime(
                    model_id,
                    forward_body,
                    admitted.deadline_at,
                    disconnected,
                    url=shadow_url,
                    shared_lease=lease.shared_lease,
                )
                if shadow_output is _GONE:
                    observability.record_admission(model_id, "cancelled")
                    return Response(status_code=_CLIENT_CLOSED_REQUEST)
                if shadow_output is not None:
                    # A leaking shadow candidate is recorded as unavailable for
                    # the comparison, never carried in the diagnostic block.
                    shadow_output, shadow_post = guardrail_hook.post_invoke(
                        model_id, forward_body, shadow_output, pre
                    )
                    if shadow_post.refused:
                        shadow_output = None
            shadow_block = {
                "deploymentId": shadow_binding["deployment_id"],
                "modelVersion": shadow_binding["model_version"],
                "available": shadow_output is not None,
                "agrees": shadow_output == served if shadow_output is not None else None,
                # The shadow output is diagnostic only — carried for the
                # caller's comparison logging, never substituted for the
                # served result.
                "output": shadow_output,
            }

        return {
            "modelId": model_id,
            "deploymentId": production["deployment_id"],
            "modelVersion": production["model_version"],
            "artifactDigest": production["artifact_digest"],
            "runtimeArtifactDigest": reported_digest,
            "identityVerified": True,
            "stage": production["stage"],
            "output": served,
            "shadow": shadow_block,
            "guardrail": post.receipt,
        }
    finally:
        lease.release(ok=not runtime_failed)


_GONE = object()


async def _call_runtime(
    model_id: str,
    body: dict[str, Any],
    deadline_at: float,
    disconnected: Any,
    *,
    url: str | None = None,
    shared_lease: Any = None,
) -> Any:
    """Best-effort runtime call for the shadow path: None on any failure
    (a shadow evaluation must never affect the caller), the sentinel
    ``_GONE`` when the client disconnected (the call was cancelled)."""
    runtime = url if url is not None else _runtime_url(model_id)
    if runtime is None:
        return None
    try:
        check_egress(runtime)
    except EgressDenied:
        return None
    remaining = deadline_at - time.monotonic()
    if remaining <= 0:
        return None
    try:
        if shared_lease is not None:
            shared_lease.begin_runtime()
        status_code, output = await admission.run_bounded(
            lambda: _post_to_runtime(runtime, body, min(_runtime_timeout_seconds(), remaining)),
            deadline_seconds=remaining,
            disconnected=disconnected,
        )
    except admission.ClientGone:
        return _GONE
    except httpx.HTTPError as exc:
        if shared_lease is not None and isinstance(
            exc, (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout)
        ):
            shared_lease.complete_runtime()
        return None
    except admission.DeadlineExceeded:
        return None
    if shared_lease is not None:
        # A received HTTP error is a finished call too. Only timeout/disconnect
        # or ambiguous transport failure retains the conservative shared lease.
        shared_lease.complete_runtime()
    if status_code != 200:
        return None
    return output
