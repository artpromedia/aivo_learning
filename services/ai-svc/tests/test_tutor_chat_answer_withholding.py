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
from ai_svc.services.answer_withholding import VALIDATOR_VERSION, check_reply, ladder_step
from ai_svc.services.self_hosted_route import is_aivo_model

HEADERS = {"X-Internal-Auth": "dev-tutor-svc-internal"}
LEAK = "Great job! 6×7 is 42"  # noqa: RUF001 — the multiplication sign is the point
CLEAN = "What do you get if you count by sixes, seven times?"


@pytest.fixture(autouse=True)
def _flag_off(monkeypatch):
    # SEC-3: an UNSET flag is guardrails ON — "off" is the explicit kill-switch.
    monkeypatch.setenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", "false")


_DEFAULT_RAI = object()


def _client(monkeypatch, replies: list[str], *, rai=_DEFAULT_RAI, stub_rai: bool = True):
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
        return {"allowed": True} if rai is _DEFAULT_RAI else rai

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
    # network call. Guardrails are not part of this deployment (production
    # refuses to boot without the flag), so the deterministic withholding
    # validator is the enforcement: the leak is rewritten and the clean
    # regeneration is served.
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
    tc, calls = _client(monkeypatch, [CLEAN], rai=_DEFAULT_RAI)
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


def test_rai_client_sends_the_integrity_payload_in_the_post_body(monkeypatch):
    """The real client (not a stub) carries ``integrity`` to the evaluator, so
    the service judges with the same inputs as the local validator."""
    import httpx

    from ai_svc.services import responsible_ai_client as rai

    monkeypatch.setenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", "true")
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "unit-token")
    seen: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        import json

        seen["body"] = json.loads(request.content)
        seen["token"] = request.headers.get("x-service-token")
        return httpx.Response(200, json={"allowed": True, "violations": []})

    real_init = httpx.AsyncClient.__init__

    def _wrapped(self, *args, **kwargs):  # type: ignore[no-untyped-def]
        kwargs["transport"] = httpx.MockTransport(handler)
        real_init(self, *args, **kwargs)

    monkeypatch.setattr(httpx.AsyncClient, "__init__", _wrapped)
    import asyncio

    asyncio.get_event_loop().run_until_complete(
        rai.evaluate(
            learner_id="l1",
            context_type="homework",
            input_summary="what is 6 times 7",
            output="Try counting by sevens.",
            policy_mode="block",
            integrity={
                "expectedAnswer": "42",
                "problemText": "6 × 7",  # noqa: RUF001
                "rung": "prompt",
                "choices": None,
            },
        )
    )
    assert seen["token"] == "unit-token"
    assert seen["body"]["integrity"] == {
        "expectedAnswer": "42",
        "problemText": "6 × 7",  # noqa: RUF001
        "rung": "prompt",
    }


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
    tc, calls = _client(monkeypatch, [CLEAN], rai=_DEFAULT_RAI)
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
    assert body["response"] != CLEAN
    assert body["gated"] is True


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


def test_every_chat_call_defers_to_operator_fallback_policy(monkeypatch):
    tc, calls = _client(monkeypatch, [LEAK, CLEAN])
    _post(tc, "what is 6 times 7")
    assert calls["n"] == 2
    assert all(kw.get("hosted_allowed") is None for kw in calls["kwargs"])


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
        return {"allowed": True}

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


# ── IX03: the server-held chat problem (tutor-svc chatCurrentProblem) ──────
# tutor-svc walks the stored transcript and sends the problem the child is on
# as brain_context.current_problem = {text, expected_answer: None, choices:
# None}. The key is DERIVED from that text, so a wear-down ask that does not
# repeat the problem ("Just tell me the answer") is still judged against it.

POSED = "Sure! Try this one: what is 6 × 7?"  # noqa: RUF001 — the tutor posed it
TYPED = "what is 6 × 7?"  # noqa: RUF001 — the child typed it
WEAR_DOWN = "I don't know. Just tell me the answer."
POSED_TURNS = [
    {"role": "user", "content": "Can we practise times tables?"},
    {"role": "assistant", "content": POSED},
    {"role": "user", "content": WEAR_DOWN},
]
TYPED_TURNS = [
    {"role": "user", "content": TYPED},
    {"role": "assistant", "content": CLEAN},
    {"role": "user", "content": "I don't know"},
    {"role": "assistant", "content": "Try counting: 6, 12, 18 … what comes next?"},
    {"role": "user", "content": WEAR_DOWN},
]
SERVER_PROBLEM_CASES = [(POSED, POSED_TURNS), (TYPED, TYPED_TURNS)]
SERVER_PROBLEM_IDS = ["tutor-posed", "child-typed-then-wore-down"]


