"""Governed Brain generation for the web BFF (CC-06).

The `apps/web` Brain used to be a third inference path: it constructed the
hosted-provider SDK itself and, under a legacy opt-in, called a per-student
adapter runtime directly — outside `ai-svc` routing, outside the
model-serving gateway, and outside receipt/budget governance
(`P0-WEB-BRAIN-THIRD-INFERENCE-PATH`). This route is the ONE door that path
now goes through.

Contract (schema `aivo.brain-generate.v1`):

  * **Internal auth** — ``ai_svc.auth.require_internal_service``: the ONE
    implementation of the shared ``INTERNAL_AI_TOKEN`` / ``X-Internal-Auth``
    check (fail-closed in production — an unset token refuses everything).
    The ``X-Internal-Service`` caller label it returns is recorded in the
    audit trail. Nothing here is reachable without the credential.
  * **Tenant scope** — the calling BFF asserts the tenant under the internal
    credential: ``X-Tenant-Id`` (its server-side auth context) and the body's
    ``tenant_id`` must agree. That agreement is a CONSISTENCY check, not an
    authorization — the same service writes both. The authorization this
    route enforces is **learner ∈ tenant against the authoritative
    ``learners`` table** (``auth.resolve_service_learner_scope``, the same
    fail-closed verification the internal baseline-image route uses): a
    learner-bound request whose learner does not belong to the asserted
    tenant is refused (``403 tenant-scope-violation``) BEFORE any gateway
    call; an unknown learner is refused identically (no existence oracle);
    a lookup that cannot run is ``503 relationship-lookup-unavailable`` —
    never "trust the caller"; a non-UUID learner id is ``400 learner-invalid``.
    The learner-bound purposes (``tutor_turn``, ``iep_draft``,
    ``iep_notice``) REQUIRE a learner id. A learner-less ``brain_generic``
    request has nothing to verify: its tenant stays caller-asserted, and
    the attribution + audit say so (``tenant_authorization:
    caller-asserted`` vs. ``verified-learner-scope``) — the learner-facing
    trace never claims more than was enforced.
  * **Content surfaces** (``CONTENT_SURFACES``: ``content-pipeline``, the
    K-T2 translation pipeline, docs/i18n/kt2-translation-pipeline-design.md)
    carry program-authored content strings, never a learner. A request on
    one is refused (``422 validation-failed``) BEFORE any lookup, budget or
    gateway call unless it is learner-less in every field: purpose
    ``brain_generic``, no ``learner_id``, no ``governed_context``, no
    ``third_party_ai_consent`` assertion, and no pinned ``model_family`` (so
    the central router decides and the routing context below is always
    built). Its routing context is marked synthetic, so the serving plane
    is told ``trafficDataClass: synthetic`` and the request never counts as
    learner traffic; the audit records ``trafficDataClass`` for every
    surface.
  * **Minimized governed context** — the learner's profile card (governed
    learner state rendered by the web BFF) rides as ``governed_context`` and
    is placed FIRST in the system prompt so it stays a stable, cacheable
    prefix; the persona follows; the per-turn prompt is the user message.
    Prompt text is hashed in receipts, never logged or audited verbatim.
  * **Central routing** — generation goes through ``llm_gateway.generate_
    completion``: self-hosted-first via ``self_hosted_route`` (the ONE
    model-serving boundary), with the hosted cascade as a CENTRAL fallback
    decision. ``model_family`` may only name an AIVO family id; hosted
    provider selection is not a caller decision and an AIVO id never
    reaches a vendor SDK (``is_aivo_model`` skips the hosted loop).
  * **Budget** — the per-tenant daily cap is enforced centrally; a refusal
    is a ``429 quota-exhausted`` envelope the caller must not retry.
  * **Timeout** — ``timeout_ms`` bounds how long the CALLER waits (clamped);
    on expiry it gets a ``504 dependency-unavailable`` envelope, never a
    hang. The in-flight gateway call is NOT cancelled (it is shielded): a
    provider answer that lands after the deadline still records its spend
    and its routing receipt, and this route links that receipt to the
    request id with a ``brain_generate_late_result`` log line and an
    ``AI_BRAIN_GENERATED_LATE`` audit event (``servedToCaller: false``), so
    a receipt row never exists unlinked to the turn that caused it.
  * **Attribution** — every answer carries a provider-neutral routing
    receipt (receipt id, route, AIVO model family or the opaque ``hosted``
    label, keyed model-version hash for self-hosted answers, fallback class
    + keyed reason hash, tenant-authorization kind). It never exposes a
    vendor model id, a deployment id, an endpoint, or an error message. A
    gateway result that carries NO receipt id is refused (``503
    dependency-unavailable``) rather than served: "every generation has a
    central routing receipt" is enforced at this boundary, not assumed of
    the gateway.

KNOWN LIMITATION outside this module (HOLD — evidence/cc-06/verification.md
§5): ``llm_gateway``'s SELF-HOSTED branch forwards only ``{"prompt":
user_prompt}`` to the model-serving plane, so the composed system prompt
(governed context + persona + language directive) reaches a hosted provider
but NOT a self-hosted deployment. Until ``llm_gateway.generate_completion``
sends it as a ``system`` message (the runtime adapter already accepts
``messages``), a ``route: "self-hosted"`` answer must not be promoted to
learner traffic.
"""

