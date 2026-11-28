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
import json

import litellm
import pytest

import ai_svc.services.image_generator as gen
from ai_svc.services import budget_caps, routing_receipts
from ai_svc.services.budget_caps import BudgetExceeded, TenantBudgetRequired
from ai_svc.services.media_gateway import (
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
from ai_svc.speech_buddy.stt import WhisperSTT
from ai_svc.speech_buddy.tts import LitellmTTS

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
    monkeypatch.setattr(budget_caps, "get_ledger", lambda: rec)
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


@pytest.mark.parametrize("modality", ["transcription", "speech"])
def test_owned_policy_refuses_legacy_media_without_charging_or_egress(ledger, modality):
    from unittest.mock import AsyncMock

    attempt = AsyncMock(return_value=MediaOutput(text="private transcript"))
    with pytest.raises(MediaEgressFailed) as exc:
        _run(
            run_governed_media_call(
                modality=modality,
                tenant_id=TENANT,
                purpose="owned-policy",
                models=("whisper-1", "groq/whisper-large-v3", "aivo-relabelled"),
                attempt=attempt,
                input_bytes=len(AUDIO),
            )
        )
    attempt.assert_not_awaited()
    assert exc.value.route == []
    assert str(exc.value.last_error) == "owned_media_unavailable"
    assert ledger.records == []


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


def test_legacy_stt_adapter_cannot_reach_vendor(ledger, monkeypatch):
    from unittest.mock import AsyncMock

    vendor = AsyncMock(side_effect=AssertionError("vendor reached"))
    monkeypatch.setattr(litellm, "atranscription", vendor)
    with pytest.raises(MediaEgressFailed):
        _run(
            WhisperSTT().transcribe(AUDIO, mime_type="audio/webm", locale="en-US", tenant_id=TENANT)
        )
    vendor.assert_not_awaited()
    assert ledger.records == []


def test_legacy_tts_adapter_cannot_reach_vendor(ledger, monkeypatch):
    from unittest.mock import AsyncMock

    vendor = AsyncMock(side_effect=AssertionError("vendor reached"))
    monkeypatch.setattr(litellm, "aspeech", vendor)
    with pytest.raises(MediaEgressFailed):
        _run(LitellmTTS().synthesize("Hi", age_band="6-9", tenant_id=TENANT))
    vendor.assert_not_awaited()
    assert ledger.records == []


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

    async def fake_api(prompt: str, *, model: str, tenant_id: str | None = None) -> bytes:
        prompts.append(prompt)
        return PNG

    async def no_audit(**_: object) -> None:
        return None

    ledger = RecordingLedger()
    monkeypatch.setattr(gen, "_call_image_api", fake_api)
    monkeypatch.setattr(gen, "_audit_log", no_audit)
    monkeypatch.setattr(gen, "get_ledger", lambda: ledger)

    data, key, cached = _run(
        gen.get_or_generate_image_bytes(
            "a red apple", tenant_id=TENANT, learner_id="l", model="dall-e-3"
        )
    )
    assert data == PNG and cached is False
    receipts = [r for r in routing_receipts._recent.values() if r["tenant_id"] == TENANT]
    assert len(receipts) == 1
    served = receipts[0]["route"][0]
    assert served["modality"] == "image_generation"
    assert served["provider"] == "openai"
    assert served["model"] == "dall-e-3"
    assert served["output_bytes"] == len(PNG)
    assert served["input_chars"] == len(prompts[0])
    assert "apple" not in json.dumps(receipts[0])
    assert receipts[0]["cost_cents"] == gen._cost_cents_for("dall-e-3")
    assert ledger.records == [(TENANT, gen._cost_cents_for("dall-e-3"))]

    # A cache hit never egresses and therefore never receipts.
    _data2, key2, cached2 = _run(
        gen.get_or_generate_image_bytes(
            "a red apple", tenant_id=TENANT, learner_id="l", model="dall-e-3"
        )
    )
    assert cached2 is True and key2 == key
    assert len([r for r in routing_receipts._recent.values() if r["tenant_id"] == TENANT]) == 1
    routing_receipts._reset_engine_for_tests()


# ---------------------------------------------------------------------------
# Operator-chosen hosted speech (time-boxed in production, consent-gated)
# ---------------------------------------------------------------------------


def _hosted_speech(monkeypatch, ledger, *, consent: bool):
    import ai_svc.services.media_gateway as mg
    from ai_svc.services import third_party_ai_permission as perm

    monkeypatch.setattr(mg, "get_ledger", lambda: ledger)
    monkeypatch.setenv("SPEECH_BUDDY_TTS_PROVIDER", "openai")
    seen: list[tuple[str, str]] = []

    async def fake_permission(tenant_id: str, learner_id: str) -> bool:
        seen.append((tenant_id, learner_id))
        return consent

    monkeypatch.setattr(perm, "has_third_party_ai_permission", fake_permission)
    return seen


def _speak(attempt):
    return run_governed_media_call(
        modality="speech",
        tenant_id=TENANT,
        purpose="speech_buddy",
        models=("tts-1",),
        attempt=attempt,
        input_chars=12,
    )


def test_hosted_speech_serves_a_consented_learner_and_charges(ledger, monkeypatch):
    from ai_svc.services.media_gateway import bind_media_learner

    seen = _hosted_speech(monkeypatch, ledger, consent=True)

    async def attempt(model: str) -> MediaOutput:
        return MediaOutput(audio_bytes=b"mp3")

    async def go():
        bind_media_learner("learner-1")
        return await _speak(attempt)

    result = _run(go())
    assert result.output.audio_bytes == b"mp3"
    assert seen == [(TENANT, "learner-1")]
    assert ledger.records and ledger.records[0][0] == TENANT


@pytest.mark.parametrize("learner", [None, "learner-1"])
def test_hosted_speech_without_consent_or_learner_never_egresses(ledger, monkeypatch, learner):
    from unittest.mock import AsyncMock

    from ai_svc.services.media_gateway import bind_media_learner

    _hosted_speech(monkeypatch, ledger, consent=False)
    attempt = AsyncMock(return_value=MediaOutput(audio_bytes=b"mp3"))

    async def go():
        bind_media_learner(learner)
        return await _speak(attempt)

    with pytest.raises(MediaEgressFailed) as exc:
        _run(go())
    attempt.assert_not_awaited()
    assert str(exc.value.last_error) == "third_party_ai_permission_missing"
    assert ledger.records == []


def test_hosted_speech_in_production_needs_an_open_window(monkeypatch):
    from datetime import UTC, datetime, timedelta

    from ai_svc.services.media_gateway import hosted_media_enabled

    today = datetime.now(UTC).date()
    env = {"NODE_ENV": "production", "SPEECH_BUDDY_STT_PROVIDER": "whisper"}
    assert not hosted_media_enabled("transcription", env)
    env["AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL"] = (today + timedelta(days=3)).isoformat()
    assert hosted_media_enabled("transcription", env)
    assert not hosted_media_enabled("speech", env)
    env["AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL"] = (today - timedelta(days=1)).isoformat()
    assert not hosted_media_enabled("transcription", env)
