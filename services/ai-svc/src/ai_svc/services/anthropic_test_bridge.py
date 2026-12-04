"""Interim Anthropic test bridge (decision D7, Prompt T0).

Until AIVO's owned Qwen and Omni-Edu roles serve live traffic, this module
provides an explicit, tenant-scoped Anthropic Messages API bridge behind the
existing gateway interface so every model-backed feature can be exercised end
to end: tutoring, Homework Helper (text only), lesson generation,
leveling variants, the red-team review agent, and calibration. Photos and
handwriting are never sent here (LJ-D4/LJ-D6): only the owned ``aivo-vision``
model reads images.

Design invariants (Prompt T0 / D7):
  * Uses the official ``anthropic`` Python SDK (Messages API), never LiteLLM.
  * Default model for every role is ``claude-opus-5-5``, configurable per role:
    ``tutor``, ``homework``, ``lesson_generation``, ``leveling``, ``reviewer``,
    ``vision_ocr``.
  * Adaptive thinking (``thinking`` omitted) with explicit
    ``output_config.effort`` per role (``low`` for tutor/homework/vision_ocr,
    ``medium`` for lesson_generation/leveling/reviewer). ``max_tokens`` bounds
    thinking AND the answer together, so each request gets the caller's
    answer budget plus a thinking headroom for its effort
    (``THINKING_HEADROOM_TOKENS``, the same allowance as the legacy fallback).
  * NEVER sends ``temperature``, ``top_p``, ``top_k``, assistant prefill, or
    forced ``tool_choice`` (all return HTTP 400 on current models).
  * Structured outputs use ``output_config.format``.
  * Streams long generations (``lesson_generation``, ``leveling``, or large
    ``max_tokens``) via ``client.beta.messages.stream``.
  * Uses ephemeral prompt caching on stable system prompts.
  * Always checks ``stop_reason`` BEFORE reading content; passes
    ``betas=["server-side-fallback-2026-07-01"]``, ``fallbacks="default"``,
    and ``inference_geo="us"``; logs ``stop_details.category`` on refusals.
  * Scoped strictly to tenants in ``AIVO_TEST_BRIDGE_TENANTS`` (from Vault),
    minus ``AIVO_TEST_BRIDGE_CUTOVER_TENANTS`` (which routes tenants back to
    owned serving). Separate from legacy ``AIVO_ANTHROPIC_FALLBACK_*`` vars.
  * Per-tenant daily cost cap (``AIVO_TEST_BRIDGE_DAILY_CAP_CENTS``) and kill
    switch (``AIVO_TEST_BRIDGE_KILL_SWITCH``) degrade to deterministic fallback
    with a structured alert log.
  * Every response carries ``provider="anthropic"``, ``model=<id>``, and
    ``served_by="test_bridge"``.
"""

from __future__ import annotations

import json
import logging
import math
import os
import time
from collections import defaultdict
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

import anthropic

from .hosted_vendor_window import hosted_vendors_permitted

logger = logging.getLogger("ai-svc.anthropic_test_bridge")

SERVED_BY_TEST_BRIDGE = "test_bridge"
PROVIDER_ANTHROPIC = "anthropic"
DEFAULT_BRIDGE_MODEL = "claude-opus-5-5"
SERVER_SIDE_FALLBACK_BETA = "server-side-fallback-2026-07-01"
INFERENCE_GEO = "us"
TENANT_WILDCARD = "*"

BRIDGE_ROLES: tuple[str, ...] = (
    "tutor",
    "homework",
    "lesson_generation",
    "leveling",
    "reviewer",
    "vision_ocr",
)

DEFAULT_EFFORT_BY_ROLE: dict[str, str] = {
    "tutor": "low",
    "homework": "low",
    "vision_ocr": "low",
    "lesson_generation": "medium",
    "leveling": "medium",
    "reviewer": "medium",
}

_VALID_EFFORTS: frozenset[str] = frozenset({"low", "medium", "high", "xhigh", "max"})

