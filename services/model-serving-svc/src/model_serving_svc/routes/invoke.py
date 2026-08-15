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

Stage-aware selection (EP-26): when BOTH a production and a canary binding
are active, production is authoritative — the canary serves only the
deterministic cohort admitted by hashing the opaque `x-aivo-rollout-key`
header (set upstream by ai-svc; never a learner id at this layer) against
`AIVO_MODEL_ROLLOUT_PERCENT_<MODEL-ID>` (default 0). No header → production.

Attribution verification (EP-25): a runtime that stamps its own
artifactDigest must agree with the binding row or the gateway REFUSES the
response (502, never mis-attributed output); a runtime that stamps nothing
is served but truthfully marked `runtime-attribution-unverified`.
"""
from __future__ import annotations

import hashlib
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

router = APIRouter()


def _unavailable(
    model_id: str, reason_codes: list[str], status_code: int = 503
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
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


def _rollout_percent(model_id: str) -> int:
    """EP-26: canary admission percentage for this model, from
    `AIVO_MODEL_ROLLOUT_PERCENT_<MODEL-ID>` (uppercased, dashes →
    underscores). Default 0 — an unconfigured canary takes NO cohort
    traffic. Malformed or out-of-range values fail safe toward production
    (clamped to [0, 100]; unparseable → 0)."""
    env_key = "AIVO_MODEL_ROLLOUT_PERCENT_" + model_id.upper().replace("-", "_")
    raw = os.environ.get(env_key, "").strip()
    if not raw:
        return 0
    try:
        return max(0, min(100, int(raw)))
    except ValueError:
        return 0


def _rollout_bucket(model_id: str, rollout_key: str) -> int:
    """Deterministic [0, 100) bucket for the caller-supplied opaque cohort
    key — the same sha256-prefix construction ai-svc uses for its tenant
    cohorts, so a key is stably in or out of the canary for a model."""
    digest = hashlib.sha256(f"aivo-model-rollout/{model_id}/{rollout_key}".encode()).digest()
    return int.from_bytes(digest[:8], "big") % 100


def _traffic_bindings(model_id: str) -> list[dict] | None:
    """Every active traffic-stage binding for the model, most recently
    activated first. None means the registry database is unconfigured —
    distinct from an empty list (no active traffic deployment)."""
    session = get_session()
    if session is None:
        return None
    try:
        rows = (
            session.execute(
                text(
                    """SELECT deployment_id, model_version, artifact_digest, stage
                       FROM model_deployment_bindings
                       WHERE model_id = :mid AND active = true
                         AND stage IN ('canary', 'production')
                       ORDER BY activated_at DESC"""
                ),
                {"mid": model_id},
            )
            .mappings()
            .all()
        )
        return [dict(row) for row in rows]
    finally:
        session.close()


def _select_traffic_binding(
    bindings: list[dict], model_id: str, rollout_key: str | None
) -> dict | None:
    """EP-26 stage-aware selection.

    * Only one traffic stage active → that binding serves (the pre-EP-26
      behavior, preserved).
    * Both production AND canary active → production is authoritative for
      non-cohort traffic; the canary serves ONLY when the caller supplied
      an `x-aivo-rollout-key` whose deterministic bucket falls below
      `AIVO_MODEL_ROLLOUT_PERCENT_<MODEL-ID>` (default 0). No header, or
      percent 0 → production. A canary can no longer take 100% of gateway
      traffic just by being activated last.
    """
    if not bindings:
        return None
    by_stage: dict[str, dict] = {}
    for row in bindings:  # most recent first — first row per stage wins
        by_stage.setdefault(row["stage"], row)
    production = by_stage.get("production")
    canary = by_stage.get("canary")
    if production is None or canary is None:
        return bindings[0]
    if rollout_key is None or not rollout_key.strip():
        return production
    percent = _rollout_percent(model_id)
    if percent <= 0:
        return production
    if _rollout_bucket(model_id, rollout_key.strip()) < percent:
        return canary
    return production


def _attribution_reason_codes(output: Any, bound_digest: str) -> list[str]:
    """EP-25: cross-check the runtime's self-stamped artifactDigest against
    the binding row the gateway is serving under.

    * stamp present and equal → [] (verified, nothing to mark);
    * stamp present and different → ["artifact-digest-mismatch"] — the
      gateway must refuse rather than mis-attribute;
    * no stamp → ["runtime-attribution-unverified"] — served, but truthfully
      marked. Absent is absent; the gateway never fabricates verification.
    """
    if isinstance(output, dict):
        stamped = output.get("artifactDigest")
        if stamped is not None:
            return [] if stamped == bound_digest else ["artifact-digest-mismatch"]
    return ["runtime-attribution-unverified"]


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
    x_aivo_rollout_key: str | None = Header(default=None, alias="x-aivo-rollout-key"),
) -> Any:
    _require_internal_token(x_service_token)

    if model_id not in AIVO_MODEL_FAMILY:
        raise HTTPException(status_code=404, detail=f"unknown model id: {model_id}")
    if _kill_switched(model_id):
        return _unavailable(model_id, ["kill-switch"])

    bindings = _traffic_bindings(model_id)
    if bindings is None:
        return _unavailable(model_id, ["registry-database-unconfigured"])
    binding = _select_traffic_binding(bindings, model_id, x_aivo_rollout_key)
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
    # EP-25: a runtime that stamps its own artifactDigest must agree with
    # the binding row — a contradiction means the operator pointed the
    # runtime URL at different weights, and the gateway refuses rather than
    # attribute the wrong artifact.
    attribution = _attribution_reason_codes(output, binding["artifact_digest"])
    if "artifact-digest-mismatch" in attribution:
        return _unavailable(model_id, ["artifact-digest-mismatch"], status_code=502)

    # The receipt rides with every result: which deployment, which artifact,
    # which stage — output is version-attributable by construction.
    result: dict[str, Any] = {
        "modelId": model_id,
        "deploymentId": binding["deployment_id"],
        "modelVersion": binding["model_version"],
        "artifactDigest": binding["artifact_digest"],
        "stage": binding["stage"],
        "latencyMs": latency_ms,
        "output": output,
    }
    # EP-31: the runtime's usage/token accounting passes through verbatim
    # when the runtime reported it; absent is absent — never invented.
    if isinstance(output, dict) and "usage" in output:
        result["usage"] = output["usage"]
    if attribution:  # only ["runtime-attribution-unverified"] reaches here
        result["reasonCodes"] = attribution
    return result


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

    bindings = _traffic_bindings(model_id)
    if bindings is None:
        return _unavailable(model_id, ["registry-database-unconfigured"])
    # EP-26: no rollout header on the shadow path — production authoritative
    # when both traffic stages are active; single-binding behavior preserved.
    production = _select_traffic_binding(bindings, model_id, None)
    if production is None:
        return _unavailable(model_id, [f"no-active-traffic-deployment:{model_id}"])
    served = await _call_runtime(model_id, body)
    if served is None:
        return _unavailable(model_id, [f"runtime-unavailable:{model_id}"])
    # EP-25: the SERVED result is verified exactly as /invoke verifies it —
    # a runtime contradicting the binding's artifact is refused, not served.
    served_attribution = _attribution_reason_codes(served, production["artifact_digest"])
    if "artifact-digest-mismatch" in served_attribution:
        return _unavailable(model_id, ["artifact-digest-mismatch"], status_code=502)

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
        # EP-25 on the shadow side is comparison only — a mismatched or
        # unstamped shadow attribution is truthfully marked, never a caller
        # failure (a shadow evaluation must never affect the response).
        if shadow_output is not None:
            shadow_attribution = _attribution_reason_codes(
                shadow_output, shadow_binding["artifact_digest"]
            )
            if shadow_attribution:
                shadow_block["reasonCodes"] = shadow_attribution

    result: dict[str, Any] = {
        "modelId": model_id,
        "deploymentId": production["deployment_id"],
        "modelVersion": production["model_version"],
        "artifactDigest": production["artifact_digest"],
        "stage": production["stage"],
        "output": served,
        "shadow": shadow_block,
    }
    # EP-31: served usage passes through verbatim; absent is absent.
    if isinstance(served, dict) and "usage" in served:
        result["usage"] = served["usage"]
    if served_attribution:  # ["runtime-attribution-unverified"] only
        result["reasonCodes"] = served_attribution
    return result
