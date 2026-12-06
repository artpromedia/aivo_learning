"""Bounded async aivo-video jobs through the qualified model-serving gateway."""

from __future__ import annotations

import asyncio
import base64
import hmac
import json
import math
import os
import re
import time
from typing import Any
from urllib.parse import urlsplit

import httpx
from aivo_ml.video_jobs import (
    DIGEST,
    FIXED_NEGATIVE_PROMPT,
    MODEL_ID,
    validate_request,
    validate_status,
)
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse, Response
from starlette.concurrency import run_in_threadpool
from starlette.requests import Request

from model_serving_svc import admission, guardrail_hook, serving_ceiling
from model_serving_svc.egress import EgressDenied, check_egress
from model_serving_svc.runtime_identity import RUNTIME_TOKEN_HEADER, digest_matches, runtime_headers
from model_serving_svc.scorecard_authority import traffic_binding_issues
from model_serving_svc.workload_identity import WorkloadPrincipal, require_invoke

from . import invoke

router = APIRouter()
_BODY_CAP = 4 * ((4 * 1024 * 1024 + 2) // 3) + 8192
_RESULT_CAP = 4 * ((16 * 1024 * 1024 + 2) // 3) + 8192
_WORKER_ID = re.compile(r"[0-9a-f]{32}")
_WORKLOAD_ID = re.compile(r"[0-9a-f]{32}")
_HANDLE = re.compile(r"[A-Za-z0-9_-]{1,1024}\.[0-9a-f]{64}")
_EVALUATION_HEADER = "x-aivo-video-evaluation"
_DEADLINE_HEADER = "x-aivo-video-deadline-ms"
_HANDLE_TTL_SECONDS = 600
_CACHE_HEADERS = {"Cache-Control": "no-store"}


def _unavailable(reason: str, *, status: int = 503, retry_after: float | None = None) -> Response:
    response = invoke._unavailable(
        MODEL_ID, [reason], status=status, retry_after_seconds=retry_after
    )
    response.headers.update(_CACHE_HEADERS)
    return response


def _bounded_seconds(name: str, default: float, limit: float) -> float:
    value = float(os.environ.get(name, str(default)))
    if not math.isfinite(value) or not 0 < value <= limit:
        raise ValueError("video_deadline_config_invalid")
    return value


def _workload(principal: WorkloadPrincipal) -> str:
    return admission.boundary_key(f"{principal.issuer or principal.auth_mode}/{principal.subject}")


def _job_handle(job_id: str, deployment: str, owner: str, lane: str, secret: str) -> str:
    claims = {
        "id": job_id,
        "binding": deployment,
        "owner": owner,
        "lane": lane,
        "expires": int(time.time()) + _HANDLE_TTL_SECONDS,
    }
    payload = (
        base64.urlsafe_b64encode(json.dumps(claims, separators=(",", ":"), sort_keys=True).encode())
        .rstrip(b"=")
        .decode()
    )
    sig = hmac.digest(secret.encode(), ("aivo:video-job:v1:" + payload).encode(), "sha256").hex()
    return payload + "." + sig


def _handle_claims(handle: str) -> tuple[dict[str, Any], str]:
    if _HANDLE.fullmatch(handle) is None:
        raise ValueError("video_job_handle_invalid")
    payload, _ = handle.rsplit(".", 1)
    claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    if (
        not isinstance(claims, dict)
        or set(claims) != {"id", "binding", "owner", "lane", "expires"}
        or not isinstance(claims["id"], str)
        or _WORKER_ID.fullmatch(claims["id"]) is None
        or not isinstance(claims["owner"], str)
        or _WORKLOAD_ID.fullmatch(claims["owner"]) is None
        or not isinstance(claims["binding"], str)
        or claims["lane"] not in {"traffic", "internal-eval"}
        or type(claims["expires"]) is not int
        or claims["expires"] <= time.time()
    ):
        raise ValueError("video_job_handle_invalid")
    return claims, payload


def _binding(lane: str, binding_id: str | None = None) -> tuple[str, dict[str, Any] | None]:
    if lane == "internal-eval":
        return invoke._lookup_internal_eval_binding(MODEL_ID)
    outcome, active = invoke._lookup_traffic_binding(MODEL_ID)
    if binding_id is not None and active and active.get("deployment_id") != binding_id:
        # A submit may have been admitted to the production baseline when
        # the active canary could not admit the authenticated caller.
        return invoke._lookup_baseline_binding(MODEL_ID)
    return outcome, active


def _runtime(binding: dict[str, Any], lane: str) -> tuple[str, str]:
    issues = traffic_binding_issues(binding, lane=lane)
    if issues or binding.get("gateway_route") != "model-serving-svc:/v1/aivo-video/jobs":
        raise ValueError("video_binding_not_qualified")
    stage = binding["stage"]
    runtime = invoke._runtime_url_for_stage(MODEL_ID, stage)
    if stage == "shadow":
        runtime = os.environ.get("AIVO_MODEL_SHADOW_RUNTIME_AIVO_VIDEO_URL")
    if not runtime:
        raise ValueError("video_runtime_unconfigured")
    parsed = urlsplit(runtime)
    if (
        parsed.scheme not in {"http", "https"}
        or parsed.username
        or parsed.password
        or parsed.query
        or parsed.fragment
    ):
        raise ValueError("video_runtime_url_invalid")
    check_egress(runtime)
    host = parsed.hostname or ""
    if (
        parsed.scheme != "https"
        and host not in {"localhost", "127.0.0.1", "::1"}
        and not host.endswith((".svc", ".svc.cluster.local"))
    ):
        raise ValueError("video_runtime_tls_required")
    lora = os.environ.get(f"AIVO_VIDEO_{stage.upper()}_LORA_DIGEST") or os.environ.get(
        "AIVO_VIDEO_LORA_DIGEST", ""
    )
    if DIGEST.fullmatch(lora) is None or lora == "sha256:" + "0" * 64:
        raise ValueError("video_lora_digest_unconfigured")
    return runtime, lora


def _runtime_header_values(
    runtime: str, owner: str, stage: str, shot_seconds: float | None = None
) -> tuple[dict[str, str], str]:
    headers = runtime_headers(runtime, timeout_seconds=shot_seconds)
    if stage == "canary" and runtime == os.environ.get("AIVO_MODEL_CANARY_RUNTIME_AIVO_VIDEO_URL"):
        headers[RUNTIME_TOKEN_HEADER] = os.environ.get(
            "AIVO_MODEL_CANARY_RUNTIME_AIVO_VIDEO_TOKEN", ""
        )
    secret = headers.get(RUNTIME_TOKEN_HEADER, "")
    if len(secret) < 32:
        raise ValueError("video_runtime_token_unconfigured")
    return {**headers, "x-aivo-video-owner": owner}, secret


async def _runtime_call(
    method: str,
    url: str,
    headers: dict[str, str],
    *,
    body: dict[str, Any] | None = None,
) -> tuple[int, Any]:
    timeout = _bounded_seconds("AIVO_VIDEO_RUNTIME_HTTP_TIMEOUT_SECONDS", 10, 60)
    async with (
        asyncio.timeout(timeout),
        httpx.AsyncClient(timeout=timeout, follow_redirects=False, trust_env=False) as client,
        client.stream(method, url, json=body, headers=headers) as response,
    ):
        if response.status_code not in {200, 202}:
            return response.status_code, None
        received = bytearray()
        async for chunk in response.aiter_bytes():
            if len(received) + len(chunk) > _RESULT_CAP:
                raise ValueError("video_runtime_result_oversized")
            received.extend(chunk)
        return response.status_code, json.loads(received)


def _verified_result(result: Any, binding: dict[str, Any], lora: str) -> dict[str, Any]:
    checked = validate_status(result)
    if (
        _WORKER_ID.fullmatch(checked["job_id"]) is None
        or not digest_matches(binding["artifact_digest"], checked["weights_digest"])
        or not hmac.compare_digest(lora, checked["lora_digest"])
    ):
        raise ValueError("video_runtime_identity_mismatch")
    return checked


@router.post("/v1/aivo-video/jobs", status_code=202)
async def submit_video(
    request: Request, principal: WorkloadPrincipal = Depends(require_invoke)
) -> Any:
    if blocked := await run_in_threadpool(invoke._kill_switch_block, MODEL_ID):
        return _unavailable(blocked)
    traffic_class = request.headers.get(_EVALUATION_HEADER, "real_learner")
    if traffic_class not in {"real_learner", "synthetic"} or (
        traffic_class == "synthetic" and not principal.has_scope(invoke.INTERNAL_EVAL_SCOPE)
    ):
        raise HTTPException(403, "video_evaluation_scope_required")
    lane = "internal-eval" if traffic_class == "synthetic" else "traffic"
    if lane == "traffic" and serving_ceiling.ceiling_for(MODEL_ID) is None:
        return _unavailable("video_signed_traffic_ceiling_required")
    if serving_ceiling.invocation_issues(MODEL_ID, {"trafficDataClass": traffic_class}):
        return _unavailable("video_invocation_above_serving_ceiling")
    try:
        max_shot_seconds = _bounded_seconds("AIVO_VIDEO_SHOT_TIMEOUT_SECONDS", 300, 300)
        shot_seconds = (
            float(request.headers.get(_DEADLINE_HEADER, str(max_shot_seconds * 1000))) / 1000
        )
        if not math.isfinite(shot_seconds) or not 0 < shot_seconds <= max_shot_seconds:
            raise ValueError("video_deadline_invalid")
        gate = admission.gate()
        raw = await admission.read_bounded_body(request, _BODY_CAP)
        body = validate_request(admission.parse_body(raw, gate.limits))
        measure_body: dict[str, Any] = {
            "prompt": body["prompt"],
            "negativePrompt": body["negative_prompt"],
        }
        keyframe = body["keyframe"]
        if keyframe is not None:
            uri = keyframe["uri"]
            if not uri.startswith("data:image/png;base64,"):
                raise ValueError("video_keyframe_not_inline_png")
            measure_body["images"] = [{"data": uri}]
        measure = admission.measure_body(raw, measure_body, gate.limits)
        shape = admission.request_shape(measure, measure_body, gate.limits)
        owner = _workload(principal)
        lease = await gate.acquire(owner, MODEL_ID, shape)
    except admission.RequestRejected as exc:
        return JSONResponse(status_code=exc.status, content=exc.envelope(MODEL_ID))
    except admission.AdmissionRefused as exc:
        return JSONResponse(
            status_code=exc.status, content=exc.envelope(MODEL_ID), headers=exc.headers()
        )
    except admission.GatewayMisconfigured:
        return _unavailable("video_gateway_admission_unconfigured")
    except admission.ClientGone:
        return Response(status_code=499)
    except (ValueError, TypeError):
        raise HTTPException(422, "video_request_invalid") from None
    failed = False
    try:
        forward, pre = guardrail_hook.pre_invoke(
            MODEL_ID, {"prompt": body["prompt"], "trafficDataClass": traffic_class}, owner
        )
        if pre.refused:
            return JSONResponse(status_code=pre.http_status, content=pre.envelope(MODEL_ID))
        outcome, binding = await run_in_threadpool(_binding, lane)
        if outcome != "ok" or binding is None:
            return _unavailable("video_no_active_qualified_binding")
        if (
            lane == "traffic"
            and binding["stage"] == "canary"
            and invoke._canary_enforcement_required(MODEL_ID, principal)
        ):
            _, admitted, _ = await run_in_threadpool(
                invoke._evaluate_canary_admission, MODEL_ID, binding, request, principal, body
            )
            if admitted is None:
                return _unavailable("video_canary_admission_refused")
            binding = admitted
        runtime, lora = _runtime(binding, lane)
        headers, secret = _runtime_header_values(runtime, owner, binding["stage"], shot_seconds)
        code, result = await _runtime_call(
            "POST",
            runtime.rstrip("/") + "/jobs",
            headers,
            body={**body, "prompt": forward["prompt"], "negative_prompt": FIXED_NEGATIVE_PROMPT},
        )
        if code == 429:
            return _unavailable("video_runtime_queue_full", status=429, retry_after=1)
        if code != 202:
            failed = True
            return _unavailable("video_runtime_submit_failed")
        status = _verified_result(result, binding, lora)
        if status["status"] != "queued":
            raise ValueError("video_runtime_submit_status_invalid")
        status["job_id"] = _job_handle(
            status["job_id"], binding["deployment_id"], owner, lane, secret
        )
        return JSONResponse(status_code=202, content=status, headers=_CACHE_HEADERS)
    except EgressDenied:
        return _unavailable("video_runtime_egress_denied")
    except (httpx.HTTPError, TimeoutError, ValueError, TypeError, KeyError):
        failed = True
        return _unavailable("video_runtime_or_binding_invalid")
    finally:
        lease.release(ok=not failed)


@router.get("/v1/aivo-video/jobs/{job_id}")
async def poll_video(job_id: str, principal: WorkloadPrincipal = Depends(require_invoke)) -> Any:
    if blocked := await run_in_threadpool(invoke._kill_switch_block, MODEL_ID):
        return _unavailable(blocked)
    try:
        claims, payload = _handle_claims(job_id)
    except (ValueError, TypeError):
        raise HTTPException(404, "video_job_unknown") from None
    owner = _workload(principal)
    lane = claims["lane"]
    if not hmac.compare_digest(owner, claims["owner"]) or (
        lane == "internal-eval" and not principal.has_scope(invoke.INTERNAL_EVAL_SCOPE)
    ):
        raise HTTPException(404, "video_job_unknown")
    if lane == "traffic" and serving_ceiling.ceiling_for(MODEL_ID) is None:
        return _unavailable("video_signed_traffic_ceiling_required")
    if serving_ceiling.invocation_issues(
        MODEL_ID, {"trafficDataClass": "synthetic" if lane == "internal-eval" else "real_learner"}
    ):
        return _unavailable("video_invocation_above_serving_ceiling")
    outcome, binding = await run_in_threadpool(_binding, lane, claims["binding"])
    if outcome != "ok" or binding is None or binding["deployment_id"] != claims["binding"]:
        return _unavailable("video_job_binding_no_longer_active")
    try:
        runtime, lora = _runtime(binding, lane)
        headers, secret = _runtime_header_values(runtime, owner, binding["stage"])
        expected = hmac.digest(
            secret.encode(), ("aivo:video-job:v1:" + payload).encode(), "sha256"
        ).hex()
        if not hmac.compare_digest(expected, job_id.rsplit(".", 1)[1]):
            raise HTTPException(404, "video_job_unknown")
        code, result = await _runtime_call(
            "GET", f"{runtime.rstrip('/')}/jobs/{claims['id']}", headers
        )
        if code == 404:
            raise HTTPException(404, "video_job_no_longer_available")
        if code != 200:
            return _unavailable("video_runtime_poll_failed")
        status = _verified_result(result, binding, lora)
        if status["job_id"] != claims["id"]:
            raise ValueError("video_runtime_poll_job_mismatch")
        status["job_id"] = job_id
        return JSONResponse(content=status, headers=_CACHE_HEADERS)
    except EgressDenied:
        return _unavailable("video_runtime_egress_denied")
    except (httpx.HTTPError, TimeoutError, ValueError, TypeError, KeyError):
        return _unavailable("video_runtime_or_binding_invalid")
