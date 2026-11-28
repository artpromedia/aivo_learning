"""B8: the global AI kill switch refuses every model call with a typed refusal.

Owner-accepted default (2026-11-15): ``AIVO_AI_KILL_SWITCH`` refuses all
model calls when set; there is no hard self-hosted-only boot guard while the
production Anthropic fallback is in use. Off (unset) keeps today's behaviour.
"""

import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import httpx
import pytest

from ai_svc.routing.errors import AiKillSwitchEngaged, SelfHostedUnavailable
from ai_svc.routing.orchestrator import RoutingContext
from ai_svc.routing.taxonomy import RoutingSignals
from ai_svc.services import (
    ai_kill_switch,
    llm_gateway as gateway,
    moderation_client,
    owned_media as media,
    self_hosted_route,
)
from ai_svc.services.gateway_error import gateway_error_reason
from ai_svc.services.media_gateway import MediaEgressFailed
from ai_svc.vision import aivo_ocr

ENV = "AIVO_AI_KILL_SWITCH"
MODEL = "anthropic/claude-sonnet-4-6"
TEXT = "Try drawing two circles. What do you notice?"


def _reply():
    return SimpleNamespace(
        id="msg_test_1",
        model="claude-sonnet-4-6",
        content=[SimpleNamespace(type="text", text=TEXT)],
        stop_reason="end_turn",
        stop_details=None,
        usage=SimpleNamespace(input_tokens=100, output_tokens=20),
    )


@pytest.fixture
def bridge(monkeypatch):
    """The production shape: owned plane unavailable, Anthropic fallback on."""
    from ai_svc.services import third_party_ai_permission as permissions

    monkeypatch.delenv(ENV, raising=False)
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_ENABLED", "true")
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_MODEL", MODEL)
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-only-secret")
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_TENANTS", "demo")
    monkeypatch.delenv("AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS", raising=False)
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_OWNED_TIMEOUT_SECONDS", "0.02")
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_TIMEOUT_SECONDS", "0.1")
    owned_plane = AsyncMock(return_value=None)  # the plane's HTTP leg
    vendor = AsyncMock(return_value=_reply())
    ledger = SimpleNamespace(check=AsyncMock(), record=AsyncMock())
    monkeypatch.setattr(gateway, "try_self_hosted", owned_plane)
    monkeypatch.setattr(gateway, "_anthropic_fallback_messages", vendor)
    monkeypatch.setattr(gateway, "get_ledger", lambda: ledger)
    monkeypatch.setattr(gateway, "emit_routing_receipt", Mock(return_value="receipt"))
    monkeypatch.setattr(moderation_client, "is_model_disabled", lambda model: False)
    monkeypatch.setattr(
        permissions, "has_third_party_ai_permission", AsyncMock(return_value=True)
    )
    return SimpleNamespace(owned=owned_plane, vendor=vendor, ledger=ledger)


def _routing():
    return RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref="learner-1",
    )


# -- the switch value -------------------------------------------------------


@pytest.mark.parametrize("value", [None, "", "0", "false", "FALSE", "off", "no", " 0 "])
def test_off_values_leave_the_switch_off(monkeypatch, value):
    if value is None:
        monkeypatch.delenv(ENV, raising=False)
    else:
        monkeypatch.setenv(ENV, value)
    assert ai_kill_switch.ai_kill_switch_engaged() is False
    ai_kill_switch.refuse_if_ai_killed()  # no raise


@pytest.mark.parametrize("value", ["1", "true", "TRUE", "on", "yes", "maybe", "ture"])
def test_on_and_unrecognised_values_engage_the_switch(monkeypatch, value):
    monkeypatch.setenv(ENV, value)
    assert ai_kill_switch.ai_kill_switch_engaged() is True
    with pytest.raises(AiKillSwitchEngaged):
        ai_kill_switch.refuse_if_ai_killed()


