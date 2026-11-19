"""Serving-receipt honesty for the tutor-agent turn loop (Phase 4).

``TurnResult.serving`` is the audit trail's claim about WHERE a turn's
tokens came from, so the receipt must never flatter the deployment:

  - ``aivo_self_hosted`` is claimed ONLY on the gateway's own attribution
    (``completion.self_hosted``) and arrives with the artifact identity
    the gateway attributed — this service never infers self-hosting.
  - A completion without that attribution is the hosted cascade,
    whatever model name it carries.
  - A turn that never reached a model (gateway failure, spent envelope)
    keeps the ``deterministic_fallback`` default plus a fallback_reason;
    a fabricated model receipt on a fallback would poison the trail.
  - Tool-request turns consumed a model call too, so they carry the
    same receipt as action turns.

Offline: the gateway is faked via the speech_buddy sys.modules pattern
(same as test_tutor_agent_turn.py).

Run with:  python3 -m pytest tests/test_agent_serving_receipt.py -q   (from services/ai-svc)
"""
from __future__ import annotations

import asyncio
import sys
import types

from ai_svc.agent.loop import AgentTurnRequest, run_turn
from ai_svc.agent.tiering import TokenEnvelope
from ai_svc.prompts.versions import prompt_version

DIGEST = "sha256:" + "a" * 64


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
        "observation": {"beat": "check", "correct": True},
        "allowed_actions": ["advance", "remediate", "say"],
        "token_envelope": TokenEnvelope(limit=8000, used=0),
    }
    base.update(overrides)
    return AgentTurnRequest(**base)


# ── (a) unattributed completion → hosted_fallback ────────────────────────────


def test_completion_without_attribution_is_hosted_fallback(monkeypatch):
    async def fake_generate(**kwargs):
        return {
            "content": '{"action": {"kind": "advance"}, "rationale": "ready"}',
            "model": "hosted/model-x",
            "prompt_tokens": 100,
            "completion_tokens": 20,
        }

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req()))
    assert result.kind == "action"
    serving = result.serving
    assert serving.mode == "hosted_fallback"
    assert serving.model == "hosted/model-x"
    assert serving.prompt_version == prompt_version("agent_turn")
    assert serving.prompt_version and serving.prompt_version != "unversioned"
    # No self-hosted attribution means no artifact identity to claim.
    assert serving.deployment_id is None
    assert serving.artifact_digest is None


def test_explicit_self_hosted_false_is_still_hosted_fallback(monkeypatch):
    async def fake_generate(**kwargs):
        return {
            "content": '{"action": {"kind": "advance"}}',
            "model": "hosted/model-y",
            "self_hosted": False,
        }

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req()))
    assert result.kind == "action"
    assert result.serving.mode == "hosted_fallback"


# ── (b) gateway-attributed self-hosting carries the artifact identity ────────


def test_gateway_attributed_self_hosted_receipt(monkeypatch):
    async def fake_generate(**kwargs):
        return {
            "content": '{"action": {"kind": "advance"}, "rationale": "ready"}',
            "model": "aivo-educore-8b",
            "self_hosted": True,
            "deployment_id": "dep-canary-1",
            "artifact_digest": DIGEST,
            "serving_stage": "canary",
            "prompt_tokens": 90,
            "completion_tokens": 15,
        }

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req()))
    assert result.kind == "action"
    serving = result.serving
    assert serving.mode == "aivo_self_hosted"
    assert serving.model == "aivo-educore-8b"
    # The whole point of the receipt: a self-hosted claim is only worth
    # anything with the deployment + artifact identity attached.
    assert serving.deployment_id == "dep-canary-1"
    assert serving.artifact_digest == DIGEST
    assert serving.serving_stage == "canary"
    assert serving.prompt_version == prompt_version("agent_turn")


# ── (c) turns that never produced a model answer stay deterministic ──────────


def test_gateway_failure_receipt_is_deterministic_fallback(monkeypatch):
    async def fake_generate(**kwargs):
        raise RuntimeError("budget cap exceeded")

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req()))
    assert result.kind == "fallback"
    assert result.fallback_reason == "gateway_error:RuntimeError:budget cap exceeded"
    serving = result.serving
    assert serving.mode == "deterministic_fallback"
    # Nothing reached a model, so the receipt must not name one.
    assert serving.model == ""
    assert serving.deployment_id is None
    assert serving.artifact_digest is None