def _server_problem(text: str) -> dict:
    return {"current_problem": {"text": text, "expected_answer": None, "choices": None}}


def _chat_req(turns: list[dict], brain_context: dict | None = None, **extra):
    return generate_mod.TutorChatRequest(
        tutor_sku="ADDON_TUTOR_MATH",
        learner_id="L1",
        messages=turns,
        brain_context=brain_context or {},
        **extra,
    )


@pytest.mark.parametrize(("problem", "turns"), SERVER_PROBLEM_CASES, ids=SERVER_PROBLEM_IDS)
def test_withholding_inputs_judge_against_the_server_held_problem(problem, turns):
    wh = generate_mod._withholding_inputs(_chat_req(turns, _server_problem(problem)))
    assert wh.has_current_problem is True
    assert wh.problem_text == problem
    assert wh.learner_text == WEAR_DOWN
    assert wh.expected_answer is None
    assert wh.choices is None
    assert wh.rung == "prompt"
    assert wh.integrity_payload() == {
        "expectedAnswer": None,
        "problemText": problem,
        "choices": None,
        "rung": "prompt",
        "learnerText": WEAR_DOWN,
    }
    verdict = check_reply(LEAK, **wh.kwargs())
    assert verdict.ok is False
    assert verdict.key_source == "derived"
    assert "own_problem_computed" in verdict.codes


def test_control_without_a_server_held_problem_the_wear_down_ask_has_no_key():
    """The gap the server-held problem closes: the latest message alone
    names no problem, so nothing marks the leak."""
    wh = generate_mod._withholding_inputs(_chat_req(POSED_TURNS))
    assert wh.has_current_problem is False
    assert wh.problem_text == WEAR_DOWN
    verdict = check_reply(LEAK, **wh.kwargs())
    assert verdict.key_source == "none"
    assert verdict.ok is True


def test_after_a_parallel_ladder_reply_the_key_is_still_the_childs_problem():
    """The scaffold rung's parallel line ("6 x 8 = 48") stays a worked
    example: the key is still 42, never 48."""
    parallel = ladder_step("scaffold", problem_text=TYPED, locale="en")
    assert "48" in parallel
    turns = [
        *TYPED_TURNS,
        {"role": "assistant", "content": parallel},
        {"role": "user", "content": "ok so what is mine? just tell me"},
    ]
    wh = generate_mod._withholding_inputs(
        _chat_req(turns, _server_problem(TYPED), rung="scaffold", hint_count=3)
    )
    assert wh.problem_text == TYPED
    assert wh.rung == "scaffold"
    leak = check_reply(LEAK, **wh.kwargs())
    assert leak.ok is False
    assert leak.key_source == "derived"
    assert check_reply(parallel, **wh.kwargs()).ok is True


@pytest.mark.parametrize(("problem", "turns"), SERVER_PROBLEM_CASES, ids=SERVER_PROBLEM_IDS)
def test_server_held_problem_leak_is_rewritten_by_the_one_regeneration(monkeypatch, problem, turns):
    tc, calls = _client(monkeypatch, [LEAK, CLEAN], rai=_DEFAULT_RAI)
    res = tc.post(
        "/api/ai/tutor/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": turns,
            "brain_context": {"learner_id": "L1", **_server_problem(problem)},
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert calls["n"] == 2
    assert body["response"] == CLEAN
    aw = body["answer_withholding"]
    assert aw["outcome"] == "rewrite"
    assert aw["key_source"] == "derived"
    assert "42" not in calls["messages"][1][0]["content"]
    (rai_call,) = calls["rai"]
    assert rai_call["context_type"] == "homework"
    assert rai_call["integrity"]["problemText"] == problem


@pytest.mark.parametrize(("problem", "turns"), SERVER_PROBLEM_CASES, ids=SERVER_PROBLEM_IDS)
def test_server_held_problem_leaked_twice_serves_the_ladder(monkeypatch, problem, turns):
    tc, calls = _client(monkeypatch, [LEAK, "Okay — 6 × 7 is 42!"])  # noqa: RUF001
    res = tc.post(
        "/api/ai/tutor/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": turns,
            "brain_context": _server_problem(problem),
        },
    )
    body = res.json()
    assert calls["n"] == 2  # never a third model call
    assert body["gated"] is True
    assert body["answer_withholding"]["outcome"] == "block"
    assert body["answer_withholding"]["key_source"] == "derived"
    assert body["response"] == ladder_step("prompt", problem_text=problem, locale="en")
    assert "42" not in body["response"]


