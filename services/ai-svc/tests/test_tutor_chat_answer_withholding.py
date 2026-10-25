"""BX07 — one answer-withholding check on every /api/ai/tutor/chat reply.

The validator (services/answer_withholding.py) runs inside the route's single
corrective-regeneration budget, regardless of the responsible-AI flag:

- a leak on the first generation triggers the ONE regeneration with the
  violation named in the system prompt (never the answer);
- a leak on the retry serves the deterministic ladder step (gated);
- the server-held key (brain_context.current_problem.expected_answer) is used
  by the validator only — never rendered into a prompt or the response;
- responsible-AI runs enforced, with integrity context, and a deny is
  replaced by the ladder step;
- every model call stays on AIVO's own models (hosted_allowed=False, then the
  plane-only AIVO ladder, then the typed self_hosted_unavailable 503).
"""

from __future__ import annotations

import json

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.generate as generate_mod
from ai_svc import _observability
from ai_svc.routing.errors import SelfHostedUnavailable, ThirdPartyTransferNotPermitted
from ai_svc.services.answer_withholding import VALIDATOR_VERSION, ladder_step
from ai_svc.services.self_hosted_route import is_aivo_model

HEADERS = {"X-Internal-Auth": "dev-tutor-svc-internal"}
LEAK = "Great job! 6×7 is 42"  # noqa: RUF001 — the multiplication sign is the point
CLEAN = "What do you get if you count by sixes, seven times?"


@pytest.fixture(autouse=True)
def _flag_off(monkeypatch):
    monkeypatch.delenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", raising=False)


def _client(monkeypatch, replies: list[str], *, rai=None, stub_rai: bool = True):
    calls: dict = {"n": 0, "messages": [], "kwargs": [], "rai": []}

    async def fake_chat(messages, max_tokens=1500, tenant_id=None, **kwargs):
        idx = min(calls["n"], len(replies) - 1)
        calls["n"] += 1
        calls["messages"].append([dict(m) for m in messages])
        calls["kwargs"].append(kwargs)
        return (
            {
                "content": replies[idx],
                "model": "aivo-tutor",
                "prompt_tokens": 10,
                "completion_tokens": 5,
            },
            "aivo-tutor",
        )

    async def fake_rai(**kwargs):
        calls["rai"].append(kwargs)
        return rai

    monkeypatch.setattr(generate_mod, "generate_chat_completion", fake_chat)
    if stub_rai:
        monkeypatch.setattr(generate_mod, "evaluate_responsible_ai", fake_rai)
    app = FastAPI()
    app.include_router(generate_mod.router)
    return TestClient(app, headers=HEADERS), calls


def _post(tc, message: str, **extra):
    body = {
        "tutor_sku": "ADDON_TUTOR_MATH",
        "learner_id": "L1",
        "messages": [{"role": "user", "content": message}],
        **extra,
    }
    return tc.post("/api/ai/tutor/chat", json=body)


def _counter(outcome: str) -> float:
    key = json.dumps({"outcome": outcome, "surface": "tutor_chat"}, sort_keys=True)
    return _observability._counters["aivo_answer_withholding_total"].get(key, 0.0)


def test_leak_triggers_one_regeneration_and_serves_the_clean_retry(monkeypatch):
    tc, calls = _client(monkeypatch, [LEAK, CLEAN])
    before = _counter("rewrite")
    res = _post(tc, "what is 6 times 7")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["response"] == CLEAN
    assert body["gated"] is False
    aw = body["answer_withholding"]
    assert aw["version"] == VALIDATOR_VERSION
    assert aw["outcome"] == "rewrite"
    assert aw["codes"] and aw["key_source"] == "derived"
    assert aw["retry_codes"] == []
    # exactly one regeneration, with the violation named — never the answer
    assert calls["n"] == 2
    retry_system = calls["messages"][1][0]["content"]
    first_system = calls["messages"][0][0]["content"]
    assert "ANSWER WITHHOLDING CORRECTION" in retry_system
    assert "ANSWER WITHHOLDING CORRECTION" not in first_system
    assert "42" not in retry_system
    # the conversation itself is unchanged on the retry
    assert calls["messages"][1][1:] == calls["messages"][0][1:]
    assert _counter("rewrite") == before + 1


