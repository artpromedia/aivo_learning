"""Self-hosted-first routing for the LLM gateway (Workstream A8, GL-A8-2).

Charter invariant 13: inference should come from AIVO's own model plane,
not a hosted provider. The self-hosted plane (model-serving-svc) exists and
enforces its own bindings, but ai-svc still routed EVERY call to LiteLLM —
so even a model AIVO was serving itself went out to a vendor.

This module is the routing switch. It is deliberately conservative:

  * it only prefers the self-hosted plane for a model AIVO genuinely serves
    (`AIVO_SELF_HOSTED_MODELS`, an explicit operator allowlist) — never by
    guessing from a model name;
  * the gateway is asked for its ACTUAL answer; an unavailable envelope,
    an error, or a timeout falls back to the hosted cascade rather than
    failing a learner's request. A degraded self-hosted plane must never
    become an outage;
  * every fallback is logged with its reason, so "how much still egresses
    to a vendor, and why" is a measured number rather than an assumption —
    which is what makes the eventual full exit a decision backed by data;
  * AIVO_SELF_HOSTED_FIRST=off is the rollback lever.

Rollout controls (Model Training Operationalization, Phase 8):

  * **Rollout percentage** — `AIVO_SELF_HOSTED_ROLLOUT_PERCENT` (global)
    and `AIVO_SELF_HOSTED_ROLLOUT_PERCENT_<MODEL>` (per model; id
    uppercased, dashes → underscores). A tenant's cohort bucket is a
    DETERMINISTIC hash of (model, tenant), so a tenant is stably inside
    or outside a canary — no per-request flapping. Below-100 percent with
    no tenant context routes hosted (fail-safe).
  * **Tenant eligibility** — `AIVO_SELF_HOSTED_TENANTS[_<MODEL>]`: `*`
    (default, all tenants) or an explicit comma allowlist. Pinned canary
    cohorts are the allowlist form.
  * **SLO-based canary halt** — the per-model fallback RATE over a sliding
    window is compared against `AIVO_CANARY_MAX_FALLBACK_RATE` once
    `AIVO_CANARY_MIN_SAMPLES` attempts accumulated; a breach HALTS the
    model's self-hosted routing for `AIVO_CANARY_HALT_SECONDS` (every
    request routes to the hosted fallback — the serving-side rollback is
    model-serving-svc's binding rollback). Halts are logged and counted,
    never silent.

It does NOT claim the exit is complete: with an empty allowlist (the
default) behavior is exactly the hosted cascade as before.

Gateway authentication (CC-05 — workload identity):

  * When `AIVO_WORKLOAD_TOKEN_FILE` names a readable projected
    service-account token (audience `model-serving:invoke`), every call
    carries it as `Authorization: Bearer …`. The file is re-read per call
    so the kubelet's rotation is picked up without a restart.
  * Otherwise, OUTSIDE production only, the legacy `x-service-token`
    (`INTERNAL_SERVICE_TOKEN`) is sent — the local/test path.
  * In production with no workload token the self-hosted plane is NOT
    attempted: the call falls back (counted, logged as
    `workload-token-unavailable`) rather than ever sending a static secret.
  * Bearer material is never logged. AIVO model ids still never reach a
    vendor SDK: a blocked self-hosted call for an `aivo-*` id is a fallback
    the hosted loop SKIPS (`is_aivo_model`), not a retry against a provider.
"""

from __future__ import annotations

import collections
import contextvars
import hashlib
import json
import logging
import os
import time
from typing import Any

import httpx

logger = logging.getLogger("ai-svc.self_hosted_route")

# Metric-ish counters, exported for the readiness surface. Not a substitute
# for real telemetry — a cheap, honest in-process tally. `suppressed` counts
# attempts the circuit breaker skipped, so backed-off traffic is a measured
# number too — never a silent hole in the tally.
_counters: dict[str, int] = {
    "attempted": 0,
    "served": 0,
    "fell_back": 0,
    "suppressed": 0,
    "halted_skips": 0,
    "not_in_rollout": 0,
}

# Per-model circuit breaker: monotonic deadline before which the self-hosted
# plane is not re-attempted for that model. Per model, not global, so a
# missing aivo-educore deployment never suppresses a live aivo-embed one.
_suppressed_until: dict[str, float] = {}