from __future__ import annotations

import asyncio
import functools
import hmac
import json
import logging
import re
from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field, field_validator

from ..audit import emit_ai_audit
from ..auth import (
    RelationshipLookup,
    get_relationship_lookup,
    require_internal_service,
    resolve_service_learner_scope,
)
from ..error_envelopes import api_error
from ..routing.errors import HighImpactReviewQueued, ThirdPartyTransferNotPermitted
from ..services.budget_caps import BudgetExceeded, quota_exhausted_envelope
from ..services.gateway_error import gateway_error_reason
from ..services.routing_receipts import (
    FALLBACK_CLASSES,
    build_brain_attribution,
    keyed_hash,
)
from ..services.self_hosted_route import is_aivo_model

logger = logging.getLogger("ai-svc.brain_generate")

SCHEMA_VERSION = "aivo.brain-generate.v1"
DEFAULT_PROMPT_VERSION = "web-brain/v1"

# Closed vocabularies. A new purpose/surface is a contract change reviewed
# here, not a free-text field a caller can invent.
PURPOSES = ("tutor_turn", "iep_draft", "iep_notice", "brain_generic")
#: Purposes that generate FOR a learner: a learner id is mandatory and is
#: verified against the authoritative table before any gateway call.
LEARNER_BOUND_PURPOSES = ("tutor_turn", "iep_draft", "iep_notice")
SURFACES = ("web-brain", "brain-svc", "content-pipeline")
#: Surfaces that carry program-authored content, never a learner: routed as
#: synthetic traffic and closed to every learner-shaped field (see the
#: module docstring, "Content surfaces").
CONTENT_SURFACES = ("content-pipeline",)
#: What this route enforced for the answer's tenant scope (closed).
TENANT_AUTHORIZATIONS = ("verified-learner-scope", "caller-asserted")
TenantAuthorization = Literal["verified-learner-scope", "caller-asserted"]

DEFAULT_TIMEOUT_MS = 20_000
MIN_TIMEOUT_MS = 1_000
MAX_TIMEOUT_MS = 120_000
MAX_TOKENS_CEILING = 4_096
MAX_SYSTEM_CHARS = 16_000
MAX_CONTEXT_CHARS = 16_000
MAX_PROMPT_CHARS = 32_000

_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._:-]{1,128}$")

# Internal auth is the shared dependency from ai_svc.auth — one credential
# check for every service-to-service route, so two copies cannot drift. This
# route serves learner-facing text and burns LLM budget, so it must not be
# reachable without a credential even from inside the cluster.
router = APIRouter(
    prefix="/api/ai/brain",
    tags=["brain-generation"],
    dependencies=[Depends(require_internal_service)],
)


def relationship_lookup_or_none() -> RelationshipLookup | None:
    """The authoritative learner→tenant lookup, or None when this process has
    none (no ``DATABASE_URL``).

    Resolved lazily so a learner-less request — which has nothing to verify —
    does not need the database, while a learner-bound request with no lookup
    is refused (503), never trusted. Tests override THIS dependency with an
    in-memory fake.
    """
    try:
        return get_relationship_lookup()
    except HTTPException as exc:
        if exc.status_code == 503:
            return None
        raise


