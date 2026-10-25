"""B08: AIVO self-hosts no audio or image-generation processor, so in
self_hosted_only mode STT, TTS, transcription and baseline images answer
``503 {"code": "ai.processor_unavailable", "feature": ...}`` and never reach a
vendor SDK."""

from __future__ import annotations

import asyncio
import base64
import uuid

import pytest
from fastapi.testclient import TestClient

from ai_svc.main import app
from ai_svc.routes import baseline_images
from ai_svc.routes import speech_buddy as speech_route
from ai_svc.services.ai_errors import ProcessorUnavailable
from ai_svc.speech_buddy.stt import UnavailableSTT, get_default_stt
from ai_svc.speech_buddy.tts import UnavailableTTS, get_default_tts

TENANT = str(uuid.uuid4())
LEARNER = str(uuid.uuid4())
INTERNAL = {"X-Internal-Auth": "dev-tutor-svc-internal", "X-Internal-Service": "web-bff"}


@pytest.fixture(autouse=True)
def _self_hosted_only(monkeypatch):
    for var in ("AIVO_INFERENCE_MODE", "AIVO_ENV", "AIVO_KILL_AI"):
        monkeypatch.delenv(var, raising=False)


def _vendor_sdk_tripwire(monkeypatch):
    import litellm

    async def boom(**_k):
        raise AssertionError("vendor SDK reached")

    for name in ("atranscription", "aspeech", "aimage_generation", "acompletion"):
        monkeypatch.setattr(litellm, name, boom, raising=False)


# ── adapters ─────────────────────────────────────────────────────────────


@pytest.mark.parametrize("provider", ["none", "whisper"])
def test_stt_is_unavailable_for_none_and_hosted_whisper(monkeypatch, provider):
    monkeypatch.setenv("SPEECH_BUDDY_STT_PROVIDER", provider)
    stt = get_default_stt()
    assert isinstance(stt, UnavailableSTT)
    with pytest.raises(ProcessorUnavailable) as err:
        asyncio.run(stt.transcribe(b"audio", tenant_id=TENANT))
    assert err.value.body() == {"code": "ai.processor_unavailable", "feature": "speech_buddy"}


@pytest.mark.parametrize("provider", ["none", "openai"])
def test_tts_is_unavailable_for_none_and_hosted_openai(monkeypatch, provider):
    monkeypatch.setenv("SPEECH_BUDDY_TTS_PROVIDER", provider)
    tts = get_default_tts()
    assert isinstance(tts, UnavailableTTS)
    with pytest.raises(ProcessorUnavailable) as err:
        asyncio.run(tts.synthesize("hi", age_band="6-9", tenant_id=TENANT))
    assert err.value.body() == {"code": "ai.processor_unavailable", "feature": "speech_buddy"}


def test_production_boots_with_speech_providers_none(monkeypatch):
    """The old boot assertion ("OpenAI TTS required in production") is gone:
    production resolves to the unavailable adapters, it does not crash."""
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.delenv("SPEECH_BUDDY_STT_PROVIDER", raising=False)
    monkeypatch.delenv("SPEECH_BUDDY_TTS_PROVIDER", raising=False)
    assert isinstance(get_default_stt(), UnavailableSTT)
    assert isinstance(get_default_tts(), UnavailableTTS)
    monkeypatch.setenv("SPEECH_BUDDY_TTS_PROVIDER", "mock")
    with pytest.raises(RuntimeError):
        get_default_tts()


# ── routes ───────────────────────────────────────────────────────────────


def test_speech_buddy_session_start_is_processor_unavailable(monkeypatch):
    monkeypatch.setattr(speech_route._orchestrator, "stt", UnavailableSTT())
    monkeypatch.setattr(speech_route._orchestrator, "tts", UnavailableTTS())
    client = TestClient(app)
    headers = {"x-internal-key": "aivo-internal-dev-key", "x-aivo-learner-id": LEARNER}
    avail = client.get("/api/ai/speech-buddy/availability", headers=headers)
    assert avail.json() == {
        "feature": "speech_buddy",
        "available": False,
        "reason": "no_self_hosted_speech_provider",
    }
    res = client.post(
        "/api/ai/speech-buddy/sessions",
        json={
            "tenantId": TENANT,
            "learnerId": LEARNER,
            "ageBand": "6-9",
            "locale": "en",
            "consentRecordId": "consent-1",
        },
        headers=headers,
    )
    assert res.status_code == 503
    assert res.json() == {"code": "ai.processor_unavailable", "feature": "speech_buddy"}


def test_transcribe_route_is_processor_unavailable(monkeypatch):
    _vendor_sdk_tripwire(monkeypatch)
    import ai_svc.routes.transcribe as transcribe_mod

    async def capture_must_not_run(**_k):
        raise AssertionError("capture policy must not be consulted")

    monkeypatch.setattr(transcribe_mod, "require_capture_upload", capture_must_not_run)
    res = TestClient(app).post(
        "/api/ai/transcribe",
        json={"audio_base64": base64.b64encode(b"x" * 64).decode(), "mime_type": "audio/webm"},
        headers={**INTERNAL, "X-Tenant-Id": TENANT},
    )
    assert res.status_code == 503
    assert res.json() == {"code": "ai.processor_unavailable", "feature": "transcription"}


class _Lookup:
    def learner_tenant(self, learner_id: str):
        return TENANT if learner_id == LEARNER else None

    def relationship(self, learner_id: str, user_sub: str):
        return None


def test_baseline_image_route_is_processor_unavailable(monkeypatch):
    _vendor_sdk_tripwire(monkeypatch)
    monkeypatch.setenv("BASELINE_IMAGE_GEN_ENABLED", "1")
    app.dependency_overrides[baseline_images.get_relationship_lookup] = lambda: _Lookup()
    try:
        res = TestClient(app).get(
            "/api/ai/internal/baseline-image",
            # A concept with no emoji presentation to fall back to.
            params={"concept": "a quadrilateral with two parallel sides"},
            headers={**INTERNAL, "x-tenant-id": TENANT, "x-learner-id": LEARNER},
            follow_redirects=False,
        )
    finally:
        app.dependency_overrides.clear()
    assert res.status_code == 503
    assert res.json() == {"code": "ai.processor_unavailable", "feature": "image"}


def test_baseline_image_keeps_the_non_ai_emoji_presentation(monkeypatch):
    _vendor_sdk_tripwire(monkeypatch)
    app.dependency_overrides[baseline_images.get_relationship_lookup] = lambda: _Lookup()
    try:
        res = TestClient(app).get(
            "/api/ai/internal/baseline-image",
            params={"concept": "cat"},
            headers={**INTERNAL, "x-tenant-id": TENANT, "x-learner-id": LEARNER},
            follow_redirects=False,
        )
    finally:
        app.dependency_overrides.clear()
    assert res.status_code == 302


def test_image_generator_entry_point_refuses(monkeypatch):
    from ai_svc.services import image_generator

    monkeypatch.setenv("BASELINE_IMAGE_GEN_ENABLED", "1")
    with pytest.raises(ProcessorUnavailable) as err:
        asyncio.run(image_generator.get_or_generate_image_bytes("cat", tenant_id=TENANT))
    assert err.value.feature == "image"
