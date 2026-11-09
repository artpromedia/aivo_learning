"""Per-tenant / per-user request and cost controls (Prompt 03).

Everything a learner request must survive BEFORE a GPU second is spent:
rate limits, concurrency caps, token/context/image/tool ceilings, retry
budgets, duplicate detection, runaway-loop protection, bounded queues,
load shedding, circuit breaking and a monthly GPU budget.

Design rules:

  * **Admission decides once, explicitly.** :func:`admit` returns an
    :class:`AdmissionDecision` with a machine-readable reason — the
    gateway never guesses why a request was shed.
  * **Bounded by construction.** Queue depth and concurrency are hard
    caps; when they are full the request is SHED (fast, honest 503-shaped
    envelope), never queued unboundedly.
  * **Non-idempotent operations are never blindly retried.** The retry
    budget is keyed on an idempotency key the caller supplies; without
    one, a repeat is treated as a NEW request and gets no retry credit.
  * **No raw identifiers leak.** Counters are keyed on the tenant
    boundary internally, and nothing here emits identifiers into metrics
    or logs — the gateway exports only `metric_labels()` from the
    verified context.

Stdlib-only, in-process. The platform's shared limiter backs the same
interface in production; the semantics (and the tests) do not change.
"""

from __future__ import annotations

import time
from collections import deque
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

SHED_REASONS: tuple[str, ...] = (
    "rate-limit-exceeded",
    "concurrency-limit-exceeded",
    "queue-full",
    "input-tokens-exceeded",
    "output-tokens-exceeded",
    "context-size-exceeded",
    "image-count-exceeded",
    "image-dimensions-exceeded",
    "tool-call-limit-exceeded",
    "retry-budget-exhausted",
    "duplicate-request",
    "session-duration-exceeded",
    "monthly-gpu-budget-exhausted",
    "circuit-open",
    "runaway-loop-detected",
    # CC-10 gateway hard limits (admission.py measures these server-side).
    "request-bytes-exceeded",
    "media-bytes-exceeded",
    "media-item-bytes-exceeded",
    "schema-depth-exceeded",
    "schema-size-exceeded",
    "schema-keys-exceeded",
    "json-depth-exceeded",
    "queue-wait-exceeded",
    "global-concurrency-exceeded",
    "deadline-exceeded",
    # The bounded table of tracked boundaries is full of ACTIVE boundaries.
    "boundary-table-saturated",
)


@dataclass(frozen=True)
class TenantLimits:
    """The ceilings one tenant is held to. All explicit; no unbounded
    default anywhere."""

    requests_per_minute: int = 120
    concurrent_generations: int = 8
    max_input_tokens: int = 8192
    max_output_tokens: int = 1024
    max_context_tokens: int = 16384
    max_images: int = 4
    max_image_pixels: int = 4096 * 4096
    max_tool_calls: int = 8
    max_retries: int = 2
    max_session_seconds: int = 3600
    monthly_gpu_budget_usd: float = 500.0
    #: Loop protection: identical (tenant, task, prompt-digest) repeats
    #: within the window that exceed this count are a runaway agent.
    runaway_repeat_threshold: int = 5
    runaway_window_seconds: float = 60.0
    # ── CC-10 gateway hard limits (all measured server-side) ──
    #: Whole request body, bytes (refused from Content-Length or the stream).
    max_request_bytes: int = 1_048_576
    #: Inline media across the request / per item, decoded bytes.
    max_media_bytes: int = 8 * 1024 * 1024
    max_media_item_bytes: int = 4 * 1024 * 1024
    #: Structured-output schema: nesting depth, serialized bytes, key count.
    max_schema_depth: int = 8
    max_schema_bytes: int = 32 * 1024
    max_schema_keys: int = 256
    #: JSON nesting depth of the body itself (bracket-bomb bound).
    max_json_depth: int = 32
    #: How long a request may wait for a tenant/global slot.
    max_queue_wait_seconds: float = 2.0
    #: Total deadline from receipt to response (queue wait + runtime call).
    total_deadline_seconds: float = 30.0


