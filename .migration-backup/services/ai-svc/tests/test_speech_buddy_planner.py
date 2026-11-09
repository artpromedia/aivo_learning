"""Speech Buddy production planner — LLM path, degraded state, boot guards.

Offline: the gateway is faked via the ``ai_svc.services.llm_gateway`` sys.modules
pattern (same as ``test_tutor_agent_turn.py``), so no network / API key is used.
"""
from __future__ import annotations

import sys
import types

import pytest

from ai_svc.speech_buddy.orchestrator_impl import DefaultOrchestrator
from ai_svc.speech_buddy.planner import (
    MAX_BUDDY_TEXT_CHARS,
    DeterministicBuddyPlanner,
    LLMBuddyPlanner,
    PlanContext,
    PlannerUnavailableError,
    get_default_planner,
)
from ai_svc.speech_buddy.safety import SafetyFilter


def _inject_fake_gateway(monkeypatch, fake_generate):
    fake = types.ModuleType("ai_svc.services.llm_gateway")
    fake.generate_completion = fake_generate  # type: ignore[attr-defined]
    monkeypatch.setitem(sys.modules, "ai_svc.services.llm_gateway", fake)


def _ctx(**over) -> PlanContext:
    base = {
        "state": "roleplayTurn",
        "age_band": "6-9",
        "functioning_level": "STANDARD",
        "locale": "en",
        "nickname_token": "Buddy",
        "scenario_id": "recess-join-ask-69",
        "scenario_text": "Two kids are building with blocks. What do you say?",
        "targeted_skill": "ask_open_question",
        "scaffold": "Use a question that needs more than yes/no.",
        "child_text": "Can I play blocks with you?",
        "transcript_window": ("child[abc]: hi", "buddy[abc]: hello"),
        "roleplay_turns": 1,
        "max_roleplay_turns": 4,
        "tenant_id": "t1",
        "session_id": "s1",
    }
    base.update(over)
    return PlanContext(**base)


# ---- LLM planner: happy path -------------------------------------------------


@pytest.mark.asyncio
async def test_llm_planner_returns_validated_reply(monkeypatch):
    async def fake_generate(**kwargs):
        return {
            "content": '{"buddyText": "Great asking! What are you building?", '
            '"skillEvidence": [{"skill": "ask_open_question", "weight": 0.9}]}',
            "model": "anthropic/claude-sonnet-4-6",
            "prompt_tokens": 120,
            "completion_tokens": 20,
        }

    _inject_fake_gateway(monkeypatch, fake_generate)
    planned = await LLMBuddyPlanner().plan(_ctx())
    assert planned.buddy_text == "Great asking! What are you building?"
    assert planned.skill_evidence == {"ask_open_question": 0.9}
    assert planned.model == "anthropic/claude-sonnet-4-6"
    assert planned.prompt_tokens == 120


@pytest.mark.asyncio
async def test_llm_planner_grounds_prompt_on_scenario_and_functioning(monkeypatch):
    captured = {}

    async def fake_generate(**kwargs):
        captured.update(kwargs)
        return {"content": '{"buddyText": "ok", "skillEvidence": []}'}

    _inject_fake_gateway(monkeypatch, fake_generate)
    await LLMBuddyPlanner().plan(_ctx(functioning_level="INTENSIVE"))
    system = captured["system_prompt"]
    # Grounding: scenario text, targeted skill, scaffold, nickname, and the
    # functioning-level adaptation must all be present in the prompt.
    assert "blocks" in system
    assert "ask_open_question" in system
    assert "Buddy" in system
    assert "max 8 words" in system  # INTENSIVE adaptation directive
    assert captured["response_format"] == {"type": "json_object"}


@pytest.mark.asyncio
async def test_llm_planner_retries_once_then_succeeds(monkeypatch):
    calls = {"n": 0}

    async def fake_generate(**kwargs):
        calls["n"] += 1
        if calls["n"] == 1:
            return {"content": "not json at all"}
        return {"content": '{"buddyText": "Second try works.", "skillEvidence": []}'}

    _inject_fake_gateway(monkeypatch, fake_generate)
    planned = await LLMBuddyPlanner().plan(_ctx())
    assert calls["n"] == 2
    assert planned.buddy_text == "Second try works."


