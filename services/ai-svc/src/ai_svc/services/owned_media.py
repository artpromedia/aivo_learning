"""Owned media through the existing qualified model-serving gateway only."""

from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import time
from collections.abc import Mapping
from typing import Any

import httpx

from .ai_kill_switch import KILL_SWITCH_OUTCOME, ai_kill_switch_engaged
from .budget_caps import get_ledger, require_tenant_budget
from .capacity_context import capacity_headers
from .media_gateway import MediaEgressFailed, MediaOutput, MediaResult, emit_media_receipt
from .self_hosted_route import gateway_auth_headers, gateway_url, should_try_self_hosted

MODELS = {"transcription": "aivo-asr", "speech": "aivo-tts", "image_generation": "aivo-image"}
MAX_INPUT_BYTES = 5 * 1024 * 1024
MAX_RESPONSE_BYTES = 12 * 1024 * 1024
MAX_OUTPUT_BYTES = 8 * 1024 * 1024
_DIGEST = re.compile(r"^sha256:[a-f0-9]{64}$")
_SPEECH_LANGUAGE = re.compile(r"[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}")


def owned_media_binding_issues(
    modality: str, env: Mapping[str, str] | None = None
) -> list[str]:
    """Validate startup-time binding prerequisites for an owned media modality.

    Returns a list of human-readable issues (empty when configured). Does not
    make network calls; ensures operators catch a missing ``aivo-tts`` /
    ``aivo-asr`` entry in ``AIVO_SELF_HOSTED_MODELS`` or a missing
    ``AIVO_MODEL_GATEWAY_URL`` at boot instead of failing at learner runtime.
    """
    e = os.environ if env is None else env
    model = "aivo-video" if modality == "video" else MODELS.get(modality)
    if not model:
        return [f"unknown owned media modality {modality!r}"]
    issues: list[str] = []
    if (e.get("AIVO_SELF_HOSTED_FIRST") or "on").strip().lower() in {"off", "false", "0"}:
        issues.append("AIVO_SELF_HOSTED_FIRST is disabled")
    if not (e.get("AIVO_MODEL_GATEWAY_URL") or "").strip():
        issues.append("AIVO_MODEL_GATEWAY_URL is not configured")
    allowlist = {
        m.strip() for m in (e.get("AIVO_SELF_HOSTED_MODELS") or "").split(",") if m.strip()
    }
    default_model = (e.get("AIVO_SELF_HOSTED_DEFAULT_MODEL") or "").strip()
    if model not in allowlist and default_model != model:
        issues.append(f"{model!r} is not allow-listed in AIVO_SELF_HOSTED_MODELS")
    return issues


def _refuse(modality: str, code: str) -> MediaEgressFailed:
    return MediaEgressFailed(modality, [], RuntimeError(code))


async def _gateway(model: str, payload: dict, tenant: str, transport=None) -> dict:
    if ai_kill_switch_engaged():  # B8: nothing reaches a model
        raise _refuse("media", KILL_SWITCH_OUTCOME)
    base_url = gateway_url()
    if not base_url or not should_try_self_hosted(model, tenant):
        raise _refuse("media", "owned_media_model_unconfigured")
    headers, blocker = gateway_auth_headers()
    if blocker:
        raise _refuse("media", blocker)
    headers = capacity_headers(model, payload, tenant, headers)
    try:
        async with (
            httpx.AsyncClient(timeout=30, transport=transport, follow_redirects=False) as client,
            client.stream(
                "POST",
                f"{base_url.rstrip('/')}/api/model-serving/v1/{model}/invoke",
                json=payload,
                headers=headers,
            ) as response,
        ):
            if response.status_code != 200:
                raise _refuse("media", f"owned_media_gateway_{response.status_code}")
            chunks = bytearray()
            async for chunk in response.aiter_bytes():
                chunks.extend(chunk)
                if len(chunks) > MAX_RESPONSE_BYTES:
                    raise _refuse("media", "owned_media_response_too_large")
            result = json.loads(chunks)
    except (httpx.HTTPError, ValueError, TypeError) as exc:
        raise _refuse("media", "owned_media_gateway_unavailable") from exc
    if (
        not isinstance(result, dict)
        or result.get("modelId") != model
        or result.get("identityVerified") is not True
        or not _DIGEST.fullmatch(str(result.get("artifactDigest", "")))
        or result.get("runtimeArtifactDigest") != result.get("artifactDigest")
        or not result.get("deploymentId")
    ):
        raise _refuse("media", "owned_media_identity_invalid")
    return result


