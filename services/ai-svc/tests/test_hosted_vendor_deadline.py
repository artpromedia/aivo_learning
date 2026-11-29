"""DV-1 (E2E-01): what the CURRENT production values do on and after the
hosted-vendor date (``AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL``, inclusive UTC).

The env is read from the real Helm values (values-production.yaml +
values-production-ai-svc.yaml) plus stand-ins for the Vault-sourced keys, and
the clock is pinned to the last served minute and to the first minute after.
On the rollback branch the window key is gone and the boot cases assert a boot
on any date; on the extension branch they follow the new date.
"""

from __future__ import annotations

import base64
import importlib
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
import yaml
from fastapi import FastAPI
from fastapi.testclient import TestClient

from ai_svc.routing.errors import SelfHostedUnavailable
from ai_svc.routing.orchestrator import RoutingContext
from ai_svc.routing.taxonomy import RoutingSignals
from ai_svc.services import hosted_vendor_window, llm_gateway as gateway, media_gateway
from ai_svc.services.anthropic_fallback import (
    anthropic_fallback_config,
    assert_anthropic_fallback_boot_viable,
)
from ai_svc.services.owned_first_timeout import assert_owned_first_timeouts_valid
from ai_svc.speech_buddy import stt as stt_mod, tts as tts_mod
from ai_svc.speech_buddy.orchestrator_impl import DefaultOrchestrator
from ai_svc.speech_buddy.tts import TTSConfigurationError, validate_tts_startup_config
from tests.test_anthropic_test_bridge import bridge_env  # noqa: F401  (fixture)

VALUES = Path(__file__).resolve().parents[3] / "infra" / "helm" / "aivo-service"
UNTIL = hosted_vendor_window.UNTIL_ENV
#: Keys production reads from Vault (aivo-prod/ai); never real values here.
VAULT_STAND_INS = {
    "ANTHROPIC_API_KEY": "test-only-secret",
    "OPENAI_API_KEY": "test-only-secret",
    "AIVO_TEST_BRIDGE_TENANTS": "*",
    "AIVO_ANTHROPIC_FALLBACK_TENANTS": "tenant-pilot",
}


def production_ai_svc_env() -> dict[str, str]:
    env: dict[str, str] = {}
    for name in ("values-production.yaml", "values-production-ai-svc.yaml"):
        doc = yaml.safe_load((VALUES / name).read_text(encoding="utf-8")) or {}
        for key, value in (doc.get("env") or {}).items():
            env[key] = str(value).lower() if isinstance(value, bool) else str(value)
    return {**env, **VAULT_STAND_INS}


@pytest.fixture
def clock(monkeypatch):
    state: dict[str, datetime] = {}

    class _Pinned(datetime):
        @classmethod
        def now(cls, tz=None):
            return state["now"]

    monkeypatch.setattr(hosted_vendor_window, "datetime", _Pinned)

    def pin(moment: datetime) -> None:
        state["now"] = moment

    return pin


def last_served_minute(until: str) -> datetime:
    day = datetime.fromisoformat(until).replace(tzinfo=UTC)
    return day + timedelta(hours=23, minutes=59)


def first_minute_after(until: str) -> datetime:
    return datetime.fromisoformat(until).replace(tzinfo=UTC) + timedelta(days=1)


PROD = production_ai_svc_env()
PROD_UNTIL = PROD.get(UNTIL)


def test_production_values_are_production_and_hosted_settings_match_the_window():
    assert PROD["NODE_ENV"] == "production"
    hosted = (
        PROD.get("AIVO_TEST_BRIDGE_ENABLED") == "true"
        or PROD.get("SPEECH_BUDDY_TTS_PROVIDER") == "openai"
    )
    assert hosted == (PROD_UNTIL is not None), "time-boxed hosted settings need the window key"


