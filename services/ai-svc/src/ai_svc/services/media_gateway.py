"""Governed hosted-MEDIA egress (CC-07 follow-up, NEW-AI-SVC-MEDIA-PATHS-UNGOVERNED).

Every learner-audio / text-to-speech / picture call that leaves ai-svc for a
hosted provider goes through :func:`run_governed_media_call`, which applies
the SAME governance the LLM routes get from ``llm_gateway``:

1. a verified tenant is REQUIRED before any byte leaves the process
   (:class:`~.budget_caps.TenantBudgetRequired` otherwise — there is no
   system budget to fall back on, and no tenant is ever invented);
2. the per-tenant daily budget ledger is pre-flight checked and, after a
   successful call, charged with a conservative cost estimate (rounded UP,
   never below one cent — an under-count is the failure mode that lets a
   tenant overspend before the cap trips);
3. a routing receipt is emitted through the one receipt writer
   (:func:`~.routing_receipts.emit_routing_receipt`) binding the served
   provider/model, the attempted chain with per-model outcomes, the
   modality, and BYTE COUNTS — never the audio/image payload. A transcript
   is bound the way an LLM answer is: by its SHA-256, never its text. Binary
   outputs (audio, PNG) are bound by size only.

This module deliberately does NOT import the hosted-provider client library:
the allowlisted modules (``routes/transcribe.py``, ``speech_buddy/stt.py``,
``speech_buddy/tts.py``, ``services/image_generator.py``) keep the provider
call and hand it in as ``attempt(model)``; the gateway owns everything
around it. ``scripts/check-no-hosted-sdk-imports.mjs`` pins that boundary.
"""

from __future__ import annotations

import contextvars
import json
import logging
import math
import os
import time
from collections.abc import Awaitable, Callable, Mapping, Sequence
from dataclasses import dataclass
from typing import Any, Literal

from ..log_redaction import hash_stable_id
from .budget_caps import get_ledger, require_tenant_budget
from .hosted_vendor_window import hosted_vendors_permitted
from .routing_receipts import emit_routing_receipt

logger = logging.getLogger("ai-svc.media_gateway")

_media_learner: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "aivo_media_learner", default=None
)

MediaModality = Literal["transcription", "speech", "image_generation"]
MEDIA_MODALITIES: tuple[MediaModality, ...] = ("transcription", "speech", "image_generation")

#: Receipt template label / prompt_version stamped on every media receipt.
#: The receipt's ``prompt_sha256`` is the hash of ``<label>:<modality>:<purpose>``
#: — a versioned template identity, exactly as the LLM path hashes its
#: system-prompt template, and never learner content.
MEDIA_RECEIPT_VERSION = "media-receipt/v1"

#: Hosted transcription chain (order = preference). Mirrors the historical
#: ``routes/transcribe.py`` chain so behaviour is unchanged; the gateway now
#: records every attempt and its outcome.
STT_MODEL_PRIORITY: tuple[str, ...] = ("whisper-1", "groq/whisper-large-v3")

# Published list prices, encoded as CENTS so the ledger (integer cents) is
# charged conservatively. Override per model with
# ``AIVO_STT_COST_CENTS_PER_MINUTE_<MODEL>`` / ``AIVO_TTS_COST_CENTS_PER_1K_CHARS_<MODEL>``
# (model uppercased, non-alphanumerics → ``_``) when pricing moves.
STT_COST_CENTS_PER_MINUTE: dict[str, float] = {
    "whisper-1": 0.6,  # $0.006 / minute
    "groq/whisper-large-v3": 0.185,  # $0.111 / hour
    "groq/whisper-large-v3-turbo": 0.067,  # $0.04 / hour
}
TTS_COST_CENTS_PER_1K_CHARS: dict[str, float] = {
    "tts-1": 1.5,  # $15 / 1M chars
    "tts-1-hd": 3.0,  # $30 / 1M chars
    "gpt-4o-mini-tts": 1.5,
}
#: Unpriced models bill at the DEAREST known rate of their modality — an
#: unknown model must never under-count (mirrors the LLM gateway's loud
#: placeholder, but errs high instead of low because media has no usage
#: object to correct against).
_STT_FALLBACK_CENTS_PER_MINUTE = max(STT_COST_CENTS_PER_MINUTE.values())
_TTS_FALLBACK_CENTS_PER_1K_CHARS = max(TTS_COST_CENTS_PER_1K_CHARS.values())