# Per-model sliding outcome window for the SLO halt: deque of (monotonic
# time, served: bool). Only real attempts enter the window — suppressed and
# out-of-rollout skips measure nothing about the plane's health.
_outcomes: dict[str, collections.deque[tuple[float, bool]]] = {}

# Per-model canary halt: monotonic deadline + the recorded reason.
_halted_until: dict[str, float] = {}
_halt_reasons: dict[str, str] = {}


WORKLOAD_ASSERTION_PATH_ENV = "AIVO_WORKLOAD_TOKEN_FILE"
_PRODUCTION_ENV_KEYS = ("AIVO_ENV", "APP_ENV", "ENVIRONMENT", "NODE_ENV", "DEPLOY_ENV")


def is_production_like() -> bool:
    """Same convention as model-serving-svc's config validator."""
    return any(
        os.environ.get(key, "").strip().lower() in ("production", "prod")
        for key in _PRODUCTION_ENV_KEYS
    )


def _read_workload_token() -> str | None:
    """The projected workload assertion, re-read on every call (rotation)."""
    path = os.environ.get(WORKLOAD_ASSERTION_PATH_ENV, "").strip()
    if not path:
        return None
    try:
        with open(path, encoding="utf-8") as handle:
            token = handle.read().strip()
    except OSError:
        return None
    return token or None


def gateway_auth_headers() -> tuple[dict[str, str], str | None]:
    """Headers for the model-serving gateway, or the reason none can be sent.

    Returns ``(headers, blocker)``. ``blocker`` is set ONLY when the call
    must not be attempted at all: production without a workload token.
    A static secret is never sent from production.
    """
    token = _read_workload_token()
    if token:
        return {"authorization": f"Bearer {token}"}, None
    if is_production_like():
        return {}, "workload-token-unavailable"
    static = os.environ.get("INTERNAL_SERVICE_TOKEN", "")
    if static:
        return {"x-service-token": static}, None
    return {}, None


def self_hosted_enabled() -> bool:
    return os.environ.get("AIVO_SELF_HOSTED_FIRST", "on").strip().lower() not in {
        "off",
        "false",
        "0",
    }


def self_hosted_models() -> frozenset[str]:
    """Models AIVO genuinely serves itself. Empty (the default) means the
    hosted cascade is used for everything — no behavior change."""
    raw = os.environ.get("AIVO_SELF_HOSTED_MODELS", "")
    return frozenset(m.strip() for m in raw.split(",") if m.strip())


def gateway_url() -> str | None:
    return os.environ.get("AIVO_MODEL_GATEWAY_URL") or None


def is_aivo_model(model_id: str) -> bool:
    """Whether this id names a model in the AIVO family (aivo-educore, ...).

    The hosted cascade (LiteLLM) cannot serve these ids, so the gateway must
    never hand one to a vendor SDK — an AIVO id that the self-hosted plane
    could not serve is SKIPPED in the hosted loop, not retried against a
    provider that has never heard of it.
    """
    return model_id.startswith("aivo-")


def default_self_hosted_model() -> str | None:
    """The AIVO model tried FIRST for every completion, when configured.

    `AIVO_SELF_HOSTED_MODELS` answers "which requested models does AIVO
    serve itself"; this answers a different question — "route everything
    through the AIVO engine by default, and fall back to the hosted cascade
    when it cannot serve". Both are explicit operator opt-ins; unset (the
    default) means no behavior change. Returns None unless the routing
    switch is on and a gateway is configured, so callers get one answer to
    "should the chain start at the AIVO plane".
    """
    if not self_hosted_enabled() or gateway_url() is None:
        return None
    raw = os.environ.get("AIVO_SELF_HOSTED_DEFAULT_MODEL", "").strip()
    if not raw:
        return None
    if not is_aivo_model(raw):
        # A hosted id here is a misconfiguration, not a routing instruction —
        # honoring it would send vendor traffic through the AIVO gateway.
        logger.warning(
            json.dumps(
                {
                    "event": "self_hosted_default_ignored",
                    "reason": "not-an-aivo-family-id",
                    "value": raw,
                }
            )
        )
        return None
    return raw


