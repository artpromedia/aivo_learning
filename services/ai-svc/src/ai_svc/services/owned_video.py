"""Ahead-of-time video jobs through the owned gateway and private S3 quarantine."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import json
import math
import os
import re
import time
from typing import Any, Protocol
from urllib.parse import urlsplit

import httpx
from aivo_ml.video_jobs import FIXED_NEGATIVE_PROMPT, MODEL_ID, validate_request, validate_status

from .ai_kill_switch import KILL_SWITCH_OUTCOME, ai_kill_switch_engaged
from .budget_caps import require_tenant_budget
from .lesson_video_shots import is_closed_video_prompt
from .media_gateway import MediaEgressFailed
from .self_hosted_route import gateway_auth_headers, gateway_url, should_try_self_hosted

MAX_SHOTS = 4
MAX_KEYFRAME_BYTES = 4 * 1024 * 1024
MAX_ARTIFACT_BYTES = 16 * 1024 * 1024
MAX_RESPONSE_BYTES = 4 * ((MAX_ARTIFACT_BYTES + 2) // 3) + 8192
POLL_SECONDS = 1.0
_PNG_PREFIX = "data:image/png;base64,"
_MP4_PREFIX = "data:video/mp4;base64,"
_PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
_JOB_HANDLE = re.compile(r"[A-Za-z0-9_-]{1,1024}\.[0-9a-f]{64}")
_BUCKET = re.compile(r"[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]")


class ClipStore(Protocol):
    def read_keyframe(self, uri: str, digest: str) -> bytes: ...
    def quarantine(self, data: bytes, digest: str) -> str: ...


class PrivateClipStore:
    def __init__(self, bucket: str) -> None:
        import boto3
        from botocore.config import Config

        if _BUCKET.fullmatch(bucket) is None:
            raise ValueError("video_clip_bucket_unconfigured")
        self.bucket = bucket
        self.s3 = boto3.client(
            "s3",
            config=Config(connect_timeout=3, read_timeout=8, retries={"total_max_attempts": 1}),
        )

    def read_keyframe(self, uri: str, digest: str) -> bytes:
        key = f"lesson-video/keyframes/{digest}.png"
        if uri != f"s3://{self.bucket}/{key}":
            raise ValueError("video_keyframe_storage_unapproved")
        result = self.s3.get_object(Bucket=self.bucket, Key=key)
        stream = result["Body"]
        try:
            if not 0 < result["ContentLength"] <= MAX_KEYFRAME_BYTES:
                raise ValueError("video_keyframe_oversized")
            return stream.read(MAX_KEYFRAME_BYTES + 1)
        finally:
            stream.close()

    def quarantine(self, data: bytes, digest: str) -> str:
        key = f"lesson-video/quarantine/{digest}.mp4"
        self.s3.put_object(
            Bucket=self.bucket,
            Key=key,
            Body=data,
            ContentType="video/mp4",
            ServerSideEncryption="AES256",
        )
        return f"s3://{self.bucket}/{key}"


def _refuse(code: str) -> MediaEgressFailed:
    return MediaEgressFailed("video", [], RuntimeError(code))


def _timing(name: str, default: float, maximum: float) -> float:
    try:
        value = float(os.environ.get(name, str(default)))
        if not math.isfinite(value) or not 0 < value <= maximum:
            raise ValueError
        return value
    except ValueError:
        raise _refuse("owned_video_deadline_config_invalid") from None


def _model_available() -> None:
    held = {model.strip() for model in os.environ.get("AIVO_MODEL_KILL_SWITCH", "").split(",")}
    if ai_kill_switch_engaged() or MODEL_ID in held or "*" in held:
        raise _refuse(KILL_SWITCH_OUTCOME)


def _approved_gateway(tenant: str) -> str:
    _model_available()
    base = gateway_url()
    if not base or not should_try_self_hosted(MODEL_ID, tenant):
        raise _refuse("owned_media_model_unconfigured")
    location = urlsplit(base)
    host = location.hostname
    if (
        location.scheme not in {"http", "https"}
        or host is None
        or location.username
        or location.password
        or location.query
        or location.fragment
        or location.path not in {"", "/"}
    ):
        raise _refuse("owned_video_gateway_egress_denied")
    allowlist = {
        value.strip().lower()
        for value in os.environ.get("AIVO_MODEL_EGRESS_ALLOWLIST", "").split(",")
        if value.strip()
    }
    authority = location.netloc.lower()
    internal_gateway = host in {"localhost", "127.0.0.1", "::1"} or (
        host.startswith("model-serving-svc.") and host.endswith((".svc", ".svc.cluster.local"))
    )
    if not internal_gateway or (allowlist and host not in allowlist and authority not in allowlist):
        raise _refuse("owned_video_gateway_egress_denied")
    return base.rstrip("/") + "/api/model-serving/v1/aivo-video/jobs"


async def _send(
    client: httpx.AsyncClient,
    method: str,
    url: str,
    *,
    deadline: float,
    body: dict[str, Any] | None = None,
    evaluation: bool,
) -> dict[str, Any]:
    _model_available()
    headers, blocker = gateway_auth_headers()
    if blocker:
        raise _refuse(blocker)
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise _refuse("owned_video_deadline_exceeded")
    if evaluation:
        headers["x-aivo-video-evaluation"] = "synthetic"
    if method == "POST":
        headers["x-aivo-video-deadline-ms"] = str(max(1, int(remaining * 1000)))
    timeout = min(remaining, 30)
    try:
        async with (
            asyncio.timeout(timeout),
            client.stream(method, url, headers=headers, json=body, timeout=timeout) as response,
        ):
            if response.status_code != (202 if method == "POST" else 200):
                raise _refuse(f"owned_video_gateway_{response.status_code}")
            raw = bytearray()
            async for chunk in response.aiter_bytes():
                if len(raw) + len(chunk) > MAX_RESPONSE_BYTES:
                    raise _refuse("owned_video_gateway_result_oversized")
                raw.extend(chunk)
        return validate_status(json.loads(raw))
    except TimeoutError:
        raise _refuse("owned_video_deadline_exceeded") from None
    except (httpx.HTTPError, ValueError, TypeError, RecursionError):
        raise _refuse("owned_video_gateway_response_invalid") from None


async def _single_shot(
    client: httpx.AsyncClient,
    endpoint: str,
    request: dict[str, Any],
    store: ClipStore,
    deadline: float,
    *,
    evaluation: bool,
) -> dict[str, Any]:
    reference = request["keyframe"]
    if reference is not None:
        frame = await asyncio.to_thread(store.read_keyframe, reference["uri"], reference["sha256"])
        if (
            len(frame) > MAX_KEYFRAME_BYTES
            or not frame.startswith(_PNG_SIGNATURE)
            or not hmac.compare_digest(hashlib.sha256(frame).hexdigest(), reference["sha256"])
        ):
            raise _refuse("owned_video_keyframe_integrity_failed")
        request = {
            **request,
            "keyframe": {
                "uri": _PNG_PREFIX + base64.b64encode(frame).decode(),
                "sha256": reference["sha256"],
            },
        }
    status = await _send(
        client, "POST", endpoint, deadline=deadline, body=request, evaluation=evaluation
    )
    job_id = status["job_id"]
    if status["status"] != "queued" or not _JOB_HANDLE.fullmatch(job_id):
        raise _refuse("owned_video_submit_status_invalid")
    pins = (status["weights_digest"], status["lora_digest"])
    while status["status"] in {"queued", "running"}:
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise _refuse("owned_video_deadline_exceeded")
        await asyncio.sleep(min(POLL_SECONDS, remaining))
        status = await _send(
            client, "GET", f"{endpoint}/{job_id}", deadline=deadline, evaluation=evaluation
        )
        if status["job_id"] != job_id or pins != (status["weights_digest"], status["lora_digest"]):
            raise _refuse("owned_video_job_identity_changed")
    artifact = status["artifact"]
    if artifact is not None:
        _model_available()
        uri = artifact["uri"]
        if not uri.startswith(_MP4_PREFIX):
            raise _refuse("owned_video_artifact_transport_invalid")
        data = base64.b64decode(uri[len(_MP4_PREFIX) :], validate=True)
        if (
            not 12 <= len(data) <= MAX_ARTIFACT_BYTES
            or data[4:8] != b"ftyp"
            or not hmac.compare_digest(hashlib.sha256(data).hexdigest(), artifact["sha256"])
        ):
            raise _refuse("owned_video_artifact_integrity_failed")
        stored = await asyncio.to_thread(store.quarantine, data, artifact["sha256"])
        status = {**status, "artifact": {**artifact, "uri": stored}}
    return status


async def invoke_owned_video(
    *,
    requests: list[dict[str, Any]],
    tenant_id: str | None,
    evaluation: bool = False,
    store: ClipStore | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
) -> list[dict[str, Any]]:
    """Submit and poll the overview's shots with one shared deadline.

    Every result keeps its input index. A refused or timed-out shot can fall
    back to the deterministic scene independently of the other shots.
    """
    tenant = require_tenant_budget(tenant_id, purpose="lesson_video_clips")
    if not 1 <= len(requests) <= MAX_SHOTS:
        raise _refuse("owned_video_shot_count_invalid")
    validated = [
        {**validate_request(request), "negative_prompt": FIXED_NEGATIVE_PROMPT}
        for request in requests
    ]
    if not evaluation and any(
        not is_closed_video_prompt(request["prompt"]) for request in validated
    ):
        raise ValueError("owned_video_prompt_not_closed")
    endpoint = _approved_gateway(tenant)
    per_shot = _timing("AIVO_VIDEO_SHOT_TIMEOUT_SECONDS", 300, 300)
    total = _timing("AIVO_VIDEO_OVERVIEW_TIMEOUT_SECONDS", 900, 1200)
    overview_deadline = time.monotonic() + total
    if store is None:
        try:
            async with asyncio.timeout(total):
                store = await asyncio.to_thread(
                    PrivateClipStore, os.environ.get("AIVO_VIDEO_CLIP_BUCKET", "")
                )
        except Exception:
            raise _refuse("owned_video_storage_unavailable") from None
    results = []
    async with httpx.AsyncClient(
        transport=transport, follow_redirects=False, trust_env=False
    ) as client:
        for index, request in enumerate(validated):
            deadline = min(overview_deadline, time.monotonic() + per_shot)
            try:
                async with asyncio.timeout(max(0.0, deadline - time.monotonic())):
                    status = await _single_shot(
                        client, endpoint, request, store, deadline, evaluation=evaluation
                    )
                results.append({"index": index, "job": status, "error": None})
            except MediaEgressFailed as exc:
                results.append({"index": index, "job": None, "error": str(exc.last_error)})
            except TimeoutError:
                results.append(
                    {"index": index, "job": None, "error": "owned_video_deadline_exceeded"}
                )
            except Exception:
                results.append(
                    {"index": index, "job": None, "error": "owned_video_storage_or_payload_invalid"}
                )
    return results
