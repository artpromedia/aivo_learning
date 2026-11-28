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

from ..services.hosted_vendor_window import UNTIL_ENV, hosted_vendors_permitted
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


class OwnedTTS:
    name = "aivo-tts"

    async def synthesize(
        self, text: str, *, age_band, slow_talk=False, locale="en", tenant_id=None
    ):
        from ..services.owned_media import invoke_owned_media

        result = await invoke_owned_media(
            modality="speech",
            tenant_id=tenant_id,
            purpose=SPEECH_BUDDY_TTS_PURPOSE,
            text=text,
            locale=locale,
            voice=VOICE_PRESETS[age_band],
            slow_talk=slow_talk,
        )
        return TTSResult(
            audio_bytes=result.output.audio_bytes or b"",
            mime_type="audio/wav",
            voice=VOICE_PRESETS[age_band],
            wpm=SLOW_TALK_WPM if slow_talk else DEFAULT_WPM,
            model=result.model,
        )


class TTSConfigurationError(RuntimeError):
    """Startup configuration error for Speech Buddy TTS provider routing."""


_PRODUCTION_ENV_KEYS = ("NODE_ENV", "ENV", "AIVO_ENV", "APP_ENV", "ENVIRONMENT", "DEPLOY_ENV")


def validate_tts_startup_config(env: dict[str, str] | None = None) -> str:
    """Validate Speech Buddy TTS provider configuration at service startup.

    Fails fast with :class:`TTSConfigurationError` instead of deferring a broken
    configuration until the first child turn hits ``OwnedTTS.synthesize``:
      * ``SPEECH_BUDDY_TTS_PROVIDER=owned`` requires ``aivo-tts`` in
        ``AIVO_SELF_HOSTED_MODELS`` and an ``AIVO_MODEL_GATEWAY_URL`` binding.
      * In production, ``owned`` is permitted; ``openai`` only inside a dated
        hosted-vendor test window (``AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL``) and
        with ``OPENAI_API_KEY``; ``mock`` is always refused.
      * Outside production, ``openai`` requires ``OPENAI_API_KEY``, and ``mock``
        remains allowed for local dev and unit tests.
    """
    from ..services.owned_media import owned_media_binding_issues

    e = os.environ if env is None else env
    raw_provider = (e.get("SPEECH_BUDDY_TTS_PROVIDER") or "").strip().lower()
    provider = raw_provider or "mock"
    prod_like = any(
        (e.get(k) or "").strip().lower() in {"production", "prod"} for k in _PRODUCTION_ENV_KEYS
    )

    if provider not in {"owned", "openai", "mock"}:
        raise TTSConfigurationError(
            f"Unknown SPEECH_BUDDY_TTS_PROVIDER={provider!r}; expected one of 'owned', 'openai', 'mock'"
        )
    if provider == "owned":
        issues = owned_media_binding_issues("speech", env=e)
        if issues:
            raise TTSConfigurationError(
                "SPEECH_BUDDY_TTS_PROVIDER=owned cannot start without a bound aivo-tts route: "
                + "; ".join(issues)
            )
        return provider
    if prod_like and provider == "openai" and hosted_vendors_permitted(e):
        if not (e.get("OPENAI_API_KEY") or "").strip():
            raise TTSConfigurationError("SPEECH_BUDDY_TTS_PROVIDER=openai requires OPENAI_API_KEY")
        return provider
    if prod_like:
        raise TTSConfigurationError(
            f"SPEECH_BUDDY_TTS_PROVIDER=owned is required in production; {provider!r} TTS is forbidden"
            + (
                f" outside a hosted-vendor test window ({UNTIL_ENV})"
                if provider == "openai"
                else ""
            )
        )
    if provider == "openai" and not (e.get("OPENAI_API_KEY") or "").strip():
        raise TTSConfigurationError("SPEECH_BUDDY_TTS_PROVIDER=openai requires OPENAI_API_KEY")
    return provider


def get_default_tts() -> TTSAdapter:
    provider = (os.environ.get("SPEECH_BUDDY_TTS_PROVIDER") or "mock").lower()
    if provider == "owned":
        return OwnedTTS()
    if provider == "openai" and not hosted_vendors_permitted():
        raise TTSConfigurationError(
            f"SPEECH_BUDDY_TTS_PROVIDER=owned is required in production outside a hosted-vendor test window ({UNTIL_ENV})"
        )
    if provider == "openai":
        return LitellmTTS()
    if os.environ.get("NODE_ENV") == "production" or os.environ.get("ENV") == "production":
        raise TTSConfigurationError(
            "SPEECH_BUDDY_TTS_PROVIDER=owned is required in production; mock TTS is forbidden"
        )
    return MockTTS()


__all__ = [
    "DEFAULT_WPM",
    "SLOW_TALK_WPM",
    "SPEECH_BUDDY_TTS_PURPOSE",
    "VOICE_PRESETS",
    "LitellmTTS",
    "MockTTS",
    "OwnedTTS",
    "TTSAdapter",
    "TTSConfigurationError",
    "TTSResult",
    "VoicePreset",
    "get_default_tts",
    "validate_tts_startup_config",
]