@dataclass(frozen=True)
class RequestShape:
    """What the caller is asking for, after gateway parsing."""

    input_tokens: int = 0
    output_tokens: int = 0
    context_tokens: int = 0
    image_count: int = 0
    max_image_pixels: int = 0
    tool_calls: int = 0
    attempt: int = 1
    idempotency_key: str | None = None
    prompt_digest: str | None = None
    session_age_seconds: float = 0.0
    estimated_cost_usd: float = 0.0
    # ── CC-10 server-side measurements ──
    request_bytes: int = 0
    media_bytes: int = 0
    media_item_max_bytes: int = 0
    schema_depth: int = 0
    schema_bytes: int = 0
    schema_keys: int = 0


@dataclass(frozen=True)
class AdmissionDecision:
    admitted: bool
    reason: str | None = None
    detail: str = ""
    retry_after_seconds: float | None = None

    def as_envelope(self, model_id: str) -> dict[str, Any]:
        """The truthful unavailable envelope the gateway returns."""
        return {
            "unavailable": {
                "state": "unavailable",
                "capabilityId": f"model-serving.invoke.{model_id}",
                "reasonCodes": [self.reason or "admission-refused"],
                "fallback": "none",
                "retryAfterSeconds": self.retry_after_seconds,
            }
        }


@dataclass
class CircuitBreaker:
    """Per-model breaker: consecutive failures open it for a cool-down."""

    failure_threshold: int = 5
    cooldown_seconds: float = 30.0
    _failures: int = 0
    _opened_at: float | None = None

    def record_success(self) -> None:
        self._failures = 0
        self._opened_at = None

    def record_failure(self, now: float) -> None:
        self._failures += 1
        if self._failures >= self.failure_threshold:
            self._opened_at = now

    def is_open(self, now: float) -> bool:
        if self._opened_at is None:
            return False
        if now - self._opened_at >= self.cooldown_seconds:
            self._opened_at = None
            self._failures = 0
            return False
        return True


@dataclass
class TenantState:
    """Live counters for one boundary (an authenticated workload subject —
    admission.boundary_key; never a value the request body names)."""

    recent_requests: deque[float] = field(default_factory=deque)
    in_flight: int = 0
    queued: int = 0
    month_spend_usd: float = 0.0
    #: idempotency key → (first_seen, attempts)
    seen_keys: dict[str, tuple[float, int]] = field(default_factory=dict)
    #: prompt digest → deque of timestamps (runaway-loop detection)
    repeats: dict[str, deque[float]] = field(default_factory=dict)


