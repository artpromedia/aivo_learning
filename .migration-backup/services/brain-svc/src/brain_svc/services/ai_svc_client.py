"""Governed generation client for brain-svc (CC-07, P1-BRAIN-SVC-HOSTED-GATEWAY).

brain-svc is the governed Brain's profile/state authority. It is NOT a model
gateway: it must never construct a hosted-provider SDK, own a provider
credential, or select a vendor model. Every completion it needs goes through
ai-svc's governed Brain generation route — ``POST /api/ai/brain/generate``,
schema ``aivo.brain-generate.v1`` (the door CC-06 gave the web Brain) — where
routing is self-hosted-first through model-serving-svc with the hosted cascade
as a CENTRAL fallback decision, the per-tenant budget is enforced centrally,
and every served answer carries a provider-neutral routing receipt.

What this module enforces BEFORE any outbound byte (fail closed):

  * **purpose** — a closed vocabulary (``PURPOSES``); the fine-grained purpose
    rides to ai-svc as the versioned ``prompt_version`` while the wire purpose
    is ai-svc's ``brain_generic`` member;
  * **tenant authorization** — a learner-bound call needs a ``LearnerGrant``
    produced by the access-control layer (the caller's verified relationship
    to that learner + the learner's tenant); an operator call needs an
    ``OperatorGrant`` (verified admin role) with an ISOLATED budget tenant;
  * **consent** — a learner-bound call needs ``ConsentEvidence`` from the
    shared consent store (granted, unrevoked, of the configured types);
  * **readiness** — a learner-bound call needs ``ReadinessEvidence``: the
    learner's canonical Brain exists and is in a teaching status
    (``approved``/``amended``, ADR 0042) — an unapproved Brain is not governed
    learner state and must not drive generation;
  * **minimized context** — hard caps on system/prompt/context sizes (the
    same caps ai-svc applies) and a PII scrub in the access-control helper
    the routes use to build context;
  * **no vendor selection** — ``model_family`` may name an AIVO family only.

What comes back is a ``GenerationResult`` carrying the central receipt
(receipt id, route, model family or the opaque ``hosted`` label, model-version
hash, fallback class) plus a ``receipt_hash`` the caller stores on any
artefact it persists. Prompts are hashed in logs/audits, never recorded.

Failure classes are explicit and never retried here:

  * ``GenerationRefused`` — a pre-flight gate failed (no network call made);
  * ``GenerationBudgetRefused`` — ai-svc's central budget refusal (429
    ``quota-exhausted``; retryable=False — a caller must NOT retry);
  * ``GenerationUnavailable`` — timeout / unreachable / truncated response /
    5xx / malformed body / contract mismatch. The caller decides whether the
    JOB retries (with its own idempotency key); the client itself never does,
    so an outage can never become a retry storm and a partial answer can
    never be mistaken for a served one.
"""

from __future__ import annotations

import contextlib
import contextvars
import dataclasses
import hashlib
import json
import logging
import os
import time
import uuid
from collections.abc import Iterator
from typing import Any

import httpx
from fastapi import HTTPException

from brain_svc._observability import inc_counter, record_histogram
from brain_svc.audit import emit_brain_audit
from brain_svc.contracts.approval_contract import can_teach

logger = logging.getLogger("brain-svc.ai_svc_client")

# ── Wire contract (twin literals of ai-svc routes/brain_generate.py) ────────
# tests/test_llm_gateway_parity.py parses the ai-svc source with `ast` and
# fails CI when either side drifts (the established twin-literal pattern).
SCHEMA_VERSION = "aivo.brain-generate.v1"
GENERATE_PATH = "/api/ai/brain/generate"
SURFACE = "brain-svc"
WIRE_PURPOSE = "brain_generic"
AIVO_FAMILY_PREFIX = "aivo-"
DEFAULT_TIMEOUT_MS = 20_000
MIN_TIMEOUT_MS = 1_000
MAX_TIMEOUT_MS = 120_000
MAX_TOKENS_CEILING = 4_096
MAX_SYSTEM_CHARS = 16_000
MAX_CONTEXT_CHARS = 16_000
MAX_PROMPT_CHARS = 32_000
# Non-secret dev default shared with ai-svc's own dev default (routes/*.py);
# production/staging never fall back to it (internal_ai_token() returns None).
DEV_INTERNAL_AI_TOKEN = "dev-tutor-svc-internal"  # noqa: S105
DEFAULT_AI_SVC_URL = "http://localhost:3004"