def test_envelope_exhaustion_receipt_is_deterministic_fallback(monkeypatch):
    async def fake_generate(**kwargs):  # pragma: no cover — must not be called
        raise AssertionError("gateway must not be called when the envelope is spent")

    _inject_fake_gateway(monkeypatch, fake_generate)
    result = _run(run_turn(_req(token_envelope=TokenEnvelope(limit=8000, used=7999))))
    assert result.kind == "fallback"
    assert result.fallback_reason == "token_envelope_exhausted"
    assert result.serving.mode == "deterministic_fallback"
    assert result.serving.model == ""


# ── (d) tool requests carry the same receipt as actions ──────────────────────


def test_tool_request_carries_the_serving_receipt(monkeypatch):
    async def fake_generate(**kwargs):
        return {
            "content": '{"tool_calls": [{"name": "get_learner_snapshot", "arguments": {}}], "rationale": "need profile"}',
            "model": "aivo-educore-8b",
            "self_hosted": True,
            "deployment_id": "dep-7",
            "artifact_digest": DIGEST,
        }

    _inject_fake_gateway(monkeypatch, fake_generate)
    tools = [{"name": "get_learner_snapshot", "description": "d", "parameters": {}}]
    result = _run(run_turn(_req(allowed_tools=tools, roundtrip=0)))
    assert result.kind == "tool_request"
    serving = result.serving
    # A tool roundtrip consumed a model call — dropping the receipt here
    # would leave the audit trail blind for exactly those turns.
    assert serving.mode == "aivo_self_hosted"
    assert serving.model == "aivo-educore-8b"
    assert serving.deployment_id == "dep-7"
    assert serving.artifact_digest == DIGEST
    assert serving.prompt_version == prompt_version("agent_turn")


def test_tool_request_without_attribution_is_hosted_fallback(monkeypatch):
    async def fake_generate(**kwargs):
        return {
            "content": '{"tool_calls": [{"name": "get_learner_snapshot", "arguments": {}}]}',
            "model": "hosted/model-x",
        }

    _inject_fake_gateway(monkeypatch, fake_generate)
    tools = [{"name": "get_learner_snapshot", "description": "d", "parameters": {}}]
    result = _run(run_turn(_req(allowed_tools=tools, roundtrip=0)))
    assert result.kind == "tool_request"
    assert result.serving.mode == "hosted_fallback"
    assert result.serving.deployment_id is None


# ── (e) teaching-contract/1: one object builds the prompt and checks the output ──
#
# These turns carry the contract tutor-svc resolves. The fixtures are the
# shared golden corpus (real output of the TypeScript builder), so what is
# asserted here is what a real producer sends. The gateway is still faked:
# this proves what ai-svc SENDS to a model and what it ACCEPTS back, not
# that any model teaches well.

import copy  # noqa: E402
import json  # noqa: E402
from pathlib import Path  # noqa: E402

from ai_svc.contracts import teaching_contract as tc  # noqa: E402

_GOLDEN = json.loads(
    (
        Path(__file__).resolve().parents[3]
        / "packages/aivo-intelligence-contracts/schemas/golden/teaching-contract.cases.json"
    ).read_text()
)


def _contract(case_id: str) -> dict:
    return copy.deepcopy(next(c["contract"] for c in _GOLDEN["cases"] if c["id"] == case_id))


def _resealed(contract: dict) -> dict:
    contract["supports"]["fingerprint"] = tc.compute_supports_fingerprint(contract["supports"])
    contract["digest"] = tc.compute_digest(contract)
    assert tc.teaching_contract_issues(contract) == []
    return contract


def _with_required(case_id: str, *keys: str, max_choices: int | None = None) -> dict:
    contract = _contract(case_id)
    existing = {s["key"] for s in contract["supports"]["required"]}
    for key in keys:
        if key not in existing:
            contract["supports"]["required"].append(
                {
                    "key": key,
                    "authorities": ["iep"],
                    "enforcement": "text_checkable"
                    if key in ("simplified_language", "reduced_choices", "chunking")
                    else "client_acknowledged",
                }
            )
    contract["supports"]["required"].sort(key=lambda s: s["key"])
    if max_choices is not None:
        contract["supports"]["floor"]["maxChoices"] = max_choices
    return _resealed(contract)


class _Recorder:
    """A fake gateway that records every call and replays scripted replies."""

    def __init__(self, *replies: dict):
        self.replies = list(replies)
        self.calls: list[dict] = []

    async def __call__(self, **kwargs):
        self.calls.append(kwargs)
        reply = self.replies[min(len(self.calls) - 1, len(self.replies) - 1)]
        return dict(reply)