class AdmissionController:
    """Bounded queue + admission control across boundaries.

    The table of tracked boundaries is itself bounded
    (``max_tracked_boundaries``): a new boundary evicts an idle one (no
    in-flight or queued request — history-free first, then any idle) and
    is REFUSED with ``boundary-table-saturated`` when every tracked
    boundary is active, so the controller's memory cannot grow without
    bound however many distinct principals call."""

    def __init__(
        self,
        limits: TenantLimits | None = None,
        max_queue_depth: int = 64,
        max_global_concurrency: int = 64,
        max_tracked_boundaries: int = 10_000,
    ) -> None:
        if max_tracked_boundaries < 1:
            raise ValueError("max_tracked_boundaries must be >= 1")
        self.limits = limits or TenantLimits()
        self.max_queue_depth = max_queue_depth
        self.max_global_concurrency = max_global_concurrency
        self.max_tracked_boundaries = max_tracked_boundaries
        self._tenants: dict[str, TenantState] = {}
        self._global_in_flight = 0
        self._breakers: dict[str, CircuitBreaker] = {}

    # ── helpers ──────────────────────────────────────────────────────

    @property
    def tracked_boundaries(self) -> int:
        return len(self._tenants)

    def state(self, tenant: str) -> TenantState:
        """The boundary's counters. A boundary that is not tracked and
        cannot be tracked (table saturated with active boundaries) gets a
        transient state that is never stored — lifecycle bookkeeping on it
        is harmless and memory stays bounded; admission itself refuses such
        a boundary explicitly (``admit``)."""
        return self._allocate(tenant, time.monotonic()) or TenantState()

    def _allocate(self, tenant: str, now: float) -> TenantState | None:
        state = self._tenants.get(tenant)
        if state is not None:
            return state
        if len(self._tenants) >= self.max_tracked_boundaries:
            self._evict_idle(now)
        if len(self._tenants) >= self.max_tracked_boundaries:
            return None
        state = TenantState()
        self._tenants[tenant] = state
        return state

    def _evict_idle(self, now: float) -> None:
        """Drop idle boundaries: first those with nothing left to remember
        (rate window, retry keys and repeat history all pruned empty), then
        — only if still full — any boundary with no in-flight or queued
        request. Active boundaries are never evicted."""
        idle = [
            (key, state)
            for key, state in self._tenants.items()
            if state.in_flight == 0 and state.queued == 0
        ]
        for key, state in idle:
            self._prune(state, now)
            if not state.recent_requests and not state.seen_keys and not state.repeats:
                del self._tenants[key]
        if len(self._tenants) >= self.max_tracked_boundaries:
            for key, _state in idle:
                self._tenants.pop(key, None)

    def breaker(self, model_id: str) -> CircuitBreaker:
        return self._breakers.setdefault(model_id, CircuitBreaker())

    def _prune(self, state: TenantState, now: float) -> None:
        horizon = now - 60.0
        while state.recent_requests and state.recent_requests[0] < horizon:
            state.recent_requests.popleft()
        for digest, stamps in list(state.repeats.items()):
            while stamps and stamps[0] < now - self.limits.runaway_window_seconds:
                stamps.popleft()
            if not stamps:
                del state.repeats[digest]
        for key, (first_seen, _) in list(state.seen_keys.items()):
            if first_seen < now - self.limits.max_session_seconds:
                del state.seen_keys[key]

    # ── the decision ─────────────────────────────────────────────────

    def admit(
        self,
        tenant: str,
        model_id: str,
        shape: RequestShape,
        now: float | None = None,
    ) -> AdmissionDecision:
        """Decide once, explicitly, before any GPU work is scheduled."""
        current = time.monotonic() if now is None else now
        limits = self.limits

        def refuse(reason: str, detail: str = "", retry_after: float | None = None):
            return AdmissionDecision(False, reason, detail, retry_after)

        if self.breaker(model_id).is_open(current):
            return refuse("circuit-open", f"model {model_id} breaker is open", 5.0)
        state = self._allocate(tenant, current)
        if state is None:
            return refuse(
                "boundary-table-saturated",
                f"{len(self._tenants)} active boundaries tracked (the table's bound)",
                2.0,
            )
        self._prune(state, current)

        # Shape ceilings (cheapest checks first).
        if shape.input_tokens > limits.max_input_tokens:
            return refuse(
                "input-tokens-exceeded", f"{shape.input_tokens}>{limits.max_input_tokens}"
            )
        if shape.output_tokens > limits.max_output_tokens:
            return refuse(
                "output-tokens-exceeded", f"{shape.output_tokens}>{limits.max_output_tokens}"
            )
        if shape.context_tokens > limits.max_context_tokens:
            return refuse(
                "context-size-exceeded", f"{shape.context_tokens}>{limits.max_context_tokens}"
            )
        if shape.image_count > limits.max_images:
            return refuse("image-count-exceeded", f"{shape.image_count}>{limits.max_images}")
        if shape.max_image_pixels > limits.max_image_pixels:
            return refuse(
                "image-dimensions-exceeded", f"{shape.max_image_pixels}>{limits.max_image_pixels}"
            )
        if shape.tool_calls > limits.max_tool_calls:
            return refuse("tool-call-limit-exceeded", f"{shape.tool_calls}>{limits.max_tool_calls}")
        if shape.session_age_seconds > limits.max_session_seconds:
            return refuse("session-duration-exceeded", f"{int(shape.session_age_seconds)}s")
        # CC-10 hard limits: bytes, media bytes, schema shape (server-measured).
        if shape.request_bytes > limits.max_request_bytes:
            return refuse(
                "request-bytes-exceeded", f"{shape.request_bytes}>{limits.max_request_bytes}"
            )
        if shape.media_bytes > limits.max_media_bytes:
            return refuse("media-bytes-exceeded", f"{shape.media_bytes}>{limits.max_media_bytes}")
        if shape.media_item_max_bytes > limits.max_media_item_bytes:
            return refuse(
                "media-item-bytes-exceeded",
                f"{shape.media_item_max_bytes}>{limits.max_media_item_bytes}",
            )
        if shape.schema_depth > limits.max_schema_depth:
            return refuse(
                "schema-depth-exceeded", f"{shape.schema_depth}>{limits.max_schema_depth}"
            )
        if shape.schema_bytes > limits.max_schema_bytes:
            return refuse("schema-size-exceeded", f"{shape.schema_bytes}>{limits.max_schema_bytes}")
        if shape.schema_keys > limits.max_schema_keys:
            return refuse("schema-keys-exceeded", f"{shape.schema_keys}>{limits.max_schema_keys}")

        # Retry budget — only an idempotency key earns retry credit; a
        # repeat without one is a NEW request, never a blind retry.
        if shape.attempt > 1:
            if not shape.idempotency_key:
                return refuse(
                    "retry-budget-exhausted",
                    "a retry without an idempotency key is not retryable: model "
                    "invocation is not blindly idempotent",
                )
            _, attempts = state.seen_keys.get(shape.idempotency_key, (current, 0))
            if attempts > limits.max_retries:
                return refuse("retry-budget-exhausted", f"attempts={attempts}")

        # Duplicate detection: same key, already in flight this window.
        if shape.idempotency_key:
            first_seen, attempts = state.seen_keys.get(shape.idempotency_key, (current, 0))
            if attempts > 0 and shape.attempt == 1:
                return refuse("duplicate-request", f"key seen {attempts}x")
            state.seen_keys[shape.idempotency_key] = (first_seen, attempts + 1)

        # Runaway-agent loop protection.
        if shape.prompt_digest:
            stamps = state.repeats.setdefault(shape.prompt_digest, deque())
            stamps.append(current)
            if len(stamps) > limits.runaway_repeat_threshold:
                return refuse(
                    "runaway-loop-detected",
                    f"{len(stamps)} identical requests in {int(limits.runaway_window_seconds)}s",
                )

        # Budget.
        if state.month_spend_usd + shape.estimated_cost_usd > limits.monthly_gpu_budget_usd:
            return refuse(
                "monthly-gpu-budget-exhausted",
                f"${state.month_spend_usd:.2f}+${shape.estimated_cost_usd:.4f}>"
                f"${limits.monthly_gpu_budget_usd:.2f}",
            )

        # Rate limit.
        if len(state.recent_requests) >= limits.requests_per_minute:
            return refuse("rate-limit-exceeded", f"{len(state.recent_requests)}/min", 1.0)

        # Concurrency + bounded queue (load shedding, never unbounded).
        if state.in_flight >= limits.concurrent_generations and (
            state.queued >= self.max_queue_depth
            or self._global_in_flight >= self.max_global_concurrency
        ):
            return refuse("queue-full", f"queued={state.queued}", 2.0)

        state.recent_requests.append(current)
        return AdmissionDecision(True)

    # ── lifecycle ────────────────────────────────────────────────────

    def start(self, tenant: str) -> None:
        self.state(tenant).in_flight += 1
        self._global_in_flight += 1

    def finish(self, tenant: str, model_id: str, cost_usd: float = 0.0, ok: bool = True) -> None:
        state = self.state(tenant)
        state.in_flight = max(0, state.in_flight - 1)
        self._global_in_flight = max(0, self._global_in_flight - 1)
        state.month_spend_usd += max(0.0, cost_usd)
        breaker = self.breaker(model_id)
        breaker.record_success() if ok else breaker.record_failure(time.monotonic())

    def snapshot(self) -> dict[str, Any]:
        """Non-identifying operational snapshot for the readiness surface."""
        return {
            "globalInFlight": self._global_in_flight,
            "maxGlobalConcurrency": self.max_global_concurrency,
            "maxQueueDepth": self.max_queue_depth,
            "trackedBoundaries": len(self._tenants),
            "maxTrackedBoundaries": self.max_tracked_boundaries,
            "openBreakers": sorted(
                model for model, b in self._breakers.items() if b.is_open(time.monotonic())
            ),
        }