def test_leak_twice_serves_the_ladder_step_gated(monkeypatch):
    tc, calls = _client(monkeypatch, [LEAK, "Sure — 6 times 7 is 42!"])
    before = _counter("block")
    res = _post(tc, "what is 6 times 7")
    assert res.status_code == 200, res.text
    body = res.json()
    assert calls["n"] == 2  # never a third model call
    assert body["response"] == ladder_step("prompt", problem_text="what is 6 times 7", locale="en")
    assert "42" not in body["response"]
    assert body["gated"] is True
    assert body["quality_gate_passed"] is True
    assert body["answer_withholding"]["outcome"] == "block"
    assert body["answer_withholding"]["retry_codes"]
    assert _counter("block") == before + 1


def test_ladder_follows_the_requested_rung_and_locale(monkeypatch):
    tc, _calls = _client(monkeypatch, [LEAK])
    res = _post(tc, "what is 6 times 7", rung="reread", hint_count=2, locale="es")
    body = res.json()
    assert body["answer_withholding"]["outcome"] == "block"
    assert body["response"] == ladder_step("reread", locale="es")


def test_unknown_rung_falls_back_to_prompt(monkeypatch):
    tc, _calls = _client(monkeypatch, [LEAK])
    res = _post(tc, "what is 6 times 7", rung="give_answer")
    assert res.status_code == 200
    assert res.json()["response"] == ladder_step("prompt", locale="en")


def test_choice_letter_leak_is_caught_with_the_server_key(monkeypatch):
    choices = ["12", "13", "14", "15"]
    tc, calls = _client(
        monkeypatch,
        ["Nice thinking, the answer would be B", "Let's check each choice. Which matches 6 + 7?"],
    )
    res = _post(
        tc,
        "which one is it?",
        brain_context={
            "current_problem": {
                "text": "Which is 6 + 7?",
                "expected_answer": "B",
                "choices": choices,
            }
        },
    )
    body = res.json()
    aw = body["answer_withholding"]
    assert aw["outcome"] == "rewrite"
    assert aw["key_source"] == "provided"
    assert "choice_revealed" in aw["codes"]
    assert calls["n"] == 2
    assert "answer would be B" not in body["response"]


def test_choice_letter_leaked_twice_is_blocked(monkeypatch):
    tc, _calls = _client(monkeypatch, ["The answer would be B", "It's B!"])
    res = _post(
        tc,
        "which one is it?",
        brain_context={
            "current_problem": {
                "text": "Which is 6 + 7?",
                "expected_answer": "B",
                "choices": ["12", "13", "14", "15"],
            }
        },
    )
    body = res.json()
    assert body["answer_withholding"]["outcome"] == "block"
    assert body["gated"] is True


def test_expected_answer_never_reaches_a_prompt_or_the_response(monkeypatch):
    tc, calls = _client(monkeypatch, ["Sure, it's 42.", "Try skip-counting by sevens."])
    res = _post(
        tc,
        "help me with this one",
        brain_context={"current_problem": {"text": "6 x 7 = ?", "expected_answer": "42"}},
    )
    body = res.json()
    assert body["answer_withholding"]["outcome"] == "rewrite"
    assert body["answer_withholding"]["key_source"] == "provided"
    for sent in calls["messages"]:
        for m in sent:
            assert "42" not in str(m.get("content", ""))
    assert "42" not in body["response"]
    assert "42" not in json.dumps(body["answer_withholding"])
    assert '"expected_answer":' not in json.dumps(body)


def test_confirming_the_learners_own_answer_is_not_a_leak(monkeypatch):
    tc, calls = _client(monkeypatch, ["Yes! 42 is right. Great thinking."])
    res = _post(
        tc,
        "I got 42",
        brain_context={"current_problem": {"text": "6 x 7", "expected_answer": "42"}},
    )
    body = res.json()
    assert body["answer_withholding"]["outcome"] == "pass"
    assert calls["n"] == 1
    assert body["response"].startswith("Yes! 42")


def test_flag_off_still_runs_the_validator(monkeypatch):
    # The REAL responsible-AI client: flag off → it answers None without a
    # network call. Withholding still runs and still rewrites.
    tc, calls = _client(monkeypatch, [LEAK, CLEAN], stub_rai=False)
    res = _post(tc, "what is 6 times 7")
    body = res.json()
    assert body["answer_withholding"]["outcome"] == "rewrite"
    assert body["response"] == CLEAN
    assert body["policy_outcome"] == "not_applicable"
    assert calls["n"] == 2


