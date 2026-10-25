"""CC-07 follow-up — NEW-AI-SVC-MEDIA-PATHS-UNGOVERNED.

Every hosted media call (transcription, speech, image generation) must:
  * require a verified tenant BEFORE any byte leaves the process,
  * pre-flight the tenant budget ledger and charge it after success,
  * emit a routing receipt through the one receipt writer that records
    modality / provider / model / tenant / byte counts — never the payload.

The provider is stubbed everywhere; nothing here touches the network.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging

import litellm
import pytest

import ai_svc.services.image_generator as gen
from ai_svc.services import budget_caps, media_gateway, routing_receipts
from ai_svc.services.budget_caps import BudgetExceeded, TenantBudgetRequired
from ai_svc.services.media_gateway import (
    MEDIA_RECEIPT_VERSION,
    MediaEgressFailed,
    MediaOutput,
    estimate_speech_cost_cents,
    estimate_transcription_cost_cents,
    provider_for,
    run_governed_media_call,
)
from ai_svc.speech_buddy import (
    DefaultOrchestrator,
    DefaultToolset,
    EventEmitter,
    MockSTT,
    MockTTS,
    SafetyFilter,
)
from ai_svc.speech_buddy.stt import STTResult, WhisperSTT
from ai_svc.speech_buddy.tts import LitellmTTS

# B08: these pin the local ``hybrid`` (hosted-fallback) machinery; production
# behaviour (self_hosted_only) is pinned in test_self_hosted_only.py.
pytestmark = pytest.mark.usefixtures("hybrid_local")


TENANT = "tenant-media-test"
AUDIO = b"\x00\x01\x02fake-opus-bytes" * 64  # 1152 bytes, never a real recording
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


class RecordingLedger:
    def __init__(self, *, blocked: bool = False) -> None:
        self.blocked = blocked
        self.checks: list[str] = []
        self.records: list[tuple[str, int]] = []

    async def check(self, tenant_id: str) -> None:
        self.checks.append(tenant_id)
        if self.blocked:
            raise BudgetExceeded(tenant_id, 8000, 8000)

    async def record(self, tenant_id: str, cost_cents: int) -> dict:
        self.records.append((tenant_id, cost_cents))
        return {"recorded": True}


@pytest.fixture
def ledger(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    routing_receipts._reset_engine_for_tests()
    budget_caps._reset_ledger_for_tests()
    rec = RecordingLedger()
    monkeypatch.setattr(media_gateway, "get_ledger", lambda: rec)
    yield rec
    routing_receipts._reset_engine_for_tests()
    budget_caps._reset_ledger_for_tests()


def _run(coro):
    return asyncio.new_event_loop().run_until_complete(coro)


# ---------------------------------------------------------------------------
# Core gateway
# ---------------------------------------------------------------------------


def test_transcription_requires_a_tenant_before_any_egress(ledger):
    attempts: list[str] = []

    async def attempt(model: str) -> MediaOutput:
        attempts.append(model)
        return MediaOutput(text="hi")

    for empty in (None, "", "  "):
        with pytest.raises(TenantBudgetRequired):
            _run(
                run_governed_media_call(
                    modality="transcription",
                    tenant_id=empty,
                    purpose="transcribe",
                    models=("whisper-1",),
                    attempt=attempt,
                    input_bytes=len(AUDIO),
                )
            )
    assert attempts == []
    assert ledger.checks == []


def test_budget_is_checked_before_the_provider_is_called(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    blocked = RecordingLedger(blocked=True)
    monkeypatch.setattr(media_gateway, "get_ledger", lambda: blocked)
    attempts: list[str] = []

    async def attempt(model: str) -> MediaOutput:
        attempts.append(model)
        return MediaOutput(text="hi")

    with pytest.raises(BudgetExceeded):
        _run(
            run_governed_media_call(
                modality="transcription",
                tenant_id=TENANT,
                purpose="transcribe",
                models=("whisper-1",),
                attempt=attempt,
                input_bytes=len(AUDIO),
            )
        )
    assert attempts == []
    assert blocked.checks == [TENANT]


def test_served_transcription_charges_and_receipts_without_payload(ledger, caplog):
    transcript = "the cat sat on the mat"

    async def attempt(model: str) -> MediaOutput:
        return MediaOutput(text=transcript, duration_seconds=90.0, language="en")

    with caplog.at_level(logging.INFO):
        result = _run(
            run_governed_media_call(
                modality="transcription",
                tenant_id=TENANT,
                purpose="transcribe",
                models=("whisper-1", "groq/whisper-large-v3"),
                attempt=attempt,
                input_bytes=len(AUDIO),
            )
        )
    # 90 s at 0.6 ¢/min → 0.9 ¢ → rounded UP to 1 ¢ and charged.
    assert result.cost_cents == 1
    assert ledger.checks == [TENANT]
    assert ledger.records == [(TENANT, 1)]
    assert result.model == "whisper-1" and result.provider == "openai"
    assert result.output.text == transcript

    receipt = routing_receipts.lookup_receipt(result.receipt_id)
    assert receipt is not None
    assert receipt["tenant_id"] == TENANT
    assert receipt["served_model"] == "whisper-1"
    assert receipt["prompt_version"] == MEDIA_RECEIPT_VERSION
    assert receipt["cost_cents"] == 1
    served = receipt["route"][0]
    assert served["outcome"] == "served"
    assert served["modality"] == "transcription"
    assert served["provider"] == "openai"
    assert served["input_bytes"] == len(AUDIO)
    assert served["output_bytes"] == len(transcript.encode())

    # Neither the receipt nor any log line carries the audio or the transcript
    # — the transcript is bound by hash only, exactly like an LLM answer.
    everything = json.dumps(receipt) + "\n" + "\n".join(r.getMessage() for r in caplog.records)
    assert transcript not in everything
    assert AUDIO.hex() not in everything
    assert TENANT not in "\n".join(
        r.getMessage() for r in caplog.records if "media_egress" in r.getMessage()
    )
    receipt_lines = [
        r.getMessage() for r in caplog.records if '"event": "routing_receipt"' in r.getMessage()
    ]
    assert receipt_lines
    logged = json.loads(receipt_lines[-1])
    assert logged["response_sha256"] == hashlib.sha256(transcript.encode()).hexdigest()
    assert (
        logged["prompt_sha256"]
        == hashlib.sha256(f"{MEDIA_RECEIPT_VERSION}:transcription:transcribe".encode()).hexdigest()
    )


def test_fallback_chain_records_the_failed_attempt(ledger):
    async def attempt(model: str) -> MediaOutput:
        if model == "whisper-1":
            raise TimeoutError("provider hung")
        return MediaOutput(text="ok")

    result = _run(
        run_governed_media_call(
            modality="transcription",
            tenant_id=TENANT,
            purpose="transcribe",
            models=("whisper-1", "groq/whisper-large-v3"),
            attempt=attempt,
            input_bytes=10,
        )
    )
    assert result.model == "groq/whisper-large-v3"
    assert result.provider == "groq"
    route = routing_receipts.lookup_receipt(result.receipt_id)["route"]
    assert [r["outcome"] for r in route] == ["error", "served"]
    assert route[0]["error"] == "TimeoutError"
    assert "provider hung" not in json.dumps(route)
    assert ledger.records == [(TENANT, 1)]


def test_every_model_failing_raises_with_the_route_and_charges_nothing(ledger):
    async def attempt(model: str) -> MediaOutput:
        raise ConnectionError("down")

    with pytest.raises(MediaEgressFailed) as info:
        _run(
            run_governed_media_call(
                modality="speech",
                tenant_id=TENANT,
                purpose="speech-buddy-tts",
                models=("tts-1",),
                attempt=attempt,
                input_chars=40,
            )
        )
    assert [r["outcome"] for r in info.value.route] == ["error"]
    assert isinstance(info.value.last_error, ConnectionError)
    assert ledger.records == []


def test_speech_is_charged_by_characters(ledger):
    async def attempt(model: str) -> MediaOutput:
        return MediaOutput(audio_bytes=b"\x01" * 2048)

    result = _run(
        run_governed_media_call(
            modality="speech",
            tenant_id=TENANT,
            purpose="speech-buddy-tts",
            models=("tts-1",),
            attempt=attempt,
            input_chars=2500,
        )
    )
    # 2.5K chars at 1.5 ¢/1K → 3.75 → 4 ¢.
    assert result.cost_cents == 4
    assert ledger.records == [(TENANT, 4)]
    served = routing_receipts.lookup_receipt(result.receipt_id)["route"][0]
    assert served["modality"] == "speech"
    assert served["input_chars"] == 2500
    assert served["output_bytes"] == 2048


def test_gateway_only_prices_transcription_and_speech(ledger):
    async def attempt(model: str) -> MediaOutput:
        return MediaOutput(image_bytes=PNG)

    with pytest.raises(ValueError):
        _run(
            run_governed_media_call(
                modality="image_generation",  # type: ignore[arg-type]
                tenant_id=TENANT,
                purpose="x",
                models=("dall-e-3",),
                attempt=attempt,
            )
        )


# ---------------------------------------------------------------------------
# Pricing is conservative (never under-counts)
# ---------------------------------------------------------------------------


def test_transcription_estimates_over_charge_when_duration_is_unknown(monkeypatch):
    monkeypatch.delenv("AIVO_STT_ASSUMED_BYTES_PER_SECOND", raising=False)
    # 120 000 bytes at the 2 KB/s floor → 60 s → 0.6 ¢ → 1 ¢ (ceil, min 1).
    assert estimate_transcription_cost_cents("whisper-1", input_bytes=120_000) == 1
    # 10 minutes reported → 6 ¢.
    assert estimate_transcription_cost_cents("whisper-1", input_bytes=1, duration_seconds=600) == 6
    # Unknown models bill at the dearest known STT rate.
    assert (
        estimate_transcription_cost_cents("mystery/asr", input_bytes=1, duration_seconds=600) == 6
    )
    assert estimate_transcription_cost_cents("whisper-1", input_bytes=0) == 1


def test_price_overrides_and_min_charge(monkeypatch):
    monkeypatch.setenv("AIVO_TTS_COST_CENTS_PER_1K_CHARS_TTS_1", "10")
    assert estimate_speech_cost_cents("tts-1", input_chars=1000) == 10
    monkeypatch.delenv("AIVO_TTS_COST_CENTS_PER_1K_CHARS_TTS_1")
    assert estimate_speech_cost_cents("tts-1", input_chars=1) == 1
    assert estimate_speech_cost_cents("tts-1-hd", input_chars=1000) == 3
    assert provider_for("groq/whisper-large-v3") == "groq"
    assert provider_for("whisper-1") == "openai"


# ---------------------------------------------------------------------------
# Speech-buddy adapters go through the gateway; the orchestrator passes the tenant
# ---------------------------------------------------------------------------


def test_whisper_stt_refuses_without_tenant_and_receipts_with_one(ledger, monkeypatch):
    seen: list[dict] = []

    async def fake_atranscription(**kwargs):
        seen.append(kwargs)

        class _R:
            text = "hello buddy"
            duration = 3.0

        return _R()

    monkeypatch.setattr(litellm, "atranscription", fake_atranscription)
    stt = WhisperSTT()
    with pytest.raises(TenantBudgetRequired):
        _run(stt.transcribe(AUDIO, mime_type="audio/webm", locale="en-US"))
    assert seen == []

    result = _run(stt.transcribe(AUDIO, mime_type="audio/webm", locale="en-US", tenant_id=TENANT))
    assert isinstance(result, STTResult)
    assert result.transcript == "hello buddy"
    assert seen[0]["language"] == "en"
    assert ledger.records == [(TENANT, 1)]
    receipts = [r for r in routing_receipts._recent.values() if r["tenant_id"] == TENANT]
    assert receipts and receipts[-1]["route"][0]["modality"] == "transcription"


def test_litellm_tts_refuses_without_tenant_and_receipts_with_one(ledger, monkeypatch):
    seen: list[dict] = []

    async def fake_aspeech(**kwargs):
        seen.append(kwargs)

        class _R:
            content = b"\x02" * 512

        return _R()

    monkeypatch.setattr(litellm, "aspeech", fake_aspeech)
    tts = LitellmTTS()
    with pytest.raises(TenantBudgetRequired):
        _run(tts.synthesize("Hi there!", age_band="6-9"))
    assert seen == []

    result = _run(tts.synthesize("Hi there!", age_band="6-9", tenant_id=TENANT))
    assert result.audio_bytes == b"\x02" * 512
    assert seen[0]["voice"] == "shimmer"
    assert ledger.records == [(TENANT, 1)]
    receipts = [r for r in routing_receipts._recent.values() if r["tenant_id"] == TENANT]
    assert receipts[-1]["route"][0]["modality"] == "speech"
    assert receipts[-1]["route"][0]["output_bytes"] == 512


class RecordingSTT(MockSTT):
    def __init__(self) -> None:
        self.tenants: list[str | None] = []

    async def transcribe(self, audio_bytes, *, mime_type="audio/webm", locale=None, tenant_id=None):
        self.tenants.append(tenant_id)
        return await super().transcribe(
            audio_bytes, mime_type=mime_type, locale=locale, tenant_id=tenant_id
        )


class RecordingTTS(MockTTS):
    def __init__(self) -> None:
        self.tenants: list[str | None] = []

    async def synthesize(self, text, *, age_band, slow_talk=False, locale="en", tenant_id=None):
        self.tenants.append(tenant_id)
        return await super().synthesize(
            text, age_band=age_band, slow_talk=slow_talk, locale=locale, tenant_id=tenant_id
        )


def test_orchestrator_hands_the_session_tenant_to_stt_and_tts():
    stt = RecordingSTT()
    tts = RecordingTTS()
    orchestrator = DefaultOrchestrator(
        stt=stt,
        tts=tts,
        toolset=DefaultToolset(),
        emitter=EventEmitter(),
        safety=SafetyFilter(),
    )

    async def go():
        session = await orchestrator.start_session(
            tenant_id="tenant-sb",
            learner_id="learner-1",
            age_band="6-9",
            locale="en",
            consent_record_id="consent-abc",
            targeted_skills=("ask_open_question",),
        )
        await orchestrator.run_turn(session.id, audio_bytes=b"Can I play with you?")

    _run(go())
    assert stt.tenants == ["tenant-sb"]
    assert tts.tenants and set(tts.tenants) == {"tenant-sb"}


# ---------------------------------------------------------------------------
# Image generation: receipt on every fresh generation (budget was already there)
# ---------------------------------------------------------------------------


def test_image_generation_emits_a_receipt_with_byte_counts_only(tmp_path, monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    routing_receipts._reset_engine_for_tests()
    monkeypatch.setenv("BASELINE_IMAGE_GEN_ENABLED", "1")
    monkeypatch.setattr(gen, "CACHE_DIR", tmp_path / "cache")
    prompts: list[str] = []

    async def fake_api(prompt: str, *, model: str) -> bytes:
        prompts.append(prompt)
        return PNG

    async def no_audit(**_: object) -> None:
        return None

    ledger = RecordingLedger()
    monkeypatch.setattr(gen, "_call_image_api", fake_api)
    monkeypatch.setattr(gen, "_audit_log", no_audit)
    monkeypatch.setattr(gen, "get_ledger", lambda: ledger)

    data, key, cached = _run(
        gen.get_or_generate_image_bytes("a red apple", tenant_id=TENANT, learner_id="l")
    )
    assert data == PNG and cached is False
    receipts = [r for r in routing_receipts._recent.values() if r["tenant_id"] == TENANT]
    assert len(receipts) == 1
    served = receipts[0]["route"][0]
    assert served["modality"] == "image_generation"
    assert served["provider"] == "openai"
    assert served["model"] == gen.DEFAULT_MODEL
    assert served["output_bytes"] == len(PNG)
    assert served["input_chars"] == len(prompts[0])
    assert "apple" not in json.dumps(receipts[0])
    assert receipts[0]["cost_cents"] == gen._cost_cents_for(gen.DEFAULT_MODEL)
    assert ledger.records == [(TENANT, gen._cost_cents_for(gen.DEFAULT_MODEL))]

    # A cache hit never egresses and therefore never receipts.
    _data2, key2, cached2 = _run(
        gen.get_or_generate_image_bytes("a red apple", tenant_id=TENANT, learner_id="l")
    )
    assert cached2 is True and key2 == key
    assert len([r for r in routing_receipts._recent.values() if r["tenant_id"] == TENANT]) == 1
    routing_receipts._reset_engine_for_tests()
