"""Speech-to-text transcription endpoint.

Used as a fallback when the browser's Web Speech API is unavailable
(Safari iOS, Firefox, locked-down environments, or accessibility setups
that disable on-device recognition). Accepts a base64-encoded audio
clip and returns a transcript via Whisper through LiteLLM.

CC-07 follow-up (NEW-AI-SVC-MEDIA-PATHS-UNGOVERNED): the hosted call is
governed by ``services/media_gateway.py`` — a verified tenant is required,
the per-tenant budget ledger is checked and charged, and a routing receipt
(modality, provider, model, tenant, byte counts — never the audio) is
emitted. Two principals may call it:

  * a learner/adult bearer JWT (``require_auth``) — the tenant is the
    verified ``tenantId`` claim;
  * an internal AIVO service (``X-Internal-Auth`` + ``X-Internal-Service``,
    the same credential every other service-to-service ai-svc route uses,
    e.g. speech-eval-svc) — the tenant is the ``X-Tenant-Id`` header the
    calling service asserts under that credential, exactly as
    ``routes/generate.py`` trusts a service-asserted ``tenant_id``.

A principal with NO tenant is refused (typed envelope) — hosted spend is
never attributed to an invented tenant.
"""

from __future__ import annotations

import base64
import logging
from dataclasses import dataclass
from typing import Literal

import litellm
from fastapi import APIRouter, Depends, Header, HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, Field

from ..auth import _security, require_auth, require_internal_service
from ..services.budget_caps import (
    BudgetExceeded,
    TenantBudgetRequired,
    quota_exhausted_envelope,
    require_tenant_budget,
    tenant_budget_required_envelope,
)
from ..services.capture_upload_policy import require_capture_upload
from ..services.media_gateway import (
    STT_MODEL_PRIORITY,
    MediaEgressFailed,
    MediaOutput,
    refuse_hosted_media,
    run_governed_media_call,
)

logger = logging.getLogger("ai-svc.transcribe")

router = APIRouter(prefix="/api/ai", tags=["transcribe"])

MAX_AUDIO_BYTES = 5 * 1024 * 1024  # 5 MB decoded safety cap (~60s of 16kHz opus)
# Base64 expands by ~4/3, plus JSON overhead. Cap the encoded string a bit higher.
MAX_BASE64_CHARS = 7 * 1024 * 1024
WHISPER_MODEL_PRIORITY = list(STT_MODEL_PRIORITY)
TRANSCRIBE_PURPOSE = "transcribe"


@dataclass(frozen=True)
class MediaPrincipal:
    """Who is paying for this hosted call: a verified tenant plus an actor
    label for logs (``user:<sub>`` / ``service:<name>``)."""

    tenant_id: str
    actor: str
    kind: Literal["user", "service"]


def resolve_media_principal(
    credentials: HTTPAuthorizationCredentials | None = Depends(_security),
    x_internal_auth: str | None = Header(default=None, alias="X-Internal-Auth"),
    x_internal_service: str | None = Header(default=None, alias="X-Internal-Service"),
    x_tenant_id: str | None = Header(default=None, alias="X-Tenant-Id"),
) -> MediaPrincipal:
    """FastAPI dependency: internal-service credential first (a presented
    ``X-Internal-Auth`` that fails verification is a 401 — never a fall
    through to the weaker path), else the bearer JWT. Both must yield a
    tenant."""
    if x_internal_auth is not None:
        caller = require_internal_service(
            x_internal_auth=x_internal_auth, x_internal_service=x_internal_service
        )
        try:
            tenant = require_tenant_budget(x_tenant_id, purpose=TRANSCRIBE_PURPOSE)
        except TenantBudgetRequired as exc:
            raise HTTPException(
                status_code=400, detail=tenant_budget_required_envelope(exc)
            ) from exc
        return MediaPrincipal(tenant_id=tenant, actor=f"service:{caller}", kind="service")

    claims = require_auth(credentials)
    try:
        tenant = require_tenant_budget(claims.tenant_id, purpose=TRANSCRIBE_PURPOSE)
    except TenantBudgetRequired as exc:
        raise HTTPException(
            status_code=403,
            detail=tenant_budget_required_envelope(exc, code="tenant-scope-violation"),
        ) from exc
    return MediaPrincipal(tenant_id=tenant, actor=f"user:{claims.sub}", kind="user")


