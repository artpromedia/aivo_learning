"""K-T3: the lesson's response language reaches every learner-facing model call.

`response_language`, when it resolves to a language, is the explicit locale of
the call (Response Language directive, routing, the withholding ladder, safe
fallbacks). Without it every request behaves exactly as before. No real model
is called: the gateways are replaced with fakes.
"""

from __future__ import annotations

import asyncio

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.generate as generate_mod
from ai_svc.agent.loop import AgentTurnRequest
from ai_svc.routes.generate import ContentRequest, TutorChatRequest
from ai_svc.routes.homework import HomeworkChatRequest
from ai_svc.services.prompt_builder import build_content_generation_prompt, explicit_response_locale

CONTENT = {"subject": "Math", "topic": "Fractions", "grade_target": "4", "delivery_level": "2"}


class TestExplicitResponseLocale:
    def test_response_language_wins_when_it_resolves(self):
        assert explicit_response_locale("de", "es") == "de"
        assert explicit_response_locale("pt-BR", None) == "pt"
        assert explicit_response_locale("Arabic", "en") == "ar"

    def test_absent_or_unresolvable_keeps_the_legacy_locale(self):
        assert explicit_response_locale(None, "es") == "es"
        assert explicit_response_locale("", "es") == "es"
        assert explicit_response_locale("xx-YY", "es") == "es"
        assert explicit_response_locale(None, None) is None


class TestRequestModels:
    @pytest.mark.parametrize(
        "model,base",
        [
            (TutorChatRequest, {"tutor_sku": "ADDON_TUTOR_MATH", "learner_id": "L1"}),
            (HomeworkChatRequest, {"tutor_sku": "ADDON_TUTOR_MATH", "learner_id": "L1"}),
            (
                AgentTurnRequest,
                {"tutor_key": "nova", "persona_context": "You are Nova.", "observation": {}},
            ),
        ],
    )
    def test_response_language_becomes_the_explicit_locale(self, model, base):
        assert model(**base, locale="es", response_language="de").locale == "de"
        assert model(**base, locale="es").locale == "es"
        assert model(**base).locale is None
        assert model(**base, locale="fr", response_language="nope").locale == "fr"

    def test_content_request_defaults_to_no_response_language(self):
        assert ContentRequest(**CONTENT).response_language is None
        assert ContentRequest(**CONTENT, response_language="hi").response_language == "hi"


class TestContentGeneration:
    def test_english_prompt_is_unchanged_without_a_response_language(self):
        system, _ = build_content_generation_prompt(
            subject="Math", topic="Fractions", grade_target="4", delivery_level="2",
            functioning_level="STANDARD", brain_context={},
        )
        assert "Written entirely in English" in system

    def test_generate_route_passes_the_response_language_to_the_prompt(self, monkeypatch):
        seen: list[dict] = []

        class Stop(Exception):
            pass

        def fake_prompt(**kwargs):
            seen.append(kwargs)
            raise Stop()

        monkeypatch.setattr(generate_mod, "build_content_generation_prompt", fake_prompt)
        for payload in (CONTENT, {**CONTENT, "response_language": "de"}):
            with pytest.raises(Stop):
                asyncio.run(generate_mod.generate_content(ContentRequest(**payload)))
        assert seen[0]["locale"] is None
        assert seen[1]["locale"] == "de"
        system, _ = build_content_generation_prompt(
            subject="Math", topic="Fractions", grade_target="4", delivery_level="2",
            functioning_level="STANDARD", brain_context={}, locale="de",
        )
        assert "Written entirely in German" in system


@pytest.fixture
def chat_client(monkeypatch):
    captured: list[list[dict]] = []

    async def fake_chat(messages, max_tokens=1500, tenant_id=None, **kwargs):
        captured.append(messages)
        return (
            {"content": "Gut gemacht!", "model": "fake-model", "prompt_tokens": 10, "completion_tokens": 5},
            "fake-model",
        )

    async def fake_rai(**kwargs):
        return {"allowed": True}

    monkeypatch.setattr(generate_mod, "generate_chat_completion", fake_chat)
    monkeypatch.setattr(generate_mod, "evaluate_responsible_ai", fake_rai)
    app = FastAPI()
    app.include_router(generate_mod.router)
    return TestClient(app, headers={"X-Internal-Auth": "dev-tutor-svc-internal"}), captured


def _system(captured: list[list[dict]]) -> str:
    return captured[-1][0]["content"]


class TestTutorChatRoute:
    def test_without_response_language_the_legacy_locale_decides(self, chat_client):
        tc, captured = chat_client
        body = {"tutor_sku": "ADDON_TUTOR_MATH", "learner_id": "L1", "messages": [{"role": "user", "content": "Hola"}]}
        assert tc.post("/api/ai/tutor/chat", json={**body, "locale": "es"}).status_code == 200
        assert "Respond entirely in Spanish" in _system(captured)
        assert tc.post("/api/ai/tutor/chat", json=body).status_code == 200
        assert "Respond entirely in English" in _system(captured)

    def test_response_language_sets_the_reply_language(self, chat_client):
        tc, captured = chat_client
        body = {
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": [{"role": "user", "content": "Hallo"}],
            "locale": "es",
            "response_language": "de",
        }
        assert tc.post("/api/ai/tutor/chat", json=body).status_code == 200
        assert "Respond entirely in German" in _system(captured)
        assert "Respond entirely in Spanish" not in _system(captured)