#: Bridge USD pricing per 1K tokens (Anthropic first-party rates). ``cache_read`` is the
#: published cache-read rate where it differs from 0.1x input (Opus 5.5 $0.20/MTok,
#: Sonnet 5.5 $0.10/MTok); other models bill cache reads at 0.1x and cache writes at
#: 1.25x input. Opus 4.8 and Sonnet 5 are listed because server-side fallbacks can
#: serve an attempt on them.
BRIDGE_COST_PER_1K_TOKENS: dict[str, dict[str, float]] = {
    "claude-opus-5-5": {"prompt": 0.004, "completion": 0.020, "cache_read": 0.0002},
    "claude-sonnet-5-5": {"prompt": 0.002, "completion": 0.010, "cache_read": 0.0001},
    "claude-haiku-5-5": {"prompt": 0.0001, "completion": 0.0005},
    "claude-opus-5": {"prompt": 0.005, "completion": 0.025},
    "claude-opus-4-8": {"prompt": 0.005, "completion": 0.025},
    "claude-sonnet-5": {"prompt": 0.002, "completion": 0.010},
    "claude-sonnet-4-6": {"prompt": 0.003, "completion": 0.015},
    "claude-haiku-4-5": {"prompt": 0.001, "completion": 0.005},
}

_STREAMING_ROLES: frozenset[str] = frozenset({"lesson_generation", "leveling"})
_STREAMING_MAX_TOKENS_THRESHOLD = 2048
#: Requests with at least this many max_tokens are streamed (SDK HTTP timeouts).
STREAMING_MAX_TOKENS_THRESHOLD = _STREAMING_MAX_TOKENS_THRESHOLD

#: Extra max_tokens per effort. Adaptive thinking spends from ``max_tokens``
#: before the answer does, so a caller's answer budget sent as is comes back
#: cut off (``stop_reason: max_tokens``) once the model thinks: a 4096-token
#: lesson reply did on every staging lesson generation. The caller's budget
#: stays the answer's and thinking spends from this headroom instead. Shared
#: with the legacy fallback (``llm_gateway.FALLBACK_THINKING_HEADROOM_TOKENS``).
THINKING_HEADROOM_TOKENS: dict[str, int] = {"low": 2048, "medium": 8192}


def with_thinking_headroom(max_tokens: int, effort: str) -> int:
    """The ``max_tokens`` to send: the caller's answer budget plus the thinking headroom for ``effort``."""
    return max_tokens + THINKING_HEADROOM_TOKENS.get(effort, THINKING_HEADROOM_TOKENS["medium"])


class TestBridgeError(RuntimeError):
    """Base error for test-bridge failures (never leaks prompt or secret text)."""


class TestBridgeUnavailable(TestBridgeError):
    """Transient provider or network failure on the test bridge."""

    def __init__(self, reason: str, *, error_type: str = "provider_error"):
        super().__init__(reason)
        self.reason = reason
        self.error_type = error_type


class TestBridgeBudgetUnavailable(TestBridgeUnavailable):
    """The shared fleet budget ledger could not be read, so the daily cap is unknown.

    Retryable: the call is refused rather than charged against a per-pod ledger
    that cannot see what other pods spent.
    """

    retryable = True

    def __init__(self, reason: str = "test_bridge_fleet_budget_unavailable"):
        super().__init__(reason, error_type="fleet_budget_unavailable")


class TestBridgeRefusal(TestBridgeError):
    """Model stopped with stop_reason='refusal'."""

    def __init__(
        self,
        *,
        model: str,
        category: str | None,
        request_id: str | None = None,
        cost_cents: int = 0,
    ):
        super().__init__(f"test_bridge_refusal:{category or 'unknown'}")
        self.model = model
        self.category = category or "unknown"
        self.request_id = request_id
        self.cost_cents = max(0, int(cost_cents))


class TestBridgeDegraded(TestBridgeError):
    """Bridge kill switch engaged or tenant daily cap exceeded -> degrade cleanly."""

    def __init__(self, reason: str, *, tenant_id: str | None = None):
        super().__init__(reason)
        self.reason = reason
        self.tenant_id = tenant_id


class HostedMediaForbidden(TestBridgeDegraded):
    """An image or document block was about to be sent to Anthropic (LJ-D4/LJ-D6)."""

    def __init__(self) -> None:
        super().__init__("hosted_media_forbidden")


@dataclass(frozen=True)
class TestBridgeConfig:
    enabled: bool
    tenants: frozenset[str]
    cutover_tenants: frozenset[str]
    kill_switch: bool
    daily_cap_cents: int
    timeout_seconds: float
    max_retries: int
    models_by_role: Mapping[str, str]
    efforts_by_role: Mapping[str, str]

    def allows(self, tenant_id: str | None) -> bool:
        """True only when enabled, tenant is listed, and tenant is not cut over.

        ``*`` in ``AIVO_TEST_BRIDGE_TENANTS`` lists every tenant. In production
        the bridge serves only inside the time-boxed hosted-vendor window and
        stops the moment it closes; per-learner third_party_ai consent is still
        required on every call.
        """
        if not self.enabled or not tenant_id or not self.tenants:
            return False
        if tenant_id in self.cutover_tenants:
            return False
        if not hosted_vendors_permitted():
            return False
        return TENANT_WILDCARD in self.tenants or tenant_id in self.tenants

    def model_for_role(self, role: str) -> str:
        return self.models_by_role.get(role, DEFAULT_BRIDGE_MODEL)

    def effort_for_role(self, role: str) -> str:
        return self.efforts_by_role.get(role, DEFAULT_EFFORT_BY_ROLE.get(role, "medium"))