def test_the_refusal_is_the_typed_error_callers_already_handle(monkeypatch):
    monkeypatch.setenv(ENV, "1")
    with pytest.raises(SelfHostedUnavailable) as caught:
        ai_kill_switch.refuse_if_ai_killed(task_type="tutor_conversation", model="aivo-tutor")
    exc = caught.value
    assert isinstance(exc, AiKillSwitchEngaged)
    envelope = exc.envelope()
    # The closed error vocabulary (packages/aivo-intelligence-contracts).
    assert envelope["code"] == "dependency-unavailable"
    assert envelope["retryable"] is True
    assert "Nothing was sent to any model" in envelope["message"]
    assert envelope["details"] == {
        "taskType": "tutor_conversation",
        "attempted": [{"outcome": "ai_kill_switch_engaged", "model": "aivo-tutor"}],
    }
    assert gateway_error_reason(exc).endswith("[routing_outcomes=ai_kill_switch_engaged]")


# -- text gateway: no owned call, no vendor call -----------------------------


@pytest.mark.asyncio
async def test_switch_off_keeps_todays_fallback(bridge):
    result = await gateway.generate_completion(
        "Teach.", "Explain circles.", tenant_id="demo", routing=_routing()
    )
    assert result["provider"] == "anthropic"
    bridge.vendor.assert_awaited_once()


@pytest.mark.asyncio
async def test_generate_completion_refuses_before_owned_or_vendor(bridge, monkeypatch):
    monkeypatch.setenv(ENV, "1")
    with pytest.raises(AiKillSwitchEngaged):
        await gateway.generate_completion(
            "Teach.", "Explain circles.", tenant_id="demo", routing=_routing()
        )
    bridge.owned.assert_not_awaited()
    bridge.vendor.assert_not_awaited()
    bridge.ledger.check.assert_not_awaited()


@pytest.mark.asyncio
async def test_chat_completion_refuses_before_owned_or_vendor(bridge, monkeypatch):
    monkeypatch.setenv(ENV, "true")
    with pytest.raises(AiKillSwitchEngaged):
        await gateway.generate_chat_completion(
            [{"role": "system", "content": "Teach."}, {"role": "user", "content": "Hi"}],
            tenant_id="demo",
            routing=_routing(),
        )
    bridge.owned.assert_not_awaited()
    bridge.vendor.assert_not_awaited()


@pytest.mark.asyncio
async def test_strict_self_hosted_completion_refuses(bridge, monkeypatch):
    monkeypatch.setenv(ENV, "1")
    with pytest.raises(AiKillSwitchEngaged):
        await gateway.generate_completion_self_hosted("Teach.", "Explain.", tenant_id="demo")
    bridge.owned.assert_not_awaited()


@pytest.mark.asyncio
async def test_switch_engaged_mid_request_still_never_reaches_the_vendor(bridge, monkeypatch):
    """Engaged after the owned attempt began: the fallback re-checks."""

    async def owned_then_engage(*_args, **_kwargs):
        monkeypatch.setenv(ENV, "1")
        raise SelfHostedUnavailable(
            attempted=[{"model": "aivo-tutor", "outcome": "self_hosted_fell_back"}]
        )

    monkeypatch.setattr(gateway, "generate_completion_self_hosted", owned_then_engage)
    with pytest.raises(AiKillSwitchEngaged):
        await gateway.generate_completion(
            "Teach.", "Explain circles.", tenant_id="demo", routing=_routing()
        )
    bridge.vendor.assert_not_awaited()


@pytest.mark.asyncio
async def test_legacy_chains_refuse(bridge, monkeypatch):
    monkeypatch.setenv(ENV, "1")
    with pytest.raises(AiKillSwitchEngaged):
        await gateway._generate_completion_legacy("Teach.", "Explain.", tenant_id="demo")
    with pytest.raises(AiKillSwitchEngaged):
        await gateway._generate_chat_completion_legacy(
            [{"role": "user", "content": "Hi"}], tenant_id="demo"
        )
    bridge.vendor.assert_not_awaited()