# Twin of ai-svc services/routing_receipts.py FALLBACK_CLASSES.
FALLBACK_CLASSES = (
    "none",
    "self_hosted_unavailable",
    "self_hosted_unconfigured",
    "breaker",
    "provider_error",
    "unknown",
)
ROUTES = ("self-hosted", "hosted-fallback")
HOSTED_FAMILY = "hosted"

# brain-svc's own closed purpose vocabulary → the versioned prompt identity
# ai-svc records on the routing receipt (``prompt_version``) and in its audit.
PURPOSES: dict[str, str] = {
    "brain_analysis_summary": "brain-svc/analysis-summary/v1",
    "brain_regression_analysis": "brain-svc/regression-analysis/v1",
    "curriculum_scaffold": "brain-svc/curriculum-scaffold/v1",
    "operator_playground": "brain-svc/operator-playground/v1",
}
LEARNER_BOUND_PURPOSES = frozenset(
    {"brain_analysis_summary", "brain_regression_analysis", "curriculum_scaffold"}
)
OPERATOR_PURPOSES = frozenset({"operator_playground"})
OPERATOR_ROLES = frozenset({"PLATFORM_ADMIN", "DISTRICT_ADMIN"})
DEFAULT_PLAYGROUND_BUDGET_TENANT = "operator-playground"

# Closed refusal vocabulary (pre-flight gate outcomes). A refusal is counted
# and audited by code; the code never carries prompt text.
REFUSAL_CODES = (
    "scope-missing",
    "purpose-unknown",
    "learner-grant-missing",
    "operator-grant-missing",
    "operator-role-not-allowed",
    "tenant-missing",
    "tenant-mismatch",
    "consent-missing",
    "readiness-missing",
    "brain_not_approved",
    "context-too-large",
    "vendor-model-not-a-caller-decision",
    "client-unconfigured",
    "internal-token-unconfigured",
    "tenant-scope-violation",
)

# Closed unavailable-reason vocabulary.
UNAVAILABLE_REASONS = (
    "timeout",
    "unreachable",
    "transport_error",
    "http_5xx",
    "http_4xx",
    "unauthorized",
    "schema_mismatch",
    "malformed_response",
)

_PRODUCTION_LIKE = frozenset({"production", "staging"})

REFUSED_METRIC = "brain_generation_refused_total"
FAILED_METRIC = "brain_generation_failed_total"
SERVED_METRIC = "brain_generation_served_total"
LATENCY_METRIC = "brain_generation_latency_seconds"


# ── Errors ──────────────────────────────────────────────────────────────────


class GenerationRefused(Exception):
    """A pre-flight gate refused the call. No outbound request was made."""

    def __init__(self, code: str, message: str, *, http_status: int = 403) -> None:
        if code not in REFUSAL_CODES:
            raise ValueError(f"unknown refusal code: {code}")
        super().__init__(message)
        self.code = code
        self.message = message
        self.http_status = http_status


class GenerationBudgetRefused(Exception):
    """ai-svc's central budget refusal. Never retry."""

    def __init__(self, tenant_id: str, message: str, details: dict[str, Any] | None) -> None:
        super().__init__(message)
        self.tenant_id = tenant_id
        self.message = message
        self.details = details or {}


class GenerationUnavailable(Exception):
    """The governed plane did not serve. The client never retries; a job may."""

    def __init__(self, reason: str, message: str, *, status: int | None = None) -> None:
        if reason not in UNAVAILABLE_REASONS:
            raise ValueError(f"unknown unavailable reason: {reason}")
        super().__init__(message)
        self.reason = reason
        self.message = message
        self.status = status

    @property
    def retryable(self) -> bool:
        # Contract/config problems recur on retry; transient transport
        # problems and upstream 5xx may not.
        return self.reason in ("timeout", "unreachable", "transport_error", "http_5xx")


# ── Grants / evidence / scope ───────────────────────────────────────────────