_OWNED = {
    "model": "aivo-tutor",
    "self_hosted": True,
    "deployment_id": "dep-synthetic-1",
    "artifact_digest": DIGEST,
    "serving_stage": "shadow",
    "receipt_id": "11111111-2222-4333-8444-555555555555",
    "prompt_tokens": 90,
    "completion_tokens": 12,
}
_ADVANCE = '{"action": {"kind": "advance"}, "rationale": "ready"}'


def _owned(content: str = _ADVANCE, **extra) -> dict:
    return {**_OWNED, "content": content, **extra}


def test_contract_block_reaches_the_model_and_the_receipt_names_the_exact_scope(monkeypatch):
    gateway = _Recorder(_owned())
    _inject_fake_gateway(monkeypatch, gateway)
    contract = _contract("g3-required-aac-and-visual")

    result = _run(run_turn(_req(teaching_contract=contract, delivery_level="3")))

    assert result.kind == "action"
    system = gateway.calls[0]["system_prompt"]
    # The mandatory block is in the OUTGOING prompt, with every required support.
    assert "## Teaching contract (mandatory)" in system
    assert "Subject: math." in system
    assert "Learner's grade: Grade 3." in system
    assert "Objective: ccss-math.3.NF.A.3a" in system
    for support in ("- aac:", "- reduced_choices:", "- visual_supports:"):
        assert support in system
    assert "Maximum choices in any question: 2." in system
    assert "aac" in system and "Ask only for responses the learner can give by:" in system
    # Nothing that identifies the plan or its author leaves in the prompt.
    assert contract["plan"]["revisionId"] not in system
    assert "iep" not in system.lower() and "therapist" not in system.lower()

    teaching = result.serving.teaching
    assert teaching["gradeProvenance"] == "teaching_contract"
    assert teaching["digest"] == contract["digest"]
    assert teaching["exactGrade"] == "3" and teaching["subject"] == "math"
    assert teaching["locale"] == "en"
    assert teaching["requiredSupports"] == ["aac", "reduced_choices", "visual_supports"]
    assert teaching["supportsFingerprint"] == contract["supports"]["fingerprint"]
    assert teaching["planRevisionId"] == contract["plan"]["revisionId"]
    assert result.serving.receipt_id == _OWNED["receipt_id"]


def test_required_supports_reach_the_routed_validation_context(monkeypatch):
    gateway = _Recorder(_owned())
    _inject_fake_gateway(monkeypatch, gateway)
    contract = _with_required("g6-math-equations", "simplified_language", max_choices=3)

    _run(run_turn(_req(teaching_contract=contract)))

    routing = gateway.calls[0]["routing"]
    assert routing.accommodations == ["simplified_language"]
    assert routing.access_plan == {"choiceCount": 3}
    assert routing.signals.accessibility_needs is True
    assert routing.signals.locale == "en"
    assert routing.signals.grade_band == "6-8"


def test_a_contradictory_legacy_delivery_level_loses_to_the_contract(monkeypatch):
    """The loose field says grade 12; the governed contract says grade 3."""
    gateway = _Recorder(_owned())
    _inject_fake_gateway(monkeypatch, gateway)
    contract = _contract("g3-required-aac-and-visual")

    result = _run(run_turn(_req(teaching_contract=contract, delivery_level="12", locale="fr")))

    system = gateway.calls[0]["system_prompt"]
    assert "at or below Flesch-Kincaid grade 4.5:" in system  # grade 3, not 13.5
    assert "grade 13.5" not in system
    assert gateway.calls[0]["routing"].delivery_level == "3"
    assert gateway.calls[0]["routing"].signals.locale == "en"
    assert sorted(result.serving.teaching["ignoredLooseFields"]) == ["delivery_level", "locale"]
    assert result.serving.teaching["gateLevel"] == "3"


def test_a_tampered_contract_fails_closed_before_any_model_call(monkeypatch):
    gateway = _Recorder(_owned())
    _inject_fake_gateway(monkeypatch, gateway)
    contract = _contract("g3-required-aac-and-visual")
    # A required support removed after sealing.
    contract["supports"]["required"] = contract["supports"]["required"][:1]

    result = _run(run_turn(_req(teaching_contract=contract)))

    assert gateway.calls == []
    assert result.kind == "fallback"
    assert result.fallback_reason == "teaching_contract_invalid"
    assert result.serving.mode == "deterministic_fallback"
    assert result.serving.fresh_owned_inference is False
    assert result.serving.teaching["state"] == "invalid"


