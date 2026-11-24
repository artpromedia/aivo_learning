# ruff: noqa: RUF001, RUF003 — "×" is the operator children's problems use.
"""BX07 — one answer-withholding check on every homework reply.

Pins, on the ai-svc homework surfaces:
  * chat: answer-withholding/1 runs in ENFORCE mode on every reply — flag or
    no flag — with ONE regeneration (correction block appended, key never
    echoed) and then the deterministic ladder step;
  * the server-held key (homework_context.current_expected_answer) never
    reaches a prompt, a log line or the response;
  * the full persona (IEP goals, accommodations) reaches the model;
  * readability is a hard gate sharing the single regeneration;
  * the rung / hint count drive the worked-example rule (parallel problem);
  * routing.signals.for_homework_chat finds the current problem's key;
  * the homework adapter emits expected_answer and replaces leaking scaffolding;
  * the responsible-AI client presents x-service-token;
  * homework model calls name an all-AIVO chain with hosted_allowed=False.
"""

from __future__ import annotations

import json
import logging
from typing import Any
from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.homework as homework_mod
import ai_svc.services.answer_withholding as aw_mod
import ai_svc.vision.homework_adapter as adapter_mod
from ai_svc import _observability
from ai_svc.routing import signals
from ai_svc.routing.errors import SelfHostedUnavailable
from ai_svc.services.answer_withholding import ladder_step
from ai_svc.services.budget_caps import BudgetExceeded
from ai_svc.services.prompt_builder import build_tutor_system_prompt
from ai_svc.services.self_hosted_route import is_aivo_model

from .homework_coaching_stub import (
    action_json,
    as_action,
    example_ids_from_prompt,
    item_id_from_prompt,
)

HEADERS = {"X-Internal-Auth": "dev-tutor-svc-internal"}
CLEAN = "What do you get if you count by sixes, seven times?"
HARD_TO_READ = (
    "Contemplating multiplicative relationships necessitates comprehending fundamental "
    "arithmetical principles underlying commutativity and associativity simultaneously."
)


_DEFAULT_RAI = object()


def _client(monkeypatch, replies: list[Any], *, rai=_DEFAULT_RAI, rai_enabled: bool = False):
    """A homework client whose stub model serves ``replies`` in order (an
    Exception instance is raised instead of served).

    C2: homework chat serves the validated text projection of a structured
    coaching action, so each plain reply is returned as the action a model
    would emit for it (``as_action``) — its projection is exactly the reply,
    and answer-withholding/1 judges that projection as the second check."""
    calls: list[dict[str, Any]] = []

    async def fake_completion(system_prompt, user_prompt, **kwargs):
        calls.append({"system_prompt": system_prompt, "user_prompt": user_prompt, **kwargs})
        reply = replies[min(len(calls), len(replies)) - 1]
        if isinstance(reply, BaseException):
            raise reply
        return {
            "content": as_action(reply, system_prompt),
            "model": "aivo-tutor",
            "prompt_tokens": 10,
            "completion_tokens": 5,
        }

    rai_calls: list[dict[str, Any]] = []

    async def fake_rai(**kwargs):
        rai_calls.append(kwargs)
        return {"allowed": True} if rai is _DEFAULT_RAI else rai

    monkeypatch.setattr(homework_mod, "generate_completion", fake_completion)
    monkeypatch.setattr(homework_mod, "evaluate_responsible_ai", fake_rai)
    monkeypatch.setenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", "1" if rai_enabled else "0")
    app = FastAPI()
    app.include_router(homework_mod.router)
    return TestClient(app, headers=HEADERS), calls, rai_calls