def test_http_tutor_chat_answers_the_existing_503_envelope(bridge, monkeypatch):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from ai_svc.routes import generate

    monkeypatch.setenv(ENV, "1")
    monkeypatch.setattr(
        generate, "evaluate_responsible_ai", AsyncMock(return_value={"allowed": True})
    )
    app = FastAPI()
    app.include_router(generate.router)
    with TestClient(app, headers={"X-Internal-Auth": "dev-tutor-svc-internal"}) as client:
        response = client.post(
            "/api/ai/tutor/chat",
            json={
                "tutor_sku": "ADDON_TUTOR_MATH",
                "learner_id": "learner-1",
                "brain_context": {"tenant_id": "demo", "learner_id": "learner-1"},
                "messages": [{"role": "user", "content": "Help me draw a circle."}],
            },
        )
    assert response.status_code == 503, response.text
    body = response.json()["detail"]
    error = body.get("error", body)
    assert error["code"] == "dependency-unavailable" and error["retryable"] is True
    bridge.vendor.assert_not_awaited()
    bridge.owned.assert_not_awaited()


# -- the plane's HTTP leg, shadow, OCR and media ------------------------------


def _counting_transport(calls):
    def handler(request):
        calls.append(request)
        return httpx.Response(200, json={})

    return httpx.MockTransport(handler)


def test_post_gateway_invoke_sends_nothing_when_engaged(monkeypatch):
    monkeypatch.setenv(ENV, "1")
    calls: list = []
    with pytest.raises(AiKillSwitchEngaged):
        asyncio.run(
            self_hosted_route.post_gateway_invoke(
                base_url="https://owned.test",
                model_id="aivo-tutor",
                payload={},
                headers={},
                timeout=1,
                transport=_counting_transport(calls),
            )
        )
    assert calls == []


def test_try_self_hosted_and_shadow_send_nothing_when_engaged(monkeypatch):
    monkeypatch.setenv(ENV, "1")
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "https://owned.test")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-tutor")
    sent = AsyncMock()
    monkeypatch.setattr(self_hosted_route, "post_gateway_invoke", sent)
    monkeypatch.setattr(self_hosted_route, "shadow_fanout_enabled", lambda: True)
    monkeypatch.setattr(self_hosted_route, "shadow_fanout_models", lambda: frozenset({"aivo-tutor"}))
    assert asyncio.run(self_hosted_route.try_self_hosted("aivo-tutor", {}, "demo")) is None
    assert asyncio.run(self_hosted_route.fan_out_shadow("aivo-tutor", {}, "served", None)) is None
    sent.assert_not_awaited()


def test_homework_ocr_is_refused_with_its_typed_error(monkeypatch):
    monkeypatch.setenv(ENV, "1")
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "https://owned.test")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-vision")
    calls: list = []
    with pytest.raises(aivo_ocr.OcrFailed) as caught:
        asyncio.run(
            aivo_ocr.read_homework_image(
                image_base64="aGVsbG8=",
                mime_type="image/png",
                tenant_id="demo",
                transport=_counting_transport(calls),
            )
        )
    assert caught.value.code == "ocr_unavailable" and caught.value.retryable is True
    assert caught.value.reason == "ai_kill_switch_engaged"
    assert calls == []


@pytest.mark.parametrize("modality", ["transcription", "speech", "image_generation"])
def test_owned_media_is_refused_with_its_typed_error(monkeypatch, modality):
    monkeypatch.setenv(ENV, "1")
    monkeypatch.setattr(media, "should_try_self_hosted", lambda model, tenant: True)
    monkeypatch.setattr(media, "gateway_url", lambda: "https://owned.test")
    calls: list = []
    with pytest.raises(MediaEgressFailed) as caught:
        asyncio.run(
            media.invoke_owned_media(
                modality=modality,
                tenant_id="demo",
                purpose="fixture",
                audio_bytes=b"audio",
                text="an apple",
                transport=_counting_transport(calls),
            )
        )
    assert "ai_kill_switch_engaged" in str(caught.value.last_error)
    assert calls == []

