"""TTS adapter surface + a child-friendly mock provider.

Voice presets per age band:

  6-9   → "buddy-warm"     (warm female-presenting, slightly higher pitch)
  10-12 → "buddy-friendly" (neutral, age-appropriate energy)
  13-15 → "buddy-steady"   (calm, slightly lower pitch, less playful)

A "slow-talk" mode reduces words-per-minute to ~120 (vs ~160 default) and
inserts longer mid-sentence pauses. It is opt-in per-session — the child
toggle lives in the UI task. The orchestrator passes ``slow_talk=True``
when the planner detects the child is struggling with a turn.
"""

from __future__ import annotations

import hashlib
import logging
import os
from dataclasses import dataclass
from typing import Literal, Protocol

from ..services.ai_errors import ProcessorUnavailable
from ..services.inference_policy import self_hosted_only
from ..services.media_gateway import MediaOutput, run_governed_media_call
from .types import AgeBand

logger = logging.getLogger("ai-svc.speech_buddy.tts")

#: CC-07 follow-up: ``LitellmTTS`` egresses buddy text to a hosted provider,
#: so it runs through ``services/media_gateway.run_governed_media_call``
#: (tenant required, budget checked/charged, receipt emitted).
SPEECH_BUDDY_TTS_PURPOSE = "speech-buddy-tts"

VoicePreset = Literal["buddy-gentle", "buddy-warm", "buddy-friendly", "buddy-steady"]

VOICE_PRESETS: dict[AgeBand, VoicePreset] = {
    "3-5": "buddy-gentle",
    "6-9": "buddy-warm",
    "10-12": "buddy-friendly",
    "13-15": "buddy-steady",
}

DEFAULT_WPM = 160
SLOW_TALK_WPM = 120


@dataclass(frozen=True)
class TTSResult:
    audio_bytes: bytes
    """Caller MUST drop this reference after sending; never persist."""
    mime_type: str
    voice: VoicePreset
    wpm: int
    model: str


class TTSAdapter(Protocol):
    name: str

    async def synthesize(
        self,
        text: str,
        *,
        age_band: AgeBand,
        slow_talk: bool = False,
        locale: str = "en",
        tenant_id: str | None = None,
    ) -> TTSResult: ...


class MockTTS:
    """Deterministic TTS: returns synthetic bytes derived from the text.

    Audio bytes are a SHA-256-based stream so tests can verify
    determinism without playing audio. Non-empty for any non-empty text.
    """

    name = "mock-tts"

    async def synthesize(
        self,
        text: str,
        *,
        age_band: AgeBand,
        slow_talk: bool = False,
        locale: str = "en",
        tenant_id: str | None = None,
    ) -> TTSResult:
        voice = VOICE_PRESETS[age_band]
        wpm = SLOW_TALK_WPM if slow_talk else DEFAULT_WPM
        # Synthetic, deterministic, non-empty audio bytes.
        seed = f"{voice}|{wpm}|{locale}|{text}".encode()
        # Length proportional to text length so latency tests are
        # roughly representative; capped so tests stay fast.
        target_len = max(64, min(len(text) * 16, 4096))
        h = hashlib.sha256(seed).digest()
        audio = (h * ((target_len // len(h)) + 1))[:target_len]
        return TTSResult(
            audio_bytes=audio,
            mime_type="audio/mpeg",
            voice=voice,
            wpm=wpm,
            model=self.name,
        )


class LitellmTTS:
    """OpenAI-compatible TTS via litellm — opt-in via SPEECH_BUDDY_TTS_PROVIDER=openai.

    Keeps the surface but defers all real network calls until called.
    """

    name = "tts-1"

    async def synthesize(
        self,
        text: str,
        *,
        age_band: AgeBand,
        slow_talk: bool = False,
        locale: str = "en",
        tenant_id: str | None = None,
    ) -> TTSResult:
        try:
            import litellm
        except Exception as exc:
            raise RuntimeError("litellm not available for LitellmTTS") from exc
        voice = VOICE_PRESETS[age_band]
        # OpenAI voices: alloy / echo / fable / onyx / nova / shimmer
        openai_voice_map = {
            "buddy-gentle": "shimmer",
            "buddy-warm": "shimmer",
            "buddy-friendly": "nova",
            "buddy-steady": "echo",
        }
        speed = 0.85 if slow_talk else 1.0

        async def _attempt(model: str) -> MediaOutput:
            resp = await litellm.aspeech(
                model=model,
                input=text,
                voice=openai_voice_map[voice],
                speed=speed,
            )
            audio = getattr(resp, "content", None) or b""
            return MediaOutput(audio_bytes=bytes(audio))

        # Tenant required, budget checked/charged, receipt emitted — or a
        # typed refusal / MediaEgressFailed propagates to the orchestrator.
        result = await run_governed_media_call(
            modality="speech",
            tenant_id=tenant_id,
            purpose=SPEECH_BUDDY_TTS_PURPOSE,
            models=(self.name,),
            attempt=_attempt,
            input_chars=len(text),
        )
        return TTSResult(
            audio_bytes=result.output.audio_bytes or b"",
            mime_type="audio/mpeg",
            voice=voice,
            wpm=SLOW_TALK_WPM if slow_talk else DEFAULT_WPM,
            model=result.model,
        )


class UnavailableTTS:
    """B08: AIVO self-hosts no speech synthesis yet. Every call answers
    ``503 {"code": "ai.processor_unavailable", "feature": "speech_buddy"}``."""

    name = "unavailable-tts"

    async def synthesize(
        self,
        text: str,
        *,
        age_band: AgeBand,
        slow_talk: bool = False,
        locale: str = "en",
        tenant_id: str | None = None,
    ) -> TTSResult:
        raise ProcessorUnavailable("speech_buddy")


def _production_like() -> bool:
    return os.environ.get("NODE_ENV") == "production" or os.environ.get("ENV") == "production"


def get_default_tts() -> TTSAdapter:
    """Pick the TTS adapter from SPEECH_BUDDY_TTS_PROVIDER.

    ``none`` (the production value), or the hosted ``openai`` provider in
    ``self_hosted_only`` mode, is :class:`UnavailableTTS`. ``mock`` is the
    dev/test default and is refused in production."""
    default = "none" if _production_like() else "mock"
    provider = (os.environ.get("SPEECH_BUDDY_TTS_PROVIDER") or default).lower()
    if provider == "openai" and not self_hosted_only():
        return LitellmTTS()
    if provider in ("none", "openai"):
        return UnavailableTTS()
    if _production_like():
        raise RuntimeError(
            "SPEECH_BUDDY_TTS_PROVIDER=mock is forbidden in production; set it to none"
        )
    return MockTTS()


__all__ = [
    "DEFAULT_WPM",
    "SLOW_TALK_WPM",
    "SPEECH_BUDDY_TTS_PURPOSE",
    "VOICE_PRESETS",
    "LitellmTTS",
    "MockTTS",
    "TTSAdapter",
    "TTSResult",
    "UnavailableTTS",
    "VoicePreset",
    "get_default_tts",
]