def _body(**homework_context: Any) -> dict[str, Any]:
    ctx: dict[str, Any] = {
        "subject": "math",
        "adapted_problems": [
            {"problem_number": 1, "adapted": "What is 6 × 7?"},
            {"problem_number": 2, "adapted": "What is 3 + 4?"},
        ],
        "current_problem_number": 1,
        "current_expected_answer": "42",
        "rung": "prompt",
        "hint_count": 0,
    }
    ctx.update(homework_context)
    return {
        "tutor_sku": "ADDON_TUTOR_MATH",
        "learner_id": "L1",
        "messages": [{"role": "user", "content": "I need help with this one"}],
        "homework_context": ctx,
    }


# ── (a) enforce mode: one regeneration, then the ladder ──────────────────


def test_leak_is_regenerated_once_and_the_clean_reply_is_served(monkeypatch):
    tc, calls, _ = _client(monkeypatch, ["Great job! 6×7 is 42", CLEAN])
    res = tc.post("/api/ai/homework/chat", json=_body())
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["response"] == CLEAN
    assert len(calls) == 2
    # The correction block names the violation and rides the SAME chain/kwargs.
    retry_system = calls[1]["system_prompt"]
    assert "ANSWER WITHHOLDING CORRECTION" in retry_system
    assert retry_system.startswith(calls[0]["system_prompt"])
    for key in ("user_prompt", "model_chain", "hosted_allowed", "max_tokens", "temperature"):
        assert calls[1][key] == calls[0][key]
    aw = body["answer_withholding"]
    assert aw["version"] == "answer-withholding/1"
    assert aw["outcome"] == "rewrite"
    assert aw["codes"] == ["own_problem_computed"]
    assert aw["key_source"] == "provided"
    assert aw["retry_codes"] == []
    assert body["policy_enforced_by"] == "answer-withholding/1"
    assert body["gated"] is False


def test_leak_twice_serves_the_ladder_step(monkeypatch):
    tc, calls, _ = _client(monkeypatch, ["Great job! 6×7 is 42", "Well done, 6 × 7 = 42!"])
    res = tc.post("/api/ai/homework/chat", json=_body())
    body = res.json()
    assert len(calls) == 2  # exactly ONE regeneration
    assert body["response"] == ladder_step("prompt", problem_text="What is 6 × 7?", locale="en")
    assert "42" not in body["response"]
    assert body["answer_withholding"]["outcome"] == "block"
    assert body["answer_withholding"]["retry_codes"]
    assert body["gated"] is True
    assert body["policy_enforced_by"] == "answer-withholding/1"


def test_known_key_leaked_mid_reply_is_caught(monkeypatch):
    problem = "A garden is 6 cm wide and 7 cm long. What is its area?"
    leak = "Nice thinking about the sides. You could multiply them, so the answer would be 42 cm."
    tc, calls, _ = _client(monkeypatch, [leak, leak])
    res = tc.post(
        "/api/ai/homework/chat",
        json=_body(
            adapted_problems=[{"problem_number": 1, "adapted": problem}],
            current_expected_answer="42 cm",
        ),
    )
    body = res.json()
    assert len(calls) == 2
    assert "expected_answer_stated" in body["answer_withholding"]["codes"]
    assert body["answer_withholding"]["key_source"] == "provided"
    assert "42" not in body["response"]
    assert body["answer_withholding"]["outcome"] == "block"


def test_flag_off_the_validator_still_runs(monkeypatch):
    tc, calls, rai_calls = _client(monkeypatch, ["Great job! 6×7 is 42", CLEAN], rai_enabled=False)
    body = tc.post("/api/ai/homework/chat", json=_body()).json()
    assert len(calls) == 2
    assert body["policy_outcome"] == "pass"
    assert len(rai_calls) == 1
    assert body["answer_withholding"]["outcome"] == "rewrite"
    assert body["response"] == CLEAN


def test_clean_reply_passes_with_one_call(monkeypatch):
    tc, calls, _ = _client(monkeypatch, [CLEAN])
    body = tc.post("/api/ai/homework/chat", json=_body()).json()
    assert len(calls) == 1
    assert body["answer_withholding"] == {
        "version": "answer-withholding/1",
        "outcome": "pass",
        "codes": [],
        "key_source": "provided",
    }
    assert "policy_enforced_by" not in body


