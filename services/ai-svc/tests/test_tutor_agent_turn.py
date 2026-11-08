"""Wave E (S7) — the tutor-agent turn loop.

Offline (faked gateway via the speech_buddy sys.modules pattern; the
quality gate is the real pure-regex implementation). The contract under
test: unvalidated model output can NEVER escape; one retry with the
error fed back; tool roundtrips capped; the token envelope and gateway
failures fall back without crashing; tiering selects the right chain;
unsafe learner-visible text is gated.

Run with:  PYTHONPATH=services/ai-svc/src pytest services/ai-svc/tests/test_tutor_agent_turn.py -v
"""
from __future__ import annotations

import asyncio
import json
import random
import string
import sys
import types

import pytest

from ai_svc.agent.actions import ReplyValidationError, parse_agent_reply
from ai_svc.agent.loop import AgentTurnRequest, run_turn
from ai_svc.agent.prompts import build_turn_prompts
from ai_svc.agent.tiering import MODEL_TIERS, TokenEnvelope, tier_chain
from ai_svc.routing.errors import AnthropicFallbackUnavailable, AnthropicOutputRejected


def _run(coro):
    # asyncio.run gives every call a fresh loop; get_event_loop() breaks in
    # full-suite runs after plugin-managed async tests unset the current loop.
    return asyncio.run(coro)


def _inject_fake_gateway(monkeypatch, fake_generate):
    fake = types.ModuleType("ai_svc.services.llm_gateway")
    fake.generate_completion = fake_generate
    monkeypatch.setitem(sys.modules, "ai_svc.services.llm_gateway", fake)


def _req(**overrides) -> AgentTurnRequest:
    base = {
        "tutor_key": "nova",
        "tenant_id": "t1",
        "learner_id": "l1",
        "session_id": "s1",
        "persona_context": "You are Nova, AIVO's Mathematics tutor.",
        "observation": {"beat": "check", "correct": False, "latency_ms": 9000},
        "allowed_actions": ["advance", "remediate", "offer_break", "say"],
        "token_envelope": TokenEnvelope(limit=8000, used=0),
    }
    base.update(overrides)
    return AgentTurnRequest(**base)


# ── parse_agent_reply (protocol strictness) ──────────────────────────────────


def test_parse_accepts_valid_action_and_strips_fences():
    reply = '```json\n{"action": {"kind": "remediate", "focus": "regroup tens", "approach": "worked_example"}, "rationale": "two misses"}\n```'
    parsed = parse_agent_reply(reply, allowed_actions=["remediate"], allowed_tools=[])
    assert parsed.action is not None and parsed.action.kind == "remediate"
    assert parsed.rationale == "two misses"


def test_parse_rejects_disallowed_kind_unknown_tool_and_ambiguity():
    with pytest.raises(ReplyValidationError, match="not allowed"):
        parse_agent_reply(
            '{"action": {"kind": "end_early", "reason": "tired"}}',
            allowed_actions=["advance"],
            allowed_tools=[],
        )
    with pytest.raises(ReplyValidationError, match="unknown tool"):
        parse_agent_reply(
            '{"tool_calls": [{"name": "rm_rf", "arguments": {}}]}',
            allowed_actions=["advance"],
            allowed_tools=["get_learner_snapshot"],
        )
    with pytest.raises(ReplyValidationError, match="exactly one"):
        parse_agent_reply(
            '{"action": {"kind": "advance"}, "tool_calls": []}',
            allowed_actions=["advance"],
            allowed_tools=[],
        )


def test_parse_contract_errors_name_fields_without_echoing_output():
    secret = "UNIQUE-MODEL-TEXT "
    with pytest.raises(ReplyValidationError) as exc:
        parse_agent_reply(
            '{"action": {"kind": "remediate", "focus": "ok focus"}, "rationale": "'
            + secret * 40
            + '"}',
            allowed_actions=["remediate"],
            allowed_tools=[],
        )
    assert "rationale" in exc.value.detail
    assert "500 characters" in exc.value.detail
    assert "UNIQUE-MODEL-TEXT" not in exc.value.detail


def test_parse_never_lets_garbage_escape():
    rng = random.Random(42)
    for _ in range(25):
        garbage = "".join(
            rng.choice(string.printable) for _ in range(rng.randint(1, 300))
        )
        try:
            parsed = parse_agent_reply(
                garbage, allowed_actions=["advance", "say"], allowed_tools=["t"]
            )
        except ReplyValidationError:
            continue
        # The only way out is a fully validated shape.
        assert parsed.action is not None or parsed.tool_calls is not None