@dataclasses.dataclass(frozen=True)
class LearnerGrant:
    """The caller's VERIFIED relationship to one learner (built only by
    ``access_control.resolve_learner_generation_grant``) + the learner's tenant."""

    learner_id: str
    tenant_id: str
    actor_sub: str
    actor_role: str
    granted_via: str = "verify_learner_access"


@dataclasses.dataclass(frozen=True)
class OperatorGrant:
    """A verified operator (admin role). Budget is charged to an ISOLATED
    operator tenant, never to a learner tenant's daily cap."""

    actor_sub: str
    actor_role: str
    actor_tenant_id: str | None
    budget_tenant_id: str


@dataclasses.dataclass(frozen=True)
class ConsentEvidence:
    learner_id: str
    consent_types: tuple[str, ...]
    source: str = "consents"


@dataclasses.dataclass(frozen=True)
class ReadinessEvidence:
    learner_id: str
    brain_state_id: str
    brain_version: int
    approval_status: str | None


@dataclasses.dataclass(frozen=True)
class GenerationScope:
    purpose: str
    learner: LearnerGrant | None = None
    operator: OperatorGrant | None = None
    consent: ConsentEvidence | None = None
    readiness: ReadinessEvidence | None = None
    model_family: str | None = None
    request_id: str = dataclasses.field(default_factory=lambda: f"bsg-{uuid.uuid4()}")

    @property
    def tenant_id(self) -> str | None:
        if self.learner is not None:
            return self.learner.tenant_id
        if self.operator is not None:
            return self.operator.budget_tenant_id
        return None

    @property
    def learner_id(self) -> str | None:
        return self.learner.learner_id if self.learner is not None else None

    @property
    def actor(self) -> tuple[str | None, str | None]:
        if self.learner is not None:
            return self.learner.actor_sub, self.learner.actor_role
        if self.operator is not None:
            return self.operator.actor_sub, self.operator.actor_role
        return None, None

    @property
    def prompt_version(self) -> str:
        return PURPOSES[self.purpose]

    def validate(self) -> None:
        """Every gate, in order, before any outbound byte. Raises GenerationRefused."""
        if self.purpose not in PURPOSES:
            raise GenerationRefused(
                "purpose-unknown", f"unknown generation purpose {self.purpose!r}", http_status=400
            )
        if self.model_family is not None and not is_aivo_family(self.model_family):
            raise GenerationRefused(
                "vendor-model-not-a-caller-decision",
                "model_family must name an AIVO family id; hosted provider selection is a "
                "central routing decision, never a brain-svc caller's",
                http_status=400,
            )
        if self.purpose in LEARNER_BOUND_PURPOSES:
            self._validate_learner_bound()
        else:
            self._validate_operator()
        if not self.tenant_id:
            raise GenerationRefused("tenant-missing", "no tenant resolved for generation")

    def _validate_learner_bound(self) -> None:
        if self.learner is None:
            raise GenerationRefused(
                "learner-grant-missing",
                "learner-bound generation requires a verified learner access grant",
            )
        if not self.learner.tenant_id:
            raise GenerationRefused("tenant-missing", "learner has no resolvable tenant")
        if self.consent is None or self.consent.learner_id != self.learner.learner_id:
            raise GenerationRefused(
                "consent-missing",
                "no granted, unrevoked guardian consent for this learner in the consent store",
            )
        if self.readiness is None or self.readiness.learner_id != self.learner.learner_id:
            raise GenerationRefused(
                "readiness-missing",
                "no canonical Brain state for this learner; generation needs governed learner "
                "state",
                http_status=404,
            )
        if not can_teach(self.readiness.approval_status):
            raise GenerationRefused(
                "brain_not_approved",
                "Brain profile is not in a teaching status (approved/amended); an unapproved "
                "Brain must not drive generation",
            )

    def _validate_operator(self) -> None:
        if self.operator is None:
            raise GenerationRefused(
                "operator-grant-missing", "operator generation requires a verified operator grant"
            )
        if self.operator.actor_role not in OPERATOR_ROLES:
            raise GenerationRefused(
                "operator-role-not-allowed",
                f"role {self.operator.actor_role!r} may not use operator generation",
            )
        if not self.operator.budget_tenant_id:
            raise GenerationRefused("tenant-missing", "operator budget tenant is not configured")