@pytest.mark.asyncio
async def test_llm_planner_raises_after_validation_exhausted(monkeypatch):
    async def fake_generate(**kwargs):
        return {"content": "never valid json"}

    _inject_fake_gateway(monkeypatch, fake_generate)
    with pytest.raises(PlannerUnavailableError):
        await LLMBuddyPlanner().plan(_ctx())


@pytest.mark.asyncio
async def test_llm_planner_raises_on_gateway_error(monkeypatch):
    async def fake_generate(**kwargs):
        raise RuntimeError("every model failed")

    _inject_fake_gateway(monkeypatch, fake_generate)
    with pytest.raises(PlannerUnavailableError):
        await LLMBuddyPlanner().plan(_ctx())


@pytest.mark.asyncio
async def test_llm_planner_rejects_overlong_text(monkeypatch):
    long = "x " * (MAX_BUDDY_TEXT_CHARS + 50)

    async def fake_generate(**kwargs):
        import json

        return {"content": json.dumps({"buddyText": long, "skillEvidence": []})}

    _inject_fake_gateway(monkeypatch, fake_generate)
    with pytest.raises(PlannerUnavailableError):
        await LLMBuddyPlanner().plan(_ctx())


@pytest.mark.asyncio
async def test_llm_planner_drops_unknown_skill_and_clamps_weight(monkeypatch):
    async def fake_generate(**kwargs):
        return {
            "content": '{"buddyText": "ok", "skillEvidence": ['
            '{"skill": "not_a_real_skill", "weight": 0.5}, '
            '{"skill": "ask_open_question", "weight": 3.0}]}'
        }

    _inject_fake_gateway(monkeypatch, fake_generate)
    planned = await LLMBuddyPlanner().plan(_ctx())
    assert planned.skill_evidence == {"ask_open_question": 1.0}


# ---- production/staging boot guards ------------------------------------------


def test_deterministic_planner_forbidden_in_production(monkeypatch):
    monkeypatch.setenv("NODE_ENV", "production")
    with pytest.raises(RuntimeError, match="forbidden"):
        DeterministicBuddyPlanner()


def test_deterministic_planner_forbidden_in_staging(monkeypatch):
    monkeypatch.setenv("ENV", "staging")
    with pytest.raises(RuntimeError, match="forbidden"):
        DeterministicBuddyPlanner()


def test_get_default_planner_is_llm_in_production(monkeypatch):
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.delenv("SPEECH_BUDDY_PLANNER", raising=False)
    assert isinstance(get_default_planner(), LLMBuddyPlanner)


def test_get_default_planner_is_deterministic_in_dev(monkeypatch):
    monkeypatch.delenv("NODE_ENV", raising=False)
    monkeypatch.delenv("ENV", raising=False)
    monkeypatch.delenv("SPEECH_BUDDY_PLANNER", raising=False)
    assert isinstance(get_default_planner(), DeterministicBuddyPlanner)


def test_get_default_planner_explicit_llm_in_dev(monkeypatch):
    monkeypatch.delenv("NODE_ENV", raising=False)
    monkeypatch.setenv("SPEECH_BUDDY_PLANNER", "llm")
    assert isinstance(get_default_planner(), LLMBuddyPlanner)


# ---- orchestrator degraded-state on planner failure --------------------------


@pytest.mark.asyncio
async def test_orchestrator_enters_degraded_state_on_planner_failure(monkeypatch):
    async def fake_generate(**kwargs):
        raise RuntimeError("provider down")

    _inject_fake_gateway(monkeypatch, fake_generate)
    orch = DefaultOrchestrator(
        safety=SafetyFilter(),  # deterministic judge — offline
        planner=LLMBuddyPlanner(),
    )
    session = await orch.start_session(
        tenant_id="t1",
        learner_id="l1",
        age_band="6-9",
        locale="en",
        consent_record_id="c1",
    )
    outcome = await orch.run_turn(session.id, text="Can I play?")
    # A provider failure ends the session in a safe degraded state — NOT a
    # deterministic tutoring turn.
    assert outcome.ended is True
    assert outcome.ended_reason == "planner_unavailable"
    assert "break" in outcome.buddy_text.lower()
    # The session is closed; a subsequent turn must be refused.
    with pytest.raises(RuntimeError):
        await orch.run_turn(session.id, text="hello again")