async def _child_safety(tenant: str, *, text: str = "", image: bytes = b"", transport=None):
    # Both prompt and pixels must be evaluated by the independently qualified
    # safety runtime. A generator's NSFW flag alone cannot establish child safety.
    model = "aivo-safety"
    expected = os.environ.get("AIVO_MEDIA_SAFETY_MODEL_DIGEST", "")
    if not _DIGEST.fullmatch(expected):
        raise _refuse("media", "owned_media_safety_unconfigured")
    content_digest = "sha256:" + hashlib.sha256(image or text.encode()).hexdigest()
    required_checks = ["sexual", "violence", "selfHarm", "hate", "personalData"]
    payload = {
        "task": "child_media_safety",
        "trafficDataClass": "real_learner",
        "prompt": text or "Classify this image against child-media/v1.",
        "policyVersion": "child-media/v1",
        "contentDigest": content_digest,
        "maxNewTokens": 512,
        "requiredChecks": required_checks,
    }
    if image:
        payload["images"] = [{"base64": base64.b64encode(image).decode(), "mimeType": "image/png"}]
    result = await _gateway(model, payload, tenant, transport)
    verdict = result.get("output", {})
    checks = verdict.get("checks", {}) if isinstance(verdict, dict) else {}
    if (
        not isinstance(verdict, dict)
        or result["artifactDigest"] != expected
        or verdict.get("policyVersion") != "child-media/v1"
        or verdict.get("contentDigest") != content_digest
        or verdict.get("allowed") is not True
        or not isinstance(checks, dict)
        or any(checks.get(key) is not False for key in required_checks)
    ):
        raise _refuse("media", "owned_media_safety_denied_or_unknown")