def is_aivo_family(model_id: str | None) -> bool:
    return bool(model_id) and str(model_id).startswith(AIVO_FAMILY_PREFIX)


# The active scope for callers that keep the historical
# ``generate_completion(system_prompt, user_prompt, ...)`` signature (the
# curriculum engine). Set by the ROUTE that verified access; per-task, so a
# scope can never leak across requests.
_scope_var: contextvars.ContextVar[GenerationScope | None] = contextvars.ContextVar(
    "brain_svc_generation_scope", default=None
)


@contextlib.contextmanager
def generation_scope(scope: GenerationScope) -> Iterator[GenerationScope]:
    """Establish ``scope`` for the duration of the block (validated on entry
    so a route fails closed before it does any work)."""
    scope.validate()
    token = _scope_var.set(scope)
    try:
        yield scope
    finally:
        _scope_var.reset(token)


def current_generation_scope() -> GenerationScope | None:
    return _scope_var.get()


# ── Configuration (no provider env: only WHERE ai-svc is and HOW to auth) ───


def is_production_like() -> bool:
    return (
        os.environ.get("NODE_ENV", "").strip().lower() in _PRODUCTION_LIKE
        or os.environ.get("ENV", "").strip().lower() in _PRODUCTION_LIKE
    )


def ai_svc_url() -> str | None:
    raw = os.environ.get("AI_SVC_URL", "").strip()
    if raw:
        return raw.rstrip("/")
    if is_production_like():
        return None
    return DEFAULT_AI_SVC_URL


def internal_ai_token() -> str | None:
    raw = os.environ.get("INTERNAL_AI_TOKEN", "").strip()
    if raw:
        return raw
    if is_production_like():
        return None
    return DEV_INTERNAL_AI_TOKEN


def request_timeout_ms() -> int:
    """Whole-call ceiling, clamped to the contract window. Malformed values
    fall back to the default (logged) — never to an unbounded call."""
    raw = os.environ.get("AIVO_AI_SVC_TIMEOUT_MS", "").strip()
    if not raw:
        return DEFAULT_TIMEOUT_MS
    try:
        parsed = int(raw)
    except ValueError:
        logger.warning("AIVO_AI_SVC_TIMEOUT_MS=%s is not an integer; using default", raw)
        return DEFAULT_TIMEOUT_MS
    if parsed <= 0:
        logger.warning("AIVO_AI_SVC_TIMEOUT_MS=%s is not positive; using default", raw)
        return DEFAULT_TIMEOUT_MS
    return clamp_timeout_ms(parsed)


def clamp_timeout_ms(value: int) -> int:
    return max(MIN_TIMEOUT_MS, min(MAX_TIMEOUT_MS, int(value)))


def playground_budget_tenant() -> str:
    raw = os.environ.get("AIVO_PLAYGROUND_BUDGET_TENANT", "").strip()
    return raw or DEFAULT_PLAYGROUND_BUDGET_TENANT


def configuration_status() -> dict[str, Any]:
    """Honest answer to "can brain-svc reach the governed plane": no secret
    values, only presence."""
    return {
        "aiSvcUrlConfigured": ai_svc_url() is not None,
        "internalAiTokenConfigured": internal_ai_token() is not None,
        "productionLike": is_production_like(),
        "timeoutMs": request_timeout_ms(),
    }


def assert_boot_configuration() -> None:
    """Boot-time check called from main.py.

    Production/staging without ``AI_SVC_URL`` + ``INTERNAL_AI_TOKEN`` means every
    generation call refuses (``client-unconfigured``) — loud at boot (error
    log) and counted per call. ``AIVO_BRAIN_GENERATION_REQUIRED=1`` turns the
    boot check into a hard refusal to start, for deployments where the
    generation routes are load-bearing.
    """
    status = configuration_status()
    if not status["productionLike"]:
        return
    missing = [
        name
        for name, ok in (
            ("AI_SVC_URL", status["aiSvcUrlConfigured"]),
            ("INTERNAL_AI_TOKEN", status["internalAiTokenConfigured"]),
        )
        if not ok
    ]
    if not missing:
        return
    message = (
        "brain-svc governed generation is unconfigured in a production-like environment: "
        f"missing {', '.join(missing)}. Generation routes will refuse (client-unconfigured) "
        "until set; Brain profile/state routes are unaffected."
    )
    if os.environ.get("AIVO_BRAIN_GENERATION_REQUIRED", "").strip().lower() in {"1", "true"}:
        raise RuntimeError(message)
    logger.error(message)