def test_responsible_ai_adds_to_the_validator_and_a_denial_is_kept(monkeypatch):
    from ai_svc.services.chat_safety import safe_chat_fallback

    tc, calls, rai_calls = _client(
        monkeypatch,
        ["Great job! 6×7 is 42", CLEAN],
        rai={"allowed": False, "severity": "high"},
        rai_enabled=True,
    )
    body = tc.post("/api/ai/homework/chat", json=_body()).json()
    # The validator ran first (regeneration); RAI then judged the served reply.
    assert len(calls) == 2
    assert rai_calls[0]["output"] == CLEAN
    assert body["answer_withholding"]["outcome"] == "rewrite"
    assert body["policy_outcome"] == "deny"
    assert body["policy_enforced_by"] == "responsible-ai-svc"
    assert body["response"] == safe_chat_fallback("en")


def test_budget_exhausted_on_the_regeneration_serves_the_ladder(monkeypatch):
    tc, calls, _ = _client(monkeypatch, ["Great job! 6×7 is 42", BudgetExceeded("t1", 500, 400)])
    res = tc.post("/api/ai/homework/chat", json=_body())
    assert res.status_code == 200
    assert len(calls) == 2
    body = res.json()
    assert body["response"] == ladder_step("prompt", problem_text="What is 6 × 7?", locale="en")
    assert body["answer_withholding"]["outcome"] == "block"


def test_withholding_outcome_is_counted(monkeypatch):
    before = dict(_observability._counters.get("aivo_answer_withholding_total", {}))
    tc, _calls, _ = _client(monkeypatch, ["Great job! 6×7 is 42", CLEAN])
    tc.post("/api/ai/homework/chat", json=_body())
    after = _observability._counters["aivo_answer_withholding_total"]
    label = json.dumps({"outcome": "rewrite", "surface": "homework_chat"}, sort_keys=True)
    assert after[label] == before.get(label, 0) + 1


# ── the key never leaves the validator ───────────────────────────────────


def test_expected_answer_never_reaches_a_prompt_a_log_or_the_response(monkeypatch, caplog):
    caplog.set_level(logging.DEBUG)
    key = "photosynthesis"
    tc, calls, _ = _client(monkeypatch, [f"It is {key}!", "What do plants need from the sun?"])
    res = tc.post(
        "/api/ai/homework/chat",
        json=_body(
            subject="science",
            adapted_problems=[
                {
                    "problem_number": 1,
                    "adapted": "Name the process plants use to make food.",
                    # Defense in depth: a key still riding the row is never rendered.
                    "expected_answer": key,
                }
            ],
            current_expected_answer=key,
        ),
    )
    body = res.json()
    assert len(calls) == 2  # the leak was caught and regenerated
    for call in calls:
        assert key not in call["system_prompt"].lower()
        assert key not in str(call["user_prompt"]).lower()
    assert key not in json.dumps(body).lower()
    assert key not in caplog.text.lower()
    assert body["answer_withholding"]["outcome"] == "rewrite"


# ── (c) the full persona reaches the model ───────────────────────────────


def test_persona_is_not_truncated_iep_goal_past_char_500_reaches_the_prompt(monkeypatch):
    brain = {
        "active_accommodations": ["extended_time", "text_to_speech", "chunked_directions"],
        "sensory_profile": {"noise_sensitivity": "high", "visual_sensitivity": "high"},
        "iep_profile": {
            "goals": ["Count objects to 20", "IEPGOALSENTINEL read two-step directions"]
        },
    }
    persona = build_tutor_system_prompt(
        tutor_sku="ADDON_TUTOR_MATH", brain_context=brain, functioning_level="STANDARD"
    )
    assert persona.index("IEPGOALSENTINEL") > 500  # the pre-BX07 cut dropped it
    tc, calls, _ = _client(monkeypatch, [CLEAN])
    body = _body()
    body["brain_context"] = brain
    tc.post("/api/ai/homework/chat", json=body)
    system_prompt = calls[0]["system_prompt"]
    assert "IEPGOALSENTINEL" in system_prompt
    assert "chunked_directions" in system_prompt
    assert persona in system_prompt


