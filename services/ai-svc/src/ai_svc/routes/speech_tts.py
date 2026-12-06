"""Owned TTS synthesis endpoint for WS7 explainer narration (`POST /api/ai/v1/speech/synthesize`).

Delegates exclusively to `ai_svc.services.owned_media.invoke_owned_media(modality="speech")`
so every narration clip flows through the governed model-serving gateway (`aivo-tts`) with
child-safety text screening, tenant budget enforcement, and RIFF/WAVE binary validation.
"""

from __future__ import annotations

import base64
import logging
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

from ..auth import require_internal_service
from ..services.media_gateway import MediaEgressFailed
from ..services.owned_media import invoke_owned_media

logger = logging.getLogger("ai-svc.speech_tts")

router = APIRouter(
    prefix="/api/ai/v1/speech",
    tags=["speech-tts"],
    dependencies=[Depends(require_internal_service)],
)

_ALLOWED_VOICES = frozenset({"buddy-gentle", "buddy-warm", "buddy-friendly", "buddy-steady"})


class _SpeechSynthesizeRequest(BaseModel):
    text: str | None = Field(default=None, min_length=1, max_length=4000)
    prompt: str | None = Field(default=None, min_length=1, max_length=4000)
    language: str = Field(default="en", min_length=2, max_length=16)
    voice: str = Field(default="buddy-warm", min_length=1, max_length=64)
    slowTalk: bool = False
    purpose: str = Field(default="explainer_narration", max_length=64)


class _SpeechSynthesizeResponse(BaseModel):
    audioBase64: str
    mimeType: str = "audio/wav"
    engine: str = "aivo-tts"
    voice: str
    language: str
    provider: str = "owned_tts"


@router.post("/synthesize", response_model=_SpeechSynthesizeResponse)
async def _synthesize_speech(
    body: _SpeechSynthesizeRequest,
    x_tenant_id: str | None = Header(default=None, alias="X-Tenant-Id"),
) -> dict[str, Any]:
    utterance = (body.text or body.prompt or "").strip()
    if not utterance:
        raise HTTPException(status_code=422, detail="text is required")
    voice = body.voice if body.voice in _ALLOWED_VOICES else "buddy-warm"
    locale = body.language.strip().lower().split("-")[0] or "en"
    try:
        result = await invoke_owned_media(
            modality="speech",
            tenant_id=x_tenant_id or "system-explainer",
            purpose=body.purpose,
            text=utterance,
            locale=locale,
            voice=voice,
            slow_talk=body.slowTalk,
        )
    except MediaEgressFailed as exc:
        reason = str(exc.last_error) if exc.last_error is not None else str(exc)
        logger.warning(
            "owned_tts_refused",
            extra={"language": locale, "voice": voice, "reason": reason},
        )
        raise HTTPException(
            status_code=503,
            detail={"code": "owned_tts_unavailable", "reason": reason},
        ) from exc

    audio_bytes = result.output.audio_bytes or b""
    if not audio_bytes:
        raise HTTPException(
            status_code=503,
            detail={"code": "owned_tts_empty_audio"},
        )
    language = result.output.language
    if not language:
        raise HTTPException(status_code=503, detail={"code": "owned_tts_language_unverified"})
    return {
        "audioBase64": base64.b64encode(audio_bytes).decode("ascii"),
        "mimeType": result.output.mime_type or "audio/wav",
        "engine": "aivo-tts",
        "voice": voice,
        "language": language,
        "provider": "owned_tts",
    }