def _parse_bool(raw: str | None, *, name: str, default: bool = False) -> bool:
    if raw is None or not raw.strip():
        return default
    norm = raw.strip().lower()
    if norm in {"1", "true", "on", "yes"}:
        return True
    if norm in {"0", "false", "off", "no"}:
        return False
    raise RuntimeError(f"{name} must be a boolean")


def _parse_csv_set(raw: str | None) -> frozenset[str]:
    if not raw:
        return frozenset()
    return frozenset(item.strip() for item in raw.split(",") if item.strip())


def _normalize_model_id(raw: str) -> str:
    """Strip any legacy ``anthropic/`` LiteLLM prefix for the official SDK."""
    model = raw.strip()
    if model.startswith("anthropic/"):
        model = model[len("anthropic/") :]
    return model or DEFAULT_BRIDGE_MODEL


def test_bridge_config(env: Mapping[str, str] | None = None) -> TestBridgeConfig | None:
    """Parse T0 test-bridge configuration. Returns None when disabled.

    Fails closed at boot/call time on invalid boolean, timeout, cap, effort,
    or missing ``ANTHROPIC_API_KEY`` when enabled.
    """
    e = os.environ if env is None else env
    enabled = _parse_bool(
        e.get("AIVO_TEST_BRIDGE_ENABLED"),
        name="AIVO_TEST_BRIDGE_ENABLED",
        default=False,
    )
    if not enabled:
        return None
    if not e.get("ANTHROPIC_API_KEY", "").strip():
        raise RuntimeError("AIVO_TEST_BRIDGE_ENABLED=true requires ANTHROPIC_API_KEY")

    kill_switch = _parse_bool(
        e.get("AIVO_TEST_BRIDGE_KILL_SWITCH"),
        name="AIVO_TEST_BRIDGE_KILL_SWITCH",
        default=False,
    )

    try:
        daily_cap_cents = int(e.get("AIVO_TEST_BRIDGE_DAILY_CAP_CENTS", "5000"))
    except ValueError:
        raise RuntimeError("AIVO_TEST_BRIDGE_DAILY_CAP_CENTS must be a positive integer") from None
    if daily_cap_cents <= 0:
        raise RuntimeError("AIVO_TEST_BRIDGE_DAILY_CAP_CENTS must be greater than zero")

    try:
        timeout_seconds = float(e.get("AIVO_TEST_BRIDGE_TIMEOUT_SECONDS", "60"))
    except ValueError:
        raise RuntimeError(
            "AIVO_TEST_BRIDGE_TIMEOUT_SECONDS must be a finite positive number"
        ) from None
    if not math.isfinite(timeout_seconds) or not 0 < timeout_seconds <= 300:
        raise RuntimeError("AIVO_TEST_BRIDGE_TIMEOUT_SECONDS must be in (0, 300]")

    try:
        max_retries = int(e.get("AIVO_TEST_BRIDGE_MAX_RETRIES", "2"))
    except ValueError:
        raise RuntimeError("AIVO_TEST_BRIDGE_MAX_RETRIES must be a non-negative integer") from None
    if not 0 <= max_retries <= 5:
        raise RuntimeError("AIVO_TEST_BRIDGE_MAX_RETRIES must be in [0, 5]")

    global_model = _normalize_model_id(e.get("AIVO_TEST_BRIDGE_MODEL", DEFAULT_BRIDGE_MODEL))
    models_by_role: dict[str, str] = {}
    efforts_by_role: dict[str, str] = {}
    for role in BRIDGE_ROLES:
        role_key = role.upper()
        models_by_role[role] = _normalize_model_id(
            e.get(f"AIVO_TEST_BRIDGE_MODEL_{role_key}", global_model)
        )
        effort = (
            e.get(f"AIVO_TEST_BRIDGE_EFFORT_{role_key}", DEFAULT_EFFORT_BY_ROLE[role])
            .strip()
            .lower()
        )
        if effort not in _VALID_EFFORTS:
            raise RuntimeError(
                f"AIVO_TEST_BRIDGE_EFFORT_{role_key}={effort!r} must be one of {sorted(_VALID_EFFORTS)}"
            )
        efforts_by_role[role] = effort

    return TestBridgeConfig(
        enabled=True,
        tenants=_parse_csv_set(e.get("AIVO_TEST_BRIDGE_TENANTS", "")),
        cutover_tenants=_parse_csv_set(e.get("AIVO_TEST_BRIDGE_CUTOVER_TENANTS", "")),
        kill_switch=kill_switch,
        daily_cap_cents=daily_cap_cents,
        timeout_seconds=timeout_seconds,
        max_retries=max_retries,
        models_by_role=models_by_role,
        efforts_by_role=efforts_by_role,
    )


