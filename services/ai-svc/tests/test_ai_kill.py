"""B08: AIVO_KILL_AI stops every model call at once — gateway, speech and
image entry points answer ``503 {"code": "ai.temporarily_unavailable"}`` —
while the deterministic agent fallback keeps answering."""

from __future__ import annotations

import asyncio

import httpx
import pytest

import ai_svc.routes.generate as generate_mod
from ai_svc.agent.loop import AgentTurnRequest, run_turn
from ai_svc.routes import homework, tutor_agent
from ai_svc.services import llm_gateway
from ai_svc.services.ai_errors import SelfHostedUnavailable
from tests.b08_fakes import (
    LEARNER,
    FakeNetwork,
    app_with,
    install_network,
    math_references_response,
    no_rai,
    record_litellm,
    served_body,
    tutor_chat_body,
)

UNAVAILABLE = {"code": "ai.temporarily_unavailable"}


@pytest.fixture
def killed(monkeypatch):
    no_rai(monkeypatch)
    net = install_network(
        monkeypatch,
        FakeNetwork(
            gateway=httpx.Response(200, json=served_body()),
            curriculum=httpx.Response(200, json=math_references_response()),
        ),
    )
    monkeypatch.setenv("AIVO_KILL_AI", "1")
    litellm_calls = record_litellm(monkeypatch)
    yield net
    assert net.calls == [], "the kill switch must stop every outbound model call"
    assert litellm_calls == []


def test_kill_switch_on_tutor_chat(killed):
    res = app_with(generate_mod.router).post(
        "/api/ai/tutor/chat", json=tutor_chat_body(), headers={"x-aivo-learner-id": LEARNER}
    )
    assert res.status_code == 503 and res.json() == UNAVAILABLE


def test_kill_switch_on_homework_chat(killed):
    res = app_with(homework.router).post(
        "/api/ai/homework/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": LEARNER,
            "brain_context": {"grade": "4", "tenant_id": "tenant-1"},
            "messages": [{"role": "user", "content": "help with 3 + 4"}],
        },
        headers={"x-aivo-learner-id": LEARNER},
    )
    assert res.status_code == 503 and res.json() == UNAVAILABLE


def test_kill_switch_on_generate(killed):
    res = app_with(generate_mod.router).post(
        "/api/ai/generate",
        json={
            "subject": "math",
            "topic": "rounding",
            "grade_target": "4",
            "delivery_level": "4",
            "brain_context": {"learner_id": LEARNER, "tenant_id": "tenant-1"},
        },
        headers={"x-aivo-learner-id": LEARNER},
    )
    assert res.status_code == 503 and res.json() == UNAVAILABLE


def test_kill_switch_at_the_gateway_itself(killed):
    with pytest.raises(SelfHostedUnavailable) as err:
        asyncio.run(llm_gateway.generate_completion(system_prompt="s", user_prompt="u"))
    assert err.value.reason == "kill_switch"
    with pytest.raises(SelfHostedUnavailable):
        asyncio.run(llm_gateway.generate_chat_completion(messages=[{"role": "user", "content": "u"}]))


def test_kill_switch_on_speech_and_image_entry_points(killed, monkeypatch):
    from ai_svc.services import image_generator
    from ai_svc.services.media_gateway import refuse_hosted_media

    with pytest.raises(SelfHostedUnavailable):
        refuse_hosted_media("speech_buddy")
    monkeypatch.setenv("BASELINE_IMAGE_GEN_ENABLED", "1")
    with pytest.raises(SelfHostedUnavailable):
        asyncio.run(image_generator.get_or_generate_image_bytes("cat", tenant_id="tenant-1"))

    from ai_svc.routes import speech_buddy

    res = app_with(speech_buddy.router).post(
        "/api/ai/speech-buddy/sessions",
        json={
            "tenantId": "tenant-1",
            "learnerId": LEARNER,
            "ageBand": "6-9",
            "locale": "en",
            "consentRecordId": "c-1",
        },
        headers={"x-internal-key": "aivo-internal-dev-key", "x-aivo-learner-id": LEARNER},
    )
    assert res.status_code == 503 and res.json() == UNAVAILABLE


def test_deterministic_agent_fallback_still_returns(killed):
    result = asyncio.run(
        run_turn(
            AgentTurnRequest(
                tutor_key="nova",
                learner_id=LEARNER,
                persona_context="You are Nova.",
                observation={"event": "learner_answer", "correct": False},
            )
        )
    )
    assert result.kind == "fallback"
    assert "SelfHostedUnavailable" in (result.fallback_reason or "")


def test_agent_turn_route_answers_its_fallback_under_kill(killed):
    res = app_with(tutor_agent.router).post(
        "/api/ai/tutor-agent/turn",
        json={"tutor_key": "nova", "learner_id": LEARNER, "persona_context": "Nova", "observation": {}},
        headers={"x-aivo-learner-id": LEARNER},
    )
    assert res.status_code == 200
    assert res.json()["kind"] == "fallback"
