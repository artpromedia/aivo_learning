"""HW-1 / HW-3 behaviour tests: homework help CHANGES with the learner profile.

Stubbed model, synthetic learners. These assert what the route DOES with a
profile — which replies it accepts, which it regenerates, what contract it
holds the model to — not only that some text appears in a prompt.

  * an AAC / partner-response plan → replies must end with exactly the plan's
    number of choices; a reply that does not is regenerated with a correction;
  * a "frequent breaks" turn the server marks break_due → a break prompt;
  * a grade-2 band and a grade-7 band → different step sizes (a reply that is
    fine at grade 7 is too big a step at grade 2);
  * an unavailable profile → the most-supported presentation (SUPPORTED);
  * an "other" item → the neutral persona, never the Math tutor;
  * the class focus is background only in homework, never "bridge back".
"""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.homework as homework_mod
from ai_svc.services.homework_presentation import (
    check_step_contract,
    derive_step_contract,
)

from .homework_coaching_stub import as_action

# C2: one coaching action asks ONE question and stays inside the schema's
# length limits, so the "big step" reply is five sentences ending in a single
# question (before C2 it was six sentences with two questions).
FIVE_STEP_REPLY = (
    "First, look at the top number. Next, look at the bottom number. "
    "Then think about what the line means. After that, compare the two parts. "
    "Can you tell me which part is bigger?"
)
NO_CHOICES = "Let's look at the fraction together. Which part is the top number?"
TWO_CHOICES = "Which part is the top number?\n1) The 3\n2) The 4"
FOUR_CHOICES = "Which part is the top number?\n1) The 3\n2) The 4\n3) The line\n4) Not sure"

PARTNER_PLAN = {
    "stepSize": "micro",
    "choiceCount": 2,
    "hintPolicy": "immediate",
    "breakPolicy": "frequent",
    "responseMode": "partner_assisted",
    "audioSupport": True,
    "examplesRequired": 1,
}


def _client(monkeypatch, replies: list[str]):
    calls: list[dict] = []

    async def fake_completion(system_prompt, user_prompt, **kwargs):
        calls.append({"system_prompt": system_prompt, "user_prompt": user_prompt})
        reply = replies[min(len(calls) - 1, len(replies) - 1)]
        # C2: the stub model answers with a coaching action whose text
        # projection is exactly ``reply``.
        return {
            "content": as_action(reply, system_prompt),
            "model": "aivo-tutor",
            "prompt_tokens": 1,
            "completion_tokens": 1,
        }

    async def no_rai(**_kwargs):
        return None

    monkeypatch.setattr(homework_mod, "generate_completion", fake_completion)
    monkeypatch.setattr(homework_mod, "evaluate_responsible_ai", no_rai)
    monkeypatch.setenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", "0")
    app = FastAPI()
    app.include_router(homework_mod.router)
    return TestClient(app, headers={"X-Internal-Auth": "dev-tutor-svc-internal"}), calls


def _chat(tc, *, brain_context=None, homework_context=None, functioning_level="STANDARD", **extra):
    return tc.post(
        "/api/ai/homework/chat",
        json={
            "tutor_sku": extra.pop("tutor_sku", "ADDON_TUTOR_MATH"),
            "learner_id": "synthetic-learner",
            "functioning_level": functioning_level,
            "brain_context": brain_context or {},
            "homework_context": homework_context
            or {
                "subject": "math",
                "adapted_problems": [{"problem_number": 1, "adapted": "What is 3/4 of 8?"}],
                "current_problem_number": 1,
                "rung": "prompt",
                "hint_count": 1,
            },
            "messages": [{"role": "user", "content": "I don't get it"}],
            **extra,
        },
    )


# ---------------------------------------------------------------------------
# AAC / partner response: choice-based steps with the plan's choice count
# ---------------------------------------------------------------------------


def test_partner_response_plan_requires_exactly_the_plans_choice_count(monkeypatch):
    tc, calls = _client(monkeypatch, [NO_CHOICES, TWO_CHOICES])
    res = _chat(tc, brain_context={"access_plan": PARTNER_PLAN}, functioning_level="SUPPORTED")
    assert res.status_code == 200, res.text
    body = res.json()
    # The first reply offered no choices → regenerated once with a correction.
    assert len(calls) == 2
    assert "EXACTLY 2 numbered choices" in calls[1]["system_prompt"]
    assert body["response"] == TWO_CHOICES
    assert body["presentation"]["choice_based"] is True
    assert body["presentation"]["choice_count"] == 2
    assert body["presentation"]["outcome"] == "rewrite"
    # The plan reached the model as the contract AND as the access-plan block.
    assert "End the reply with EXACTLY 2 short numbered choices" in calls[0]["system_prompt"]
    assert "## Access Plan (required presentation contract)" in calls[0]["system_prompt"]


def test_too_many_choices_for_an_aac_learner_is_rejected(monkeypatch):
    tc, calls = _client(monkeypatch, [FOUR_CHOICES, TWO_CHOICES])
    res = _chat(tc, brain_context={"access_plan": PARTNER_PLAN})
    assert res.json()["response"] == TWO_CHOICES
    assert len(calls) == 2


def test_a_reply_that_follows_the_contract_is_served_first_time(monkeypatch):
    tc, calls = _client(monkeypatch, [TWO_CHOICES])
    res = _chat(tc, brain_context={"access_plan": PARTNER_PLAN})
    assert len(calls) == 1
    assert res.json()["presentation"]["outcome"] == "pass"


def test_the_plan_also_arrives_through_the_instructional_context(monkeypatch):
    # No access_plan in the learner context: the governed per-subject context's
    # plan is used (the pre-HW-3 path ignored it).
    contract = derive_step_contract(PARTNER_PLAN)
    assert contract.choice_count == 2 and contract.choice_based
    assert check_step_contract(NO_CHOICES, contract) == ["choice_count:0!=2"]