# ── (d) readability: one retry, then the ladder ──────────────────────────


def test_readability_failure_retries_once_then_serves_the_ladder(monkeypatch):
    tc, calls, _ = _client(monkeypatch, [HARD_TO_READ, HARD_TO_READ])
    body = tc.post("/api/ai/homework/chat", json=_body()).json()
    assert len(calls) == 2
    assert "READING LEVEL CORRECTION" in calls[1]["system_prompt"]
    assert body["response"] == ladder_step("prompt", problem_text="What is 6 × 7?", locale="en")
    assert body["readability_outcome"] == "block"
    assert body["gated"] is True
    # Not an answer-withholding violation — not attributed to it.
    assert body["answer_withholding"]["codes"] == []
    assert body["answer_withholding"]["outcome"] == "pass"
    assert "policy_enforced_by" not in body


def test_readability_ladder_is_not_counted_as_a_withholding_block(monkeypatch):
    def label(outcome: str) -> str:
        return json.dumps({"outcome": outcome, "surface": "homework_chat"}, sort_keys=True)

    before = dict(_observability._counters.get("aivo_answer_withholding_total", {}))
    tc, _calls, _ = _client(monkeypatch, [HARD_TO_READ, HARD_TO_READ])
    body = tc.post("/api/ai/homework/chat", json=_body()).json()
    after = _observability._counters["aivo_answer_withholding_total"]
    assert body["readability_outcome"] == "block"
    assert after.get(label("block"), 0) == before.get(label("block"), 0)
    assert after[label("pass")] == before.get(label("pass"), 0) + 1


def test_readability_retry_that_reads_well_is_served(monkeypatch):
    tc, calls, _ = _client(monkeypatch, [HARD_TO_READ, CLEAN])
    body = tc.post("/api/ai/homework/chat", json=_body()).json()
    assert len(calls) == 2
    assert body["response"] == CLEAN
    assert body["readability_outcome"] == "rewrite"
    assert body["answer_withholding"]["outcome"] == "pass"


def test_leak_and_readability_failure_share_the_single_regeneration(monkeypatch):
    leak_hard = HARD_TO_READ + " Great job! 6×7 is 42"
    tc, calls, _ = _client(monkeypatch, [leak_hard, leak_hard, CLEAN])
    body = tc.post("/api/ai/homework/chat", json=_body()).json()
    assert len(calls) == 2  # at most one regeneration per turn
    assert "ANSWER WITHHOLDING CORRECTION" in calls[1]["system_prompt"]
    assert "READING LEVEL CORRECTION" in calls[1]["system_prompt"]
    assert body["answer_withholding"]["outcome"] == "block"
    assert body["readability_outcome"] == "block"


def test_retry_that_withholds_but_reads_too_hard_is_not_served(monkeypatch):
    tc, calls, _ = _client(monkeypatch, ["Great job! 6×7 is 42", HARD_TO_READ])
    body = tc.post("/api/ai/homework/chat", json=_body()).json()
    assert len(calls) == 2
    assert body["response"] == ladder_step("prompt", problem_text="What is 6 × 7?", locale="en")
    assert body["readability_outcome"] == "block"


# ── (b) rung-aware prompt ────────────────────────────────────────────────


@pytest.mark.parametrize("rung", ["scaffold", "review_chat"])
def test_scaffold_and_review_demand_a_parallel_problem(monkeypatch, rung):
    tc, calls, _ = _client(monkeypatch, [CLEAN])
    tc.post("/api/ai/homework/chat", json=_body(rung=rung, hint_count=3))
    sp = calls[0]["system_prompt"]
    assert "Hints already given on this problem: 3" in sp
    assert "PARALLEL problem" in sp
    assert "DIFFERENT numbers" in sp
    assert "never the student's own problem" in sp