def resolve_bridge_role(
    *,
    purpose: str | None = None,
    prompt_version: str | None = None,
    task_type: str | None = None,
) -> str:
    """Map gateway purpose / prompt_version / task_type to one of the 6 bridge roles."""
    candidates = [
        (v or "").strip().lower().replace("-", "_")
        for v in (purpose, prompt_version, task_type)
        if v
    ]
    joined = " ".join(candidates)
    if any(k in joined for k in ("vision_ocr", "homework_ocr", "iep_ocr", "ocr")):
        return "vision_ocr"
    if any(k in joined for k in ("review", "redteam", "verdict", "rubric_judge")):
        return "reviewer"
    if any(k in joined for k in ("leveling", "leveled_variant", "variant_level")):
        return "leveling"
    if any(
        k in joined
        for k in (
            "lesson_generation",
            "lesson_script",
            "lesson_studio",
            "content_generation",
            "generated_lesson",
            "lesson_shell",
        )
    ):
        return "lesson_generation"
    if any(k in joined for k in ("homework", "socratic")):
        return "homework"
    return "tutor"


def calculate_bridge_cost_cents(
    model: str,
    prompt_tokens: int,
    completion_tokens: int,
    *,
    cache_read_tokens: int = 0,
    cache_creation_tokens: int = 0,
) -> int:
    """Compute conservative integer-cent cost for a bridge call (incl. prompt cache tokens)."""
    usd = _attempt_cost_usd(
        model,
        prompt_tokens,
        completion_tokens,
        cache_read_tokens=cache_read_tokens,
        cache_creation_tokens=cache_creation_tokens,
    )
    return math.ceil(usd * 100.0)


def _attempt_cost_usd(
    model: str,
    prompt_tokens: int,
    completion_tokens: int,
    *,
    cache_read_tokens: int = 0,
    cache_creation_tokens: int = 0,
) -> float:
    norm = _normalize_model_id(model)
    rates = BRIDGE_COST_PER_1K_TOKENS.get(norm, BRIDGE_COST_PER_1K_TOKENS[DEFAULT_BRIDGE_MODEL])
    usd_per_1k_prompt = rates["prompt"]
    return (
        (prompt_tokens * usd_per_1k_prompt)
        + (completion_tokens * rates["completion"])
        + (cache_read_tokens * rates.get("cache_read", usd_per_1k_prompt * 0.1))
        + (cache_creation_tokens * usd_per_1k_prompt * 1.25)
    ) / 1000.0


def _tokens(obj: Any, name: str) -> int:
    raw = obj.get(name) if isinstance(obj, Mapping) else getattr(obj, name, None)
    return int(raw or 0)


def _bridge_usage_cost_cents(usage: Any, served_model: str) -> int:
    """Integer-cent cost of a response's usage, per attempt when ``usage.iterations`` is present.

    Top-level usage covers only the attempt that produced the returned message. With
    server-side fallbacks or compaction, ``usage.iterations`` lists every attempt
    (``message``, ``fallback_message``, ``compaction``) with its own token counts; each
    is billed at the rate of the model that ran it (``model`` on the entry, else the
    served model).
    """
    if usage is None:
        return 0
    iterations = (
        usage.get("iterations")
        if isinstance(usage, Mapping)
        else getattr(usage, "iterations", None)
    )
    attempts = list(iterations or []) or [usage]
    total_usd = 0.0
    for attempt in attempts:
        model = (
            attempt.get("model")
            if isinstance(attempt, Mapping)
            else getattr(attempt, "model", None)
        ) or served_model
        total_usd += _attempt_cost_usd(
            str(model),
            _tokens(attempt, "input_tokens"),
            _tokens(attempt, "output_tokens"),
            cache_read_tokens=_tokens(attempt, "cache_read_input_tokens"),
            cache_creation_tokens=_tokens(attempt, "cache_creation_input_tokens"),
        )
    return math.ceil(total_usd * 100.0)