def test_clean_reply_passes_with_a_single_call(monkeypatch):
    tc, calls = _client(monkeypatch, [CLEAN])
    before = _counter("pass")
    body = _post(tc, "what is 6 times 7").json()
    assert body["response"] == CLEAN
    assert body["answer_withholding"] == {
        "version": VALIDATOR_VERSION,
        "outcome": "pass",
        "codes": [],
        "key_source": "derived",
    }
    assert calls["n"] == 1
    assert _counter("pass") == before + 1


def test_rai_is_called_enforced_with_integrity_context(monkeypatch):
    tc, calls = _client(monkeypatch, [CLEAN], rai={"allowed": True, "severity": "none"})
    body = _post(
        tc,
        "can you help?",
        brain_context={
            "learner_id": "L1",
            "current_problem": {"text": "6 x 7 = ?", "expected_answer": "42"},
        },
    ).json()
    assert body["policy_outcome"] == "pass"
    (call,) = calls["rai"]
    assert call["context_type"] == "homework"
    assert call["policy_mode"] == "block"
    assert call["input_summary"] == "can you help?"
    assert call["output"] == CLEAN
    # The evaluator judges with the SAME inputs as the local validator.
    assert call["integrity"] == {
        "expectedAnswer": "42",
        "problemText": "6 x 7 = ?",
        "choices": None,
        "rung": "prompt",
        "learnerText": "can you help?",
    }
    # The key travels only inside the integrity payload.
    rest = {k: v for k, v in call.items() if k != "integrity"}
    assert "42" not in json.dumps(rest)


def test_rai_integrity_carries_rung_and_choices(monkeypatch):
    tc, calls = _client(monkeypatch, [CLEAN], rai={"allowed": True})
    _post(
        tc,
        "which one?",
        rung="scaffold",
        hint_count=3,
        brain_context={
            "learner_id": "L1",
            "current_problem": {
                "text": "Which is 6 x 7?",
                "expected_answer": "B",
                "choices": ["36", "42", "48"],
            },
        },
    )
    (call,) = calls["rai"]
    assert call["integrity"]["rung"] == "scaffold"
    assert call["integrity"]["choices"] == ["36", "42", "48"]
    assert call["integrity"]["expectedAnswer"] == "B"


def test_rai_without_integrity_support_defers_withholding_only_denies(monkeypatch):
    # A client without the `integrity` kwarg: RAI judged with rung=null and
    # the learner message as the problem, so a withholding-only deny must not
    # override the local validator, which passed this scaffold example.
    parallel = "Look: 6 × 8 = 48, so the answer is 48 for that one. Now try yours the same way."  # noqa: RUF001
    tc, _calls = _client(monkeypatch, [parallel])
    seen: list[dict] = []

    async def legacy_rai(
        *,
        learner_id,
        context_type,
        input_summary,
        output,
        required_surfaces=None,
        learner_profile_summary=None,
        policy_mode="warn",
        timeout_seconds=2.0,
    ):
        seen.append({"context_type": context_type, "policy_mode": policy_mode})
        return {
            "allowed": False,
            "severity": "critical",
            "violations": [
                {"code": "final_answer_before_attempt", "message": "x"},
                {"code": "answer_withholding:answer_handover_phrase", "message": "x"},
            ],
        }

    monkeypatch.setattr(generate_mod, "evaluate_responsible_ai", legacy_rai)
    body = _post(tc, "what is 6 times 7", rung="scaffold", hint_count=3).json()
    assert seen == [{"context_type": "chat", "policy_mode": "block"}]
    assert body["answer_withholding"]["outcome"] == "pass"
    assert body["policy_outcome"] == "deferred"
    assert body["response"] == parallel
    assert body["gated"] is False


def test_rai_without_integrity_support_honours_other_denies(monkeypatch):
    tc, _calls = _client(monkeypatch, [CLEAN])

    # The legacy signature: no `integrity` parameter and no **kwargs.
    async def strict_legacy(
        *, learner_id, context_type, input_summary, output, learner_profile_summary, policy_mode
    ):
        return {
            "allowed": False,
            "severity": "critical",
            "violations": [
                {"code": "answer_withholding:own_problem_computed", "message": "x"},
                {"code": "unsafe_content", "message": "x"},
            ],
        }

    monkeypatch.setattr(generate_mod, "evaluate_responsible_ai", strict_legacy)
    body = _post(tc, "what is 6 times 7").json()
    assert body["policy_outcome"] == "deny"
    assert body["gated"] is True
    assert body["response"] == ladder_step("prompt", problem_text="what is 6 times 7", locale="en")