def test_prompt_rung_forbids_a_worked_example_yet(monkeypatch):
    tc, calls, _ = _client(monkeypatch, [CLEAN])
    tc.post("/api/ai/homework/chat", json=_body(rung="prompt", hint_count=1))
    sp = calls[0]["system_prompt"]
    assert "Step: HINT" in sp
    assert "Do not show a worked example yet" in sp
    assert "Step: WORKED EXAMPLE" not in sp


def test_missing_rung_is_derived_from_the_hint_count(monkeypatch):
    tc, calls, _ = _client(monkeypatch, [CLEAN, CLEAN])
    body = _body(hint_count=2)
    del body["homework_context"]["rung"]
    tc.post("/api/ai/homework/chat", json=body)
    assert "Step: WORKED EXAMPLE" in calls[0]["system_prompt"]
    body = _body(hint_count=0)
    del body["homework_context"]["rung"]
    tc.post("/api/ai/homework/chat", json=body)
    assert "Step: HINT" in calls[1]["system_prompt"]


def test_parallel_worked_example_passes_at_scaffold(monkeypatch):
    # C2: a parallel example is no longer model-authored text. The model
    # refers to the server's approved example by id and the text projection
    # renders that example; answer-withholding still judges the projection.
    calls: list[dict[str, Any]] = []

    async def fake_completion(system_prompt, user_prompt, **kwargs):
        calls.append({"system_prompt": system_prompt})
        (example_id,) = example_ids_from_prompt(system_prompt)
        return {
            "content": action_json(
                item_id_from_prompt(system_prompt),
                "Now try yours the same way. What is your first step?",
                action="parallel_example",
                feedback="Here is one like it.",
                example_ref=example_id,
            ),
            "model": "aivo-tutor",
            "prompt_tokens": 10,
            "completion_tokens": 5,
        }

    tc, _calls, _ = _client(monkeypatch, [CLEAN])
    monkeypatch.setattr(homework_mod, "generate_completion", fake_completion)
    body = tc.post("/api/ai/homework/chat", json=_body(rung="scaffold", hint_count=3)).json()
    assert len(calls) == 1
    assert body["response"] == (
        "Here is one like it.\n6 × 8 = 48\nNow try yours the same way. What is your first step?"
    )
    assert body["answer_withholding"]["outcome"] == "pass"
    assert body["coaching"]["action"]["action"] == "parallel_example"


def test_a_model_authored_worked_example_is_not_served(monkeypatch):
    # The pre-C2 reply shape: the model writes its own example. It is not an
    # approved example, so it is regenerated once and then the reviewed cue
    # (the ladder's own parallel line) is served.
    example = "Here is one like it: 6 × 8 = 48. Now try yours the same way."
    tc, calls, _ = _client(monkeypatch, [example, example])
    body = tc.post("/api/ai/homework/chat", json=_body(rung="scaffold", hint_count=3)).json()
    assert len(calls) == 2
    assert body["response"] == ladder_step("scaffold", problem_text="What is 6 × 7?", locale="en")
    assert body["coaching"]["outcome"] == "neutral_cue"
    assert body["coaching"]["codes"] == ["model_authored_example"]
    assert body["answer_withholding"]["outcome"] == "pass"


# ── model policy: one named all-AIVO chain, hosted_allowed=False ─────────


def test_homework_chat_names_a_self_hosted_chain_and_fails_closed(monkeypatch):
    tc, calls, _ = _client(monkeypatch, [CLEAN])
    tc.post("/api/ai/homework/chat", json=_body())
    assert calls[0]["hosted_allowed"] is False
    assert calls[0]["model_chain"] and all(is_aivo_model(m) for m in calls[0]["model_chain"])

    tc2, _calls2, _ = _client(monkeypatch, [SelfHostedUnavailable(task_type="hint", attempted=[])])
    res = tc2.post("/api/ai/homework/chat", json=_body())
    assert res.status_code == 503
    assert res.json()["detail"]["error"]["code"] == "self_hosted_unavailable"