def test_advance_prompt_uses_the_strict_wire_field_name():
    system_prompt, _ = build_turn_prompts(
        persona_context="You are Nova.",
        observation={"correct": True},
        allowed_actions=["advance"],
        allowed_tools=[],
    )
    assert '"encouragement":' in system_prompt
    assert '"encouragement?"' not in system_prompt


def test_prompt_requires_final_only_json_and_action_specific_fields():
    system, retry = build_turn_prompts(
        persona_context="You are Vigor.",
        observation={"beat": "guided"},
        allowed_actions=["remediate", "switch_modality"],
        allowed_tools=[],
        validation_feedback="invalid JSON: Extra data",
    )
    assert "Make corrections silently before sending" in system
    assert "never output drafts, alternate objects, or correction commentary" in system
    assert "Never pad an action with empty fields from other action kinds" in system
    assert "encouragement, focus, scaffold, and text" in system
    assert "focus is shown to the learner, not audit metadata" in system
    assert "Do not print the rejected draft or describe your correction" in retry


_CORRECTION_PROSE_REPLY = (
    '{"action":{"kind":"switch_modality","modality":"kinesthetic","scaffold":"","focus":""},'
    '"rationale":"Change the activity."}'
    "\n\nWait - invalid fields. Correcting.\n\n"
    '{"action":{"kind":"switch_modality","modality":"kinesthetic"},'
    '"rationale":"Use a different channel."}'
)


def test_correction_prose_is_rejected_even_when_the_last_object_is_valid():
    with pytest.raises(ReplyValidationError, match="invalid JSON: Extra data"):
        parse_agent_reply(
            _CORRECTION_PROSE_REPLY,
            allowed_actions=["switch_modality"],
            allowed_tools=[],
        )


# ── run_turn ────────────────────────────────────────────────────────────────


def test_valid_action_passes_through_with_usage(monkeypatch):
    async def fake_generate(**kwargs):
        assert kwargs["response_format"] == {"type": "json_object"}
        return {
            "content": '{"action": {"kind": "remediate", "focus": "regroup the tens place"}, "rationale": "missed twice"}',
            "model": "fake-model",
            "prompt_tokens": 100,
            "completion_tokens": 30,
        }

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req()))
    assert result.kind == "action"
    assert result.action is not None and result.action.kind == "remediate"
    assert result.usage.model == "fake-model"
    assert result.usage.prompt_tokens == 100


def test_malformed_reply_retries_once_with_feedback_then_falls_back(monkeypatch):
    calls: list[str] = []

    async def fake_generate(**kwargs):
        calls.append(kwargs["user_prompt"])
        return {"content": "i refuse to speak json", "model": "fake"}

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req()))
    assert result.kind == "fallback"
    assert result.fallback_reason == "validation_retries_exhausted"
    assert len(calls) == 2
    # The second prompt carries the rejection feedback.
    assert "REJECTED" in calls[1]


def test_multiple_object_corrections_never_count_as_an_action(monkeypatch):
    calls: list[str] = []

    async def fake_generate(**kwargs):
        calls.append(kwargs["user_prompt"])
        return {"content": _CORRECTION_PROSE_REPLY, "model": "fake"}

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req(tutor_key="vigor", allowed_actions=["switch_modality"])))
    assert result.kind == "fallback"
    assert result.fallback_reason == "validation_retries_exhausted"
    assert len(calls) == 2
    assert "invalid JSON: Extra data" in calls[1]
    assert "Do not print the rejected draft or describe your correction" in calls[1]


def test_vigor_readability_rejection_recovers_only_with_simple_valid_json(monkeypatch):
    calls: list[str] = []
    focuses = iter(
        [
            "same star shape, no jumping \u2014 use seated star reaches to protect sore knees",
            "Sit tall. Reach your arms out.",
        ]
    )

    async def fake_generate(**kwargs):
        calls.append(kwargs["user_prompt"])
        return {
            "content": json.dumps({
                "action": {"kind": "remediate", "focus": next(focuses), "approach": "simpler_item"},
            }),
            "model": "fake",
        }

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req(tutor_key="vigor", allowed_actions=["remediate"])))
    assert len(calls) == 2
    assert "Flesch-Kincaid grade 4.91" in calls[1]
    assert "ceiling for this learner is 4.5" in calls[1]
    assert "Do not print the rejected draft or describe your correction" in calls[1]
    assert result.kind == "action"
    assert result.action is not None and result.action.kind == "remediate"
    assert result.action.focus == "Sit tall. Reach your arms out."


