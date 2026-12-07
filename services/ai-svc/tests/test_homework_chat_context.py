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

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.homework as homework_mod
from ai_svc.services.chat_safety import safe_chat_fallback

from .homework_coaching_stub import as_action


def _hw_client(
    monkeypatch,
    reply: str = "What do you think the first step is?",
    rai=None,
    rai_enabled: bool = False,
):
    captured: dict = {}

    async def fake_completion(system_prompt, user_prompt, **kwargs):
        captured["system_prompt"] = system_prompt
        captured["user_prompt"] = user_prompt
        captured["kwargs"] = kwargs
        return {
            # C2: the stub model answers with a coaching action whose text
            # projection is exactly ``reply``.
            "content": as_action(reply, system_prompt),
            "model": "fake-model",
            "prompt_tokens": 10,
            "completion_tokens": 5,
        }

    async def fake_rai(**kwargs):
        captured["rai_kwargs"] = kwargs
        return rai

    monkeypatch.setattr(homework_mod, "generate_completion", fake_completion)
    monkeypatch.setattr(homework_mod, "evaluate_responsible_ai", fake_rai)
    monkeypatch.setenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", "1" if rai_enabled else "0")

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


@pytest.mark.parametrize(
    ("support_context", "expected", "discarded"),
    [
        (None, "death and grief", "food and eating"),
        ({"content_exclusions": ["food_and_eating", "UNVALIDATED_TOPIC"]}, "food and eating", "death and grief"),
        ({"content_exclusions": []}, None, "death and grief"),
    ],
)
def test_homework_chat_forwards_governed_topic_exclusions(monkeypatch, support_context, expected, discarded):
    client, captured = _hw_client(monkeypatch)
    response = client.post(
        "/api/ai/homework/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "brain_context": {"support_context": {"content_exclusions": ["death_and_grief"]}},
            "support_context": support_context,
            "messages": [{"role": "user", "content": "Help me add these fractions"}],
        },
    )
    assert response.status_code == 200, response.text
    prompt = captured["system_prompt"]
    if expected:
        assert prompt.count("## Learner content exclusions") == 1
        assert expected in prompt
    else:
        assert "## Learner content exclusions" not in prompt
    assert discarded not in prompt
    assert "UNVALIDATED_TOPIC" not in prompt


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
    messages = [{"role": "user", "content": f"old turn {n} FILLER-{n}"} for n in range(40)] + [
        {"role": "user", "content": "newest question"}
    ]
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
        rai_enabled=True,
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
    assert body["policy_outcome"] == "deny"
    assert body["policy_enforced_by"] == "responsible-ai-svc"
    # And the evaluation itself runs in enforce mode, not warn.
    assert captured["rai_kwargs"]["policy_mode"] == "enforce"


# ---- Red-team G06: required-policy availability ----------------------------


def test_unavailable_required_evaluator_withholds_despite_local_validation(monkeypatch):
    leaked = "The answer is 42 — just write 42."
    # Flag ON, evaluator call fails (returns None): NOT an implicit pass. BX07:
    # the local validator is answer-withholding/1 and it runs on every reply —
    # the leak is regenerated once (the stub leaks again) and the deterministic
    # ladder step is served.
    tc, _ = _hw_client(monkeypatch, reply=leaked, rai=None, rai_enabled=True)
    res = tc.post(
        "/api/ai/homework/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": [{"role": "user", "content": "what is 6 times 7"}],
            "homework_context": {},
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["policy_outcome"] == "unavailable"
    assert body["gated"] is True
    assert body["response"] == safe_chat_fallback("en")
    assert leaked not in body["response"]
    assert body["policy_enforced_by"] == "responsible-ai-unavailable"
    assert homework_mod.LOCAL_INTEGRITY_POLICY_VERSION == "answer-withholding/1"
    assert body["answer_withholding"]["outcome"] == "block"


def test_unavailable_evaluator_withholds_even_a_locally_clean_reply(monkeypatch):
    tc, _ = _hw_client(
        monkeypatch, reply="What operation does the problem ask for?", rai=None, rai_enabled=True
    )
    res = tc.post(
        "/api/ai/homework/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": [{"role": "user", "content": "help"}],
            "homework_context": {},
        },
    )
    body = res.json()
    assert body["policy_outcome"] == "unavailable"
    assert body["gated"] is True
    assert body["response"] == safe_chat_fallback("en")