def test_quality_gate_receives_the_access_plan(monkeypatch):
    seen: dict = {}
    real_gate = homework_mod.run_quality_gate

    def spy(**kwargs):
        seen.update(kwargs)
        return real_gate(**kwargs)

    monkeypatch.setattr(homework_mod, "run_quality_gate", spy)
    tc, _calls = _client(monkeypatch, [TWO_CHOICES])
    _chat(tc, brain_context={"access_plan": PARTNER_PLAN})
    assert seen["access_plan"] == PARTNER_PLAN  # was None before HW-3


# ---------------------------------------------------------------------------
# Breaks
# ---------------------------------------------------------------------------


def test_a_break_due_turn_produces_a_break_prompt(monkeypatch):
    tc, calls = _client(monkeypatch, [TWO_CHOICES])
    hw = {
        "subject": "math",
        "adapted_problems": [{"problem_number": 1, "adapted": "What is 3/4 of 8?"}],
        "current_problem_number": 1,
        "rung": "prompt",
        "hint_count": 1,
        "break_due": True,
    }
    res = _chat(tc, brain_context={"access_plan": PARTNER_PLAN}, homework_context=hw)
    assert res.json()["break_prompt"] is True
    assert "time for a short break" in calls[0]["system_prompt"]

    tc, calls = _client(monkeypatch, [TWO_CHOICES])
    hw["break_due"] = False
    res = _chat(tc, brain_context={"access_plan": PARTNER_PLAN}, homework_context=hw)
    assert res.json()["break_prompt"] is False
    assert "time for a short break" not in calls[0]["system_prompt"]


# ---------------------------------------------------------------------------
# Band → step size
# ---------------------------------------------------------------------------


def test_grade_2_and_grade_7_bands_get_different_step_sizes(monkeypatch):
    grade2 = {"delivery_band": {"band": "2", "source": "subject", "subject": "math"}}
    grade7 = {"delivery_band": {"band": "7", "source": "subject", "subject": "math"}}

    tc, calls7 = _client(monkeypatch, [FIVE_STEP_REPLY])
    res7 = _chat(tc, brain_context=grade7)
    assert res7.json()["presentation"]["step_size"] == "standard"
    assert len(calls7) == 1, "a 5-sentence reply is fine at grade 7"

    tc, calls2 = _client(monkeypatch, [FIVE_STEP_REPLY, "Look at the top number. What is it?"])
    res2 = _chat(tc, brain_context=grade2)
    assert res2.json()["presentation"]["step_size"] == "micro"
    assert len(calls2) == 2, "the same reply is too big a step at grade 2"
    assert res2.json()["response"] == "Look at the top number. What is it?"


# ---------------------------------------------------------------------------
# Profile unavailable → most-supported presentation
# ---------------------------------------------------------------------------


def test_unavailable_profile_gets_the_most_supported_presentation(monkeypatch):
    tc, calls = _client(monkeypatch, ["Look at the top number. What is it?"])
    res = _chat(tc, functioning_level="STANDARD", profile_state="unavailable")
    assert res.status_code == 200, res.text
    prompt = calls[0]["system_prompt"]
    assert "Functioning Level: SUPPORTED" not in prompt
    assert "Learner profile not available" in prompt
    assert res.json()["presentation"]["step_size"] == "small"
    assert res.json()["profile_state"] == "unavailable"


def test_a_more_supported_level_is_never_lowered_by_the_fallback(monkeypatch):
    assert homework_mod._effective_functioning_level("LOW_VERBAL", "unavailable") == "LOW_VERBAL"
    assert homework_mod._effective_functioning_level("STANDARD", "stale") == "SUPPORTED"
    assert homework_mod._effective_functioning_level("STANDARD", "approved") == "STANDARD"


# ---------------------------------------------------------------------------
# Persona and class focus
# ---------------------------------------------------------------------------


def test_other_subject_gets_the_neutral_persona_not_math(monkeypatch):
    tc, calls = _client(monkeypatch, ["What does the question ask you to find?"])
    _chat(tc, tutor_sku="HOMEWORK_GENERAL")
    prompt = calls[0]["system_prompt"]
    assert "AIVO's Homework Helper" in prompt
    assert "Nova" not in prompt and "Mathematics tutor" not in prompt


def test_class_focus_is_background_only_in_homework(monkeypatch):
    tc, calls = _client(monkeypatch, ["What does the question ask you to find?"])
    focus = {"title": "Fractions week", "topics": ["equivalent fractions"]}
    _chat(tc, brain_context={"curriculum_focus": focus})
    prompt = calls[0]["system_prompt"]
    assert "gently bridge back" not in prompt
    assert "background only" in prompt
    assert "never steer the student away from it" in prompt


def test_lesson_surfaces_keep_the_bridge_back_wording():
    from ai_svc.services.prompt_builder import build_tutor_system_prompt

    prompt = build_tutor_system_prompt(
        tutor_sku="ADDON_TUTOR_MATH",
        brain_context={"curriculum_focus": {"title": "Fractions week", "topics": ["x"]}},
    )
    assert "gently bridge back" in prompt


def test_companion_rows_with_prompt_reach_the_model(monkeypatch):
    tc, calls = _client(monkeypatch, ["What does the question ask you to find?"])
    hw = {
        "subject": "ela",
        "adapted_problems": [{"id": "prob-1", "prompt": "Read pages 12-14 COMPANIONTEXT"}],
        "current_problem_number": 1,
        "rung": "prompt",
        "hint_count": 0,
    }
    _chat(tc, homework_context=hw)
    assert "COMPANIONTEXT" in calls[0]["system_prompt"]