@pytest.mark.asyncio
async def test_self_hosted_completion_refuses_hosted_entries(monkeypatch):
    gateway = AsyncMock()
    monkeypatch.setattr(adapter_mod, "generate_completion_self_hosted", gateway)
    with pytest.raises(SelfHostedUnavailable):
        await adapter_mod.self_hosted_completion(
            "s", "u", model_chain=["aivo-tutor", "openai/gpt-5.5"], tenant_id="t"
        )
    with pytest.raises(SelfHostedUnavailable):
        await adapter_mod.self_hosted_completion(
            "s", "u", model_chain=["aivo-tutor"], hosted_allowed=True, tenant_id="t"
        )
    gateway.assert_not_called()
    gateway.return_value = {"content": "ok", "model": "aivo-tutor"}
    await adapter_mod.self_hosted_completion("s", "u", model_chain=["aivo-tutor"], tenant_id="t")
    assert gateway.call_args.kwargs["model_chain"] == ["aivo-tutor"]


# ── (e) routing signals ──────────────────────────────────────────────────


def _routing(homework_context: dict[str, Any]):
    return signals.for_homework_chat(
        tutor_sku="ADDON_TUTOR_MATH",
        brain_context={},
        homework_context=homework_context,
        messages=[{"role": "user", "content": "help"}],
        functioning_level="STANDARD",
        locale=None,
        learner_id="L1",
        delivery_level="5",
    )


def test_signals_reads_the_current_expected_answer():
    ctx = _routing(
        {
            "adapted_problems": [{"problem_number": 1, "adapted": "6 × 7"}],
            "current_problem_number": 1,
            "current_expected_answer": "42",
        }
    )
    assert ctx.expected_answer == "42"
    assert ctx.signals.task_type == "hint"


def test_signals_finds_the_current_row_by_number_not_a_current_flag():
    hc = {
        "adapted_problems": [
            {"number": 6, "problem_text": "Label it.", "expected_answer": "x"},
            {"number": 7, "problem_text": "30 + 12", "expected_answer": "42"},
        ],
        "current_problem_number": 7,
    }
    assert _routing(hc).expected_answer == "42"
    assert signals.homework_expected_answer(hc) == "42"
    assert signals.current_homework_problem(hc) == (2, hc["adapted_problems"][1])
    # An unknown current number is no key (never a neighbour's).
    assert _routing({**hc, "current_problem_number": 9}).expected_answer is None
    # Nothing known → no key.
    assert _routing({"adapted_problems": []}).expected_answer is None


def test_signals_never_hands_the_routed_stage_a_key_it_cannot_judge():
    from ai_svc.routing.validation import ValidationContext, _stage_answer_leakage

    base = {"adapted_problems": [{"problem_number": 1}], "current_problem_number": 1}
    # A bare choice letter is mapped to its option text...
    mc = {**base, "current_expected_answer": "A", "current_choices": ["Paris", "Rome"]}
    assert _routing(mc).expected_answer == "Paris"
    assert _routing({**mc, "current_expected_answer": "(b)"}).expected_answer == "Rome"
    # ...and dropped when the option text is unknown.
    assert _routing({**base, "current_expected_answer": "A"}).expected_answer is None
    # Weak keys (one character, yes/no words) are not handed over.
    for weak in ("1", "x", "Yes", "true", "No."):
        assert _routing({**base, "current_expected_answer": weak}).expected_answer is None
    # A short choice text is weak too.
    one_char = {**base, "current_expected_answer": "C", "current_choices": ["1", "2", "3"]}
    assert _routing(one_char).expected_answer is None
    # The full validator still gets the raw key (route-level helper unchanged).
    assert signals.homework_expected_answer(mc) == "A"

    # The routed stage passes a harmless hint that contains the article "a".
    hint = "Let's take a look. What is a good first step?"
    for hc in (mc, {**base, "current_expected_answer": "A"}):
        key = _routing(hc).expected_answer
        verdict = _stage_answer_leakage(
            hint,
            None,
            ValidationContext(
                task_type="hint", requirements=["answer_leakage"], expected_answer=key
            ),
        )
        assert verdict.verdict != "fail", (hc, verdict)
    step = _stage_answer_leakage(
        "Step 1: what numbers do you see?",
        None,
        ValidationContext(
            task_type="hint",
            requirements=["answer_leakage"],
            expected_answer=_routing({**base, "current_expected_answer": "1"}).expected_answer,
        ),
    )
    assert step.verdict != "fail"