# ── Result ──────────────────────────────────────────────────────────────────

_ATTRIBUTION_KEYS = (
    "receipt_id",
    "request_id",
    "schema_version",
    "prompt_version",
    "route",
    "model_family",
    "model_version_hash",
    "fallback_class",
    "fallback_reason_hash",
    "attempts",
    "cache_hit",
    "serving_stage",
)


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def receipt_hash_for(attribution: dict[str, Any]) -> str:
    """Content address of the central receipt as brain-svc stores it on an
    artefact (canonical JSON of the attribution — ids/hashes only, never text)."""
    canonical = json.dumps(
        {k: attribution.get(k) for k in _ATTRIBUTION_KEYS}, sort_keys=True, separators=(",", ":")
    )
    return "sha256:" + sha256_hex(canonical)


@dataclasses.dataclass(frozen=True)
class GenerationResult:
    content: str
    request_id: str
    purpose: str
    prompt_version: str
    attribution: dict[str, Any]
    receipt_hash: str
    prompt_tokens: int
    completion_tokens: int
    cost_cents: int
    latency_ms: int

    @property
    def receipt_id(self) -> str | None:
        rid = self.attribution.get("receipt_id")
        return rid if isinstance(rid, str) and rid else None

    @property
    def model_family(self) -> str:
        return str(self.attribution.get("model_family"))

    @property
    def route(self) -> str:
        return str(self.attribution.get("route"))

    def as_completion_dict(self) -> dict[str, Any]:
        """The historical ``generate_completion`` result shape, extended with
        the central receipt. ``model`` is the AIVO family or the opaque
        ``hosted`` label — a vendor model id never enters brain-svc."""
        return {
            "content": self.content,
            "model": self.model_family,
            "prompt_tokens": self.prompt_tokens,
            "completion_tokens": self.completion_tokens,
            "total_tokens": self.prompt_tokens + self.completion_tokens,
            "cost_cents": self.cost_cents,
            "latency_ms": self.latency_ms,
            "request_id": self.request_id,
            "purpose": self.purpose,
            "prompt_version": self.prompt_version,
            "route": self.route,
            "receipt_id": self.receipt_id,
            "receipt_hash": self.receipt_hash,
            "attribution": dict(self.attribution),
        }

    def receipt_reference(self) -> dict[str, Any]:
        """What a caller stores on a persisted artefact / job / revision:
        the receipt reference — never the prompt, never the text."""
        return {
            "receiptId": self.receipt_id,
            "receiptHash": self.receipt_hash,
            "requestId": self.request_id,
            "schemaVersion": SCHEMA_VERSION,
            "promptVersion": self.prompt_version,
            "route": self.route,
            "modelFamily": self.model_family,
            "modelVersionHash": self.attribution.get("model_version_hash"),
            "fallbackClass": self.attribution.get("fallback_class"),
        }


# ── HTTP ────────────────────────────────────────────────────────────────────


def _make_client(timeout_seconds: float) -> httpx.AsyncClient:
    """Module-attribute seam: tests replace this with a MockTransport client
    so no test ever reaches a network."""
    return httpx.AsyncClient(timeout=timeout_seconds)