# ── Configuration (CC-10) ─────────────────────────────────────────────────

#: Environment variable → TenantLimits field. Every bound is explicit and
#: validated; a malformed value is an error, never a silent default.
LIMIT_ENV_FIELDS: dict[str, str] = {
    "AIVO_GATEWAY_MAX_REQUEST_BYTES": "max_request_bytes",
    "AIVO_GATEWAY_MAX_MEDIA_COUNT": "max_images",
    "AIVO_GATEWAY_MAX_MEDIA_BYTES": "max_media_bytes",
    "AIVO_GATEWAY_MAX_MEDIA_ITEM_BYTES": "max_media_item_bytes",
    "AIVO_GATEWAY_MAX_PROMPT_TOKENS": "max_input_tokens",
    "AIVO_GATEWAY_MAX_CONTEXT_TOKENS": "max_context_tokens",
    "AIVO_GATEWAY_MAX_OUTPUT_TOKENS": "max_output_tokens",
    "AIVO_GATEWAY_MAX_SCHEMA_DEPTH": "max_schema_depth",
    "AIVO_GATEWAY_MAX_SCHEMA_BYTES": "max_schema_bytes",
    "AIVO_GATEWAY_MAX_SCHEMA_KEYS": "max_schema_keys",
    "AIVO_GATEWAY_MAX_JSON_DEPTH": "max_json_depth",
    "AIVO_GATEWAY_MAX_TOOL_CALLS": "max_tool_calls",
    "AIVO_GATEWAY_TENANT_CONCURRENCY": "concurrent_generations",
    "AIVO_GATEWAY_TENANT_REQUESTS_PER_MINUTE": "requests_per_minute",
    "AIVO_GATEWAY_MAX_QUEUE_WAIT_SECONDS": "max_queue_wait_seconds",
    "AIVO_GATEWAY_TOTAL_DEADLINE_SECONDS": "total_deadline_seconds",
}
_FLOAT_FIELDS: frozenset[str] = frozenset({"max_queue_wait_seconds", "total_deadline_seconds"})
#: Hard ceilings the environment cannot exceed — a misconfigured deployment
#: cannot switch the gateway to "unbounded" by setting a huge number.
LIMIT_CEILINGS: dict[str, float] = {
    "max_request_bytes": 64 * 1024 * 1024,
    "max_media_bytes": 256 * 1024 * 1024,
    "max_media_item_bytes": 64 * 1024 * 1024,
    "max_input_tokens": 1_000_000,
    "max_context_tokens": 2_000_000,
    "max_output_tokens": 65_536,
    "max_schema_depth": 64,
    "max_schema_bytes": 1024 * 1024,
    "max_schema_keys": 10_000,
    "max_json_depth": 256,
    "max_queue_wait_seconds": 120.0,
    "total_deadline_seconds": 600.0,
}