class TranscribeRequest(BaseModel):
    session_id: str | None = Field(None, max_length=64)
    turn_id: str | None = Field(None, max_length=160)
    capture_generation: str | None = Field(None, max_length=64)

    audio_base64: str = Field(
        ...,
        description="Base64-encoded audio bytes",
        max_length=MAX_BASE64_CHARS,
    )
    mime_type: str = Field(
        "audio/webm",
        description="MIME type of the audio clip",
        max_length=128,
    )
    locale: str | None = Field(
        None,
        description="BCP-47 locale hint, e.g. 'en-US', 'es-ES'",
        max_length=16,
    )


class TranscribeResponse(BaseModel):
    transcript: str
    language: str | None = None
    model: str
    duration_ms: int | None = None


def _ext_from_mime(mime_type: str) -> str:
    mt = (mime_type or "").lower()
    if "webm" in mt:
        return "webm"
    if "ogg" in mt:
        return "ogg"
    if "mp4" in mt or "m4a" in mt:
        return "m4a"
    if "wav" in mt:
        return "wav"
    if "mpeg" in mt or "mp3" in mt:
        return "mp3"
    return "webm"


def _normalize_locale(locale: str | None) -> str | None:
    if not locale:
        return None
    # Whisper expects ISO-639-1 (two-letter) language codes
    return locale.split("-")[0].split("_")[0].lower()[:2] or None


def _transcript_text(response: object) -> str:
    text = getattr(response, "text", None)
    if not text and isinstance(response, dict):
        text = response.get("text")
    return (text or "").strip() if isinstance(text, str) else ""


def _reported_duration(response: object) -> float | None:
    """Provider-reported audio duration (seconds) when the response carries
    one (``verbose_json`` shapes do); None otherwise — the gateway then
    charges from the conservative byte-based estimate."""
    value = getattr(response, "duration", None)
    if value is None and isinstance(response, dict):
        value = response.get("duration")
    try:
        seconds = float(value) if value is not None else None
    except (TypeError, ValueError):
        return None
    return seconds if seconds is not None and seconds > 0 else None


@router.post("/transcribe", response_model=TranscribeResponse)
async def transcribe(
    req: TranscribeRequest,
    principal: MediaPrincipal = Depends(resolve_media_principal),
    authorization: str | None = Header(default=None),
    learner_authorization: str | None = Header(default=None, alias="X-Aivo-Learner-Authorization"),
) -> TranscribeResponse:
    # B08: every transcription model here is a hosted vendor; refuse before
    # the capture-policy round trip or any decoding.
    refuse_hosted_media("transcription")

    async def capture_policy_check():
        return await require_capture_upload(tenant_id=principal.tenant_id, authorization=learner_authorization if principal.kind == "service" else authorization,
            session_id=req.session_id, turn_id=req.turn_id, generation=req.capture_generation, locale=req.locale, allow_legacy=True)
    await capture_policy_check()
    logger.info("transcribe capture authorized kind=%s", principal.kind)
    try:
        audio_bytes = base64.b64decode(req.audio_base64, validate=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid base64 audio: {exc}") from exc

    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio payload")
    if len(audio_bytes) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Audio clip exceeds 5MB limit")

    ext = _ext_from_mime(req.mime_type)
    language = _normalize_locale(req.locale)
    file_tuple = (f"speech.{ext}", audio_bytes, req.mime_type or f"audio/{ext}")

    async def _attempt(model: str) -> MediaOutput:
        kwargs: dict = {"model": model, "file": file_tuple}
        if language:
            kwargs["language"] = language
        response = await litellm.atranscription(**kwargs)
        text = _transcript_text(response)
        if not text:
            logger.info("Whisper model %s returned empty transcript", model)
        return MediaOutput(
            text=text, duration_seconds=_reported_duration(response), language=language
        )

    try:
        result = await run_governed_media_call(
            modality="transcription",
            tenant_id=principal.tenant_id,
            purpose=TRANSCRIBE_PURPOSE,
            models=WHISPER_MODEL_PRIORITY,
            attempt=_attempt,
            input_bytes=len(audio_bytes),
        )
    except BudgetExceeded as exc:
        raise HTTPException(status_code=429, detail=quota_exhausted_envelope(exc)) from exc
    except MediaEgressFailed as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Transcription unavailable: {exc.last_error}",
        ) from exc

    await capture_policy_check()  # Revocation/turn change during transcription discards the result.
    return TranscribeResponse(
        transcript=result.output.text or "",
        language=language,
        model=result.model,
        duration_ms=result.duration_ms,
    )