def _parse_attribution(raw: Any, request_id: str) -> dict[str, Any]:
    if not isinstance(raw, dict):
        raise GenerationUnavailable("malformed_response", "attribution missing from ai-svc answer")
    missing = [k for k in _ATTRIBUTION_KEYS if k not in raw]
    if missing:
        raise GenerationUnavailable(
            "malformed_response", f"attribution missing fields: {', '.join(missing)}"
        )
    if raw["schema_version"] != SCHEMA_VERSION:
        raise GenerationUnavailable("schema_mismatch", "attribution schema version mismatch")
    if raw["request_id"] != request_id:
        raise GenerationUnavailable("malformed_response", "attribution request id mismatch")
    if raw["route"] not in ROUTES:
        raise GenerationUnavailable("malformed_response", "attribution route outside vocabulary")
    if raw["fallback_class"] not in FALLBACK_CLASSES:
        raise GenerationUnavailable(
            "malformed_response", "attribution fallback_class outside vocabulary"
        )
    family = raw["model_family"]
    if not isinstance(family, str) or not (family == HOSTED_FAMILY or is_aivo_family(family)):
        # A vendor model id must never enter brain-svc, even via the answer.
        raise GenerationUnavailable(
            "malformed_response", "attribution model_family is not an AIVO family or 'hosted'"
        )
    if raw["receipt_id"] is not None and not isinstance(raw["receipt_id"], str):
        raise GenerationUnavailable("malformed_response", "attribution receipt_id malformed")
    return {k: raw[k] for k in _ATTRIBUTION_KEYS}


def _int_field(container: dict[str, Any], key: str) -> int:
    value = container.get(key, 0)
    if isinstance(value, bool) or not isinstance(value, int | float):
        return 0
    return int(value)


def record_refusal(exc: GenerationRefused, scope: GenerationScope | None) -> GenerationRefused:
    """Count + log a pre-flight refusal (code only — never prompt text) and
    hand the exception back so call sites can ``raise record_refusal(...)``."""
    inc_counter(REFUSED_METRIC, {"code": exc.code})
    logger.warning(
        json.dumps(
            {
                "event": "brain_generation_refused",
                "code": exc.code,
                "purpose": scope.purpose if scope else None,
                "requestId": scope.request_id if scope else None,
            }
        )
    )
    return exc


async def _audit(
    event_type: str, scope: GenerationScope, resource_id: str | None, details: dict[str, Any]
) -> None:
    actor_sub, actor_role = scope.actor
    await emit_brain_audit(
        event_type=event_type,
        tenant_id=scope.tenant_id,
        learner_id=scope.learner_id,
        resource_id=resource_id,
        actor_user_id=actor_sub,
        actor_role=actor_role,
        details={
            "purpose": scope.purpose,
            "surface": SURFACE,
            "requestId": scope.request_id,
            "schemaVersion": SCHEMA_VERSION,
            "promptVersion": scope.prompt_version,
            **details,
        },
    )