async def invoke_owned_media(
    *,
    modality: str,
    tenant_id: str | None,
    purpose: str,
    audio_bytes: bytes = b"",
    text: str = "",
    mime_type: str = "audio/webm",
    locale: str = "en",
    voice: str = "buddy-warm",
    slow_talk: bool = False,
    transport: httpx.AsyncBaseTransport | None = None,
) -> MediaResult:
    tenant = require_tenant_budget(tenant_id, purpose=purpose)
    if modality not in MODELS or len(audio_bytes) > MAX_INPUT_BYTES or len(text) > 4000:
        raise _refuse(modality, "owned_media_input_invalid")
    model = MODELS[modality]
    if ai_kill_switch_engaged():  # B8: nothing reaches a model
        raise _refuse(modality, KILL_SWITCH_OUTCOME)
    if not should_try_self_hosted(model, tenant):
        raise _refuse(modality, "owned_media_model_unconfigured")
    # A mounted allowlist is not a serving approval. The gateway still applies
    # exact binding/scorecard/ceiling/admission checks to real learner traffic.
    payload: dict[str, Any] = {
        "task": modality,
        "locale": locale,
        "trafficDataClass": "real_learner",
        "maxNewTokens": 1024,
        "prompt": text or "Transcribe the provided audio faithfully.",
    }
    if modality == "transcription":
        if not audio_bytes or mime_type not in {
            "audio/webm",
            "audio/ogg",
            "audio/wav",
            "audio/mpeg",
            "audio/mp4",
        }:
            raise _refuse(modality, "owned_media_audio_invalid")
        payload["audio"] = {"base64": base64.b64encode(audio_bytes).decode(), "mimeType": mime_type}
    elif modality == "speech":
        if not text.strip() or voice not in {
            "buddy-gentle",
            "buddy-warm",
            "buddy-friendly",
            "buddy-steady",
        }:
            raise _refuse(modality, "owned_media_speech_invalid")
        payload.update(voice=voice, slowTalk=slow_talk)
    elif not text.strip():
        raise _refuse(modality, "owned_media_image_invalid")
    await get_ledger().check(tenant)
    try:
        cost = int(os.environ.get("AIVO_OWNED_MEDIA_COST_CENTS", "1"))
        if not 1 <= cost <= 10000:
            raise ValueError("invalid cost")
    except ValueError as exc:
        raise _refuse(modality, "owned_media_cost_unconfigured") from exc
    started = time.monotonic()
    if modality in {"speech", "image_generation"}:
        await _child_safety(tenant, text=text, transport=transport)
    result = await _gateway(model, payload, tenant, transport)
    output = result.get("output")
    if not isinstance(output, dict):
        raise _refuse(modality, "owned_media_output_invalid")
    data: bytes | None = None
    if modality == "transcription":
        transcript = output.get("text")
        if not isinstance(transcript, str) or len(transcript) > 16000:
            raise _refuse(modality, "owned_media_transcript_invalid")
        media = MediaOutput(text=transcript, language=locale)
    else:
        key = "audioBase64" if modality == "speech" else "imageBase64"
        encoded = output.get(key)
        try:
            if not isinstance(encoded, str):
                raise ValueError("missing media bytes")
            data = base64.b64decode(encoded, validate=True)
        except (ValueError, TypeError) as exc:
            raise _refuse(modality, "owned_media_binary_invalid") from exc
        if not data or len(data) > MAX_OUTPUT_BYTES:
            raise _refuse(modality, "owned_media_binary_invalid")
        if modality == "speech":
            if not (data.startswith(b"RIFF") and data[8:12] == b"WAVE"):
                raise _refuse(modality, "owned_media_audio_format_invalid")
            language = output.get("language")
            if (
                not isinstance(language, str)
                or not _SPEECH_LANGUAGE.fullmatch(language)
                or language.lower().split("-")[0] in {"und", "mul", "zxx"}
            ):
                raise _refuse(modality, "owned_media_speech_language_unverified")
            media = MediaOutput(audio_bytes=data, language=language, mime_type="audio/wav")
        else:
            safety = output.get("imageSafety", {})
            expected = os.environ.get("AIVO_IMAGE_SAFETY_CHECKER_DIGEST", "")
            if (
                not _DIGEST.fullmatch(expected)
                or not isinstance(safety, dict)
                or safety.get("allowed") is not True
                or safety.get("checkerDigest") != expected
                or not data.startswith(b"\x89PNG\r\n\x1a\n")
            ):
                raise _refuse(modality, "owned_image_safety_unverified")
            await _child_safety(tenant, image=data, transport=transport)
            media = MediaOutput(image_bytes=data, mime_type="image/png")
    await get_ledger().record(tenant, cost)
    route = [
        {
            "model": model,
            "outcome": "served",
            "provider": "aivo-owned",
            "modality": modality,
            "input_bytes": len(audio_bytes),
            "input_chars": len(text),
            "output_bytes": media.output_bytes,
        }
    ]
    receipt = emit_media_receipt(
        modality=modality,
        purpose=purpose,
        tenant_id=tenant,
        requested_model=model,
        served_model=model,
        route=route,
        cost_cents=cost,
        response_text=media.text or "",
    )
    return MediaResult(
        modality=modality,
        model=model,
        provider="aivo-owned",
        receipt_id=receipt,
        cost_cents=cost,
        input_bytes=len(audio_bytes),
        input_chars=len(text),
        output_bytes=media.output_bytes,
        duration_ms=int((time.monotonic() - started) * 1000),
        output=media,
    )