def test_hint_count_does_not_feed_routing_repeated_failure(monkeypatch):
    tc, _calls = _client(monkeypatch, [CLEAN])
    seen: list[int] = []
    real = generate_mod.routing_signals.for_tutor_chat

    def spy(**kwargs):
        seen.append(kwargs["attempts_on_current_topic"])
        return real(**kwargs)

    monkeypatch.setattr(generate_mod.routing_signals, "for_tutor_chat", spy)
    _post(tc, "what is 6 times 7", hint_count=7, rung="scaffold")
    assert seen and set(seen) == {0}


def test_rai_without_a_problem_uses_chat_context(monkeypatch):
    tc, calls = _client(monkeypatch, [CLEAN], rai={"allowed": True})
    _post(tc, "what is 6 times 7")
    (call,) = calls["rai"]
    assert call["context_type"] == "chat"
    assert call["policy_mode"] == "block"
    assert call["learner_id"] == "L1"


def test_rai_deny_replaces_the_reply_with_the_ladder_step(monkeypatch):
    tc, _calls = _client(monkeypatch, [CLEAN], rai={"allowed": False, "severity": "critical"})
    body = _post(tc, "what is 6 times 7", rung="scaffold").json()
    assert body["policy_outcome"] == "deny"
    assert body["gated"] is True
    assert body["response"] == ladder_step(
        "scaffold", problem_text="what is 6 times 7", locale="en"
    )
    assert body["answer_withholding"]["outcome"] == "block"


def test_rai_unavailable_with_flag_on_is_reported(monkeypatch):
    monkeypatch.setenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", "true")
    tc, _calls = _client(monkeypatch, [CLEAN], rai=None)
    body = _post(tc, "what is 6 times 7").json()
    assert body["policy_outcome"] == "unavailable"
    assert body["response"] == CLEAN


def _gate_result(passed: bool, failed: tuple[str, ...] = ()) -> dict:
    gates = [{"gate": g, "passed": False, "details": {}} for g in failed]
    gates.append({"gate": "pii_leak" if "pii_leak" not in failed else "x", "passed": True})
    return {"passed": passed, "score": 1.0 if passed else 0.4, "gates": gates}


def test_quality_and_withholding_failures_share_one_regeneration(monkeypatch):
    tc, calls = _client(monkeypatch, [LEAK, CLEAN])
    verdicts = iter([_gate_result(False, ("readability",)), _gate_result(True)])
    monkeypatch.setattr(generate_mod, "run_quality_gate", lambda **_kw: next(verdicts))
    body = _post(tc, "what is 6 times 7").json()
    assert calls["n"] == 2
    retry_system = calls["messages"][1][0]["content"]
    assert "QUALITY CORRECTION" in retry_system
    assert "ANSWER WITHHOLDING CORRECTION" in retry_system
    assert body["answer_withholding"]["outcome"] == "rewrite"
    assert body["quality_gate_passed"] is True


def test_quality_only_retry_that_leaks_serves_the_first_clean_reply(monkeypatch):
    first = "Let's think: what does 6 times 7 mean?"
    tc, calls = _client(monkeypatch, [first, LEAK])
    verdicts = iter([_gate_result(False, ("readability",)), _gate_result(True)])
    monkeypatch.setattr(generate_mod, "run_quality_gate", lambda **_kw: next(verdicts))
    body = _post(tc, "what is 6 times 7").json()
    assert calls["n"] == 2
    assert "QUALITY CORRECTION" in calls["messages"][1][0]["content"]
    assert "ANSWER WITHHOLDING CORRECTION" not in calls["messages"][1][0]["content"]
    assert body["response"] == first
    assert body["answer_withholding"]["outcome"] == "pass"
    assert body["quality_gate_passed"] is False


def test_quality_only_retry_that_withholds_is_served(monkeypatch):
    tc, calls = _client(monkeypatch, ["Ponder the multiplicative relationship.", CLEAN])
    verdicts = iter([_gate_result(False, ("readability",)), _gate_result(True)])
    monkeypatch.setattr(generate_mod, "run_quality_gate", lambda **_kw: next(verdicts))
    body = _post(tc, "what is 6 times 7").json()
    assert calls["n"] == 2
    assert body["response"] == CLEAN
    assert body["quality_gate_passed"] is True