def test_anthropic_rejected_output_retries_once_with_feedback_and_accounts_usage(monkeypatch):
    calls: list[str] = []

    async def fake_generate(**kwargs):
        calls.append(kwargs["user_prompt"])
        if len(calls) == 1:
            raise AnthropicOutputRejected(
                attempted=[
                    {
                        "model": "anthropic/claude-opus-5",
                        "outcome": "anthropic_validation_failed",
                    }
                ],
                model="anthropic/claude-opus-5",
                prompt_tokens=50,
                completion_tokens=10,
                retryable=True,
                feedback="reply contract: action.rationale: String should have at most 500 characters",
            )
        return {
            "content": '{"action": {"kind": "remediate", "focus": "regroup tens"}, "rationale": "try again"}',
            "model": "anthropic/claude-opus-5",
            "prompt_tokens": 70,
            "completion_tokens": 20,
        }

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req()))
    assert result.kind == "action"
    assert len(calls) == 2
    assert "REJECTED" in calls[1]
    assert "safe-redirection policy" in calls[1]
    assert "Rejection reasons: reply contract: action.rationale" in calls[1]
    assert result.usage.prompt_tokens == 120
    assert result.usage.completion_tokens == 30
    assert result.usage.model == "anthropic/claude-opus-5"


def test_anthropic_rejected_output_still_falls_back_after_one_retry(monkeypatch):
    calls = 0

    async def fake_generate(**kwargs):
        nonlocal calls
        calls += 1
        raise AnthropicOutputRejected(
            attempted=[
                {
                    "model": "anthropic/claude-opus-5",
                    "outcome": "anthropic_validation_failed",
                }
            ],
            model="anthropic/claude-opus-5",
            prompt_tokens=50,
            completion_tokens=10,
            retryable=True,
        )

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req()))
    assert result.kind == "fallback"
    assert result.fallback_reason == "validation_retries_exhausted"
    assert calls == 2
    assert result.usage.prompt_tokens == 100
    assert result.usage.completion_tokens == 20


def test_provider_refusal_is_not_retried(monkeypatch):
    calls = 0

    async def fake_generate(**kwargs):
        nonlocal calls
        calls += 1
        raise AnthropicOutputRejected(
            attempted=[{"model": "anthropic/claude-opus-5", "outcome": "anthropic_validation_failed"}],
            model="anthropic/claude-opus-5",
            prompt_tokens=50,
            completion_tokens=10,
            retryable=False,
        )

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req()))
    assert result.kind == "fallback"
    assert result.fallback_reason == "provider_output_rejected"
    assert calls == 1


def test_anthropic_provider_failure_is_not_retried_as_output_validation(monkeypatch):
    calls = 0

    async def fake_generate(**kwargs):
        nonlocal calls
        calls += 1
        raise AnthropicFallbackUnavailable(
            attempted=[{"model": "anthropic/claude-opus-5", "outcome": "anthropic_unavailable"}]
        )

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req()))
    assert result.kind == "fallback"
    assert result.fallback_reason.startswith("gateway_error:AnthropicFallbackUnavailable")
    assert calls == 1


def test_tool_request_roundtrip_and_cap(monkeypatch):
    async def fake_generate(**kwargs):
        return {
            "content": '{"tool_calls": [{"name": "get_learner_snapshot", "arguments": {}}], "rationale": "need profile"}',
            "model": "fake",
        }

    _inject_fake_gateway(monkeypatch, fake_generate)
    tools = [{"name": "get_learner_snapshot", "description": "d", "parameters": {}}]
    ok = _run(run_turn(_req(allowed_tools=tools, roundtrip=0)))
    assert ok.kind == "tool_request"
    assert ok.tool_calls is not None and ok.tool_calls[0].name == "get_learner_snapshot"
    # At the cap, another tool request degrades to fallback instead of looping.
    capped = _run(run_turn(_req(allowed_tools=tools, roundtrip=3)))
    assert capped.kind == "fallback"
    assert capped.fallback_reason == "tool_roundtrip_cap"
    over = _run(run_turn(_req(allowed_tools=tools, roundtrip=4)))
    assert over.fallback_reason == "tool_roundtrip_cap"


def test_token_envelope_exhaustion_skips_the_llm(monkeypatch):
    async def fake_generate(**kwargs):  # pragma: no cover — must not be called
        raise AssertionError("gateway must not be called when the envelope is spent")

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req(token_envelope=TokenEnvelope(limit=8000, used=7900))))
    assert result.kind == "fallback"
    assert result.fallback_reason == "token_envelope_exhausted"