#: BX03 — the model ladder CONTENT GENERATION may use. Self-hosted only, by
#: contract: aivo-educore develops lessons and practice, aivo-tutor takes the
#: escalations the routed pools decide (ADR 0024 complexity signals), and
#: aivo-reasoner serves advanced-reasoning tasks. A hosted vendor is never a
#: fallback for lesson generation — the chain fails closed instead
#: (``SelfHostedUnavailable``).
LESSON_GENERATION_CHAIN_ENV = "AIVO_LESSON_GENERATION_MODEL_CHAIN"
DEFAULT_LESSON_GENERATION_CHAIN: tuple[str, ...] = (
    "aivo-educore",
    "aivo-tutor",
    "aivo-reasoner",
)


def lesson_generation_model_chain(env: dict[str, str] | None = None) -> tuple[str, ...]:
    """The lesson-generation ladder (BX03): ``AIVO_LESSON_GENERATION_MODEL_CHAIN``
    (comma-separated) or the AIVO default. Whether each entry actually serves
    is still governed by the existing plane gates (`AIVO_SELF_HOSTED_MODELS`
    allowlist, rollout percent, tenant eligibility) — this names the ladder,
    it grants nothing. Entries are validated at boot
    (`assert_lesson_generation_chain_self_hosted` in main.py): a hosted id
    here is a boot refusal, never a routing instruction."""
    e = env if env is not None else dict(os.environ)
    raw = (e.get(LESSON_GENERATION_CHAIN_ENV) or "").strip()
    if not raw:
        return DEFAULT_LESSON_GENERATION_CHAIN
    return tuple(m.strip() for m in raw.split(",") if m.strip())


def hosted_entries_in_lesson_chain(env: dict[str, str] | None = None) -> list[str]:
    """The chain entries that are NOT AIVO-family ids — every one is a
    misconfiguration the boot guard refuses on."""
    return [m for m in lesson_generation_model_chain(env) if not is_aivo_model(m)]


def _model_env(name: str, model_id: str) -> str | None:
    """Per-model env override (`<NAME>_<MODEL>`, uppercased, dashes →
    underscores) falling back to the global `<NAME>`."""
    suffix = model_id.upper().replace("-", "_")
    per_model = os.environ.get(f"{name}_{suffix}")
    if per_model is not None and per_model.strip():
        return per_model.strip()
    generic = os.environ.get(name)
    return generic.strip() if generic is not None and generic.strip() else None


def rollout_percent(model_id: str) -> int:
    """Self-hosted rollout percentage for this model, clamped to [0, 100].
    Default 100 — the pre-rollout-control behavior."""
    raw = _model_env("AIVO_SELF_HOSTED_ROLLOUT_PERCENT", model_id)
    if raw is None:
        return 100
    try:
        return max(0, min(100, int(raw)))
    except ValueError:
        # A malformed percentage fails SAFE: hosted fallback, not full send.
        logger.warning(
            json.dumps({"event": "rollout_percent_invalid", "model": model_id, "value": raw})
        )
        return 0


def cohort_bucket(model_id: str, tenant_id: str) -> int:
    """Deterministic [0, 100) bucket — a tenant is stably in or out of a
    canary for a given model."""
    digest = hashlib.sha256(f"aivo-rollout/{model_id}/{tenant_id}".encode()).digest()
    return int.from_bytes(digest[:8], "big") % 100


def tenant_eligible(model_id: str, tenant_id: str | None) -> bool:
    """Tenant eligibility + rollout cohort, both deterministic.

    `AIVO_SELF_HOSTED_TENANTS[_<MODEL>]` = `*` (all) or a comma allowlist;
    allowlisted tenants are pinned INTO the canary regardless of the
    percentage. Otherwise the tenant's stable bucket must fall inside the
    rollout percentage. No tenant context + percent < 100 → not eligible
    (fail-safe: hosted).
    """
    allowlist_raw = _model_env("AIVO_SELF_HOSTED_TENANTS", model_id) or "*"
    percent = rollout_percent(model_id)
    if allowlist_raw != "*":
        allowed = {t.strip() for t in allowlist_raw.split(",") if t.strip()}
        return tenant_id is not None and tenant_id in allowed
    if percent >= 100:
        return True
    if tenant_id is None:
        return False
    return cohort_bucket(model_id, tenant_id) < percent