async def generate(
    *,
    scope: GenerationScope,
    system: str,
    prompt: str,
    governed_context: str | None = None,
    max_tokens: int = 600,
    timeout_ms: int | None = None,
) -> GenerationResult:
    """One governed completion. Gates first; then exactly one HTTP attempt."""
    try:
        scope.validate()
        base = ai_svc_url()
        if base is None:
            raise GenerationRefused(
                "client-unconfigured",
                "AI_SVC_URL is not configured; brain-svc cannot reach the governed plane",
                http_status=503,
            )
        token = internal_ai_token()
        if token is None:
            raise GenerationRefused(
                "internal-token-unconfigured",
                "INTERNAL_AI_TOKEN is not configured; refusing an unauthenticated call",
                http_status=503,
            )
        context = (governed_context or "").strip() or None
        if not system.strip() or not prompt.strip():
            raise GenerationRefused(
                "context-too-large", "system and prompt must be non-empty", http_status=400
            )
        if (
            len(system) > MAX_SYSTEM_CHARS
            or len(prompt) > MAX_PROMPT_CHARS
            or (context is not None and len(context) > MAX_CONTEXT_CHARS)
        ):
            # Silent truncation would change what the model is asked; refuse.
            raise GenerationRefused(
                "context-too-large",
                "prompt/context exceeds the governed size caps; minimize the context",
                http_status=413,
            )
    except GenerationRefused as exc:
        raise record_refusal(exc, scope) from None

    tenant_id = scope.tenant_id
    assert tenant_id is not None  # guaranteed by validate()
    effective_timeout_ms = clamp_timeout_ms(
        timeout_ms if timeout_ms is not None else request_timeout_ms()
    )
    bounded_max_tokens = max(1, min(MAX_TOKENS_CEILING, int(max_tokens)))
    body: dict[str, Any] = {
        "schema_version": SCHEMA_VERSION,
        "request_id": scope.request_id,
        "purpose": WIRE_PURPOSE,
        "surface": SURFACE,
        "tenant_id": tenant_id,
        "learner_id": scope.learner_id,
        "model_family": scope.model_family,
        "system": system,
        "prompt": prompt,
        "governed_context": context,
        "max_tokens": bounded_max_tokens,
        "timeout_ms": effective_timeout_ms,
        "prompt_version": scope.prompt_version,
    }
    headers = {
        "content-type": "application/json",
        "X-Internal-Auth": token,
        "X-Tenant-Id": tenant_id,
        "X-Request-Id": scope.request_id,
    }
    # A small transport margin over the contract timeout: ai-svc answers a
    # 504 envelope at its own deadline; the socket bound catches a dead peer.
    timeout_seconds = effective_timeout_ms / 1000.0 + 2.0
    started = time.monotonic()
    try:
        try:
            async with _make_client(timeout_seconds) as client:
                resp = await client.post(f"{base}{GENERATE_PATH}", json=body, headers=headers)
        except httpx.TimeoutException as exc:
            raise GenerationUnavailable(
                "timeout", f"ai-svc did not answer within {timeout_seconds:.1f}s"
            ) from exc
        except httpx.ConnectError as exc:
            raise GenerationUnavailable("unreachable", "ai-svc is unreachable") from exc
        except httpx.HTTPError as exc:
            # RemoteProtocolError / ReadError: a cut-off or partial stream —
            # never a served answer.
            raise GenerationUnavailable(
                "transport_error", f"ai-svc transport failure: {type(exc).__name__}"
            ) from exc

        result = _interpret_response(resp, scope)
    except GenerationBudgetRefused as exc:
        inc_counter(FAILED_METRIC, {"reason": "budget_refused"})
        logger.warning(
            json.dumps(
                {
                    "event": "brain_generation_budget_refused",
                    "purpose": scope.purpose,
                    "requestId": scope.request_id,
                }
            )
        )
        await _audit(
            "BRAIN_GENERATION_REFUSED",
            scope,
            None,
            {"code": "quota-exhausted", "retryable": False},
        )
        raise exc
    except GenerationRefused as exc:
        await _audit("BRAIN_GENERATION_REFUSED", scope, None, {"code": exc.code})
        raise record_refusal(exc, scope) from None
    except GenerationUnavailable as exc:
        inc_counter(FAILED_METRIC, {"reason": exc.reason})
        logger.error(
            json.dumps(
                {
                    "event": "brain_generation_failed",
                    "reason": exc.reason,
                    "status": exc.status,
                    "purpose": scope.purpose,
                    "requestId": scope.request_id,
                    "latencyMs": int((time.monotonic() - started) * 1000),
                }
            )
        )
        await _audit(
            "BRAIN_GENERATION_FAILED",
            scope,
            None,
            {"reason": exc.reason, "status": exc.status, "retryable": exc.retryable},
        )
        raise exc

    latency_ms = int((time.monotonic() - started) * 1000)
    result = dataclasses.replace(result, latency_ms=latency_ms)
    inc_counter(SERVED_METRIC, {"route": result.route, "purpose": scope.purpose})
    record_histogram(LATENCY_METRIC, latency_ms / 1000.0, {"purpose": scope.purpose})
    logger.info(
        json.dumps(
            {
                "event": "brain_generation_served",
                "purpose": scope.purpose,
                "requestId": scope.request_id,
                "receiptId": result.receipt_id,
                "receiptHash": result.receipt_hash,
                "route": result.route,
                "modelFamily": result.model_family,
                "promptSha256": sha256_hex(prompt),
                "systemSha256": sha256_hex(system),
                "promptTokens": result.prompt_tokens,
                "completionTokens": result.completion_tokens,
                "costCents": result.cost_cents,
                "latencyMs": latency_ms,
            }
        )
    )
    await _audit(
        "BRAIN_GENERATION_SERVED",
        scope,
        result.receipt_id,
        {
            **result.receipt_reference(),
            "promptTokens": result.prompt_tokens,
            "completionTokens": result.completion_tokens,
            "costCents": result.cost_cents,
            "emptyCompletion": result.content == "",
        },
    )
    return result


