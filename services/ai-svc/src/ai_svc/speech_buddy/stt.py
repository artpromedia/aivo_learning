"""STT adapter surface with deterministic test and live Whisper providers.

Real production deployments wire ``WhisperSTT`` through litellm (see
``routes/transcribe.py``). The default in tests is ``MockSTT`` so the
suite runs offline and the safety/orchestrator paths can be exercised
end-to-end on text we control.

Audio buffers are never written to disk by any adapter in this module.
The orchestrator deletes the bytes object after STT returns; see the
``test_no_raw_audio_persisted`` test.

CC-07 follow-up: ``WhisperSTT`` egresses learner audio to a hosted provider,
so it runs through ``services/media_gateway.run_governed_media_call`` — the
session's tenant is REQUIRED (``tenant_id`` keyword, passed by the
orchestrator), the tenant budget ledger is checked/charged, and a routing
receipt is emitted. ``MockSTT`` accepts the same keyword and ignores it.
"""

from __future__ import annotations

import logging
import os
import time
from dataclasses import dataclass
from typing import Protocol

from ..services.ai_errors import ProcessorUnavailable
from ..services.inference_policy import self_hosted_only
from ..services.media_gateway import MediaOutput, run_governed_media_call

logger = logging.getLogger("ai-svc.speech_buddy.stt")

SPEECH_BUDDY_STT_PURPOSE = "speech-buddy-stt"


@dataclass(frozen=True)
class STTResult:
    transcript: str
    language: str | None
    model: str
    duration_ms: int


class STTAdapter(Protocol):
    name: str

    async def transcribe(
        self,
        audio_bytes: bytes,
        *,
        mime_type: str = "audio/webm",
        locale: str | None = None,
        tenant_id: str | None = None,
    ) -> STTResult: ...


class MockSTT:
    """Deterministic STT: treats audio bytes as UTF-8 text (test default)."""

    name = "mock-stt"

    async def transcribe(
        self,
        audio_bytes: bytes,
        *,
        mime_type: str = "audio/webm",
        locale: str | None = None,
        tenant_id: str | None = None,
    ) -> STTResult:
        # The test suite passes UTF-8 strings as "audio" so we can drive
        # the orchestrator deterministically. Real audio bytes would also
        # work — they'd just decode to garbage that the safety filter
        # would route as "uninteresting" → no flag.
        try:
            text = audio_bytes.decode("utf-8")
        except UnicodeDecodeError:
            text = ""
        return STTResult(transcript=text.strip(), language=locale, model=self.name, duration_ms=10)


class WhisperSTT:
    """litellm/Whisper-backed STT — opt-in via SPEECH_BUDDY_STT_PROVIDER=whisper."""

    name = "whisper-1"

    async def transcribe(
        self,
        audio_bytes: bytes,
        *,
        mime_type: str = "audio/webm",
        locale: str | None = None,
        tenant_id: str | None = None,
    ) -> STTResult:
        try:
            import litellm
        except Exception as exc:
            raise RuntimeError("litellm not available for WhisperSTT") from exc
        ext = "webm" if "webm" in mime_type else mime_type.rsplit("/", maxsplit=1)[-1] or "webm"
        file_tuple = (f"speech.{ext}", audio_bytes, mime_type)
        kwargs: dict = {"model": self.name, "file": file_tuple}
        if locale:
            kwargs["language"] = locale.split("-")[0][:2].lower()

        async def _attempt(model: str) -> MediaOutput:
            resp = await litellm.atranscription(**{**kwargs, "model": model})
            raw = getattr(resp, "text", None)
            if not raw and isinstance(resp, dict):
                raw = resp.get("text")
            duration = getattr(resp, "duration", None)
            if duration is None and isinstance(resp, dict):
                duration = resp.get("duration")
            try:
                seconds = float(duration) if duration is not None else None
            except (TypeError, ValueError):
                seconds = None
            return MediaOutput(
                text=(raw or "").strip() if isinstance(raw, str) else "",
                duration_seconds=seconds if seconds and seconds > 0 else None,
                language=locale,
            )

        t0 = time.perf_counter()
        # Tenant required, budget checked/charged, receipt emitted — or a
        # typed refusal / MediaEgressFailed propagates to the orchestrator.
        result = await run_governed_media_call(
            modality="transcription",
            tenant_id=tenant_id,
            purpose=SPEECH_BUDDY_STT_PURPOSE,
            models=(self.name,),
            attempt=_attempt,
            input_bytes=len(audio_bytes),
        )
        return STTResult(
            transcript=result.output.text or "",
            language=locale,
            model=result.model,
            duration_ms=int((time.perf_counter() - t0) * 1000),
        )


class UnavailableSTT:
    """B08: AIVO self-hosts no speech recognition yet. Every call answers
    ``503 {"code": "ai.processor_unavailable", "feature": "speech_buddy"}``."""

    name = "unavailable-stt"

    async def transcribe(
        self,
        audio_bytes: bytes,
        *,
        mime_type: str = "audio/webm",
        locale: str | None = None,
        tenant_id: str | None = None,
    ) -> STTResult:
        raise ProcessorUnavailable("speech_buddy")


def _production_like() -> bool:
    return os.environ.get("NODE_ENV") == "production" or os.environ.get("ENV") == "production"


def get_default_stt() -> STTAdapter:
    """Pick the STT adapter from SPEECH_BUDDY_STT_PROVIDER.

    ``none`` (the production value), or the hosted ``whisper`` provider in
    ``self_hosted_only`` mode, is :class:`UnavailableSTT`. ``mock`` is the
    dev/test default and is refused in production."""
    default = "none" if _production_like() else "mock"
    provider = (os.environ.get("SPEECH_BUDDY_STT_PROVIDER") or default).lower()
    if provider == "whisper" and not self_hosted_only():
        return WhisperSTT()
    if provider in ("none", "whisper"):
        return UnavailableSTT()
    if _production_like():
        raise RuntimeError(
            "SPEECH_BUDDY_STT_PROVIDER=mock is forbidden in production; set it to none"
        )
    return MockSTT()


__all__ = [
    "SPEECH_BUDDY_STT_PURPOSE",
    "MockSTT",
    "STTAdapter",
    "STTResult",
    "UnavailableSTT",
    "WhisperSTT",
    "get_default_stt",
]
