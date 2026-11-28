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

from ..services.hosted_vendor_window import UNTIL_ENV, hosted_vendors_permitted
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


class OwnedSTT:
    name = "aivo-asr"

    async def transcribe(
        self, audio_bytes: bytes, *, mime_type="audio/webm", locale=None, tenant_id=None
    ):
        from ..services.owned_media import invoke_owned_media

        result = await invoke_owned_media(
            modality="transcription",
            tenant_id=tenant_id,
            purpose=SPEECH_BUDDY_STT_PURPOSE,
            audio_bytes=audio_bytes,
            mime_type=mime_type,
            locale=locale or "en",
        )
        return STTResult(
            transcript=result.output.text or "",
            language=locale,
            model=result.model,
            duration_ms=result.duration_ms,
        )


def get_default_stt() -> STTAdapter:
    """Pick STT adapter based on env; production must use real transcription."""
    provider = (os.environ.get("SPEECH_BUDDY_STT_PROVIDER") or "mock").lower()
    if provider == "owned":
        return OwnedSTT()
    if provider == "whisper" and not hosted_vendors_permitted():
        raise RuntimeError(
            f"SPEECH_BUDDY_STT_PROVIDER=owned is required in production outside a hosted-vendor test window ({UNTIL_ENV})"
        )
    if provider == "whisper":
        return WhisperSTT()
    if os.environ.get("NODE_ENV") == "production" or os.environ.get("ENV") == "production":
        raise RuntimeError(
            "SPEECH_BUDDY_STT_PROVIDER=owned is required in production; mock STT is forbidden"
        )
    return MockSTT()


__all__ = [
    "SPEECH_BUDDY_STT_PURPOSE",
    "MockSTT",
    "STTAdapter",
    "STTResult",
    "WhisperSTT",
    "get_default_stt",
]
