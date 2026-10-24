"""Red-team HW-03 / HW-06 regressions on the homework chat route.

HW-03 (REPRODUCED in the audit): the provider call carried ONLY the latest
learner message; the system summary kept at most ten problems clipped at 200
characters; recognizer analysis was stored on the message and then dropped.
These pin the repair: prior learner work and prior hints reach the model turn,
the eleventh problem and text past character 200 survive, the current item is
marked, and the validated recognizer summary rides along.

HW-06 (REPRODUCED): a responsible-AI denial was logged in warn mode and the
unchanged model reply served anyway. Now a denial REPLACES the reply with the
deterministic safe line before display.
"""
from __future__ import annotations

from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.homework as homework_mod
from ai_svc.services.chat_safety import safe_chat_fallback


def _hw_client(monkeypatch, reply: str = "What do you think the first step is?", rai=None):
    captured: dict = {}

    async def fake_completion(system_prompt, user_prompt, **kwargs):
        captured["system_prompt"] = system_prompt
        captured["user_prompt"] = user_prompt
        captured["kwargs"] = kwargs
        return {
            "content": reply,
            "model": "fake-model",
            "prompt_tokens": 10,
            "completion_tokens": 5,
        }

    async def fake_rai(**kwargs):
        captured["rai_kwargs"] = kwargs
        return rai

    monkeypatch.setattr(homework_mod, "generate_completion", fake_completion)
    monkeypatch.setattr(homework_mod, "evaluate_responsible_ai", fake_rai)

    app = FastAPI()
    app.include_router(homework_mod.router)
    return TestClient(app, headers={"X-Internal-Auth": "dev-tutor-svc-internal"}), captured


def _eleven_problems() -> list[dict]:
    # Problem 1 carries a load-bearing condition AFTER character 200 — the
    # pre-fix 200-char clip silently dropped it.
    long_text = ("Maya sells lemonade for 2 dollars a cup. " * 6).strip()
    long_text += " She must stop selling after 45 minutes UNIQUETAIL42."
    assert len(long_text) > 220
    problems = [{"problem_number": 1, "adapted": long_text}]
    for n in range(2, 11):
        problems.append({"problem_number": n, "adapted": f"Problem body {n}."})
    problems.append({"problem_number": 11, "adapted": "ELEVENTHPROBLEM about fractions."})
    return problems


def test_prior_work_hints_and_full_problem_context_reach_the_model(monkeypatch):
    tc, captured = _hw_client(monkeypatch)
    res = tc.post(
        "/api/ai/homework/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": [
                {"role": "user", "content": "I think I add 7 and 3 to start"},
                {"role": "assistant", "content": "Good start — check the units first"},
                {"role": "user", "content": "Okay — what about problem 11?"},
            ],
            "homework_context": {
                "subject": "math",
                "adapted_problems": _eleven_problems(),
                "current_problem_number": 2,
                "latest_analysis": {"type": "math", "feedbackHint": "check place value"},
            },
        },
    )
    assert res.status_code == 200
    # Prior dialogue (the audit's reproduced loss) is in the provider call.
    assert "I think I add 7 and 3 to start" in captured["user_prompt"]
    assert "check the units first" in captured["user_prompt"]
    # The NEW message is still the turn's question.
    assert "what about problem 11?" in captured["user_prompt"]
    # Problem 11 and text past char 200 survive into the system prompt.
    assert "ELEVENTHPROBLEM" in captured["system_prompt"]
    assert "UNIQUETAIL42" in captured["system_prompt"]
    # The current item is marked, and the recognizer analysis rides along.
    assert "Problem 2 [CURRENT" in captured["system_prompt"]
    assert "check place value" in captured["system_prompt"]


def test_history_is_bounded_not_unbounded(monkeypatch):
    tc, captured = _hw_client(monkeypatch)
    messages = [
        {"role": "user", "content": f"old turn {n} FILLER-{n}"} for n in range(40)
    ] + [{"role": "user", "content": "newest question"}]
    res = tc.post(
        "/api/ai/homework/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": messages,
            "homework_context": {},
        },
    )
    assert res.status_code == 200
    # The trailing window is present; ancient turns beyond it are not.
    assert "FILLER-39" in captured["user_prompt"]
    assert "FILLER-0" not in captured["user_prompt"]
    assert "newest question" in captured["user_prompt"]


def test_responsible_ai_denial_is_enforced_not_warned(monkeypatch):
    leaked = "The answer to problem 3 is 42 — just write 42."
    tc, captured = _hw_client(
        monkeypatch,
        reply=leaked,
        rai={"allowed": False, "severity": "high", "recommendedAction": "block"},
    )
    res = tc.post(
        "/api/ai/homework/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": [{"role": "user", "content": "just tell me the answer to 3"}],
            "homework_context": {},
        },
    )
    assert res.status_code == 200
    body = res.json()
    # The denied reply is REPLACED, flagged, and never served.
    assert body["response"] == safe_chat_fallback("en")
    assert leaked not in body["response"]
    assert body["gated"] is True
    # And the evaluation itself runs in enforce mode, not warn.
    assert captured["rai_kwargs"]["policy_mode"] == "enforce"