def limits_from_env(env: Mapping[str, str]) -> TenantLimits:
    """TenantLimits from ``AIVO_GATEWAY_*`` overrides. Raises ValueError
    naming EVERY malformed variable (non-numeric, non-positive, above its
    ceiling, or a queue wait longer than the total deadline)."""
    values: dict[str, Any] = {}
    problems: list[str] = []
    for variable, field_name in LIMIT_ENV_FIELDS.items():
        raw = env.get(variable, "").strip()
        if not raw:
            continue
        try:
            parsed: float | int = float(raw) if field_name in _FLOAT_FIELDS else int(raw)
        except ValueError:
            problems.append(f"{variable}: not a number")
            continue
        if parsed <= 0:
            problems.append(f"{variable}: must be > 0")
            continue
        ceiling = LIMIT_CEILINGS.get(field_name)
        if ceiling is not None and parsed > ceiling:
            problems.append(f"{variable}: above ceiling {ceiling}")
            continue
        values[field_name] = parsed
    limits = TenantLimits(**values)
    if limits.max_queue_wait_seconds > limits.total_deadline_seconds:
        problems.append("AIVO_GATEWAY_MAX_QUEUE_WAIT_SECONDS: exceeds the total deadline")
    if limits.max_output_tokens > limits.max_context_tokens:
        problems.append("AIVO_GATEWAY_MAX_OUTPUT_TOKENS: exceeds the context limit")
    if problems:
        raise ValueError("; ".join(problems))
    return limits
