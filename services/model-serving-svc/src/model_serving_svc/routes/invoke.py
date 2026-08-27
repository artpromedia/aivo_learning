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
Kill switch: `AIVO_MODEL_KILL_SWITCH` is a comma-separated model-id list.
"""
from __future__ import annotations

import os
import time
from typing import Any

import httpx
from fastapi import APIRouter, Body, Header, HTTPException
from fastapi.responses import JSONResponse
from sqlalchemy import text

from model_serving_svc.contracts import AIVO_MODEL_FAMILY
from model_serving_svc.db import get_session
from model_serving_svc.egress import EgressDenied, check_egress, is_egress_allowed
from model_serving_svc.runtime_identity import digest_matches

router = APIRouter()

_TRAFFIC_STAGES = ("canary", "production")


def _unavailable(model_id: str, reason_codes: list[str]) -> JSONResponse:
    return JSONResponse(
        status_code=503,
        content={
            "unavailable": {
                "state": "unavailable",
                "capabilityId": f"model-serving.invoke.{model_id}",
                "reasonCodes": reason_codes,
                "fallback": "none",
            }
        },
    )


def _kill_switched(model_id: str) -> bool:
    raw = os.environ.get("AIVO_MODEL_KILL_SWITCH", "")
    return model_id in {m.strip() for m in raw.split(",") if m.strip()}


def _runtime_url(model_id: str) -> str | None:
    env_key = "AIVO_MODEL_RUNTIME_" + model_id.upper().replace("-", "_") + "_URL"
    return os.environ.get(env_key) or None


def _runtime_timeout_seconds() -> float:
    raw = os.environ.get("AIVO_MODEL_RUNTIME_TIMEOUT_SECONDS", "").strip()
    try:
        parsed = float(raw)
        if parsed > 0:
            return parsed
    except ValueError:
        pass
    return 30.0


def _require_internal_token(x_service_token: str | None) -> None:
    token = os.environ.get("INTERNAL_SERVICE_TOKEN", "")
    if not token:
        raise HTTPException(
            status_code=503,
            detail="INTERNAL_SERVICE_TOKEN is not configured; the gateway is closed",
        )
    if x_service_token != token:
        raise HTTPException(status_code=401, detail="service token required")


@router.post("/v1/{model_id}/invoke")
async def invoke(
    model_id: str,
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> Any:
    _require_internal_token(x_service_token)

    if model_id not in AIVO_MODEL_FAMILY:
        raise HTTPException(status_code=404, detail=f"unknown model id: {model_id}")
    if _kill_switched(model_id):
        return _unavailable(model_id, ["kill-switch"])

    session = get_session()
    if session is None:
        return _unavailable(model_id, ["registry-database-unconfigured"])
    try:
        binding = session.execute(
            text(
                """SELECT deployment_id, model_version, artifact_digest, stage
                   FROM model_deployment_bindings
                   WHERE model_id = :mid AND active = true AND stage IN ('canary', 'production')
                   ORDER BY activated_at DESC LIMIT 1"""
            ),
            {"mid": model_id},
        ).mappings().first()
    finally:
        session.close()

    if binding is None:
        return _unavailable(model_id, [f"no-active-traffic-deployment:{model_id}"])

    runtime = _runtime_url(model_id)
    if runtime is None:
        return _unavailable(
            model_id,
            [f"runtime-unconfigured:{model_id}", f"deployment:{binding['deployment_id']}"],
        )

    # GL-A8-4 / invariant 13: refuse a runtime URL that egresses to a hosted
    # provider or off the allowlist — no inference call is even attempted.
    try:
        check_egress(runtime)
    except EgressDenied as exc:
        return _unavailable(model_id, [f"egress-policy-denied:{exc.reason}"])

    started = time.monotonic()
    try:
        async with httpx.AsyncClient(timeout=_runtime_timeout_seconds()) as client:
            resp = await client.post(f"{runtime.rstrip('/')}/invoke", json=body)
    except httpx.HTTPError as exc:
        return _unavailable(
            model_id,
            [f"runtime-unreachable:{model_id}", f"error:{type(exc).__name__}"],
        )
    latency_ms = int((time.monotonic() - started) * 1000)
    if resp.status_code != 200:
        return _unavailable(model_id, [f"runtime-error:http_{resp.status_code}"])

    output = resp.json()
    # Workstream 12C — the runtime identity guard. Every runtime this repo
    # builds reports its own artifactDigest on each response
    # (ml/src/aivo_ml/runtime.py: "every response carries the model
    # identity and artifact digest"). When the runtime makes that claim and
    # it does NOT match the binding this gateway believes it activated,
    # something is running that is not the registered artifact — refuse
    # rather than serve an unattributable result. A runtime that reports no
    # digest at all is unchanged behavior (nothing proven wrong yet).
    reported_digest = output.get("artifactDigest") if isinstance(output, dict) else None
    if reported_digest is not None and not digest_matches(binding["artifact_digest"], reported_digest):
        return _unavailable(
            model_id,
            [f"runtime-identity-mismatch:{reported_digest}!={binding['artifact_digest']}"],
        )

    # The receipt rides with every result: which deployment, which artifact,
    # which stage — output is version-attributable by construction.
    return {
        "modelId": model_id,
        "deploymentId": binding["deployment_id"],
        "modelVersion": binding["model_version"],
        "artifactDigest": binding["artifact_digest"],
        "stage": binding["stage"],
        "latencyMs": latency_ms,
        "output": output,
    }


def _active_binding(model_id: str, stages: tuple[str, ...]) -> dict | None:
    session = get_session()
    if session is None:
        return None
    try:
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
    finally:
        session.close()


async def _call_runtime(model_id: str, body: dict) -> dict | None:
    """Best-effort runtime call for the shadow path; None on any failure —
    a shadow evaluation must never affect the caller."""
    runtime = _runtime_url(model_id)
    if runtime is None:
        return None
    try:
        check_egress(runtime)
    except EgressDenied:
        return None
    try:
        async with httpx.AsyncClient(timeout=_runtime_timeout_seconds()) as client:
            resp = await client.post(f"{runtime.rstrip('/')}/invoke", json=body)
        if resp.status_code != 200:
            return None
        return resp.json()
    except httpx.HTTPError:
        return None


@router.post("/v1/{model_id}/shadow-invoke")
async def shadow_invoke(
    model_id: str,
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> Any:
    """Dark-launch evaluation (GL-A8-5): serve the PRODUCTION binding to the
    caller exactly as /invoke would, and — when an active shadow binding
    exists and its runtime answers — also compute the shadow's output and
    return a non-authoritative comparison alongside. The shadow result is
    NEVER served to the learner and a shadow failure never affects the
    response; this is how a candidate earns promotion out of `shadow`."""
    _require_internal_token(x_service_token)
    if model_id not in AIVO_MODEL_FAMILY:
        raise HTTPException(status_code=404, detail=f"unknown model id: {model_id}")
    if _kill_switched(model_id):
        return _unavailable(model_id, ["kill-switch"])

    production = _active_binding(model_id, _TRAFFIC_STAGES)
    if production is None:
        return _unavailable(model_id, [f"no-active-traffic-deployment:{model_id}"])
    served = await _call_runtime(model_id, body)
    if served is None:
        return _unavailable(model_id, [f"runtime-unavailable:{model_id}"])

    shadow_binding = _active_binding(model_id, ("shadow",))
    shadow_block: dict[str, Any] | None = None
    if shadow_binding is not None:
        shadow_runtime_key = "AIVO_MODEL_SHADOW_RUNTIME_" + model_id.upper().replace("-", "_") + "_URL"
        shadow_url = os.environ.get(shadow_runtime_key)
        shadow_output = None
        if shadow_url and is_egress_allowed(shadow_url):
            try:
                async with httpx.AsyncClient(timeout=_runtime_timeout_seconds()) as client:
                    sresp = await client.post(f"{shadow_url.rstrip('/')}/invoke", json=body)
                if sresp.status_code == 200:
                    shadow_output = sresp.json()
            except httpx.HTTPError:
                shadow_output = None
        shadow_block = {
            "deploymentId": shadow_binding["deployment_id"],
            "modelVersion": shadow_binding["model_version"],
            "available": shadow_output is not None,
            "agrees": shadow_output == served if shadow_output is not None else None,
            # The shadow output is diagnostic only — carried for the caller's
            # comparison logging, never substituted for the served result.
            "output": shadow_output,
        }

    return {
        "modelId": model_id,
        "deploymentId": production["deployment_id"],
        "modelVersion": production["model_version"],
        "artifactDigest": production["artifact_digest"],
        "stage": production["stage"],
        "output": served,
        "shadow": shadow_block,
    }