@pytest.mark.skipif(PROD_UNTIL is None, reason="rolled back: no hosted-vendor window")
def test_current_values_boot_on_the_last_day(clock):
    clock(last_served_minute(PROD_UNTIL))
    assert_anthropic_fallback_boot_viable(gateway.COST_PER_1K_TOKENS, PROD)
    assert validate_tts_startup_config(PROD) == PROD["SPEECH_BUDDY_TTS_PROVIDER"]


@pytest.mark.skipif(PROD_UNTIL is None, reason="rolled back: no hosted-vendor window")
def test_current_values_refuse_to_boot_after_the_last_day(clock):
    clock(first_minute_after(PROD_UNTIL))
    with pytest.raises(RuntimeError, match="forbidden in production outside a hosted-vendor"):
        assert_anthropic_fallback_boot_viable(gateway.COST_PER_1K_TOKENS, PROD)
    with pytest.raises(TTSConfigurationError, match="forbidden outside a hosted-vendor"):
        validate_tts_startup_config(PROD)


@pytest.mark.skipif(PROD_UNTIL is None, reason="rolled back: no hosted-vendor window")
def test_owned_first_timeouts_preserve_the_legacy_fallback_deadline(clock):
    assert assert_owned_first_timeouts_valid(PROD)["lesson_generation"] == 150
    clock(last_served_minute(PROD_UNTIL))
    assert anthropic_fallback_config(gateway.COST_PER_1K_TOKENS, PROD) is not None
    clock(first_minute_after(PROD_UNTIL))
    assert anthropic_fallback_config(gateway.COST_PER_1K_TOKENS, PROD) is None


@pytest.mark.skipif(PROD_UNTIL is not None, reason="hosted window still configured")
@pytest.mark.parametrize("moment", ["2026-12-06T00:00:00+00:00", "2027-06-01T00:00:00+00:00"])
def test_rolled_back_values_boot_on_any_date(clock, moment):
    clock(datetime.fromisoformat(moment))
    assert_anthropic_fallback_boot_viable(gateway.COST_PER_1K_TOKENS, PROD)


def _tutoring():
    return RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref="persona-p1-learner",
    )


@pytest.mark.asyncio
async def test_running_pod_stops_bridge_egress_when_the_window_closes(
    bridge_env,  # noqa: F811
    clock,
    monkeypatch,
):
    until = PROD_UNTIL or "2026-12-05"
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.setenv(UNTIL, until)

    clock(last_served_minute(until))
    served = await gateway.generate_completion(
        "Teach kindly.", "Explain halves.", tenant_id="tenant-ws8-family", routing=_tutoring()
    )
    assert served["served_by"] == "test_bridge"
    calls = len(bridge_env.client.create_calls) + len(bridge_env.client.stream_calls)
    assert calls == 1

    clock(first_minute_after(until))
    with pytest.raises(SelfHostedUnavailable):
        await gateway.generate_completion(
            "Teach kindly.", "Explain halves.", tenant_id="tenant-ws8-family", routing=_tutoring()
        )
    after = len(bridge_env.client.create_calls) + len(bridge_env.client.stream_calls)
    assert after == calls, "no learner byte reaches Anthropic after the date"
    bridge_env.litellm_spy.assert_not_awaited()


def test_running_pod_stops_hosted_speech_when_the_window_closes(clock, monkeypatch):
    until = PROD_UNTIL or "2026-12-05"
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.setenv(UNTIL, until)
    monkeypatch.setenv("SPEECH_BUDDY_TTS_PROVIDER", "openai")
    monkeypatch.setenv("SPEECH_BUDDY_STT_PROVIDER", "whisper")
    monkeypatch.setenv("OPENAI_API_KEY", "test-only-secret")

    clock(last_served_minute(until))
    assert media_gateway.hosted_media_enabled("speech")
    assert media_gateway.hosted_media_enabled("transcription")
    assert isinstance(tts_mod.get_default_tts(), tts_mod.LitellmTTS)
    assert isinstance(stt_mod.get_default_stt(), stt_mod.WhisperSTT)

    clock(first_minute_after(until))
    assert not media_gateway.hosted_media_enabled("speech")
    assert not media_gateway.hosted_media_enabled("transcription")
    with pytest.raises(TTSConfigurationError):
        tts_mod.get_default_tts()
    with pytest.raises(RuntimeError, match="owned is required"):
        stt_mod.get_default_stt()