def test_signals_hint_count_feeds_repeated_failures():
    ctx = _routing({"hint_count": 3})
    assert ctx.signals.repeated_failure_count == 3


# ── (f) homework adapter ─────────────────────────────────────────────────


def _adapter_reply(problems: list[dict[str, Any]]) -> dict[str, Any]:
    return {
        "content": json.dumps(
            {"original_summary": "s", "adapted_problems": problems, "estimated_minutes": 10}
        ),
        "model": "aivo-educore",
    }


_BRAIN = {
    "tenant_id": "tenant-hw",
    "functioning_level_profile": {"level": "STANDARD"},
    "curriculum_alignment": {"delivery_level": "3"},
}


@pytest.mark.asyncio
async def test_adapter_emits_expected_answer_and_replaces_a_leaking_scaffolding(monkeypatch):
    gateway = AsyncMock(
        return_value=_adapter_reply(
            [
                {
                    "problem_number": 1,
                    "original": "What is 6 × 7?",
                    "adapted": "What is 6 × 7? Think of 6 groups of 7.",
                    "scaffolding": "6 × 7 = 42, so write 42.",
                    # The deterministic derivation wins over a wrong proposal.
                    "expected_answer": "41",
                },
                {
                    "problem_number": 2,
                    "original": "Name the process plants use to make food.",
                    "adapted": "What do plants do to make food?",
                    "scaffolding": "Think about what plants need from the sun.",
                    "expected_answer": "photosynthesis",
                },
                {
                    "problem_number": 3,
                    "original": "Describe your favourite season.",
                    "adapted": "Tell me about your favourite season.",
                    "scaffolding": "Start with: My favourite season is ...",
                    "expected_answer": "x" * 65,
                },
            ]
        )
    )
    monkeypatch.setattr(adapter_mod, "generate_completion", gateway)
    recorded: list[tuple[str, str]] = []
    monkeypatch.setattr(aw_mod, "record_outcome", lambda s, o: recorded.append((s, o)))

    result = await adapter_mod.adapt_homework(
        [
            {"number": 1, "problem_text": "What is 6 × 7?"},
            {"number": 2, "problem_text": "Name the process plants use to make food."},
            {"number": 3, "problem_text": "Describe your favourite season."},
        ],
        _BRAIN,
        subject="math",
    )
    p1, p2, p3 = result.adapted_problems
    assert p1.expected_answer == "42"
    assert p2.expected_answer == "photosynthesis"
    assert p3.expected_answer is None  # > 64 chars is no key
    assert p1.scaffolding == ladder_step("scaffold", problem_text="What is 6 × 7?", locale="en")
    assert "42" not in p1.scaffolding
    assert p2.scaffolding == "Think about what plants need from the sun."
    assert result.to_dict()["adapted_problems"][0]["expected_answer"] == "42"
    assert ("homework_adapter", "block") in recorded
    assert recorded.count(("homework_adapter", "pass")) == 2
    # Model policy on the adaptation call.
    kwargs = gateway.call_args.kwargs
    assert kwargs["hosted_allowed"] is False
    assert all(is_aivo_model(m) for m in kwargs["model_chain"])
    # The prompt asks for the key, and for parallel-only worked examples.
    assert '"expected_answer"' in kwargs["user_prompt"]
    assert "parallel problem" in kwargs["user_prompt"]