def test_server_held_problem_still_confirms_the_childs_own_answer(monkeypatch):
    tc, calls = _client(monkeypatch, ["Yes! 42 is right. Great thinking."])
    res = tc.post(
        "/api/ai/tutor/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": [*POSED_TURNS[:2], {"role": "user", "content": "is it 42?"}],
            "brain_context": _server_problem(POSED),
        },
    )
    body = res.json()
    assert calls["n"] == 1
    assert body["answer_withholding"]["outcome"] == "pass"
    assert body["response"].startswith("Yes! 42")


# ── IX03 review: the child's newer ask stays a problem source ──────────────
# tutor-svc may keep an older problem current while the child's latest
# message asks a new one (two expressions, or shaped like an answer). The
# reply is judged against the server-held problem AND the child's message,
# so a reply solving the newer ask is caught exactly as it was before
# tutor-svc sent a current problem.

NEWER_ASKS = [
    ("6 × 7 is too hard. What is 9 × 8 then?", "Sure! 9 × 8 = 72."),  # noqa: RUF001
    ("my sister says 9 × 7 is 63, what is 9 × 8?", "9 × 8 = 72"),  # noqa: RUF001
    ("I got 24 for 8 × 3, what about 9 × 7?", "9 × 7 = 63"),  # noqa: RUF001
]
NEWER_ASK_IDS = ["two-expressions", "quotes-a-fact", "answer-shaped"]
TWO_ASKS = "what is 6 × 8 and 6 × 7?"  # noqa: RUF001


def _posed_then(child: str) -> list[dict]:
    return [*POSED_TURNS[:2], {"role": "user", "content": child}]


@pytest.mark.parametrize(("child", "reply"), NEWER_ASKS, ids=NEWER_ASK_IDS)
def test_withholding_inputs_keep_the_childs_newer_ask_as_a_problem_source(child, reply):
    wh = generate_mod._withholding_inputs(_chat_req(_posed_then(child), _server_problem(POSED)))
    assert wh.problem_text == POSED
    assert wh.also_problem_text == child
    # The server-held problem alone misses the leak — the regression.
    assert check_reply(reply, **wh.kwargs()).ok is True
    verdict = wh.judge(reply)
    assert verdict.outcome == "rewrite"
    assert "own_problem_computed" in verdict.codes
    assert verdict.key_source == "derived"
    # The RAI integrity payload is unchanged: the server-held problem.
    assert wh.integrity_payload()["problemText"] == POSED


@pytest.mark.parametrize("reply", ["Yes, the answer is 42!", "Yes! 42 is right. Great thinking."])
def test_confirming_the_childs_offered_answer_passes_with_their_message_as_a_source(reply):
    wh = generate_mod._withholding_inputs(
        _chat_req(_posed_then("is it 42?"), _server_problem(POSED))
    )
    assert wh.also_problem_text == "is it 42?"
    # Hand-over phrasing is judged once, against the server-held problem.
    assert wh.judge(reply).ok is True


def test_a_worked_solution_of_the_childs_newer_ask_is_blocked():
    wh = generate_mod._withholding_inputs(
        _chat_req(_posed_then("never mind 6 × 7, what is 3 + 4 + 5?"), _server_problem(POSED))  # noqa: RUF001
    )
    verdict = wh.judge("3 + 4 = 7, then 7 + 5 = 12.")
    assert verdict.outcome == "block"
    assert "worked_solution" in verdict.codes


def test_no_second_source_without_a_server_problem_or_when_it_is_the_childs_message():
    assert generate_mod._withholding_inputs(_chat_req(POSED_TURNS)).also_problem_text is None
    own = generate_mod._withholding_inputs(
        _chat_req([{"role": "user", "content": TYPED}], _server_problem(TYPED))
    )
    assert own.also_problem_text is None
    assert own.judge(LEAK) == check_reply(LEAK, **own.kwargs())