DEV_KEY = "aivo-internal-dev-key"
OWNER = {"x-aivo-tenant-id": "t1", "x-aivo-learner-id": "l1"}


@pytest.fixture
def speech_route_after_the_date(clock, monkeypatch):
    """The Speech Buddy route of a pod that booted inside the window, called
    after it closed: the module-level orchestrator still holds the hosted
    adapters, and every hosted call is refused by the media gateway."""
    for key in ("NODE_ENV", "ENV", "SPEECH_BUDDY_PLANNER"):
        monkeypatch.delenv(key, raising=False)
    import ai_svc.routes.speech_buddy as sb_route

    importlib.reload(sb_route)
    sb_route._orchestrator = DefaultOrchestrator(
        stt=stt_mod.WhisperSTT(),
        tts=tts_mod.LitellmTTS(),
        toolset=sb_route._orchestrator.toolset,
        emitter=sb_route._orchestrator.emitter,
        safety=sb_route._orchestrator.safety,
        planner=sb_route._orchestrator.planner,
    )
    until = PROD_UNTIL or "2026-12-05"
    monkeypatch.setenv(UNTIL, until)
    monkeypatch.setenv("SPEECH_BUDDY_TTS_PROVIDER", "openai")
    monkeypatch.setenv("SPEECH_BUDDY_STT_PROVIDER", "whisper")
    clock(first_minute_after(until))
    # The route's in-process dev auth needs a non-production env; the window
    # check reads production from AIVO_ENV.
    monkeypatch.setenv("AIVO_ENV", "production")
    monkeypatch.setenv(
        "SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY", base64.b64encode(bytes(range(1, 33))).decode("ascii")
    )
    app = FastAPI()
    app.include_router(sb_route.router)
    client = TestClient(app)
    res = client.post(
        "/api/ai/speech-buddy/sessions",
        json={
            "tenantId": "t1",
            "learnerId": "l1",
            "ageBand": "6-9",
            "locale": "en",
            "consentRecordId": "c1",
            "targetedSkills": ["ask_open_question"],
        },
        headers={"x-internal-key": DEV_KEY},
    )
    assert res.status_code == 200, res.text
    return client, res.json()["sessionId"]


def test_speech_buddy_text_turn_answers_as_text_with_a_typed_reason(speech_route_after_the_date):
    client, sid = speech_route_after_the_date
    turn = client.post(
        f"/api/ai/speech-buddy/sessions/{sid}/turn",
        json={"text": "Can I play blocks with you?"},
        headers={"x-internal-key": DEV_KEY, **OWNER},
    )
    assert turn.status_code == 200, turn.text
    body = turn.json()
    assert body["buddyText"]
    assert body["buddyAudioBase64"] == ""
    assert body["audioUnavailableReason"] == "owned_media_unavailable"


def test_speech_buddy_audio_turn_is_a_typed_503(speech_route_after_the_date):
    client, sid = speech_route_after_the_date
    turn = client.post(
        f"/api/ai/speech-buddy/sessions/{sid}/turn",
        json={
            "audioBase64": base64.b64encode(b"\x00" * 64).decode("ascii"),
            "mimeType": "audio/webm",
        },
        headers={"x-internal-key": DEV_KEY, **OWNER},
    )
    assert turn.status_code == 503, turn.text
    detail = turn.json()["detail"]
    assert detail["code"] == "speech_transcription_unavailable"
    assert detail["reason"] == "owned_media_unavailable"
    assert detail["textInput"] is True