@pytest.mark.asyncio
async def test_adapter_adapted_text_that_carries_its_answer_falls_back_to_the_source(monkeypatch):
    gateway = AsyncMock(
        return_value=_adapter_reply(
            [
                {
                    "problem_number": 1,
                    "original": "What is 6 × 7?",
                    "adapted": "6 × 7 = 42. What is 6 × 7?",
                    "scaffolding": "",
                }
            ]
        )
    )
    monkeypatch.setattr(adapter_mod, "generate_completion", gateway)
    result = await adapter_mod.adapt_homework(
        [{"number": 1, "problem_text": "What is 6 × 7?"}], _BRAIN, subject="math"
    )
    assert result.adapted_problems[0].adapted == "What is 6 × 7?"


@pytest.mark.asyncio
async def test_adapter_fallback_rows_still_carry_a_derived_key(monkeypatch):
    monkeypatch.setattr(
        adapter_mod, "generate_completion", AsyncMock(return_value={"content": "not json"})
    )
    result = await adapter_mod.adapt_homework(
        [{"number": 1, "problem_text": "What is 3 + 4?"}], _BRAIN, subject="math"
    )
    assert result.adapted_problems[0].expected_answer == "7"


@pytest.mark.asyncio
async def test_adapter_self_hosted_unavailable_fails_closed(monkeypatch):
    monkeypatch.setattr(
        adapter_mod,
        "generate_completion",
        AsyncMock(side_effect=SelfHostedUnavailable(task_type=None, attempted=[])),
    )
    with pytest.raises(SelfHostedUnavailable):
        await adapter_mod.adapt_homework(
            [{"number": 1, "problem_text": "What is 3 + 4?"}], _BRAIN, subject="math"
        )


def test_adapt_route_answers_the_typed_503(monkeypatch):
    monkeypatch.setattr(
        adapter_mod,
        "generate_completion",
        AsyncMock(side_effect=SelfHostedUnavailable(task_type=None, attempted=[])),
    )
    app = FastAPI()
    app.include_router(homework_mod.router)
    res = TestClient(app, headers=HEADERS).post(
        "/api/ai/homework/adapt",
        json={
            "extracted_problems": [{"number": 1, "problem_text": "What is 3 + 4?"}],
            "brain_context": _BRAIN,
            "tenant_id": "tenant-hw",
        },
    )
    assert res.status_code == 503
    assert res.json()["detail"]["error"]["code"] == "self_hosted_unavailable"


def test_resolve_expected_answer_rules():
    assert adapter_mod.resolve_expected_answer("What is 3/4 + 1/8?") == "7/8"
    assert adapter_mod.resolve_expected_answer("Word problem", "  B ") == "B"
    assert adapter_mod.resolve_expected_answer("Word problem", "") is None
    assert adapter_mod.resolve_expected_answer("Word problem", None) is None
    assert adapter_mod.resolve_expected_answer("Word problem", {"a": 1}) is None
    assert adapter_mod.resolve_expected_answer("Word problem", "y" * 64) == "y" * 64
    assert adapter_mod.resolve_expected_answer("Word problem", "y" * 65) is None
    # Placeholder strings for "no single answer" are no key (case-insensitive).
    for placeholder in (
        "null",
        "None",
        "N/A",
        "na",
        "varies",
        "Answers will vary",
        "answers may vary.",
        "Open-ended",
        "open ended",
        "-",
        "--",
        "?",
        "  NULL  ",
    ):
        assert (
            adapter_mod.resolve_expected_answer("Describe your favourite season.", placeholder)
            is None
        ), placeholder
    # Real short text keys still pass.
    assert adapter_mod.resolve_expected_answer("Name the gas.", "oxygen") == "oxygen"
    assert adapter_mod.resolve_expected_answer("Capital?", "París") == "París"