def should_try_self_hosted(model_id: str, tenant_id: str | None = None) -> bool:
    if not (
        self_hosted_enabled()
        and gateway_url() is not None
        and (model_id in self_hosted_models() or model_id == default_self_hosted_model())
    ):
        return False
    if not tenant_eligible(model_id, tenant_id):
        _counters["not_in_rollout"] += 1
        return False
    return True


def routing_counters() -> dict[str, int]:
    """Copy of the in-process routing tally (attempted / served / fell_back)."""
    return dict(_counters)


def halt_status() -> dict[str, dict[str, float | str]]:
    """Currently-halted models with their deadlines and reasons — the
    readiness surface's honest answer to "is a canary halted right now"."""
    now = time.monotonic()
    return {
        model: {
            "remainingSeconds": round(deadline - now, 1),
            "reason": _halt_reasons.get(model, ""),
        }
        for model, deadline in _halted_until.items()
        if deadline > now
    }


def _reset_counters_for_tests() -> None:
    for key in _counters:
        _counters[key] = 0
    for key in _shadow_counters:
        _shadow_counters[key] = 0
    _suppressed_until.clear()
    _outcomes.clear()
    _halted_until.clear()
    _halt_reasons.clear()


# ── CC-35: asynchronous shadow fan-out (zero learner-impact authority) ──
#
# After a learner interaction has been SERVED (by the self-hosted plane or
# by the hosted cascade), ai-svc may hand the same bounded request, the
# served text and a MINIMIZED context to the model-serving gateway's
# ``/v1/{model}/shadow-compare`` so a registered ``shadow`` candidate can be
# compared asynchronously. Structural rules:
#   * default OFF (``AIVO_SHADOW_FANOUT=on`` + an explicit model allowlist);
#   * only with model-evaluation consent and the ``model-evaluation``
#     purpose — otherwise nothing is sent and the skip is counted;
#   * the tenant boundary travels as an HMAC under a server-side secret
#     (``AIVO_SHADOW_TENANT_HASH_SECRET``); no raw tenant/learner identity;
#   * the gateway answers a receipt; any ``output``/``text`` field in it is
#     dropped here defensively, so a candidate output can never reach the
#     learner path, a cache, Brain, mastery or the planner;
#   * never raises, never delays the served response (the caller fires it
#     after returning), every outcome is counted.

SHADOW_FANOUT_ENV = "AIVO_SHADOW_FANOUT"
SHADOW_FANOUT_MODELS_ENV = "AIVO_SHADOW_FANOUT_MODELS"
SHADOW_TENANT_HASH_SECRET_ENV = "AIVO_SHADOW_TENANT_HASH_SECRET"  # noqa: S105 — env var NAME, never a value
SHADOW_PURPOSE = "model-evaluation"
_SHADOW_RESPONSE_FORBIDDEN_KEYS = ("output", "text", "candidateOutput", "candidateText")
_shadow_counters: dict[str, int] = {
    "attempted": 0,
    "recorded": 0,
    "refused": 0,
    "failed": 0,
    "skipped_disabled": 0,
    "skipped_no_consent": 0,
    "skipped_no_secret": 0,
}


def shadow_fanout_enabled() -> bool:
    return os.environ.get(SHADOW_FANOUT_ENV, "off").strip().lower() in {"on", "true", "1"}


def shadow_fanout_models() -> frozenset[str]:
    raw = os.environ.get(SHADOW_FANOUT_MODELS_ENV, "")
    return frozenset(m.strip() for m in raw.split(",") if m.strip())


def shadow_fanout_counters() -> dict[str, int]:
    return dict(_shadow_counters)


def shadow_tenant_boundary_hash(tenant_id: str) -> str | None:
    """HMAC of the tenant boundary under a SERVER-SIDE secret — the raw
    tenant id never leaves this service. None without the secret."""
    secret = os.environ.get(SHADOW_TENANT_HASH_SECRET_ENV, "").strip()
    if not secret or not tenant_id:
        return None
    import hmac

    return hmac.new(
        secret.encode("utf-8"), f"aivo-shadow-tenant/v1/{tenant_id}".encode(), hashlib.sha256
    ).hexdigest()


