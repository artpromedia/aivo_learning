"""The tutor-chat and homework-chat routes actually CONSUME the instructional
context (four-area Discovery P04): the readability gate targets its reading-demand
band (never a silent "12"), routing keys on its delivery band, Math and ELA
prompts differ, the homework prompt carries the context block despite the persona
truncation, a conflicting top-level delivery_level is ignored, and an absent
context keeps the legacy path (or 422 under the strict rollout flag).
"""
from __future__ import annotations

import copy
import json
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.generate as generate_mod
import ai_svc.routes.homework as homework_mod

GOLDEN = json.loads(
    (
        Path(__file__).resolve().parents[3]
        / "packages/aivo-intelligence-contracts/schemas/golden/instructional-context.cases.json"
    ).read_text()
)
CTX = {c["id"]: c["context"] for c in GOLDEN["cases"]}


def _chat_client(monkeypatch, reply: str = "Look at the number line again."):
    captured: dict = {"system": None, "gate_level": None, "routing_level": None}

    async def fake_chat(messages, max_tokens=1500, tenant_id=None, **kwargs):
        captured["system"] = messages[0]["content"]
        routing = kwargs.get("routing")
        captured["routing_level"] = getattr(routing, "delivery_level", None)
        return (
            {"content": reply, "model": "fake-model", "prompt_tokens": 10, "completion_tokens": 5,
             "receipt_id": None},
            "fake-model",
        )

    real_gate = generate_mod.run_quality_gate

    def spy_gate(*, content, delivery_level, **kwargs):
        captured["gate_level"] = delivery_level
        return real_gate(content=content, delivery_level=delivery_level, **kwargs)

    async def fake_rai(**kwargs):
        return None

    monkeypatch.setattr(generate_mod, "generate_chat_completion", fake_chat)
    monkeypatch.setattr(generate_mod, "run_quality_gate", spy_gate)
    monkeypatch.setattr(generate_mod, "evaluate_responsible_ai", fake_rai)

    app = FastAPI()
    app.include_router(generate_mod.router)
    return TestClient(app, headers={"X-Internal-Auth": "dev-tutor-svc-internal"}), captured


def _homework_client(monkeypatch, reply: str = "What is the first step?"):
    captured: dict = {"system": None, "gate_level": None, "routing_level": None}

    async def fake_completion(system_prompt, user_prompt, **kwargs):
        captured["system"] = system_prompt
        routing = kwargs.get("routing")
        captured["routing_level"] = getattr(routing, "delivery_level", None)
        return {"content": reply, "model": "fake-model", "prompt_tokens": 10, "completion_tokens": 5,
                "receipt_id": None}

    real_gate = homework_mod.run_quality_gate

    def spy_gate(*, content, delivery_level, **kwargs):
        captured["gate_level"] = delivery_level
        return real_gate(content=content, delivery_level=delivery_level, **kwargs)

    async def fake_rai(**kwargs):
        return None

    monkeypatch.setattr(homework_mod, "generate_completion", fake_completion)
    monkeypatch.setattr(homework_mod, "run_quality_gate", spy_gate)
    monkeypatch.setattr(homework_mod, "evaluate_responsible_ai", fake_rai)

    app = FastAPI()
    app.include_router(homework_mod.router)
    return TestClient(app, headers={"X-Internal-Auth": "dev-tutor-svc-internal"}), captured


def test_gate_uses_reading_band_never_12_when_context_present(monkeypatch):
    tc, cap = _chat_client(monkeypatch)
    res = tc.post(
        "/api/ai/tutor/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": [],
            "instructional_context": CTX["g7-math-band5"],
        },
    )
    assert res.status_code == 200
    # Readability gate targets the reading demand (4), routing the delivery band (5).
    assert cap["gate_level"] == "4"
    assert cap["routing_level"] == "5"
    assert cap["gate_level"] != "12"