class _BridgeMetricsLedger:
    """In-process per-tenant daily spend cap and traffic/refusal/error counters."""

    def __init__(self) -> None:
        self._day: str = self._today()
        self._spend_cents: dict[str, int] = defaultdict(int)
        self._requests: dict[str, int] = defaultdict(int)
        self._refusals: dict[str, int] = defaultdict(int)
        self._errors: dict[str, int] = defaultdict(int)
        self._tokens: dict[str, int] = defaultdict(int)

    @staticmethod
    def _today() -> str:
        return datetime.now(UTC).strftime("%Y-%m-%d")

    def _roll_if_needed(self) -> None:
        today = self._today()
        if today != self._day:
            self._day = today
            self._spend_cents.clear()
            self._requests.clear()
            self._refusals.clear()
            self._errors.clear()
            self._tokens.clear()

    def reset(self) -> None:
        self._day = self._today()
        self._spend_cents.clear()
        self._requests.clear()
        self._refusals.clear()
        self._errors.clear()
        self._tokens.clear()

    def check_cap(self, tenant_id: str, cap_cents: int) -> None:
        self._roll_if_needed()
        spent = self._spend_cents[tenant_id]
        if spent >= cap_cents:
            logger.error(
                json.dumps(
                    {
                        "event": "test_bridge_cost_cap_exceeded",
                        "alert": True,
                        "tenant_id": tenant_id,
                        "spend_cents": spent,
                        "daily_cap_cents": cap_cents,
                        "day": self._day,
                    }
                )
            )
            raise TestBridgeDegraded("test_bridge_daily_cap_exceeded", tenant_id=tenant_id)

    def record_success(self, tenant_id: str, *, cost_cents: int, total_tokens: int) -> None:
        self._roll_if_needed()
        self._requests[tenant_id] += 1
        self._spend_cents[tenant_id] += max(0, cost_cents)
        self._tokens[tenant_id] += max(0, total_tokens)

    def record_refusal(self, tenant_id: str, *, cost_cents: int = 0, total_tokens: int = 0) -> None:
        self._roll_if_needed()
        self._requests[tenant_id] += 1
        self._refusals[tenant_id] += 1
        self._spend_cents[tenant_id] += max(0, cost_cents)
        self._tokens[tenant_id] += max(0, total_tokens)

    def record_error(self, tenant_id: str) -> None:
        self._roll_if_needed()
        self._requests[tenant_id] += 1
        self._errors[tenant_id] += 1

    def snapshot(self) -> dict[str, Any]:
        self._roll_if_needed()
        tenants = sorted(
            set(self._requests) | set(self._spend_cents) | set(self._refusals) | set(self._errors)
        )
        return {
            "day": self._day,
            "tenants": {
                t: {
                    "requests": self._requests[t],
                    "refusals": self._refusals[t],
                    "errors": self._errors[t],
                    "tokens": self._tokens[t],
                    "spendCents": self._spend_cents[t],
                }
                for t in tenants
            },
        }


_METRICS = _BridgeMetricsLedger()


def get_bridge_metrics() -> _BridgeMetricsLedger:
    return _METRICS


def _extract_json_schema(response_format: dict[str, Any] | None) -> dict[str, Any] | None:
    """Convert gateway response_format (OpenAI-style or raw JSON Schema) to a JSON Schema."""
    if not response_format or not isinstance(response_format, dict):
        return None
    if response_format.get("type") == "json_schema":
        inner = response_format.get("json_schema")
        if isinstance(inner, dict) and isinstance(inner.get("schema"), dict):
            return inner["schema"]
        if isinstance(response_format.get("schema"), dict):
            return response_format["schema"]
        return None
    if response_format.get("type") == "json_object":
        return None
    if "properties" in response_format or "$schema" in response_format:
        return response_format
    return None


def _has_media_block(content: Any) -> bool:
    if not isinstance(content, list):
        return False
    return any(
        isinstance(block, Mapping)
        and str(block.get("type", "")).lower() in {"image", "image_url", "document", "input_image"}
        for block in content
    )


def _build_anthropic_messages(
    user_prompt: str | list[dict[str, Any]],
    messages: list[dict[str, Any]] | None,
) -> tuple[str, list[dict[str, Any]]]:
    """Build (system_prompt_extra, anthropic_messages) with no assistant prefill."""
    extra_system: list[str] = []
    out: list[dict[str, Any]] = []
    if messages:
        for m in messages:
            role = str(m.get("role", "user")).strip().lower()
            content = m.get("content", "")
            if role == "system":
                if isinstance(content, str) and content.strip():
                    extra_system.append(content)
                continue
            if role not in {"user", "assistant"}:
                role = "user"
            out.append({"role": role, "content": content})
    else:
        out.append({"role": "user", "content": user_prompt})

    # Never send assistant prefill (returns 400 on current models).
    while out and out[-1]["role"] == "assistant":
        out.pop()
    if not out:
        out.append({"role": "user", "content": user_prompt if isinstance(user_prompt, str) else ""})
    return "\n\n".join(extra_system), out