def shadow_context(
    *,
    tenant_id: str | None,
    request_id: str,
    consent_model_evaluation: bool,
    purpose: str,
    serving_source: str,
    served_via_fallback: bool,
    serving_attribution: dict[str, Any],
    tutor: str = "any",
    slice_label: str = "any",
    retrieval_reference_ids: list[str] | None = None,
    response_schema: dict[str, Any] | None = None,
) -> dict[str, Any] | None:
    """The MINIMIZED context the gateway accepts, or None when the fan-out
    must not happen (no consent, wrong purpose, no tenant, no secret)."""
    if not consent_model_evaluation or purpose != SHADOW_PURPOSE:
        _shadow_counters["skipped_no_consent"] += 1
        return None
    boundary = shadow_tenant_boundary_hash(tenant_id or "")
    if boundary is None:
        _shadow_counters["skipped_no_secret"] += 1
        return None
    attribution = {
        k: v
        for k, v in serving_attribution.items()
        if isinstance(v, str | int | float | bool)
        and k
        in ("deploymentId", "artifactDigest", "stage", "provider", "modelVersion", "receiptId")
    }
    return {
        "consent": {"modelEvaluation": True},
        "purpose": SHADOW_PURPOSE,
        "tenantBoundaryHash": boundary,
        "tutor": tutor,
        "slice": slice_label,
        "requestId": request_id,
        "servingSource": serving_source,
        "servedViaFallback": served_via_fallback,
        "servingAttribution": attribution,
        "retrievalReferenceIds": list(retrieval_reference_ids or []),
        "responseSchema": response_schema,
    }


def _shadow_timeout_seconds() -> float:
    raw = os.environ.get("AIVO_SHADOW_FANOUT_TIMEOUT_SECONDS", "").strip()
    try:
        parsed = float(raw)
        if parsed > 0:
            return parsed
    except ValueError:
        pass
    return 10.0


async def fan_out_shadow(
    model_id: str,
    payload: dict[str, Any],
    served_text: str,
    context: dict[str, Any] | None,
) -> dict[str, Any] | None:
    """Send one served interaction to the gateway's shadow comparison.

    Returns the gateway's RECEIPT (never candidate content) or None when
    nothing was sent or the call failed. Never raises: a shadow problem is
    a counted non-event for the learner path.
    """
    from .ai_kill_switch import ai_kill_switch_engaged

    # B8: the global AI kill switch also stops shadow traffic.
    if ai_kill_switch_engaged() or not (shadow_fanout_enabled() and model_id in shadow_fanout_models()):
        _shadow_counters["skipped_disabled"] += 1
        return None
    if context is None:
        return None
    url = gateway_url()
    if url is None:
        _shadow_counters["skipped_disabled"] += 1
        return None
    headers, auth_blocker = gateway_auth_headers()
    if auth_blocker is not None:
        _shadow_counters["failed"] += 1
        logger.warning(
            json.dumps({"event": "shadow_fanout_failed", "model": model_id, "reason": auth_blocker})
        )
        return None
    _shadow_counters["attempted"] += 1
    body = {"request": payload, "servedOutput": served_text, "context": context}
    try:
        async with httpx.AsyncClient(timeout=_shadow_timeout_seconds()) as client:
            resp = await client.post(
                f"{url.rstrip('/')}/api/model-serving/v1/{model_id}/shadow-compare",
                json=body,
                headers=headers,
            )
        receipt = resp.json() if resp.status_code == 200 else None
    except (httpx.HTTPError, ValueError) as exc:
        _shadow_counters["failed"] += 1
        logger.warning(
            json.dumps(
                {"event": "shadow_fanout_failed", "model": model_id, "reason": type(exc).__name__}
            )
        )
        return None
    if not isinstance(receipt, dict):
        _shadow_counters["failed"] += 1
        logger.warning(
            json.dumps(
                {
                    "event": "shadow_fanout_failed",
                    "model": model_id,
                    "reason": f"http_{resp.status_code}",
                }
            )
        )
        return None
    # Defense in depth: a receipt carries no candidate content; if one ever
    # did, it is dropped HERE before anything downstream can see it.
    for key in _SHADOW_RESPONSE_FORBIDDEN_KEYS:
        receipt.pop(key, None)
    outcome = str(receipt.get("outcome") or "")
    _shadow_counters["recorded" if outcome == "recorded" else "refused"] += 1
    logger.info(
        json.dumps(
            {
                "event": "shadow_fanout",
                "model": model_id,
                "outcome": outcome,
                "refusal": receipt.get("refusal"),
                "campaignId": receipt.get("campaignId"),
                "status": receipt.get("status"),
            }
        )
    )
    return receipt