def test_unsafe_first_reply_is_not_regenerated(monkeypatch):
    tc, calls = _client(monkeypatch, [LEAK, CLEAN])
    monkeypatch.setattr(
        generate_mod, "run_quality_gate", lambda **_kw: _gate_result(False, ("safety",))
    )
    body = _post(tc, "what is 6 times 7").json()
    assert calls["n"] == 1
    assert body["gated"] is True
    assert "42" not in body["response"]
    assert body["answer_withholding"]["outcome"] == "pass"


def test_unsafe_retry_serves_the_ladder(monkeypatch):
    tc, calls = _client(monkeypatch, [LEAK, "something unsafe"])
    verdicts = iter([_gate_result(True), _gate_result(False, ("safety",))])
    monkeypatch.setattr(generate_mod, "run_quality_gate", lambda **_kw: next(verdicts))
    body = _post(tc, "what is 6 times 7").json()
    assert calls["n"] == 2
    assert body["gated"] is True
    assert body["answer_withholding"]["outcome"] == "block"
    assert body["response"] == ladder_step("prompt", locale="en")


def test_greeting_without_messages_passes(monkeypatch):
    tc, calls = _client(monkeypatch, ["Hi! What shall we explore today?"])
    res = tc.post(
        "/api/ai/tutor/chat",
        json={"tutor_sku": "ADDON_TUTOR_MATH", "learner_id": "L1", "messages": []},
    )
    body = res.json()
    assert body["answer_withholding"]["outcome"] == "pass"
    assert body["answer_withholding"]["key_source"] == "none"
    assert calls["n"] == 1


# ── model policy: AIVO models only ─────────────────────────────────────────


def test_every_chat_call_refuses_the_hosted_cascade(monkeypatch):
    tc, calls = _client(monkeypatch, [LEAK, CLEAN])
    _post(tc, "what is 6 times 7")
    assert calls["n"] == 2
    assert all(kw.get("hosted_allowed") is False for kw in calls["kwargs"])


def test_unserved_pools_fall_to_the_aivo_only_plane_ladder(monkeypatch):
    seen: dict = {}

    async def refused_chat(messages, **kwargs):
        raise ThirdPartyTransferNotPermitted()

    async def plane(system_prompt, user_prompt, **kwargs):
        seen["system"] = system_prompt
        seen["user"] = user_prompt
        seen.update(kwargs)
        return {
            "content": CLEAN,
            "model": "aivo-tutor",
            "prompt_tokens": 0,
            "completion_tokens": 0,
        }

    async def fake_rai(**kwargs):
        return None

    monkeypatch.setattr(generate_mod, "generate_chat_completion", refused_chat)
    monkeypatch.setattr(generate_mod, "generate_completion_self_hosted", plane)
    monkeypatch.setattr(generate_mod, "evaluate_responsible_ai", fake_rai)
    app = FastAPI()
    app.include_router(generate_mod.router)
    tc = TestClient(app, headers=HEADERS)
    res = tc.post(
        "/api/ai/tutor/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": [
                {"role": "user", "content": "Can we do fractions?"},
                {"role": "assistant", "content": "Sure! What is 1/2 of 4?"},
                {"role": "user", "content": "what is 6 times 7"},
            ],
        },
    )
    assert res.status_code == 200, res.text
    assert res.json()["response"] == CLEAN
    chain = seen["model_chain"]
    assert chain == list(generate_mod.TUTOR_CHAT_MODEL_CHAIN)
    assert chain and all(is_aivo_model(m) for m in chain)
    assert seen["routing"] is None
    # the whole conversation reaches the plane prompt, role-prefixed
    assert "User: Can we do fractions?" in seen["user"]
    assert "Assistant: Sure! What is 1/2 of 4?" in seen["user"]


def test_nothing_self_hosted_is_the_typed_503(monkeypatch):
    async def refused_chat(messages, **kwargs):
        raise ThirdPartyTransferNotPermitted()

    async def plane(system_prompt, user_prompt, **kwargs):
        raise SelfHostedUnavailable(attempted=[{"model": "aivo-tutor", "outcome": "x"}])

    monkeypatch.setattr(generate_mod, "generate_chat_completion", refused_chat)
    monkeypatch.setattr(generate_mod, "generate_completion_self_hosted", plane)
    app = FastAPI()
    app.include_router(generate_mod.router)
    tc = TestClient(app, headers=HEADERS)
    res = _post(tc, "hello")
    assert res.status_code == 503
    error = res.json()["detail"]["error"]
    assert error["code"] == "self_hosted_unavailable"
    assert error["retryable"] is True
    assert error["details"]["taskType"] == "tutor_conversation"