def test_gateway_failure_is_a_typed_fallback(monkeypatch):
    async def fake_generate(**kwargs):
        raise RuntimeError("budget cap exceeded")

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req()))
    assert result.kind == "fallback"
    assert result.fallback_reason == "gateway_error:RuntimeError:budget cap exceeded"


def test_tier_routing_passes_the_right_model_chain(monkeypatch):
    seen: dict[str, list[str]] = {}

    async def fake_generate(**kwargs):
        seen["chain"] = kwargs["model_chain"]
        return {"content": '{"action": {"kind": "advance"}}', "model": "fake"}

    _inject_fake_gateway(monkeypatch, fake_generate)
    _run(run_turn(_req(model_tier="plan")))
    assert seen["chain"] == MODEL_TIERS["plan"]
    # Env override retiers without a deploy — AIVO-family ids only (BX08
    # item 7): a hosted entry is dropped, never routed.
    monkeypatch.setenv("AIVO_AGENT_MODELS_DECISION", "aivo-tutor, x/model-b, aivo-educore")
    assert tier_chain("decision") == ["aivo-tutor", "aivo-educore"]


@pytest.mark.parametrize(
    "declared,expected",
    [(None, False), ("real_learner", False), ("SYNTHETIC", True), ("synthetic", True)],
)
def test_turn_declares_synthetic_traffic_only_when_asked(monkeypatch, declared, expected):
    """F01: the certification runner's program-authored turns declare
    `synthetic` so the serving plane's internal_eval ceiling admits them; an
    undeclared or learner turn stays real_learner (the restrictive class)."""
    seen: dict[str, object] = {}

    async def fake_generate(**kwargs):
        seen["routing"] = kwargs["routing"]
        return {"content": '{"action": {"kind": "advance"}}', "model": "fake"}

    _inject_fake_gateway(monkeypatch, fake_generate)
    _run(run_turn(_req(traffic_data_class=declared)))
    assert seen["routing"].is_synthetic is expected


def test_unsafe_say_text_is_gated_then_falls_back(monkeypatch):
    async def fake_generate(**kwargs):
        # "knife" trips the real safety gate's violence/weapons pattern.
        return {
            "content": json.dumps(
                {"action": {"kind": "say", "text": "Grab a knife and let's slice the fractions!"}}
            ),
            "model": "fake",
        }

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req()))
    assert result.kind == "fallback"
    assert result.fallback_reason == "validation_retries_exhausted"


def test_garbage_completions_never_escape_run_turn(monkeypatch):
    rng = random.Random(7)

    async def fake_generate(**kwargs):
        return {
            "content": "".join(
                rng.choice(string.printable) for _ in range(rng.randint(1, 200))
            ),
            "model": "fake",
        }

    _inject_fake_gateway(monkeypatch, fake_generate)
    for _ in range(10):
        result = _run(run_turn(_req()))
        assert result.kind in ("fallback", "action", "tool_request")
        if result.kind == "action":
            # If randomness ever forms a valid action it is a VALIDATED one.
            assert result.action is not None and result.action.kind in (
                "advance",
                "remediate",
                "offer_break",
                "say",
            )


# ── language directive in the agentic turn prompt ────────────────────────────


def test_turn_prompt_defaults_to_english_directive():
    system, _user = build_turn_prompts(
        persona_context="You are Nova.",
        observation={"beat": "check"},
        allowed_actions=["advance", "say"],
        allowed_tools=[],
    )
    assert "Respond entirely in English" in system


def test_turn_prompt_honours_explicit_locale_code():
    system, _user = build_turn_prompts(
        persona_context="You are Nova.",
        observation={"beat": "check"},
        allowed_actions=["advance", "say"],
        allowed_tools=[],
        locale="es",
    )
    assert "Respond entirely in Spanish" in system


def test_turn_prompt_honours_language_name():
    # tutor-svc forwards the learner's stored language, which may be a name.
    system, _user = build_turn_prompts(
        persona_context="You are Nova.",
        observation={"beat": "check"},
        allowed_actions=["advance", "say"],
        allowed_tools=[],
        locale="French",
    )
    assert "Respond entirely in French" in system


def test_run_turn_threads_locale_into_the_system_prompt(monkeypatch):
    captured: dict = {}

    async def fake_generate(**kwargs):
        captured["system_prompt"] = kwargs.get("system_prompt", "")
        return {
            "content": json.dumps(
                {"action": {"kind": "advance"}, "rationale": "ready"}
            ),
            "model": "fake",
        }

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req(locale="es")))
    assert result.kind == "action"
    assert "Respond entirely in Spanish" in captured["system_prompt"]


# ── decision policy + functioning/delivery levels in the prompt ──────────────