def test_flag_off_defers_to_the_deterministic_validator(monkeypatch):
    # With guardrails absent from the deployment (production refuses to boot
    # without the flag), the deterministic validator is the enforcement and
    # the validated reply is served — never a blanket block.
    tc, captured = _hw_client(monkeypatch, rai_enabled=False)
    res = tc.post(
        "/api/ai/homework/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": [{"role": "user", "content": "help"}],
            "homework_context": {},
        },
    )
    body = res.json()
    assert body["policy_outcome"] == "not_applicable"
    assert body["response"] == "What do you think the first step is?"
    # The boundary is still consulted on every reply (an ENABLED deployment
    # fails closed — covered above); flag-off never skips the call.
    assert "rai_kwargs" in captured


# ---- Red-team G02: current item survives shape and budget -------------------


def test_question_20_of_a_long_worksheet_is_rendered_first_with_marker(monkeypatch):
    tc, captured = _hw_client(monkeypatch)
    filler = "A long filler problem about trains and apples. " * 30  # ~1400 chars each
    problems = [{"problem_number": n, "adapted": f"{filler} (problem {n})"} for n in range(1, 20)]
    problems.append(
        {"problem_number": 20, "adapted": "TWENTIETHPROBLEM with its essential condition."}
    )
    res = tc.post(
        "/api/ai/homework/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": [{"role": "user", "content": "help with question 20"}],
            "homework_context": {
                "subject": "math",
                "adapted_problems": problems,
                "current_problem_number": 20,
            },
        },
    )
    assert res.status_code == 200
    sp = captured["system_prompt"]
    assert "TWENTIETHPROBLEM" in sp
    assert "Problem 20 [CURRENT" in sp
    # The current item renders BEFORE the filler neighbours.
    assert sp.index("Problem 20 [CURRENT") < sp.index("(problem 1)")


def test_long_current_problem_keeps_trailing_condition_and_reports_any_cut(monkeypatch):
    tc, captured = _hw_client(monkeypatch)
    long_problem = ("Fill rate detail sentence. " * 70).strip()  # ~1900 chars
    long_problem += " FINAL-CONDITION: stop when the tank is half full."
    tc.post(
        "/api/ai/homework/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": [{"role": "user", "content": "help"}],
            "homework_context": {
                "subject": "math",
                "adapted_problems": [{"problem_number": 1, "adapted": long_problem}],
                "current_problem_number": 1,
            },
        },
    )
    sp = captured["system_prompt"]
    # >1500 chars but within the current item's 4000 budget: nothing lost.
    assert "FINAL-CONDITION" in sp

    # Beyond even the current-item budget, the cut is REPORTED, never silent.
    huge = "x" * 4200
    tc2, captured2 = _hw_client(monkeypatch)
    tc2.post(
        "/api/ai/homework/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": [{"role": "user", "content": "help"}],
            "homework_context": {
                "subject": "math",
                "adapted_problems": [{"problem_number": 1, "adapted": huge}],
                "current_problem_number": 1,
            },
        },
    )
    assert "TRUNCATED" in captured2["system_prompt"]


def test_raw_ocr_rows_resolve_the_current_item(monkeypatch):
    tc, captured = _hw_client(monkeypatch)
    res = tc.post(
        "/api/ai/homework/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_SCIENCE",
            "learner_id": "L1",
            "messages": [{"role": "user", "content": "help with 7"}],
            "homework_context": {
                "subject": "science",
                # Raw OCR shape: the supported fallback after a failed adaptation.
                "adapted_problems": [
                    {"number": 6, "problem_text": "Label the diagram."},
                    {"number": 7, "problem_text": "RAWOCRQUESTION about the water cycle."},
                ],
                "current_problem_number": 7,
            },
        },
    )
    assert res.status_code == 200
    sp = captured["system_prompt"]
    assert "Problem 7 [CURRENT" in sp
    assert "RAWOCRQUESTION" in sp