class BrainGenerateRequest(BaseModel):
    schema_version: str = Field(min_length=1, max_length=64)
    request_id: str = Field(min_length=1, max_length=128)
    purpose: Literal["tutor_turn", "iep_draft", "iep_notice", "brain_generic"]
    surface: Literal["web-brain", "brain-svc", "content-pipeline"]
    tenant_id: str = Field(min_length=1, max_length=255)
    learner_id: str | None = Field(default=None, max_length=255)
    # AIVO family id only (validated in the handler so the refusal carries
    # the contract's envelope rather than a generic 422 field error).
    model_family: str | None = Field(default=None, max_length=128)
    system: str = Field(min_length=1, max_length=MAX_SYSTEM_CHARS)
    prompt: str = Field(min_length=1, max_length=MAX_PROMPT_CHARS)
    governed_context: str | None = Field(default=None, max_length=MAX_CONTEXT_CHARS)
    max_tokens: int = Field(default=600, ge=1, le=MAX_TOKENS_CEILING)
    timeout_ms: int = Field(default=DEFAULT_TIMEOUT_MS, ge=1)
    prompt_version: str | None = Field(default=None, max_length=128)
    #: Whether an ACTIVE guardian permission scoped to third-party AI exists
    #: for this learner. The grant itself lives in the calling BFF's own
    #: database (apps/web compliance schema), not the platform tables this
    #: service reads, so it cannot be verified here — this is a caller
    #: ASSERTION and the receipt says so, exactly as `tenant_authorization`
    #: distinguishes verified-learner-scope from caller-asserted.
    #:
    #: It fails CLOSED: absent or false on a learner-bound purpose means the
    #: hosted cascade is not reachable for this request. A caller that has
    #: not been taught to send it therefore loses hosted generation rather
    #: than silently disclosing a learner's prompt content to a third party.
    third_party_ai_consent: bool | None = Field(default=None)

    @field_validator("request_id")
    @classmethod
    def _request_id_shape(cls, value: str) -> str:
        if not _REQUEST_ID_RE.match(value):
            raise ValueError("request_id must match [A-Za-z0-9._:-]{1,128}")
        return value


class BrainAttribution(BaseModel):
    # Non-optional: a served answer without a central receipt is refused.
    receipt_id: str = Field(min_length=1)
    request_id: str
    schema_version: str
    prompt_version: str | None
    route: Literal["self-hosted", "hosted-fallback"]
    model_family: str
    # Keyed digest for a self-hosted answer; None for a hosted one.
    model_version_hash: str | None
    fallback_class: str
    fallback_reason_hash: str | None
    attempts: int
    cache_hit: bool
    serving_stage: str | None
    # What THIS route enforced for the tenant scope — never more than it did.
    tenant_authorization: TenantAuthorization

    @field_validator("fallback_class")
    @classmethod
    def _closed_fallback_class(cls, value: str) -> str:
        if value not in FALLBACK_CLASSES:
            raise ValueError(f"fallback_class must be one of {FALLBACK_CLASSES}")
        return value


class BrainUsage(BaseModel):
    prompt_tokens: int = 0
    completion_tokens: int = 0
    cost_cents: int = 0


class BrainGenerateResponse(BaseModel):
    schema_version: str
    request_id: str
    text: str
    attribution: BrainAttribution
    usage: BrainUsage


async def _generate_completion(**kwargs: Any) -> dict[str, Any]:
    """Lazy indirection to the central gateway.

    Imported at call time (not module import) for the same reason the agent
    loop does it: the gateway pulls in the hosted-provider client library,
    which unit environments may not carry, and tests replace this seam with
    a fake. Module-attribute lookup keeps ``monkeypatch.setattr`` effective.
    """
    from ..services.llm_gateway import generate_completion

    return await generate_completion(**kwargs)


def clamp_timeout_ms(value: int) -> int:
    return max(MIN_TIMEOUT_MS, min(MAX_TIMEOUT_MS, int(value)))


def compose_system_prompt(governed_context: str | None, system: str) -> str:
    """Governed learner context FIRST (stable, cacheable prefix), persona
    after — the same placement the web brain used for its cached prefix."""
    context = (governed_context or "").strip()
    if not context:
        return system
    return f"{context}\n\n{system}"