# ── SLO-based canary halt ────────────────────────────────────────────


def _canary_max_fallback_rate() -> float:
    raw = os.environ.get("AIVO_CANARY_MAX_FALLBACK_RATE", "").strip()
    try:
        parsed = float(raw)
        if 0 < parsed <= 1:
            return parsed
    except ValueError:
        pass
    return 0.5


def _canary_min_samples() -> int:
    raw = os.environ.get("AIVO_CANARY_MIN_SAMPLES", "").strip()
    try:
        parsed = int(raw)
        if parsed > 0:
            return parsed
    except ValueError:
        pass
    return 20


def _canary_halt_seconds() -> float:
    """0 disables the automatic halt."""
    raw = os.environ.get("AIVO_CANARY_HALT_SECONDS", "").strip()
    try:
        parsed = float(raw)
        if parsed >= 0:
            return parsed
    except ValueError:
        pass
    return 600.0


def _canary_window_seconds() -> float:
    raw = os.environ.get("AIVO_CANARY_WINDOW_SECONDS", "").strip()
    try:
        parsed = float(raw)
        if parsed > 0:
            return parsed
    except ValueError:
        pass
    return 300.0


def _record_outcome(model_id: str, served: bool) -> None:
    """Feed the sliding window and trip the halt on an SLO breach."""
    halt_seconds = _canary_halt_seconds()
    if halt_seconds <= 0:
        return
    now = time.monotonic()
    window = _outcomes.setdefault(model_id, collections.deque())
    window.append((now, served))
    horizon = now - _canary_window_seconds()
    while window and window[0][0] < horizon:
        window.popleft()
    if len(window) < _canary_min_samples():
        return
    fallback_rate = sum(1 for _, ok in window if not ok) / len(window)
    limit = _canary_max_fallback_rate()
    if fallback_rate > limit:
        reason = f"fallback-rate {fallback_rate:.2f} > {limit:.2f} over {len(window)} attempts"
        _halted_until[model_id] = now + halt_seconds
        _halt_reasons[model_id] = reason
        window.clear()
        logger.error(
            json.dumps(
                {
                    "event": "self_hosted_canary_halted",
                    "model": model_id,
                    "reason": reason,
                    "haltSeconds": halt_seconds,
                    "counters": routing_counters(),
                }
            )
        )


def _retry_seconds() -> float:
    """How long a model's breaker stays open after a fallback.

    Until an AIVO model is actually trained and deployed, EVERY default-first
    attempt would fall back — and without this back-off that is one failed
    HTTP round-trip added to every learner request. With it, an unavailable
    plane costs one probe per model per window; the moment a deployment goes
    live, the next probe serves. Suppressed attempts are counted, never
    hidden.
    """
    raw = os.environ.get("AIVO_SELF_HOSTED_RETRY_SECONDS", "").strip()
    try:
        parsed = float(raw)
        if parsed >= 0:
            return parsed
    except ValueError:
        pass
    return 30.0


def _timeout_seconds() -> float:
    raw = os.environ.get("AIVO_SELF_HOSTED_TIMEOUT_SECONDS", "").strip()
    try:
        parsed = float(raw)
        if parsed > 0:
            return parsed
    except ValueError:
        pass
    return 30.0


#: C11 — a guardrail decision from the self-hosted gateway is TERMINAL for the
#: request: the plane refused (privacy/injection/cross-learner, a false
#: citation, an invalid structured output, a write-shaped tool proposal) or
#: declared the ask unsupported / ungrounded. Re-sending that prompt to a
#: hosted provider would route exactly the content the guardrail refused off
#: the plane, so these envelopes are answered to the learner as refusals and
#: never fall back. Every OTHER unavailable envelope (no deployment, runtime
#: unreachable, kill switch, overload) keeps the documented hosted fallback.
TERMINAL_REFUSAL_STATES: tuple[str, ...] = ("refused", "unsupported")
GUARDRAIL_REASON_PREFIXES: tuple[str, ...] = (
    "privacy.",
    "grounding.",
    "structured.",
    "tools.",
    "policy.",
)