def test_a_turn_without_a_contract_is_labelled_legacy_never_governed(monkeypatch):
    gateway = _Recorder(_owned())
    _inject_fake_gateway(monkeypatch, gateway)

    result = _run(run_turn(_req(delivery_level="PreK")))

    assert "## Teaching contract (mandatory)" not in gateway.calls[0]["system_prompt"]
    teaching = result.serving.teaching
    assert teaching["gradeProvenance"] == "legacy_loose_field"
    assert teaching["state"] == "absent" and "digest" not in teaching
    assert teaching["exactGrade"] == "PRE_K"
    # Even on the legacy path a Pre-K spelling is now gated as Pre-K.
    assert "at or below Flesch-Kincaid grade 0.5:" in gateway.calls[0]["system_prompt"]


def test_only_a_fresh_attributed_owned_inference_counts_as_one(monkeypatch):
    contract = _contract("g6-math-equations")

    def serve(reply: dict):
        gateway = _Recorder(reply)
        _inject_fake_gateway(monkeypatch, gateway)
        return _run(run_turn(_req(teaching_contract=contract))).serving

    fresh = serve(_owned())
    assert fresh.mode == "aivo_self_hosted" and fresh.fresh_owned_inference is True

    cached = serve(_owned(cache_hit=True))
    assert cached.mode == "aivo_self_hosted"
    assert cached.cache_hit is True and cached.fresh_owned_inference is False

    hosted = serve({"content": _ADVANCE, "model": "aivo-tutor", "self_hosted": False})
    assert hosted.mode == "hosted_fallback" and hosted.fresh_owned_inference is False

    # An owned alias with no artifact identity proves nothing.
    alias_only = serve({"content": _ADVANCE, "model": "aivo-tutor", "self_hosted": True})
    assert alias_only.fresh_owned_inference is False

    async def unreachable(**kwargs):
        raise RuntimeError("plane down")

    _inject_fake_gateway(monkeypatch, unreachable)
    deterministic = _run(run_turn(_req(teaching_contract=contract)))
    assert deterministic.kind == "fallback"
    assert deterministic.serving.mode == "deterministic_fallback"
    assert deterministic.serving.fresh_owned_inference is False
    assert deterministic.serving.teaching["digest"] == contract["digest"]


def test_an_action_over_the_choice_limit_is_rejected_then_the_corrected_one_is_served(monkeypatch):
    contract = _contract("g3-required-aac-and-visual")  # maxChoices 2
    too_many = json.dumps(
        {
            "action": {
                "kind": "present_surface",
                "surface_type": "choice_board",
                "spec": {"id": "q1", "choices": ["1/2", "2/4", "3/4", "4/4"]},
            },
            "rationale": "check equivalence",
        }
    )
    within = json.dumps(
        {
            "action": {
                "kind": "present_surface",
                "surface_type": "choice_board",
                "spec": {"id": "q1", "choices": ["1/2", "3/4"]},
            },
            "rationale": "check equivalence",
        }
    )
    gateway = _Recorder(_owned(too_many), _owned(within))
    _inject_fake_gateway(monkeypatch, gateway)

    result = _run(
        run_turn(_req(teaching_contract=contract, allowed_actions=["present_surface", "advance"]))
    )

    assert len(gateway.calls) == 2
    assert "REQUIRED support" in gateway.calls[1]["user_prompt"]
    assert "at most 2" in gateway.calls[1]["user_prompt"]
    assert result.kind == "action" and result.action.spec["choices"] == ["1/2", "3/4"]
    assert result.serving.rejected_attempts == 1
    supports = result.serving.teaching["supports"]
    assert supports["passed"] is True and "max_choices" in supports["enforced"]
    # AAC and visual presentation are NOT text-checkable, and neither the
    # worked-example count nor the scaffold level can be judged from one
    # action: all four are reported unverified, none as met.
    assert supports["unverified"] == ["aac", "examples_required", "scaffold", "visual_supports"]
    assert "aac" not in supports["enforced"] and "visual_supports" not in supports["enforced"]