#: Audio duration is not known from bytes without decoding, and providers
#: bill per second of audio. When the provider does not report a duration
#: the gateway estimates seconds from the byte count at a deliberately LOW
#: assumed bitrate (fewer bytes per second ⇒ MORE billed seconds), so the
#: estimate over-charges rather than under-charges. Opus voice clips run
#: ~3 KB/s; 2 KB/s is the conservative floor. Override with
#: ``AIVO_STT_ASSUMED_BYTES_PER_SECOND``.
DEFAULT_STT_ASSUMED_BYTES_PER_SECOND = 2000


def _env_override(name: str) -> float | None:
    raw = os.environ.get(name, "").strip()
    if not raw:
        return None
    try:
        value = float(raw)
    except ValueError:
        logger.warning("%s=%r is not a number; ignoring override", name, raw)
        return None
    return value if value >= 0 else None


def _model_env_key(model: str) -> str:
    return "".join(ch if ch.isalnum() else "_" for ch in model).upper()


def provider_for(model: str) -> str:
    """Provider label for a media model id: the ``<provider>/`` prefix when
    present (LiteLLM convention, e.g. ``groq/whisper-large-v3``), otherwise
    ``openai`` — the default provider for the bare OpenAI model ids
    (``whisper-1``, ``tts-1``, ``dall-e-3``, ``gpt-image-1``)."""
    if model.startswith("aivo-"):
        return "aivo-owned"
    head, sep, _rest = model.partition("/")
    return head if sep else "openai"


def assumed_stt_bytes_per_second() -> float:
    override = _env_override("AIVO_STT_ASSUMED_BYTES_PER_SECOND")
    if override is not None and override > 0:
        return override
    return float(DEFAULT_STT_ASSUMED_BYTES_PER_SECOND)


def estimate_transcription_cost_cents(
    model: str, *, input_bytes: int, duration_seconds: float | None = None
) -> int:
    """Conservative integer-cent charge for one transcription call.

    Uses the provider-reported duration when available, else the byte-based
    over-estimate. Always at least 1 cent for a call that egressed audio.
    """
    rate = _env_override(f"AIVO_STT_COST_CENTS_PER_MINUTE_{_model_env_key(model)}")
    if rate is None:
        rate = STT_COST_CENTS_PER_MINUTE.get(model, _STT_FALLBACK_CENTS_PER_MINUTE)
    if duration_seconds is not None and duration_seconds > 0:
        seconds = float(duration_seconds)
    else:
        seconds = max(0, int(input_bytes)) / assumed_stt_bytes_per_second()
    return max(1, math.ceil(seconds / 60.0 * rate))


def estimate_speech_cost_cents(model: str, *, input_chars: int) -> int:
    """Conservative integer-cent charge for one text-to-speech call."""
    rate = _env_override(f"AIVO_TTS_COST_CENTS_PER_1K_CHARS_{_model_env_key(model)}")
    if rate is None:
        rate = TTS_COST_CENTS_PER_1K_CHARS.get(model, _TTS_FALLBACK_CENTS_PER_1K_CHARS)
    return max(1, math.ceil(max(0, int(input_chars)) / 1000.0 * rate))


class MediaEgressFailed(Exception):
    """Every model in the chain failed; ``route`` carries the attempted chain
    (model + outcome + error class per attempt — never payload)."""

    def __init__(self, modality: str, route: list[dict[str, Any]], last_error: Exception | None):
        self.modality = modality
        self.route = route
        self.last_error = last_error
        reason = type(last_error).__name__ if last_error is not None else "no_models"
        super().__init__(f"{modality}: all providers failed (last: {reason})")


@dataclass(frozen=True)
class MediaOutput:
    """What a provider attempt hands back to the gateway.

    Exactly one of ``text`` / ``audio_bytes`` / ``image_bytes`` is meaningful
    per modality; ``duration_seconds`` is the provider-reported audio length
    when it exposes one (used for the ledger charge instead of the estimate).
    """

    text: str | None = None
    audio_bytes: bytes | None = None
    image_bytes: bytes | None = None
    duration_seconds: float | None = None
    language: str | None = None
    mime_type: str | None = None

    @property
    def output_bytes(self) -> int:
        if self.audio_bytes is not None:
            return len(self.audio_bytes)
        if self.image_bytes is not None:
            return len(self.image_bytes)
        if self.text is not None:
            return len(self.text.encode("utf-8"))
        return 0