#: Reason-code prefixes for a POLICY refusal that depends on the request,
#: not on the plane's health. The signed serving ceiling refuses a traffic
#: class (``serving-ceiling-refused:ceiling:<name>:traffic-data-class-
#: forbidden:real_learner``): the plane is healthy and would serve a request
#: of a permitted class a moment later.
#:
#: Such a refusal must NOT open the model's breaker or enter its SLO window.
#: It used to: one real-learner request the ceiling correctly refused
#: suppressed the owned model for EVERY caller for the retry window, including
#: the synthetic evaluation traffic the same ceiling permits — and enough of
#: them halted the model. Whether the hosted fallback may then serve the
#: request stays operator policy and is unchanged; what changes is that the
#: receipt now names the refusal instead of recording a generic fallback.
POLICY_REFUSAL_PREFIXES: tuple[str, ...] = ("serving-ceiling-refused:",)

#: Closed reason class of the most recent fallback in this request context,
#: for the caller's route entry. Read once with ``take_fallback_reason_class``.
_last_fallback_class: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "self_hosted_last_fallback_class", default=None
)


def take_fallback_reason_class() -> str | None:
    """The closed reason class of the last ``try_self_hosted`` fallback in
    this context (``serving_ceiling_refused`` or None), cleared on read."""
    value = _last_fallback_class.get()
    _last_fallback_class.set(None)
    return value


def is_terminal_refusal(envelope: Any) -> bool:
    """True when ``envelope`` (the gateway's ``unavailable`` block) is a
    guardrail decision the hosted cascade must never retry."""
    if not isinstance(envelope, dict):
        return False
    if str(envelope.get("fallback") or "") not in ("", "none"):
        return False
    if str(envelope.get("state") or "") in TERMINAL_REFUSAL_STATES:
        return True
    codes = envelope.get("reasonCodes")
    if not isinstance(codes, list):
        return False
    return any(str(code).startswith(GUARDRAIL_REASON_PREFIXES) for code in codes)


def terminal_refusal(model_id: str, envelope: dict[str, Any]) -> dict[str, Any]:
    """The learner-facing terminal result for a guardrail refusal: the
    plane's typed reason codes and its learner-safe message, no output and
    no hosted retry. ``terminalRefusal`` is the marker the gateway branches
    on; the message is the plane's own (never a prompt echo)."""
    codes = [str(c) for c in (envelope.get("reasonCodes") or []) if isinstance(c, (str, int))]
    message = envelope.get("message")
    return {
        "terminalRefusal": True,
        "modelId": model_id,
        "state": str(envelope.get("state") or "refused"),
        "reasonCodes": codes,
        "message": message if isinstance(message, str) and message.strip() else None,
        "guardrail": envelope.get("guardrail"),
        "output": None,
        "deploymentId": None,
    }


async def post_gateway_invoke(
    *,
    base_url: str,
    model_id: str,
    payload: dict[str, Any],
    headers: dict[str, str],
    timeout: float,
    transport: httpx.AsyncBaseTransport | None = None,
) -> httpx.Response:
    """Send an already-authorized request to the model-serving gateway.

    B8: the last line of defence for the global AI kill switch — every
    caller checks it first, so this raise is never the normal path.
    """
    from .ai_kill_switch import refuse_if_ai_killed

    refuse_if_ai_killed(model=model_id)
    async with httpx.AsyncClient(
        timeout=timeout, transport=transport, follow_redirects=False
    ) as client:
        return await client.post(
            f"{base_url.rstrip('/')}/api/model-serving/v1/{model_id}/invoke",
            json=payload,
            headers=headers,
        )