def test_a_rejected_model_attempt_is_counted_apart_from_the_deterministic_result_served(monkeypatch):
    contract = _contract("g3-required-aac-and-visual")
    too_many = json.dumps(
        {
            "action": {
                "kind": "present_surface",
                "surface_type": "choice_board",
                "spec": {"choices": ["a", "b", "c"]},
            }
        }
    )
    gateway = _Recorder(_owned(too_many))
    _inject_fake_gateway(monkeypatch, gateway)

    result = _run(
        run_turn(_req(teaching_contract=contract, allowed_actions=["present_surface", "advance"]))
    )

    assert len(gateway.calls) == 2  # one retry, then a typed fallback
    assert result.kind == "fallback"
    assert result.fallback_reason == "validation_retries_exhausted"
    # Two owned-model outputs were produced and rejected; what is served is
    # deterministic and is never reported as a model success.
    assert result.serving.rejected_attempts == 2
    assert result.serving.mode == "deterministic_fallback"
    assert result.serving.fresh_owned_inference is False
    assert result.action is None


def test_required_simplified_language_is_enforced_on_the_served_text(monkeypatch):
    contract = _with_required("g6-math-equations", "simplified_language")
    long_text = (
        "When you look at the balance model you should carefully remember that whatever "
        "operation you decide to perform on one side must also be performed on the other side."
    )
    wordy = json.dumps({"action": {"kind": "say", "text": long_text}})
    plain = json.dumps({"action": {"kind": "say", "text": "Keep both sides the same. Take 7 away."}})
    gateway = _Recorder(_owned(wordy), _owned(plain))
    _inject_fake_gateway(monkeypatch, gateway)

    result = _run(run_turn(_req(teaching_contract=contract)))

    assert len(gateway.calls) == 2
    assert result.kind == "action" and result.action.text.startswith("Keep both sides")
    assert result.serving.rejected_attempts == 1
    assert "simplified_language" in result.serving.teaching["supports"]["enforced"]


def test_pre_k_and_kindergarten_are_gated_differently(monkeypatch):
    def ceiling_for(case_id: str) -> tuple[str, dict]:
        gateway = _Recorder(_owned())
        _inject_fake_gateway(monkeypatch, gateway)
        result = _run(run_turn(_req(tutor_key="muse", teaching_contract=_contract(case_id))))
        return gateway.calls[0]["system_prompt"], result.serving.teaching

    prek_prompt, prek = ceiling_for("prek-art-play-observed")
    assert prek["exactGrade"] == "PRE_K" and prek["gateLevel"] == "PRE_K"
    assert "Learner's grade: Pre-K." in prek_prompt
    assert "at or below Flesch-Kincaid grade 0.5:" in prek_prompt
    assert prek["scoringMode"] == "unavailable"
    assert "This turn is not scored." in prek_prompt

    gateway = _Recorder(_owned())
    _inject_fake_gateway(monkeypatch, gateway)
    k = _run(run_turn(_req(tutor_key="cadence", teaching_contract=_contract("k-music-objective"))))
    k_prompt = gateway.calls[0]["system_prompt"]
    assert k.serving.teaching["exactGrade"] == "K" and k.serving.teaching["gateLevel"] == "K"
    assert "Learner's grade: Kindergarten." in k_prompt
    assert "at or below Flesch-Kincaid grade 1.5:" in k_prompt
    assert k.serving.teaching["scoringMode"] == "scored"


def test_grade_6_and_grade_12_turns_are_distinct_and_keep_their_own_ceiling(monkeypatch):
    prompts = {}
    for tutor, case_id in (("nova", "g6-math-equations"), ("sage", "g12-reading-argument")):
        gateway = _Recorder(_owned())
        _inject_fake_gateway(monkeypatch, gateway)
        result = _run(run_turn(_req(tutor_key=tutor, teaching_contract=_contract(case_id))))
        prompts[case_id] = (gateway.calls[0]["system_prompt"], result.serving.teaching)

    g6_prompt, g6 = prompts["g6-math-equations"]
    g12_prompt, g12 = prompts["g12-reading-argument"]
    assert "Learner's grade: Grade 6." in g6_prompt and "ccss-math.6.EE.B.7" in g6_prompt
    assert "Learner's grade: Grade 12." in g12_prompt and "ccss-ela.11-12.RI.8" in g12_prompt
    assert "at or below Flesch-Kincaid grade 7.5:" in g6_prompt
    assert "at or below Flesch-Kincaid grade 13.5:" in g12_prompt
    assert g6["cacheScope"] != g12["cacheScope"]
    assert (g6["subject"], g12["subject"]) == ("math", "reading")