def _envelope(payload: Any) -> dict[str, Any]:
    if isinstance(payload, dict) and isinstance(payload.get("error"), dict):
        return payload["error"]
    return {}


def _interpret_response(resp: httpx.Response, scope: GenerationScope) -> GenerationResult:
    status = resp.status_code
    try:
        payload = resp.json()
    except Exception:
        payload = None

    if status == 429:
        error = _envelope(payload)
        details = error.get("details") if isinstance(error.get("details"), dict) else {}
        raise GenerationBudgetRefused(
            scope.tenant_id or "",
            str(error.get("message") or "central LLM budget exhausted for this tenant"),
            details,
        )
    if status == 401:
        raise GenerationUnavailable(
            "unauthorized", "ai-svc rejected brain-svc's internal token", status=status
        )
    if status == 403:
        raise GenerationRefused(
            "tenant-scope-violation",
            "ai-svc refused the tenant assertion for this request",
            http_status=403,
        )
    if status == 422:
        raise GenerationUnavailable(
            "schema_mismatch", "ai-svc rejected the request contract", status=status
        )
    if status >= 500:
        raise GenerationUnavailable(
            "http_5xx", f"ai-svc answered HTTP {status}; nothing was served", status=status
        )
    if status != 200:
        raise GenerationUnavailable(
            "http_4xx", f"ai-svc answered HTTP {status}; nothing was served", status=status
        )
    if not isinstance(payload, dict):
        raise GenerationUnavailable(
            "malformed_response", "ai-svc answer is not a JSON object", status=status
        )
    if payload.get("schema_version") != SCHEMA_VERSION:
        raise GenerationUnavailable(
            "schema_mismatch", "ai-svc answer schema version mismatch", status=status
        )
    if payload.get("request_id") != scope.request_id:
        raise GenerationUnavailable(
            "malformed_response", "ai-svc answer request id mismatch", status=status
        )
    text = payload.get("text")
    if not isinstance(text, str):
        raise GenerationUnavailable(
            "malformed_response", "ai-svc answer text missing", status=status
        )
    attribution = _parse_attribution(payload.get("attribution"), scope.request_id)
    usage_raw = payload.get("usage")
    usage: dict[str, Any] = usage_raw if isinstance(usage_raw, dict) else {}
    return GenerationResult(
        content=text,
        request_id=scope.request_id,
        purpose=scope.purpose,
        prompt_version=scope.prompt_version,
        attribution=attribution,
        receipt_hash=receipt_hash_for(attribution),
        prompt_tokens=_int_field(usage, "prompt_tokens"),
        completion_tokens=_int_field(usage, "completion_tokens"),
        cost_cents=_int_field(usage, "cost_cents"),
        latency_ms=0,
    )


# ── HTTP mapping for routes ─────────────────────────────────────────────────


def http_exception_for(exc: Exception, *, request_id: str | None = None) -> HTTPException:
    """Structured, stable error detail for a generation failure. Never
    carries prompt text or a vendor identifier."""
    if isinstance(exc, GenerationRefused):
        return HTTPException(
            status_code=exc.http_status,
            detail={
                "code": exc.code,
                "message": exc.message,
                "retryable": False,
                "requestId": request_id,
            },
        )
    if isinstance(exc, GenerationBudgetRefused):
        return HTTPException(
            status_code=429,
            detail={
                "code": "quota-exhausted",
                "message": exc.message,
                "retryable": False,
                "requestId": request_id,
            },
        )
    if isinstance(exc, GenerationUnavailable):
        return HTTPException(
            status_code=503 if exc.retryable else 502,
            detail={
                "code": "dependency-unavailable",
                "message": "AI generation is unavailable at the governed plane",
                "reason": exc.reason,
                "retryable": exc.retryable,
                "requestId": request_id,
            },
        )
    return HTTPException(
        status_code=503,
        detail={
            "code": "dependency-unavailable",
            "message": "AI generation is unavailable",
            "retryable": True,
            "requestId": request_id,
        },
    )