def _build_request_kwargs(
    *,
    config: TestBridgeConfig,
    role: str,
    system_prompt: str,
    user_prompt: str | list[dict[str, Any]],
    messages: list[dict[str, Any]] | None,
    max_tokens: int,
    response_format: dict[str, Any] | None,
) -> dict[str, Any]:
    """Assemble Messages API kwargs strictly adhering to Prompt T0 constraints.

    ``max_tokens`` is the caller's answer budget; the request carries it plus
    the thinking headroom for the role's effort (``with_thinking_headroom``).
    """
    effort = config.effort_for_role(role)
    return build_messages_kwargs(
        model=config.model_for_role(role),
        effort=effort,
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        messages=messages,
        max_tokens=with_thinking_headroom(max_tokens, effort),
        response_format=response_format,
    )


def build_messages_kwargs(
    *,
    model: str,
    effort: str,
    system_prompt: str,
    user_prompt: str | list[dict[str, Any]],
    messages: list[dict[str, Any]] | None,
    max_tokens: int,
    response_format: dict[str, Any] | None,
) -> dict[str, Any]:
    """Official-SDK Messages API kwargs shared by the test bridge and the
    legacy Anthropic fallback: adaptive thinking (``thinking`` omitted),
    ``output_config.effort`` / ``output_config.format``, server-side
    fallbacks and US inference, and never any sampling parameter or prefill."""
    model = _normalize_model_id(model)
    extra_sys, anthropic_messages = _build_anthropic_messages(user_prompt, messages)
    if any(_has_media_block(m.get("content")) for m in anthropic_messages):
        # LJ-D4 / LJ-D6: images and documents never leave the owned plane.
        raise HostedMediaForbidden()
    combined_system = "\n\n".join(p for p in (system_prompt, extra_sys) if p and p.strip())

    output_config: dict[str, Any] = {"effort": effort}
    schema = _extract_json_schema(response_format)
    if schema is not None:
        output_config["format"] = {"type": "json_schema", "schema": schema}

    kwargs: dict[str, Any] = {
        "model": model,
        "max_tokens": max_tokens,
        "messages": anthropic_messages,
        "output_config": output_config,
        "betas": [SERVER_SIDE_FALLBACK_BETA],
        "fallbacks": "default",
        "inference_geo": INFERENCE_GEO,
    }
    if combined_system:
        kwargs["system"] = [
            {
                "type": "text",
                "text": combined_system,
                "cache_control": {"type": "ephemeral"},
            }
        ]
    # Deliberately omit: thinking (adaptive by default), temperature, top_p, top_k, tool_choice.
    return kwargs


def _create_client(config: TestBridgeConfig) -> anthropic.AsyncAnthropic:
    return anthropic.AsyncAnthropic(
        api_key=os.environ["ANTHROPIC_API_KEY"],
        timeout=config.timeout_seconds,
        max_retries=config.max_retries,
    )


def _extract_text_from_message(message: Any) -> str:
    """Extract concatenated text blocks after stop_reason has been checked."""
    parts: list[str] = []
    for block in getattr(message, "content", None) or []:
        block_type = getattr(block, "type", None)
        if block_type == "text":
            text = getattr(block, "text", None)
            if isinstance(text, str):
                parts.append(text)
        elif isinstance(block, dict) and block.get("type") == "text":
            text = block.get("text")
            if isinstance(text, str):
                parts.append(text)
    return "".join(parts)


extract_message_text = _extract_text_from_message


def refusal_category(message: Any) -> str | None:
    """``stop_details.category`` of a refused message, if the API reported one."""
    stop_details = getattr(message, "stop_details", None)
    if isinstance(stop_details, dict):
        return stop_details.get("category")
    return getattr(stop_details, "category", None) if stop_details is not None else None