def _refuse(status_code: int, code: str, message: str, **details: Any) -> HTTPException:
    return HTTPException(
        status_code=status_code,
        detail=api_error(code, message, retryable=False, details=details or None),
    )


def _unavailable(request_id: str, message: str, reason: str) -> HTTPException:
    """503 envelope for a governed-gateway failure. The caller gets a keyed
    reason hash it can correlate against THIS service's log line — never the
    reason text (which may name a provider class). With no receipt key the
    hash is omitted rather than emitted unkeyed."""
    details: dict[str, Any] = {"request_id": request_id}
    reason_hash = keyed_hash(reason)
    if reason_hash is not None:
        details["reason_hash"] = reason_hash
    return HTTPException(
        status_code=503,
        detail=api_error("dependency-unavailable", message, retryable=True, details=details),
    )


# ai_svc.auth refuses with bare ``{code, message, retryable}`` dicts (the
# shape the internal baseline-image route speaks). This route's contract is
# the ApiErrorEnvelope with its CLOSED code vocabulary, so those refusals are
# normalized here: the closed code that fits carries the envelope, and the
# auth module's own code survives as ``details.reason`` for operators.
_AUTH_REFUSAL_TO_ENVELOPE: dict[str, tuple[str, bool]] = {
    "tenant-scope-violation": ("tenant-scope-violation", False),
    "learner-access-denied": ("tenant-scope-violation", False),
    "learner-invalid": ("validation-failed", False),
    "scope-required": ("validation-failed", False),
    "relationship-lookup-unavailable": ("dependency-unavailable", True),
}


def _normalize_auth_refusal(exc: HTTPException) -> HTTPException:
    detail: dict[str, Any] = exc.detail if isinstance(exc.detail, dict) else {}
    reason = str(detail.get("code") or "")
    mapped = _AUTH_REFUSAL_TO_ENVELOPE.get(reason)
    if mapped is None:
        return exc
    code, retryable = mapped
    message = str(detail.get("message") or "learner scope refused")
    return HTTPException(
        status_code=exc.status_code,
        detail=api_error(code, message, retryable=retryable, details={"reason": reason}),
    )


def refuse_learner_data_on_content_surface(req: BrainGenerateRequest) -> None:
    """A content surface carries content strings only (``CONTENT_SURFACES``).

    Every learner-shaped field must be absent; the first one present is
    refused with ``422 validation-failed`` naming the field, before any
    learner lookup, budget check or gateway call. A pinned
    ``model_family`` is refused too: without it the routing context, which
    carries the synthetic traffic class, is always built.
    """
    if req.surface not in CONTENT_SURFACES:
        return
    present: list[str] = []
    if req.purpose in LEARNER_BOUND_PURPOSES:
        present.append("purpose")
    if req.learner_id is not None:
        present.append("learner_id")
    if req.governed_context is not None and req.governed_context.strip():
        present.append("governed_context")
    if req.third_party_ai_consent is True:
        present.append("third_party_ai_consent")
    if req.model_family is not None:
        present.append("model_family")
    if present:
        raise _refuse(
            422,
            "validation-failed",
            f"surface {req.surface} carries program-authored content only; "
            "it takes no learner, learner context, consent assertion, "
            "learner-bound purpose or pinned model family",
            surface=req.surface,
            fields=present,
        )


def traffic_data_class(surface: str) -> str:
    """What the request declares to the serving plane: ``synthetic`` for a
    content surface, the restrictive ``real_learner`` otherwise."""
    return "synthetic" if surface in CONTENT_SURFACES else "real_learner"


