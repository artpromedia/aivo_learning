"""Regression tests for /api/ai/tutor/chat multi-turn behaviour.

The route used to build the full message list and then discard it, sending
only the final user message through the single-turn gateway — the tutor
"forgot" the entire conversation on every turn. These tests pin that the
whole history (system prompt first) reaches the chat gateway.
"""

from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.generate as generate_mod


@pytest.fixture
def client(monkeypatch):
    captured: dict = {}

    async def fake_chat(messages, max_tokens=1500, tenant_id=None, **kwargs):
        captured["messages"] = messages
        captured["tenant_id"] = tenant_id
        return (
            {
                "content": "That's right — you found the pattern!",
                "model": "fake-model",
                "prompt_tokens": 10,
                "completion_tokens": 5,
            },
            "fake-model",
        )

    async def fake_rai(**kwargs):
        return {"allowed": True}

    monkeypatch.setattr(generate_mod, "generate_chat_completion", fake_chat)
    monkeypatch.setattr(generate_mod, "evaluate_responsible_ai", fake_rai)

    app = FastAPI()
    app.include_router(generate_mod.router)
    return TestClient(app, headers={"X-Internal-Auth": "dev-tutor-svc-internal"}), captured


HISTORY = [
    {"role": "user", "content": "Can we do fractions?"},
    {"role": "assistant", "content": "Sure! What is 1/2 of 4?"},
    {"role": "user", "content": "Is it 2?"},
]


def test_full_history_reaches_the_llm(client):
    tc, captured = client
    res = tc.post(
        "/api/ai/tutor/chat",
        json={"tutor_sku": "ADDON_TUTOR_MATH", "learner_id": "L1", "messages": HISTORY},
    )
    assert res.status_code == 200
    messages = captured["messages"]
    # system prompt first, then the complete conversation in order
    assert messages[0]["role"] == "system"
    assert [m["content"] for m in messages[1:]] == [m["content"] for m in HISTORY]


def test_empty_history_still_greets(client):
    tc, captured = client
    res = tc.post(
        "/api/ai/tutor/chat",
        json={"tutor_sku": "ADDON_TUTOR_MATH", "learner_id": "L1", "messages": []},
    )
    assert res.status_code == 200
    messages = captured["messages"]
    assert messages[0]["role"] == "system"
    assert messages[1]["role"] == "user"
    assert len(messages) == 2