@dataclass(frozen=True)
class MediaResult:
    modality: str
    model: str
    provider: str
    receipt_id: str
    cost_cents: int
    input_bytes: int
    input_chars: int
    output_bytes: int
    duration_ms: int
    output: MediaOutput


AttemptFn = Callable[[str], Awaitable[MediaOutput]]


def _route_entry(
    *,
    model: str,
    modality: str,
    outcome: str,
    input_bytes: int,
    input_chars: int,
    output_bytes: int = 0,
    error: str | None = None,
) -> dict[str, Any]:
    entry: dict[str, Any] = {
        "model": model,
        "outcome": outcome,
        "modality": modality,
        "provider": provider_for(model),
        "input_bytes": int(input_bytes),
        "input_chars": int(input_chars),
        "output_bytes": int(output_bytes),
    }
    if error:
        entry["error"] = error
    return entry


def emit_media_receipt(
    *,
    modality: str,
    purpose: str,
    tenant_id: str,
    requested_model: str | None,
    served_model: str,
    route: list[dict[str, Any]],
    cost_cents: int,
    response_text: str = "",
) -> str:
    """Emit the routing receipt for a served media call through the ONE
    receipt writer, plus a structured ``media_egress`` log line.

    ``response_text`` is hashed by the receipt writer (transcripts); binary
    outputs pass ``""`` and are bound by the byte counts in ``route``.
    """
    if modality not in MEDIA_MODALITIES:
        raise ValueError(f"unknown media modality: {modality!r}")
    receipt_id = emit_routing_receipt(
        tenant_id=tenant_id,
        requested_model=requested_model,
        served_model=served_model,
        route=route,
        system_prompt=f"{MEDIA_RECEIPT_VERSION}:{modality}:{purpose}",
        response_content=response_text or "",
        prompt_tokens=0,
        completion_tokens=0,
        cost_cents=cost_cents,
        cache_hit=False,
        prompt_version=MEDIA_RECEIPT_VERSION,
    )
    served = next((r for r in route if r.get("outcome") == "served"), None)
    logger.info(
        json.dumps(
            {
                "event": "media_egress",
                "receipt_id": receipt_id,
                "modality": modality,
                "purpose": purpose,
                "provider": provider_for(served_model),
                "model": served_model,
                "tenant_scope": hash_stable_id(tenant_id),
                "input_bytes": int(served.get("input_bytes", 0)) if served else 0,
                "input_chars": int(served.get("input_chars", 0)) if served else 0,
                "output_bytes": int(served.get("output_bytes", 0)) if served else 0,
                "cost_cents": cost_cents,
                "attempts": len(route),
            }
        )
    )
    return receipt_id


def _cost_for(
    modality: str, model: str, *, input_bytes: int, input_chars: int, output: MediaOutput
) -> int:
    if modality == "transcription":
        return estimate_transcription_cost_cents(
            model, input_bytes=input_bytes, duration_seconds=output.duration_seconds
        )
    if modality == "speech":
        return estimate_speech_cost_cents(model, input_chars=input_chars)
    raise ValueError(
        f"run_governed_media_call does not price {modality!r} — image generation "
        "keeps its own per-image ledger charge and calls emit_media_receipt"
    )


def bind_media_learner(learner_id: str | None) -> None:
    """Bind the learner whose consent governs hosted media calls in this task."""
    _media_learner.set(learner_id or None)


def hosted_media_enabled(modality: str, env: Mapping[str, str] | None = None) -> bool:
    """True only when an operator explicitly picked the hosted speech provider
    for this modality and the hosted-vendor window permits it."""
    e = os.environ if env is None else env
    if modality == "speech":
        chosen = (e.get("SPEECH_BUDDY_TTS_PROVIDER") or "").strip().lower() == "openai"
    elif modality == "transcription":
        chosen = (e.get("SPEECH_BUDDY_STT_PROVIDER") or "").strip().lower() == "whisper"
    else:
        chosen = False
    return chosen and hosted_vendors_permitted(e)