@pytest.mark.asyncio
async def test_orchestrator_uses_llm_text_and_merges_evidence(monkeypatch):
    async def fake_generate(**kwargs):
        return {
            "content": '{"buddyText": "Nice question! Tell me more.", '
            '"skillEvidence": [{"skill": "take_others_perspective", "weight": 0.8}]}',
            "model": "anthropic/claude-sonnet-4-6",
        }

    _inject_fake_gateway(monkeypatch, fake_generate)
    orch = DefaultOrchestrator(safety=SafetyFilter(), planner=LLMBuddyPlanner())
    session = await orch.start_session(
        tenant_id="t1",
        learner_id="l1",
        age_band="6-9",
        locale="en",
        consent_record_id="c1",
    )
    outcome = await orch.run_turn(session.id, text="Can I play blocks with you?")
    assert outcome.buddy_text == "Nice question! Tell me more."
    skills = dict(outcome.turn_event.skill_evidence)
    # Model evidence merged in...
    assert skills.get("take_others_perspective") == 0.8
    # ...alongside the always-on keyword rubric (the "?" → ask_open_question).
    assert "ask_open_question" in skills


@pytest.mark.asyncio
async def test_orchestrator_safety_still_gates_llm_output(monkeypatch):
    # A planner that returns disallowed content must still be caught by the
    # buddy_output safety filter — the model is not trusted blindly.
    async def fake_generate(**kwargs):
        return {"content": '{"buddyText": "My phone number is 555-123-4567, call me!", "skillEvidence": []}'}

    _inject_fake_gateway(monkeypatch, fake_generate)
    orch = DefaultOrchestrator(safety=SafetyFilter(), planner=LLMBuddyPlanner())
    session = await orch.start_session(
        tenant_id="t1",
        learner_id="l1",
        age_band="6-9",
        locale="en",
        consent_record_id="c1",
    )
    outcome = await orch.run_turn(session.id, text="ok")
    # The PII output is redirected, not spoken verbatim.
    assert "555-123-4567" not in outcome.buddy_text


@pytest.mark.asyncio
async def test_session_resumes_on_a_different_replica(monkeypatch):
    """A second orchestrator instance (a different worker/replica) sharing the
    durable transcript store resumes the session — the buddy is not memory-only.
    """
    from ai_svc.speech_buddy.transcript_store import InMemoryTranscriptStore

    async def fake_generate(**kwargs):
        return {"content": '{"buddyText": "Keep going!", "skillEvidence": []}'}

    _inject_fake_gateway(monkeypatch, fake_generate)
    shared_store = InMemoryTranscriptStore()  # stands in for a durable KV/object store

    replica_a = DefaultOrchestrator(
        safety=SafetyFilter(), planner=LLMBuddyPlanner(), transcript_store=shared_store
    )
    session = await replica_a.start_session(
        tenant_id="t1",
        learner_id="l1",
        age_band="6-9",
        locale="en",
        consent_record_id="c1",
        functioning_level="SUPPORTED",
    )
    await replica_a.run_turn(session.id, text="Can I play?")

    # A fresh instance with an empty in-memory session map — it must rehydrate
    # from the shared store, including ownership and functioning level.
    replica_b = DefaultOrchestrator(
        safety=SafetyFilter(), planner=LLMBuddyPlanner(), transcript_store=shared_store
    )
    assert session.id not in replica_b._sessions
    replica_b.assert_owner(session.id, tenant_id="t1", learner_id="l1")
    rec = replica_b._sessions[session.id]
    assert rec.session.functioning_level == "SUPPORTED"
    # And it can continue the turn loop.
    outcome = await replica_b.run_turn(session.id, text="What are you building?")
    assert outcome.buddy_text == "Keep going!"