async def _check_fleet_cap(tenant_id: str, cap_cents: int) -> None:
    """Enforce the bridge daily spend cap against the shared Postgres FleetBudgetLedger across pods."""
    from .budget_caps import FleetBudgetLedger, get_ledger

    ledger = get_ledger()
    if not isinstance(ledger, FleetBudgetLedger):
        return
    try:
        snapshot = await ledger.status(tenant_id)
    except Exception as exc:
        # D-21: with the fleet ledger configured, an unreadable cap fails closed. The
        # pod-local ledger cannot see other pods' spend, so falling back to it would
        # let the fleet exceed the daily cap.
        logger.error(
            json.dumps(
                {
                    "event": "test_bridge_fleet_budget_unavailable",
                    "alert": True,
                    "tenant_id": tenant_id,
                    "error_type": type(exc).__name__,
                }
            )
        )
        raise TestBridgeBudgetUnavailable() from None
    fleet_spent = int(snapshot.get("spend_cents", 0) or 0)
    if fleet_spent >= cap_cents:
        logger.error(
            json.dumps(
                {
                    "event": "test_bridge_cost_cap_exceeded",
                    "alert": True,
                    "scope": "fleet",
                    "tenant_id": tenant_id,
                    "spend_cents": fleet_spent,
                    "daily_cap_cents": cap_cents,
                    "day": snapshot.get("day") or datetime.now(UTC).strftime("%Y-%m-%d"),
                }
            )
        )
        raise TestBridgeDegraded("test_bridge_daily_cap_exceeded", tenant_id=tenant_id)


async def invoke_test_bridge(
    *,
    config: TestBridgeConfig,
    tenant_id: str,
    role: str,
    system_prompt: str,
    user_prompt: str | list[dict[str, Any]],
    messages: list[dict[str, Any]] | None = None,
    max_tokens: int = 2000,
    response_format: dict[str, Any] | None = None,
    stream: bool | None = None,
    client: Any | None = None,
) -> dict[str, Any]:
    """Execute one Messages API call through the interim Anthropic test bridge."""
    if config.kill_switch:
        logger.error(
            json.dumps(
                {
                    "event": "test_bridge_kill_switch_active",
                    "alert": True,
                    "tenant_id": tenant_id,
                    "role": role,
                }
            )
        )
        raise TestBridgeDegraded("test_bridge_kill_switch_active", tenant_id=tenant_id)

    _METRICS.check_cap(tenant_id, config.daily_cap_cents)
    await _check_fleet_cap(tenant_id, config.daily_cap_cents)

    kwargs = _build_request_kwargs(
        config=config,
        role=role,
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        messages=messages,
        max_tokens=max_tokens,
        response_format=response_format,
    )
    model = kwargs["model"]
    # A non-streamed request waits for the whole reply on one read
    # (timeout_seconds). Streamed: the long roles, a large answer budget, and
    # any effort above ``low``, whose thinking headroom alone is 8192 tokens.
    use_stream = (
        stream
        if stream is not None
        else (
            role in _STREAMING_ROLES
            or max_tokens >= _STREAMING_MAX_TOKENS_THRESHOLD
            or config.effort_for_role(role) != "low"
        )
    )
    sdk_client = client if client is not None else _create_client(config)
    started = time.monotonic()
    try:
        if use_stream:
            async with sdk_client.beta.messages.stream(**kwargs) as stream_ctx:
                message = await stream_ctx.get_final_message()
        else:
            message = await sdk_client.beta.messages.create(**kwargs)
    except (
        anthropic.APITimeoutError,
        anthropic.RateLimitError,
        anthropic.APIConnectionError,
        anthropic.APIStatusError,
    ) as exc:
        _METRICS.record_error(tenant_id)
        logger.warning(
            json.dumps(
                {
                    "event": "test_bridge_error",
                    "tenant_id": tenant_id,
                    "role": role,
                    "model": model,
                    "error_type": type(exc).__name__,
                    "status_code": getattr(exc, "status_code", None),
                }
            )
        )
        raise TestBridgeUnavailable(
            f"anthropic_sdk_{type(exc).__name__}", error_type=type(exc).__name__
        ) from None
    except Exception as exc:
        _METRICS.record_error(tenant_id)
        logger.warning(
            json.dumps(
                {
                    "event": "test_bridge_error",
                    "tenant_id": tenant_id,
                    "role": role,
                    "model": model,
                    "error_type": type(exc).__name__,
                }
            )
        )
        raise TestBridgeUnavailable(
            f"test_bridge_{type(exc).__name__}", error_type=type(exc).__name__
        ) from None

    latency_ms = round((time.monotonic() - started) * 1000)

    # Always check stop_reason BEFORE reading content (Prompt T0 item 1).
    stop_reason = getattr(message, "stop_reason", None)
    request_id = getattr(message, "id", None)
    model_version = getattr(message, "model", None) or model
    usage = getattr(message, "usage", None)
    prompt_tokens = int(getattr(usage, "input_tokens", 0) or 0) if usage is not None else 0
    completion_tokens = int(getattr(usage, "output_tokens", 0) or 0) if usage is not None else 0
    cache_read_tokens = (
        int(getattr(usage, "cache_read_input_tokens", 0) or 0) if usage is not None else 0
    )
    cost_cents = _bridge_usage_cost_cents(usage, str(model_version))

    if stop_reason == "refusal":
        category = refusal_category(message)
        _METRICS.record_refusal(
            tenant_id,
            cost_cents=cost_cents,
            total_tokens=prompt_tokens + completion_tokens,
        )
        logger.warning(
            json.dumps(
                {
                    "event": "test_bridge_refusal",
                    "tenant_id": tenant_id,
                    "role": role,
                    "model": model,
                    "served_by": SERVED_BY_TEST_BRIDGE,
                    "stop_reason": stop_reason,
                    "stop_details_category": category or "unknown",
                    "latency_ms": latency_ms,
                }
            )
        )
        raise TestBridgeRefusal(
            model=model,
            category=category,
            request_id=request_id,
            cost_cents=cost_cents,
        )

    content = _extract_text_from_message(message)
    _METRICS.record_success(
        tenant_id,
        cost_cents=cost_cents,
        total_tokens=prompt_tokens + completion_tokens,
    )
    logger.info(
        json.dumps(
            {
                "event": "test_bridge_completion",
                "tenant_id": tenant_id,
                "role": role,
                "provider": PROVIDER_ANTHROPIC,
                "model": model,
                "model_version": model_version,
                "served_by": SERVED_BY_TEST_BRIDGE,
                "stop_reason": stop_reason,
                "streamed": use_stream,
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                "cache_read_tokens": cache_read_tokens,
                "cost_cents": cost_cents,
                "latency_ms": latency_ms,
            }
        )
    )
    return {
        "content": content,
        "provider": PROVIDER_ANTHROPIC,
        "model": model,
        "model_version": str(model_version) if model_version else None,
        "served_by": SERVED_BY_TEST_BRIDGE,
        "role": role,
        "provider_request_id": str(request_id) if request_id else None,
        "finish_reason": str(stop_reason) if stop_reason is not None else None,
        "prompt_tokens": prompt_tokens,
        "completion_tokens": completion_tokens,
        "total_tokens": prompt_tokens + completion_tokens,
        "cache_read_tokens": cache_read_tokens,
        "cache_hit": cache_read_tokens > 0,
        "cost_cents": cost_cents,
        "latency_ms": latency_ms,
    }