async def run_governed_media_call(
    *,
    modality: MediaModality,
    tenant_id: str | None,
    purpose: str,
    models: Sequence[str],
    attempt: AttemptFn,
    input_bytes: int = 0,
    input_chars: int = 0,
    requested_model: str | None = None,
) -> MediaResult:
    """Run one hosted media call under tenant budget + receipt governance.

    Refused (``owned_media_unavailable``) unless the operator explicitly chose
    the hosted provider for this modality (``SPEECH_BUDDY_TTS_PROVIDER=openai``
    / ``SPEECH_BUDDY_STT_PROVIDER=whisper``) and the hosted-vendor window
    permits it (production: time-boxed). A model label supplied by a caller
    can never authorize the callback on its own.

    Order of operations is the safety property: the tenant is required and
    the ledger pre-flight checked BEFORE ``attempt`` is invoked for the first
    model, so no learner byte leaves the process unattributed or over cap.
    """
    if modality not in ("transcription", "speech"):
        raise ValueError(f"run_governed_media_call does not serve {modality!r}")
    tenant = require_tenant_budget(tenant_id, purpose=purpose)
    if not hosted_media_enabled(modality):
        raise MediaEgressFailed(modality, [], RuntimeError("owned_media_unavailable"))
    # Hosted speech carries a child's voice or tutoring text, so it needs the
    # same guardian third_party_ai consent as hosted text. No bound learner
    # (or no consent) fails closed.
    learner_id = _media_learner.get()
    from .third_party_ai_permission import has_third_party_ai_permission

    if not learner_id or not await has_third_party_ai_permission(tenant, learner_id):
        raise MediaEgressFailed(modality, [], RuntimeError("third_party_ai_permission_missing"))
    await get_ledger().check(tenant)

    chain = [m for m in models if m]
    route: list[dict[str, Any]] = []
    last_error: Exception | None = None
    for model in chain:
        started = time.perf_counter()
        try:
            output = await attempt(model)
        except Exception as exc:  # provider error → next model, recorded
            logger.warning("media %s model %s failed: %s", modality, model, type(exc).__name__)
            route.append(
                _route_entry(
                    model=model,
                    modality=modality,
                    outcome="error",
                    input_bytes=input_bytes,
                    input_chars=input_chars,
                    error=type(exc).__name__,
                )
            )
            last_error = exc
            continue
        duration_ms = int((time.perf_counter() - started) * 1000)
        cost_cents = _cost_for(
            modality, model, input_bytes=input_bytes, input_chars=input_chars, output=output
        )
        await get_ledger().record(tenant, cost_cents)
        route.append(
            _route_entry(
                model=model,
                modality=modality,
                outcome="served",
                input_bytes=input_bytes,
                input_chars=input_chars,
                output_bytes=output.output_bytes,
            )
        )
        receipt_id = emit_media_receipt(
            modality=modality,
            purpose=purpose,
            tenant_id=tenant,
            requested_model=requested_model,
            served_model=model,
            route=route,
            cost_cents=cost_cents,
            response_text=output.text or "",
        )
        return MediaResult(
            modality=modality,
            model=model,
            provider=provider_for(model),
            receipt_id=receipt_id,
            cost_cents=cost_cents,
            input_bytes=input_bytes,
            input_chars=input_chars,
            output_bytes=output.output_bytes,
            duration_ms=duration_ms,
            output=output,
        )

    logger.error(
        json.dumps(
            {
                "event": "media_egress_failed",
                "modality": modality,
                "purpose": purpose,
                "tenant_scope": hash_stable_id(tenant),
                "route": route,
            }
        )
    )
    raise MediaEgressFailed(modality, route, last_error)


__all__ = [
    "DEFAULT_STT_ASSUMED_BYTES_PER_SECOND",
    "MEDIA_MODALITIES",
    "MEDIA_RECEIPT_VERSION",
    "STT_COST_CENTS_PER_MINUTE",
    "STT_MODEL_PRIORITY",
    "TTS_COST_CENTS_PER_1K_CHARS",
    "AttemptFn",
    "MediaEgressFailed",
    "MediaModality",
    "MediaOutput",
    "MediaResult",
    "bind_media_learner",
    "emit_media_receipt",
    "estimate_speech_cost_cents",
    "estimate_transcription_cost_cents",
    "provider_for",
    "run_governed_media_call",
]