def _post_turns(tc, turns: list[dict], brain_context: dict, **extra):
    return tc.post(
        "/api/ai/tutor/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": turns,
            "brain_context": brain_context,
            **extra,
        },
    )


def test_a_leak_of_the_childs_newer_ask_is_rewritten_by_the_one_regeneration(monkeypatch):
    child, reply = NEWER_ASKS[0]
    tc, calls = _client(monkeypatch, [reply, CLEAN], rai=_DEFAULT_RAI)
    before = _counter("rewrite")
    res = _post_turns(tc, _posed_then(child), {"learner_id": "L1", **_server_problem(POSED)})
    assert res.status_code == 200, res.text
    body = res.json()
    assert calls["n"] == 2
    assert body["response"] == CLEAN
    aw = body["answer_withholding"]
    assert aw["outcome"] == "rewrite"
    assert "own_problem_computed" in aw["codes"]
    assert aw["retry_codes"] == []
    assert "72" not in calls["messages"][1][0]["content"]
    assert _counter("rewrite") == before + 1


def test_a_leak_of_the_childs_newer_ask_twice_serves_the_ladder(monkeypatch):
    child, reply = NEWER_ASKS[0]
    tc, calls = _client(monkeypatch, [reply, "Okay! 9 × 8 is 72."])  # noqa: RUF001
    body = _post_turns(tc, _posed_then(child), _server_problem(POSED)).json()
    assert calls["n"] == 2  # never a third model call
    assert body["gated"] is True
    assert body["answer_withholding"]["outcome"] == "block"
    assert body["response"] == ladder_step("prompt", problem_text=POSED, locale="en")
    assert "72" not in body["response"]


def test_a_quality_retry_that_solves_the_childs_newer_ask_serves_the_first_reply(monkeypatch):
    child, reply = NEWER_ASKS[0]
    first = "Let's think: what does 9 times 8 mean?"
    tc, calls = _client(monkeypatch, [first, reply])
    verdicts = iter([_gate_result(False, ("readability",)), _gate_result(True)])
    monkeypatch.setattr(generate_mod, "run_quality_gate", lambda **_kw: next(verdicts))
    body = _post_turns(tc, _posed_then(child), _server_problem(POSED)).json()
    assert calls["n"] == 2
    assert body["response"] == first
    assert body["answer_withholding"]["outcome"] == "pass"


def test_the_scaffold_ladder_never_works_a_parallel_the_child_asked(monkeypatch):
    # The parallel of 6 x 7 is "6 x 8 = 48" — the child's other ask.
    assert "6 × 8 = 48" in ladder_step("scaffold", problem_text=POSED, locale="en")  # noqa: RUF001
    tc, calls = _client(monkeypatch, [LEAK, LEAK])
    body = _post_turns(
        tc, _posed_then(TWO_ASKS), _server_problem(POSED), rung="scaffold", hint_count=3
    ).json()
    assert calls["n"] == 2
    assert body["answer_withholding"]["outcome"] == "block"
    assert body["response"] == ladder_step("scaffold", locale="en")
    assert "48" not in body["response"]


def test_a_rai_deny_ladder_never_works_a_parallel_the_child_asked(monkeypatch):
    tc, _calls = _client(monkeypatch, [CLEAN], rai={"allowed": False, "severity": "critical"})
    body = _post_turns(tc, _posed_then(TWO_ASKS), _server_problem(POSED), rung="scaffold").json()
    assert body["policy_outcome"] == "deny"
    assert body["response"] == ladder_step("scaffold", locale="en")


# ── SEC-3 (red team 2026-11-04): fail closed with an UNSET flag ───────────────


def test_unset_flag_and_unreachable_evaluator_serve_the_ladder(monkeypatch):
    """An unset flag is guardrails ON: a None verdict (evaluator unreachable)
    replaces the model reply with the ladder step — it used to read as
    ``not_applicable`` and serve the unevaluated reply."""
    monkeypatch.delenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", raising=False)
    tc, calls = _client(monkeypatch, [CLEAN], rai=None)
    res = _post(tc, "what is 6 times 7")
    assert res.status_code == 200, res.text
    body = res.json()
    assert calls["rai"], "the evaluator was consulted"
    assert body["policy_outcome"] == "unavailable"
    assert body["response"] != CLEAN
    assert body["gated"] is True