def test_math_and_ela_prompts_differ(monkeypatch):
    tc, cap = _chat_client(monkeypatch)
    tc.post(
        "/api/ai/tutor/chat",
        json={"tutor_sku": "ADDON_TUTOR_MATH", "learner_id": "L1", "messages": [],
              "instructional_context": CTX["g7-math-band5"]},
    )
    math_prompt = cap["system"]
    math_gate = cap["gate_level"]
    tc.post(
        "/api/ai/tutor/chat",
        json={"tutor_sku": "ADDON_TUTOR_ELA", "learner_id": "L1", "messages": [],
              "instructional_context": CTX["g7-ela-reading-band4"]},
    )
    assert math_prompt != cap["system"]
    assert "Grade 5" in math_prompt  # math instructional band
    assert "Grade 4" in cap["system"]  # reading instructional band
    # Same reading access → same reading-demand gate; the point is the prompts differ.
    assert math_gate == "4"


def test_conflicting_top_level_delivery_level_is_ignored(monkeypatch):
    tc, cap = _chat_client(monkeypatch)
    tc.post(
        "/api/ai/tutor/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": [],
            # A stale top-level delivery_level must NOT win over the context.
            "brain_context": {"delivery_level": "12"},
            "instructional_context": CTX["g7-math-band5"],
        },
    )
    assert cap["gate_level"] == "4"
    assert cap["routing_level"] == "5"


def test_absent_context_keeps_legacy_12(monkeypatch):
    tc, cap = _chat_client(monkeypatch)
    tc.post(
        "/api/ai/tutor/chat",
        json={"tutor_sku": "ADDON_TUTOR_MATH", "learner_id": "L1", "messages": []},
    )
    assert cap["gate_level"] == "12"  # legacy permissive ceiling preserved


def test_absent_context_422_under_strict(monkeypatch):
    monkeypatch.setenv("AIVO_REQUIRE_INSTRUCTIONAL_CONTEXT", "strict")
    tc, _cap = _chat_client(monkeypatch)
    res = tc.post(
        "/api/ai/tutor/chat",
        json={"tutor_sku": "ADDON_TUTOR_MATH", "learner_id": "L1", "messages": []},
    )
    assert res.status_code == 422


def test_invalid_context_422(monkeypatch):
    tampered = copy.deepcopy(CTX["g7-math-band5"])
    tampered["fingerprint"] = "sha256:" + "0" * 64
    tc, _cap = _chat_client(monkeypatch)
    res = tc.post(
        "/api/ai/tutor/chat",
        json={"tutor_sku": "ADDON_TUTOR_MATH", "learner_id": "L1", "messages": [],
              "instructional_context": tampered},
    )
    assert res.status_code == 422


def test_homework_chat_prompt_carries_context_block_despite_truncation(monkeypatch):
    tc, cap = _homework_client(monkeypatch)
    res = tc.post(
        "/api/ai/homework/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": [{"role": "user", "content": "Help with problem 1"}],
            "instructional_context": CTX["g7-math-band5"],
        },
    )
    assert res.status_code == 200
    # The context block survives the 500-char persona truncation.
    assert "Instructional Context" in cap["system"]
    assert "reading level" in cap["system"].lower()
    # Readability gate uses the reading demand, not "12".
    assert cap["gate_level"] == "4"


def test_homework_chat_stale_adaptation_uses_original_problems(monkeypatch):
    tc, cap = _homework_client(monkeypatch)
    tc.post(
        "/api/ai/homework/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": [{"role": "user", "content": "Help"}],
            "instructional_context": CTX["g7-math-band5"],
            "homework_context": {
                "adaptation_stale": True,
                "adapted_problems": [
                    {"problem_number": 1, "original": "ORIGINAL TEXT HERE", "adapted": "STALE ADAPTED TEXT"}
                ],
            },
        },
    )
    assert "ORIGINAL TEXT HERE" in cap["system"]
    assert "STALE ADAPTED TEXT" not in cap["system"]
