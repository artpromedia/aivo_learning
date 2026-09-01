"""Governed Brain generation for the web BFF (CC-06).

The `apps/web` Brain used to be a third inference path: it constructed the
hosted-provider SDK itself and, under a legacy opt-in, called a per-student
adapter runtime directly — outside `ai-svc` routing, outside the
model-serving gateway, and outside receipt/budget governance
(`P0-WEB-BRAIN-THIRD-INFERENCE-PATH`). This route is the ONE door that path
now goes through.

Contract (schema `aivo.brain-generate.v1`):

  * **Internal auth** — the shared ``INTERNAL_AI_TOKEN`` via ``X-Internal-Auth``
    (same gate as the sibling routers); nothing here is reachable without it.
  * **Tenant authorization** — the caller's server-side auth context asserts
    the tenant in ``X-Tenant-Id`` AND the body carries ``tenant_id``; the two
    must agree or the request is refused (``tenant-scope-violation``). The
    tenant is never inferred from a learner id or a client-supplied field.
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
  * **Timeout** — ``timeout_ms`` bounds the whole gateway call (clamped);
    expiry is a ``504 dependency-unavailable`` envelope, never a hang.
  * **Attribution** — every answer carries a provider-neutral routing
    receipt (receipt id, route, AIVO model family or the opaque ``hosted``
    label, keyed model-version hash for self-hosted answers, fallback class
    + keyed reason hash). It never exposes a vendor model id, a deployment
    id, an endpoint, or an error message. A gateway result that carries NO
    receipt id is refused (``503 dependency-unavailable``) rather than
    served: "every generation has a central routing receipt" is enforced at
    this boundary, not assumed of the gateway.
"""

from __future__ import annotations

import asyncio
import hmac
import json
import logging
import os
import re
from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field, field_validator

from ..audit import emit_ai_audit
from ..error_envelopes import api_error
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
SURFACES = ("web-brain",)

DEFAULT_TIMEOUT_MS = 20_000
MIN_TIMEOUT_MS = 1_000
MAX_TIMEOUT_MS = 120_000
MAX_TOKENS_CEILING = 4_096
MAX_SYSTEM_CHARS = 16_000
MAX_CONTEXT_CHARS = 16_000
MAX_PROMPT_CHARS = 32_000

_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._:-]{1,128}$")

# Same internal-auth contract as the sibling routers (generate, tutor_agent,
# curriculum, term_syllabus): the calling service presents the shared
# INTERNAL_AI_TOKEN via X-Internal-Auth. This route serves learner-facing
# text and burns LLM budget, so it must not be reachable without a
# credential even from inside the cluster.
_INTERNAL_TOKEN = os.environ.get("INTERNAL_AI_TOKEN") or (
    "dev-tutor-svc-internal" if os.environ.get("NODE_ENV", "development") != "production" else None
)
if _INTERNAL_TOKEN is None:
    raise RuntimeError("INTERNAL_AI_TOKEN must be set in production (shared with the web BFF).")


async def _require_internal(
    x_internal_auth: str | None = Header(default=None, alias="X-Internal-Auth"),
) -> None:
    if (
        x_internal_auth is None
        or _INTERNAL_TOKEN is None
        or not hmac.compare_digest(x_internal_auth, _INTERNAL_TOKEN)
    ):
        raise HTTPException(status_code=401, detail="Invalid internal auth token")


router = APIRouter(
    prefix="/api/ai/brain",
    tags=["brain-generation"],
    dependencies=[Depends(_require_internal)],
)


class BrainGenerateRequest(BaseModel):
    schema_version: str = Field(min_length=1, max_length=64)
    request_id: str = Field(min_length=1, max_length=128)
    purpose: Literal["tutor_turn", "iep_draft", "iep_notice", "brain_generic"]
    surface: Literal["web-brain"]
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


@router.post("/generate", response_model=BrainGenerateResponse)
async def brain_generate(
    req: BrainGenerateRequest,
    x_tenant_id: str | None = Header(default=None, alias="X-Tenant-Id"),
    x_request_id: str | None = Header(default=None, alias="X-Request-Id"),
) -> BrainGenerateResponse:
    if req.schema_version != SCHEMA_VERSION:
        raise _refuse(
            422,
            "validation-failed",
            "unsupported brain-generate schema version",
            expected=SCHEMA_VERSION,
            received=req.schema_version,
        )
    # Tenant authorization: the server-side auth context (header) and the
    # request body must name the SAME tenant. A missing header is a missing
    # authorization, not a default.
    if not x_tenant_id or not hmac.compare_digest(x_tenant_id, req.tenant_id):
        raise _refuse(
            403,
            "tenant-scope-violation",
            "request tenant does not match the caller's authorized tenant",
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

    prompt_version = req.prompt_version or DEFAULT_PROMPT_VERSION
    system_prompt = compose_system_prompt(req.governed_context, req.system)
    timeout_ms = clamp_timeout_ms(req.timeout_ms)
    timeout_s = timeout_ms / 1000.0

    try:
        result = await asyncio.wait_for(
            _generate_completion(
                system_prompt=system_prompt,
                user_prompt=req.prompt,
                max_tokens=req.max_tokens,
                preferred_model=req.model_family,
                tenant_id=req.tenant_id,
                prompt_version=prompt_version,
            ),
            timeout=timeout_s,
        )
    except BudgetExceeded as exc:
        # Central budget refusal — the caller must NOT retry (retryable=False
        # in the envelope); the web brain surfaces it as its BudgetExceeded.
        raise HTTPException(status_code=429, detail=quota_exhausted_envelope(exc)) from exc
    except TimeoutError as exc:
        raise HTTPException(
            status_code=504,
            detail=api_error(
                "dependency-unavailable",
                f"brain generation timed out after {timeout_s:.1f}s at the governed gateway",
                retryable=True,
                details={"timeout_ms": timeout_ms, "request_id": req.request_id},
            ),
        ) from exc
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
    attribution = BrainAttribution(**attribution_dict)
    usage = BrainUsage(
        prompt_tokens=int(result.get("prompt_tokens") or 0),
        completion_tokens=int(result.get("completion_tokens") or 0),
        cost_cents=int(result.get("cost_cents") or 0),
    )

    # Regulatory trail: WHICH route/family/receipt produced text for WHICH
    # tenant/learner. Never the text, never the prompt.
    await emit_ai_audit(
        event_type="AI_BRAIN_GENERATED",
        tenant_id=req.tenant_id,
        learner_id=req.learner_id,
        resource_type="brain_generation",
        resource_id=attribution.receipt_id,
        details={
            "purpose": req.purpose,
            "surface": req.surface,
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
