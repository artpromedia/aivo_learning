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
from typing import Any

import httpx

logger = logging.getLogger("ai-svc.self_hosted_route")

# Metric-ish counters, exported for the readiness surface. Not a substitute
# for real telemetry — a cheap, honest in-process tally.
_counters: dict[str, int] = {"attempted": 0, "served": 0, "fell_back": 0}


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


def should_try_self_hosted(model_id: str) -> bool:
    return (
        self_hosted_enabled()
        and gateway_url() is not None
        and model_id in self_hosted_models()
    )


def routing_counters() -> dict[str, int]:
    """Copy of the in-process routing tally (attempted / served / fell_back)."""
    return dict(_counters)


def _reset_counters_for_tests() -> None:
    for key in _counters:
        _counters[key] = 0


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
    url = gateway_url()
    assert url is not None  # guarded by should_try_self_hosted
    token = os.environ.get("INTERNAL_SERVICE_TOKEN", "")
    _counters["attempted"] += 1

    def _fall_back(reason: str) -> None:
        _counters["fell_back"] += 1
        logger.warning(
            json.dumps(
                {
                    "event": "self_hosted_fallback",
                    "model": model_id,
                    "reason": reason,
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