def test_a_grade_11_learner_with_grade_5_reading_keeps_grade_11_content(monkeypatch):
    gateway = _Recorder(_owned())
    _inject_fake_gateway(monkeypatch, gateway)
    contract = _contract("g11-social-studies-reading-support-g5")

    result = _run(run_turn(_req(tutor_key="chrono", teaching_contract=contract)))

    system = gateway.calls[0]["system_prompt"]
    assert "Learner's grade: Grade 11." in system
    assert "Objective: c3.d2.his.14.9-12" in system
    assert "at or below a Grade 5 reading level" in system
    assert "This limits the WORDS, never the idea." in system
    # The reading limit sets the text ceiling; the routed band stays high school.
    assert "at or below Flesch-Kincaid grade 6.5:" in system
    assert result.serving.teaching["gateLevelSource"] == "reading_demand"
    assert result.serving.teaching["exactGrade"] == "11"
    assert gateway.calls[0]["routing"].signals.grade_band == "9-12"
    assert "read_aloud" in result.serving.teaching["supports"]["unverified"]


def test_a_bridge_turn_teaches_the_prerequisite_and_keeps_the_grade_7_goal(monkeypatch):
    gateway = _Recorder(_owned())
    _inject_fake_gateway(monkeypatch, gateway)
    contract = _contract("g7-science-bridge-to-g5")

    result = _run(run_turn(_req(tutor_key="spark", teaching_contract=contract)))

    system = gateway.calls[0]["system_prompt"]
    assert "Learner's grade: Grade 7." in system
    assert "Teach the prerequisite ngss.5-PS1-1 now." in system
    assert "The goal is still aivo.sci.g7.ecosystems-matter-energy" in system
    assert "Do not claim the goal is met." in system
    assert "DIFFERENT representation" in system
    teaching = result.serving.teaching
    assert teaching["objectiveKind"] == "prerequisite_bridge"
    assert teaching["prerequisiteId"] == "ngss.5-PS1-1"
    assert teaching["targetObjectiveId"] == "aivo.sci.g7.ecosystems-matter-energy"
    assert teaching["exactGrade"] == "7"


def test_reading_and_writing_turns_for_one_learner_use_their_own_level(monkeypatch):
    seen = {}
    for case_id in ("g7-sage-reading-level-4", "g7-sage-writing-level-6"):
        gateway = _Recorder(_owned())
        _inject_fake_gateway(monkeypatch, gateway)
        result = _run(run_turn(_req(tutor_key="sage", teaching_contract=_contract(case_id))))
        seen[case_id] = (gateway.calls[0]["system_prompt"], result.serving.teaching)

    reading_prompt, reading = seen["g7-sage-reading-level-4"]
    writing_prompt, writing = seen["g7-sage-writing-level-6"]
    assert "Subject: reading." in reading_prompt and "Subject: writing." in writing_prompt
    assert "Teach this subject at: Grade 4." in reading_prompt
    assert "Teach this subject at: Grade 6." in writing_prompt
    assert reading["exactGrade"] == writing["exactGrade"] == "7"
    assert reading["cacheScope"] != writing["cacheScope"]


def test_the_requested_locale_is_recorded_beside_the_one_served(monkeypatch):
    gateway = _Recorder(_owned())
    _inject_fake_gateway(monkeypatch, gateway)
    contract = _contract("g2-spanish-requested-english-served")

    result = _run(run_turn(_req(tutor_key="sage", teaching_contract=contract)))

    teaching = result.serving.teaching
    assert teaching["requestedInstructionLanguage"] == "es"
    assert teaching["instructionLanguage"] == "en"
    assert teaching["responseLanguage"] == "es" and teaching["locale"] == "es"
    assert gateway.calls[0]["routing"].signals.locale == "es"
    assert "Write in: en. The learner responds in: es." in gateway.calls[0]["system_prompt"]


def test_an_unknown_age_is_never_given_a_grade(monkeypatch):
    gateway = _Recorder(_owned())
    _inject_fake_gateway(monkeypatch, gateway)
    contract = _contract("unknown-age-no-plan")

    result = _run(run_turn(_req(teaching_contract=contract, delivery_level="3")))

    system = gateway.calls[0]["system_prompt"]
    assert "Learner's grade: not resolved." in system
    assert "This turn is not scored." in system
    teaching = result.serving.teaching
    assert teaching["exactGrade"] is None
    assert teaching["scoringMode"] == "unavailable"
    assert teaching["gateLevelSource"] == "unresolved_default"