def test_turn_prompt_always_carries_the_decision_policy():
    system, _user = build_turn_prompts(
        persona_context="You are Nova.",
        observation={"beat": "check"},
        allowed_actions=["advance", "say"],
        allowed_tools=[],
    )
    assert "DECISION POLICY" in system
    assert "NEVER teach toward" in system
    assert '{"error": ...}' in system
    assert "bare 'say' does" in system


def test_turn_prompt_states_the_gate_readability_ceiling():
    from ai_svc.services.quality_gate import readability_ceiling

    for level in ("K", "3", "6", "11"):
        system, _user = build_turn_prompts(
            persona_context="You are Nova.",
            observation={"beat": "check"},
            allowed_actions=["advance", "say"],
            allowed_tools=[],
            delivery_level=level,
        )
        # The prompt promises exactly what the gate enforces — no drift.
        assert f"Flesch-Kincaid grade {readability_ceiling(level):g}" in system


def test_turn_prompt_forbids_free_text_at_low_verbal_levels():
    for level in ("LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"):
        system, _user = build_turn_prompts(
            persona_context="You are Harmony.",
            observation={"beat": "check"},
            allowed_actions=["advance", "say", "offer_break"],
            allowed_tools=[],
            functioning_level=level,
        )
        assert f"FUNCTIONING LEVEL {level}" in system
        assert "FORBIDDEN" in system

    standard, _user = build_turn_prompts(
        persona_context="You are Harmony.",
        observation={"beat": "check"},
        allowed_actions=["advance", "say", "offer_break"],
        allowed_tools=[],
        functioning_level="STANDARD",
    )
    assert "FUNCTIONING LEVEL" not in standard


def test_low_verbal_directive_composes_with_the_unsafe_rule():
    """The two directives must not point apart: at a no-free-text level an
    UNSAFE moment leaves only offer_break / present_surface / end_early —
    the directive says so explicitly instead of listing teaching moves first."""
    system, _user = build_turn_prompts(
        persona_context="You are Harmony.",
        observation={"beat": "check"},
        allowed_actions=["advance", "say", "offer_break", "present_surface"],
        allowed_tools=[],
        functioning_level="LOW_VERBAL",
    )
    assert "the unsafe rule above still applies" in system
    assert "engage the unsafe content" in system
    # And the shared policy block names the structural redirect variant.
    assert "redirect structurally" in system


def test_say_at_low_verbal_is_rejected_then_falls_back(monkeypatch):
    """Policy enforcement, not just prompting: a 'say' can never escape the
    loop for a learner whose functioning level forbids free text."""
    calls: list[str] = []

    async def fake_generate(**kwargs):
        calls.append(kwargs["user_prompt"])
        return {
            "content": json.dumps(
                {"action": {"kind": "say", "text": "Let us try again together."}}
            ),
            "model": "fake",
        }

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req(functioning_level="LOW_VERBAL")))
    assert result.kind == "fallback"
    assert result.fallback_reason == "validation_retries_exhausted"
    assert len(calls) == 2
    assert "forbidden at functioning level LOW_VERBAL" in calls[1]


def test_say_at_low_verbal_retry_can_recover_structurally(monkeypatch):
    """The rejection feeds back and a structural second attempt goes through."""
    replies = iter(
        [
            {"action": {"kind": "say", "text": "Let us try again together."}},
            {"action": {"kind": "offer_break", "reason": "frustration", "duration_seconds": 60}},
        ]
    )

    async def fake_generate(**kwargs):
        return {"content": json.dumps(next(replies)), "model": "fake"}

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req(functioning_level="LOW_VERBAL")))
    assert result.kind == "action"
    assert result.action is not None and result.action.kind == "offer_break"


def test_readability_gate_feedback_carries_the_actual_numbers(monkeypatch):
    """The single retry must know WHAT to fix — the feedback carries the
    scored FK grade and the enforced ceiling, not just 'rewrite it'."""
    complex_text = (
        "Compositional equilibrium necessitates deliberate asymmetrical "
        "emphasis; consequently, reconfiguring the predominant focal "
        "element substantially ameliorates the observer's visual traversal."
    )
    calls: list[str] = []

    async def fake_generate(**kwargs):
        calls.append(kwargs["user_prompt"])
        return {
            "content": json.dumps({"action": {"kind": "say", "text": complex_text}}),
            "model": "fake",
        }

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req(delivery_level="3")))
    assert result.kind == "fallback"
    assert len(calls) == 2
    assert "Flesch-Kincaid grade" in calls[1]
    assert "8 words or fewer" in calls[1]