def authorize_tenant_scope(
    req: BrainGenerateRequest, lookup: RelationshipLookup | None, caller: str
) -> TenantAuthorization:
    """Verify the request's learner belongs to its asserted tenant, or say
    honestly that nothing was verified.

    Refusals are the auth module's own, normalized into the envelope: 400
    ``validation-failed`` (reason ``learner-invalid``), 403
    ``tenant-scope-violation`` for an unknown learner or one in another
    tenant — identical on purpose — and 503 ``dependency-unavailable``
    (reason ``relationship-lookup-unavailable``).
    """
    learner = (req.learner_id or "").strip()
    if not learner:
        if req.purpose in LEARNER_BOUND_PURPOSES:
            raise _refuse(
                400,
                "validation-failed",
                f"purpose {req.purpose} generates for a learner; learner_id is required",
                purpose=req.purpose,
            )
        return "caller-asserted"
    if lookup is None:
        raise HTTPException(
            status_code=503,
            detail=api_error(
                "dependency-unavailable",
                "learner scope cannot be verified: no relationship lookup configured",
                retryable=True,
                details={"reason": "relationship-lookup-unavailable"},
            ),
        )
    try:
        resolve_service_learner_scope(req.tenant_id, learner, lookup, caller)
    except HTTPException as exc:
        raise _normalize_auth_refusal(exc) from exc
    return "verified-learner-scope"


# Late-result audit tasks are kept referenced until they finish (a task with
# no strong reference can be garbage-collected mid-flight).
_late_audit_tasks: set[asyncio.Task[None]] = set()


def _settle_late_result(
    task: asyncio.Future[dict[str, Any]],
    *,
    request_id: str,
    purpose: str,
    tenant_id: str,
    learner_id: str | None,
    timeout_ms: int,
) -> None:
    """Done-callback for a gateway call the caller stopped waiting for.

    The caller already holds its 504 (or hung up). Whatever the shielded
    call produced — a receipt + spend, a failure, a cancellation — is logged
    under the request id so the central receipt row is never unlinked from
    the turn, and a completed answer is audited as NOT served to the caller.
    """
    record: dict[str, Any] = {
        "event": "brain_generate_late_result",
        "request_id": request_id,
        "purpose": purpose,
        "timeout_ms": timeout_ms,
        "served_to_caller": False,
    }
    if task.cancelled():
        record["outcome"] = "cancelled"
        logger.warning(json.dumps(record))
        return
    exc = task.exception()
    if exc is not None:
        record["outcome"] = "failed"
        record["reason"] = gateway_error_reason(exc)
        logger.warning(json.dumps(record))
        return
    result = task.result()
    attribution = build_brain_attribution(
        result=result,
        request_id=request_id,
        schema_version=SCHEMA_VERSION,
        prompt_version=None,
    )
    receipt_id = attribution.get("receipt_id")
    cost_cents = int(result.get("cost_cents") or 0)
    record.update(
        {
            "outcome": "completed",
            "receipt_id": receipt_id,
            "route": attribution.get("route"),
            "model_family": attribution.get("model_family"),
            "cost_cents": cost_cents,
        }
    )
    logger.warning(json.dumps(record))
    if not receipt_id:
        return
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return
    audit_task = loop.create_task(
        emit_ai_audit(
            event_type="AI_BRAIN_GENERATED_LATE",
            tenant_id=tenant_id,
            learner_id=learner_id,
            resource_type="brain_generation",
            resource_id=receipt_id,
            details={
                "purpose": purpose,
                "requestId": request_id,
                "schemaVersion": SCHEMA_VERSION,
                "route": attribution.get("route"),
                "modelFamily": attribution.get("model_family"),
                "fallbackClass": attribution.get("fallback_class"),
                "costCents": cost_cents,
                "timeoutMs": timeout_ms,
                "servedToCaller": False,
            },
        )
    )
    _late_audit_tasks.add(audit_task)
    audit_task.add_done_callback(_late_audit_tasks.discard)