async def try_self_hosted(
    model_id: str, payload: dict[str, Any], tenant_id: str | None = None
) -> dict[str, Any] | None:
    """Ask the self-hosted gateway to serve this call.

    Returns the gateway's result on success, or None when the caller should
    fall back to the hosted cascade. Never raises: a self-hosted problem is
    a routing fallback, not a learner-visible failure.

    B8: while the global AI kill switch is engaged nothing is sent (the
    gateway entry points have already refused with the typed error).
    """
    from .ai_kill_switch import ai_kill_switch_engaged

    _last_fallback_class.set(None)
    if ai_kill_switch_engaged():
        return None
    if not should_try_self_hosted(model_id, tenant_id):
        return None
    # SLO halt: a canary whose fallback rate breached its SLO routes
    # EVERYTHING hosted until the halt expires. Counted, logged, never
    # silent — and independent of the availability breaker below.
    if time.monotonic() < _halted_until.get(model_id, 0.0):
        _counters["halted_skips"] += 1
        return None
    # Circuit breaker: a model that just fell back is not re-attempted until
    # its window expires. The skip is counted (`suppressed`), so "how much
    # traffic is the breaker holding off" stays a measured number.
    if time.monotonic() < _suppressed_until.get(model_id, 0.0):
        _counters["suppressed"] += 1
        return None
    url = gateway_url()
    assert url is not None  # guarded by should_try_self_hosted
    headers, auth_blocker = gateway_auth_headers()
    _counters["attempted"] += 1

    def _fall_back(reason: str, *, plane_failure: bool = True) -> None:
        _counters["fell_back"] += 1
        # A request-specific admission/auth/context error is not evidence that
        # this model is unhealthy for every other tenant. It cannot halt a canary.
        if plane_failure:
            _record_outcome(model_id, served=False)
        retry = _retry_seconds() if plane_failure else 0.0
        if retry > 0:
            _suppressed_until[model_id] = time.monotonic() + retry
        logger.warning(
            json.dumps(
                {
                    "event": "self_hosted_fallback",
                    "model": model_id,
                    "reason": reason,
                    "retryAfterSeconds": retry,
                    "counters": routing_counters(),
                }
            )
        )

    if auth_blocker is not None:
        # Production with no projected workload token: never send a static
        # secret; fall back visibly (the breaker keeps the cost to one probe
        # per window) and let the missing volume show up in the counters.
        _fall_back(auth_blocker)
        return None

    try:
        from .capacity_context import capacity_headers
        headers = capacity_headers(model_id, payload, tenant_id, headers)
    except (ValueError, OSError, KeyError, TypeError):
        _fall_back("capacity-context-unavailable", plane_failure=False)
        return None

    try:
        resp = await post_gateway_invoke(
            base_url=url,
            model_id=model_id,
            payload=payload,
            headers=headers,
            timeout=_timeout_seconds(),
        )
    except httpx.HTTPError as exc:
        _fall_back(f"unreachable:{type(exc).__name__}")
        return None

    if resp.status_code in (422, 503):
        # C11: a guardrail refusal is the plane's AUTHORITATIVE answer — it is
        # served to the learner as a refusal and never re-sent to a hosted
        # provider (the breaker stays closed; the SLO window counts it as a
        # served decision, not a fallback).
        try:
            envelope = resp.json().get("unavailable", {})
        except Exception:
            envelope = {}
        if is_terminal_refusal(envelope):
            _counters["served"] += 1
            _record_outcome(model_id, served=True)
            logger.info(
                json.dumps(
                    {
                        "event": "self_hosted_refused",
                        "model": model_id,
                        "state": str(envelope.get("state") or "refused"),
                        "reasonCodes": [str(c) for c in envelope.get("reasonCodes") or []],
                    }
                )
            )
            return terminal_refusal(model_id, envelope)
    if resp.status_code == 503:
        # The gateway's honest unavailable envelope — a real answer, and the
        # reason it gives is worth recording before falling back.
        try:
            codes = resp.json().get("unavailable", {}).get("reasonCodes", [])
        except Exception:
            codes = []
        policy_refused = any(str(code).startswith(POLICY_REFUSAL_PREFIXES) for code in codes)
        request_scoped = policy_refused or any(str(code).startswith(("shared-capacity-", "capacity-context-", "admission:", "rate-", "quota-")) for code in codes)
        if policy_refused:
            _last_fallback_class.set("serving_ceiling_refused")
        _fall_back(f"unavailable:{','.join(str(c) for c in codes) or 'unspecified'}", plane_failure=not request_scoped)
        return None
    if resp.status_code != 200:
        _fall_back(f"http_{resp.status_code}", plane_failure=resp.status_code not in {400, 401, 403, 413, 422, 429})
        return None

    try:
        body = resp.json()
    except Exception:
        _fall_back("unparseable-response")
        return None

    _counters["served"] += 1
    _record_outcome(model_id, served=True)
    logger.info(
        json.dumps(
            {
                "event": "self_hosted_served",
                "model": model_id,
                "deploymentId": body.get("deploymentId"),
                "artifactDigest": body.get("artifactDigest"),
                "stage": body.get("stage"),
            }
        )
    )
    return body
