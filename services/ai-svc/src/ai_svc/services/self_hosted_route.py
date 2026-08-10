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

It does NOT claim the exit is complete: with an empty allowlist (the
default) behavior is exactly the hosted cascade as before.
"""
from __future__ import annotations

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
_counters: dict[str, int] = {"attempted": 0, "served": 0, "fell_back": 0, "suppressed": 0}

# Per-model circuit breaker: monotonic deadline before which the self-hosted
# plane is not re-attempted for that model. Per model, not global, so a
# missing aivo-educore deployment never suppresses a live aivo-embed one.
_suppressed_until: dict[str, float] = {}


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


def should_try_self_hosted(model_id: str) -> bool:
    return (
        self_hosted_enabled()
        and gateway_url() is not None
        and (model_id in self_hosted_models() or model_id == default_self_hosted_model())
    )


def routing_counters() -> dict[str, int]:
    """Copy of the in-process routing tally (attempted / served / fell_back)."""
    return dict(_counters)


def _reset_counters_for_tests() -> None:
    for key in _counters:
        _counters[key] = 0
    _suppressed_until.clear()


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


async def try_self_hosted(model_id: str, payload: dict[str, Any]) -> dict[str, Any] | None:
    """Ask the self-hosted gateway to serve this call.

    Returns the gateway's result on success, or None when the caller should
    fall back to the hosted cascade. Never raises: a self-hosted problem is
    a routing fallback, not a learner-visible failure.
    """
    if not should_try_self_hosted(model_id):
        return None
    # Circuit breaker: a model that just fell back is not re-attempted until
    # its window expires. The skip is counted (`suppressed`), so "how much
    # traffic is the breaker holding off" stays a measured number.
    if time.monotonic() < _suppressed_until.get(model_id, 0.0):
        _counters["suppressed"] += 1
        return None
    url = gateway_url()
    assert url is not None  # guarded by should_try_self_hosted
    token = os.environ.get("INTERNAL_SERVICE_TOKEN", "")
    _counters["attempted"] += 1

    def _fall_back(reason: str) -> None:
        _counters["fell_back"] += 1
        # Any fallback cause (no deployment, transport failure, bad token,
        # junk body) will almost certainly recur within the window, so every
        # fallback opens this model's breaker. 30 s (default) of suppressed
        # probes is the cost; sparing every learner request a doomed HTTP
        # round-trip is the benefit. AIVO_SELF_HOSTED_RETRY_SECONDS=0
        # disables the back-off.
        retry = _retry_seconds()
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

    try:
        async with httpx.AsyncClient(timeout=_timeout_seconds()) as client:
            resp = await client.post(
                f"{url.rstrip('/')}/api/model-serving/v1/{model_id}/invoke",
                json=payload,
                headers={"x-service-token": token} if token else {},
            )
    except httpx.HTTPError as exc:
        _fall_back(f"unreachable:{type(exc).__name__}")
        return None

    if resp.status_code == 503:
        # The gateway's honest unavailable envelope — a real answer, and the
        # reason it gives is worth recording before falling back.
        try:
            codes = resp.json().get("unavailable", {}).get("reasonCodes", [])
        except Exception:
            codes = []
        _fall_back(f"unavailable:{','.join(str(c) for c in codes) or 'unspecified'}")
        return None
    if resp.status_code != 200:
        _fall_back(f"http_{resp.status_code}")
        return None

    try:
        body = resp.json()
    except Exception:
        _fall_back("unparseable-response")
        return None

    _counters["served"] += 1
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