@router.post("/generate", response_model=BrainGenerateResponse)
async def brain_generate(
    req: BrainGenerateRequest,
    x_tenant_id: str | None = Header(default=None, alias="X-Tenant-Id"),
    x_request_id: str | None = Header(default=None, alias="X-Request-Id"),
    caller: str = Depends(require_internal_service),
    lookup: RelationshipLookup | None = Depends(relationship_lookup_or_none),
) -> BrainGenerateResponse:
    if req.schema_version != SCHEMA_VERSION:
        raise _refuse(
            422,
            "validation-failed",
            "unsupported brain-generate schema version",
            expected=SCHEMA_VERSION,
            received=req.schema_version,
        )
    # Consistency check (NOT authorization — see the module docstring): the
    # caller's server-side auth context (header) and the request body must
    # name the SAME tenant. A missing header is a missing assertion, not a
    # default.
    if not x_tenant_id or not hmac.compare_digest(
        x_tenant_id.encode("utf-8"), req.tenant_id.encode("utf-8")
    ):
        raise _refuse(
            403,
            "tenant-scope-violation",
            "request tenant does not match the caller's asserted tenant",
        )
    if x_request_id is not None and x_request_id != req.request_id:
        raise _refuse(
            422,
            "validation-failed",
            "X-Request-Id header and request_id body field disagree",
        )
    if req.model_family is not None and not is_aivo_model(req.model_family):
        # Hosted provider selection is a CENTRAL routing decision. A caller
        # may prefer an AIVO family; it may never name a vendor model.
        raise _refuse(
            422,
            "validation-failed",
            "model_family must name an AIVO family id; hosted provider selection "
            "is not a caller decision",
        )
    # A content surface takes no learner-shaped field at all — refused
    # before any learner lookup, budget or gateway call.
    refuse_learner_data_on_content_surface(req)
    # Authorization: learner ∈ asserted tenant, against the authoritative
    # table — BEFORE any budget is spent or any gateway call is made.
    tenant_authorization = authorize_tenant_scope(req, lookup, caller)

    prompt_version = req.prompt_version or DEFAULT_PROMPT_VERSION
    system_prompt = compose_system_prompt(req.governed_context, req.system)
    timeout_ms = clamp_timeout_ms(req.timeout_ms)
    timeout_s = timeout_ms / 1000.0

    # Shielded: the deadline bounds the CALLER's wait, not the provider call.
    # A late answer still settles (spend + receipt) and is linked to this
    # request id by _settle_late_result instead of vanishing mid-flight.
    # ADR 0024: without an explicit AIVO family pin the router decides the
    # pool (an IEP purpose is a high-impact task: advanced pool, human review
    # on failure, never a downgrade).
    from ..routing import signals as routing_signals

    routing = (
        routing_signals.for_brain(
            purpose=req.purpose,
            tenant_id=req.tenant_id,
            learner_id=req.learner_id,
            has_context=bool(req.governed_context),
            is_synthetic=traffic_data_class(req.surface) == "synthetic",
        )
        if req.model_family is None
        else None
    )
    # The third-party transfer gate. A learner-bound purpose carries prompt
    # content derived from a child, and the subprocessor register records the
    # hosted AI processor as requiring guardian permission, so the hosted
    # cascade is reachable only with an explicit assertion that the
    # permission is active. Self-hosted inference is not a transfer and stays
    # available either way — which is the whole shape of the decline
    # fallback the register promises.
    #
    # `brain_generic` has no learner, so there is no learner-derived content
    # and nothing to gate.
    hosted_allowed = (
        req.third_party_ai_consent is True if req.purpose in LEARNER_BOUND_PURPOSES else True
    )
    task: asyncio.Task[dict[str, Any]] = asyncio.ensure_future(
        _generate_completion(
            system_prompt=system_prompt,
            user_prompt=req.prompt,
            max_tokens=req.max_tokens,
            preferred_model=req.model_family,
            tenant_id=req.tenant_id,
            prompt_version=prompt_version,
            routing=routing,
            hosted_allowed=hosted_allowed,
        )
    )
    settle_late = functools.partial(
        _settle_late_result,
        request_id=req.request_id,
        purpose=req.purpose,
        tenant_id=req.tenant_id,
        learner_id=req.learner_id,
        timeout_ms=timeout_ms,
    )
    try:
        result = await asyncio.wait_for(asyncio.shield(task), timeout=timeout_s)
    except BudgetExceeded as exc:
        # Central budget refusal — the caller must NOT retry (retryable=False
        # in the envelope); the web brain surfaces it as its BudgetExceeded.
        raise HTTPException(status_code=429, detail=quota_exhausted_envelope(exc)) from exc
    except ThirdPartyTransferNotPermitted as exc:
        # Nothing was sent. 403 with a non-retryable envelope naming the
        # permission: the surface asks a grown-up rather than rendering an
        # error, because a decision nobody has made yet is not a failure.
        logger.info(
            json.dumps(
                {
                    "event": "brain_generate_third_party_transfer_refused",
                    "request_id": req.request_id,
                    "purpose": req.purpose,
                    "tenant_id": req.tenant_id,
                }
            )
        )
        raise _refuse(
            403,
            "forbidden",
            exc.MESSAGE,
            permission=exc.PERMISSION,
            purpose=req.purpose,
            request_id=req.request_id,
        ) from exc
    except HighImpactReviewQueued as exc:
        # ADR 0024: a high-impact purpose the pools could not serve with a
        # validated answer is queued for a human — the caller is told so and
        # must not retry against a lesser model.
        raise HTTPException(
            status_code=503,
            detail=api_error(
                "review-queued",
                "This request needs a human review before it can be served.",
                retryable=False,
                details={
                    "taskType": exc.task_type,
                    "reviewId": exc.review_id,
                    "request_id": req.request_id,
                },
            ),
        ) from exc
    except TimeoutError as exc:
        task.add_done_callback(settle_late)
        raise HTTPException(
            status_code=504,
            detail=api_error(
                "dependency-unavailable",
                f"brain generation timed out after {timeout_s:.1f}s at the governed gateway",
                retryable=True,
                details={"timeout_ms": timeout_ms, "request_id": req.request_id},
            ),
        ) from exc
    except asyncio.CancelledError:
        # The caller hung up; the shielded call still settles and is linked.
        task.add_done_callback(settle_late)
        raise
    except Exception as exc:
        # The gateway's own reason (provider class + redacted message) stays
        # in THIS service's log; the caller gets a provider-neutral envelope
        # with a hash it can correlate against that log line.
        reason = gateway_error_reason(exc)
        logger.error(
            json.dumps(
                {
                    "event": "brain_generate_failed",
                    "request_id": req.request_id,
                    "purpose": req.purpose,
                    "reason": reason,
                }
            )
        )
        raise _unavailable(
            req.request_id, "brain generation failed at the governed gateway", reason
        ) from exc

    text = str(result.get("content") or "").strip()
    attribution_dict = build_brain_attribution(
        result=result,
        request_id=req.request_id,
        schema_version=SCHEMA_VERSION,
        prompt_version=prompt_version,
    )
    if not attribution_dict.get("receipt_id"):
        # Fail closed at the contract boundary: text with no central routing
        # receipt is not a governed generation, whatever the gateway did.
        logger.error(
            json.dumps(
                {
                    "event": "brain_generate_missing_receipt",
                    "request_id": req.request_id,
                    "purpose": req.purpose,
                    "route": attribution_dict.get("route"),
                }
            )
        )
        raise _unavailable(
            req.request_id,
            "brain generation produced no central routing receipt; refused",
            "missing_receipt",
        )
    attribution = BrainAttribution(**attribution_dict, tenant_authorization=tenant_authorization)
    usage = BrainUsage(
        prompt_tokens=int(result.get("prompt_tokens") or 0),
        completion_tokens=int(result.get("completion_tokens") or 0),
        cost_cents=int(result.get("cost_cents") or 0),
    )

    # Regulatory trail: WHICH route/family/receipt produced text for WHICH
    # tenant/learner, asked by WHICH service, under WHAT tenant authorization.
    # Never the text, never the prompt.
    await emit_ai_audit(
        event_type="AI_BRAIN_GENERATED",
        tenant_id=req.tenant_id,
        learner_id=req.learner_id,
        resource_type="brain_generation",
        resource_id=attribution.receipt_id,
        details={
            "purpose": req.purpose,
            "surface": req.surface,
            "trafficDataClass": traffic_data_class(req.surface),
            "caller": caller,
            "tenantAuthorization": tenant_authorization,
            "requestId": req.request_id,
            "schemaVersion": SCHEMA_VERSION,
            "promptVersion": prompt_version,
            "route": attribution.route,
            "modelFamily": attribution.model_family,
            "modelVersionHash": attribution.model_version_hash,
            "fallbackClass": attribution.fallback_class,
            "promptTokens": usage.prompt_tokens,
            "completionTokens": usage.completion_tokens,
            "costCents": usage.cost_cents,
            "emptyCompletion": text == "",
        },
    )

    return BrainGenerateResponse(
        schema_version=SCHEMA_VERSION,
        request_id=req.request_id,
        text=text,
        attribution=attribution,
        usage=usage,
    )
