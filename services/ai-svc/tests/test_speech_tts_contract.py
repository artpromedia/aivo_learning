"""S9: `/api/ai/v1/speech/synthesize` accepts the exact body
`@aivo/lesson-media-render`'s OwnedTtsNarrationProvider sends, for `en` and
`es`, passes the language to the governed gateway and returns non-empty
RIFF/WAVE bytes labelled `audio/wav` in that language."""

from __future__ import annotations

import base64

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from ai_svc.routes import speech_tts
from ai_svc.services.media_gateway import MediaOutput, MediaResult

TOKEN = "speech-tts-contract-token"
WAV = (
    b"RIFF"
    + (36).to_bytes(4, "little")
    + b"WAVEfmt "
    + b"\x00" * 24
    + b"data"
    + (0).to_bytes(4, "little")
    + b"\x01\x00" * 8
)


def _provider_body(text: str, locale: str) -> dict:
    lang = locale.lower().split("-")[0]
    # The narration provider's request body (narration-provider.ts), verbatim in shape.
    return {
        "task": "speech",
        "locale": locale,
        "language": lang,
        "text": text,
        "prompt": text,
        "voice": "buddy-warm",
        "slowTalk": False,
        "trafficDataClass": "real_learner",
    }


@pytest.fixture()
def client(monkeypatch):
    seen: list[dict] = []

    async def fake_invoke(**kwargs):
        seen.append(kwargs)
        return MediaResult(
            modality="speech",
            model="aivo-tts",
            provider="owned",
            receipt_id="contract",
            cost_cents=1,
            input_bytes=0,
            input_chars=len(kwargs["text"]),
            output_bytes=len(WAV),
            duration_ms=10,
            output=MediaOutput(
                audio_bytes=WAV,
                language=getattr(test_client, "synthesized_language", kwargs["locale"]),
                mime_type="audio/wav",
            ),
        )

    monkeypatch.setenv("INTERNAL_AI_TOKEN", TOKEN)
    monkeypatch.setattr(speech_tts, "invoke_owned_media", fake_invoke)
    app = FastAPI()
    app.include_router(speech_tts.router)
    test_client = TestClient(app)
    test_client.seen = seen  # type: ignore[attr-defined]
    return test_client


@pytest.mark.parametrize(
    ("locale", "lang", "text"),
    [("en-US", "en", "Hello, let us count."), ("es-MX", "es", "Hola, vamos a contar.")],
)
def test_provider_body_synthesizes_in_the_requested_language(client, locale, lang, text):
    res = client.post(
        "/api/ai/v1/speech/synthesize",
        json=_provider_body(text, locale),
        headers={"X-Internal-Auth": TOKEN, "X-Tenant-Id": "tenant-contract"},
    )
    assert res.status_code == 200, res.text
    assert res.headers["content-type"].startswith("application/json")
    body = res.json()
    assert body["mimeType"] == "audio/wav"
    assert body["language"] == lang
    audio = base64.b64decode(body["audioBase64"])
    assert audio and audio[:4] == b"RIFF" and audio[8:12] == b"WAVE"
    assert client.seen[-1]["locale"] == lang
    assert client.seen[-1]["text"] == text
    assert client.seen[-1]["tenant_id"] == "tenant-contract"


def test_missing_internal_token_is_refused(client):
    res = client.post("/api/ai/v1/speech/synthesize", json=_provider_body("Hola", "es"))
    assert res.status_code == 401


def test_route_labels_audio_with_the_runtime_language(client):
    client.synthesized_language = "en"
    res = client.post(
        "/api/ai/v1/speech/synthesize",
        json=_provider_body("Hola", "es-MX"),
        headers={"X-Internal-Auth": TOKEN},
    )
    assert client.seen[-1]["locale"] == "es"
    assert res.status_code == 200
    assert res.json()["language"] == "en"


def test_route_refuses_audio_without_a_runtime_language(client):
    client.synthesized_language = None
    res = client.post(
        "/api/ai/v1/speech/synthesize",
        json=_provider_body("Hola", "es-MX"),
        headers={"X-Internal-Auth": TOKEN},
    )
    assert res.status_code == 503
    assert res.json()["detail"]["code"] == "owned_tts_language_unverified"


def test_openai_tts_boots_in_production_only_inside_the_dated_window():
    from datetime import UTC, datetime, timedelta

    import pytest

    from ai_svc.speech_buddy.tts import TTSConfigurationError, validate_tts_startup_config

    today = datetime.now(UTC).date()
    env = {"NODE_ENV": "production", "SPEECH_BUDDY_TTS_PROVIDER": "openai", "OPENAI_API_KEY": "k"}
    with pytest.raises(TTSConfigurationError):
        validate_tts_startup_config(env)
    env["AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL"] = (today + timedelta(days=7)).isoformat()
    assert validate_tts_startup_config(env) == "openai"
    with pytest.raises(TTSConfigurationError):
        validate_tts_startup_config({**env, "OPENAI_API_KEY": ""})
    with pytest.raises(TTSConfigurationError):
        validate_tts_startup_config({**env, "SPEECH_BUDDY_TTS_PROVIDER": "mock"})