def test_bridge_status_snapshot(env: Mapping[str, str] | None = None) -> dict[str, Any]:
    """Safe operator snapshot for /api/ai/routing/status (no secrets or tenant PII)."""
    try:
        cfg = test_bridge_config(env)
    except RuntimeError as exc:
        return {"enabled": False, "configError": str(exc)}
    if cfg is None:
        return {"enabled": False, "metrics": _METRICS.snapshot()}
    return {
        "enabled": True,
        "servedBy": SERVED_BY_TEST_BRIDGE,
        "provider": PROVIDER_ANTHROPIC,
        "inferenceGeo": INFERENCE_GEO,
        "killSwitch": cfg.kill_switch,
        "dailyCapCents": cfg.daily_cap_cents,
        "activeTenantCount": len(cfg.tenants - cfg.cutover_tenants),
        "cutoverTenantCount": len(cfg.cutover_tenants),
        "modelsByRole": dict(cfg.models_by_role),
        "effortsByRole": dict(cfg.efforts_by_role),
        "metrics": _METRICS.snapshot(),
    }


__all__ = [
    "BRIDGE_COST_PER_1K_TOKENS",
    "BRIDGE_ROLES",
    "DEFAULT_BRIDGE_MODEL",
    "DEFAULT_EFFORT_BY_ROLE",
    "INFERENCE_GEO",
    "PROVIDER_ANTHROPIC",
    "SERVED_BY_TEST_BRIDGE",
    "SERVER_SIDE_FALLBACK_BETA",
    "THINKING_HEADROOM_TOKENS",
    "HostedMediaForbidden",
    "TestBridgeBudgetUnavailable",
    "TestBridgeConfig",
    "TestBridgeDegraded",
    "TestBridgeError",
    "TestBridgeRefusal",
    "TestBridgeUnavailable",
    "build_messages_kwargs",
    "calculate_bridge_cost_cents",
    "extract_message_text",
    "get_bridge_metrics",
    "invoke_test_bridge",
    "refusal_category",
    "resolve_bridge_role",
    "test_bridge_config",
    "test_bridge_status_snapshot",
    "with_thinking_headroom",
]
