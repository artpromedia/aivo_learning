"""Planning Assistant — the bounded planning-turn loop (WS3).

Offline (faked gateway via the sys.modules pattern; the quality gate is
the real pure-regex implementation). The contract under test: one
validation retry then typed fallback; tool roundtrips capped; token
envelope floors; gateway failure → typed reason; unsafe adult-visible
text gated; honest serving receipt; no fabricated success.
"""

from __future__ import annotations

import asyncio
import sys
import types

from ai_svc.agent.tiering import TokenEnvelope
from ai_svc.planning.contracts import PlanningToolSchema, PlanningTurnRequest
from ai_svc.planning.loop import MAX_TOOL_ROUNDTRIPS, run_planning_turn


def _run(coro):
    return asyncio.run(coro)


def _inject_fake_gateway(monkeypatch, fake_generate):
    """BX08 item 7: the planning turn calls ONLY the AIVO-only path
    (``generate_completion_self_hosted``); the cascading
    ``generate_completion`` must never be reached."""

    async def _never(**kwargs):  # pragma: no cover — must never run
        raise AssertionError("planning turn reached the cascading gateway path")

    fake = types.ModuleType("ai_svc.services.llm_gateway")
    fake.generate_completion = _never
    fake.generate_completion_self_hosted = fake_generate
    monkeypatch.setitem(sys.modules, "ai_svc.services.llm_gateway", fake)


def _req(**overrides) -> PlanningTurnRequest:
    base = {
        "workflow": "teacher_syllabus",
        "session_id": "ps1",
        "tenant_id": "t1",
        "actor_id": "u1",
        "actor_role": "TEACHER",
        "current_state": "NEEDS_INPUT",
        "context_summary": "Draft v3: Grade 6 Math, 4 units parsed, grade unconfirmed.",
        "user_message": "It covers grade 6.",
        "allowed_actions": ["ask_question", "present_missing_information", "say"],
        "allowed_tools": [
            PlanningToolSchema(
                name="get_curriculum_version",
                description="Read the draft version",
                parameters={"type": "object"},
            )
        ],
        "token_envelope": TokenEnvelope(limit=16_000, used=0),
    }
    base.update(overrides)
    return PlanningTurnRequest(**base)


def _completion(content: str, **extra) -> dict:
    # What the self-hosted path returns: AIVO attribution on every serve.
    return {
        "content": content,
        "model": "aivo-reasoner",
        "prompt_tokens": 100,
        "completion_tokens": 50,
        "self_hosted": True,
        **extra,
    }


def test_valid_action_returns_with_display_message_and_receipt(monkeypatch):
    async def fake(**kwargs):
        return _completion(
            '{"action": {"kind": "say", "text": "Grade 6 is confirmed. Two facts remain."}}'
        )

    _inject_fake_gateway(monkeypatch, fake)
    result = _run(run_planning_turn(_req()))
    assert result.kind == "action"
    assert result.action is not None and result.action["kind"] == "say"
    assert result.display_message == "Grade 6 is confirmed. Two facts remain."
    # Honest receipt: served on AIVO's own reasoner, never a hosted fallback.
    assert result.serving.mode == "aivo_self_hosted"
    assert result.serving.model == "aivo-reasoner"
    assert result.serving.prompt_version.startswith("planning-turn/")


def test_one_retry_then_typed_fallback(monkeypatch):
    calls = {"n": 0}

    async def fake(**kwargs):
        calls["n"] += 1
        return _completion('{"action": {"kind": "made_up_thing"}}')

    _inject_fake_gateway(monkeypatch, fake)
    result = _run(run_planning_turn(_req()))
    assert calls["n"] == 2  # exactly one retry
    assert result.kind == "fallback"
    assert result.fallback_reason == "validation_retries_exhausted"
    assert result.action is None and result.display_message is None


def test_retry_feedback_reaches_second_attempt(monkeypatch):
    prompts: list[str] = []

    async def fake(**kwargs):
        prompts.append(kwargs["user_prompt"])
        if len(prompts) == 1:
            return _completion('{"action": {"kind": "say", "text": "hi", "extra": 1}}')
        return _completion('{"action": {"kind": "say", "text": "Grade confirmed."}}')

    _inject_fake_gateway(monkeypatch, fake)
    result = _run(run_planning_turn(_req()))
    assert result.kind == "action"
    assert "REJECTED" in prompts[1]


def test_tool_request_passes_allowlisted_calls(monkeypatch):
    async def fake(**kwargs):
        return _completion(
            '{"tool_calls": [{"name": "get_curriculum_version", "arguments": {"versionId": "v1"}}]}'
        )

    _inject_fake_gateway(monkeypatch, fake)
    result = _run(run_planning_turn(_req()))
    assert result.kind == "tool_request"
    assert result.tool_calls is not None
    assert result.tool_calls[0].name == "get_curriculum_version"


def test_roundtrip_cap_and_envelope_floor_skip_the_model(monkeypatch):
    async def fake(**kwargs):  # pragma: no cover — must never run
        raise AssertionError("model must not be called")

    _inject_fake_gateway(monkeypatch, fake)
    capped = _run(run_planning_turn(_req(roundtrip=MAX_TOOL_ROUNDTRIPS + 1)))
    assert capped.kind == "fallback" and capped.fallback_reason == "tool_roundtrip_cap"

    exhausted = _run(
        run_planning_turn(_req(token_envelope=TokenEnvelope(limit=1000, used=990)))
    )
    assert exhausted.kind == "fallback"
    assert exhausted.fallback_reason == "token_envelope_exhausted"


def test_gateway_failure_is_a_typed_fallback(monkeypatch):
    async def fake(**kwargs):
        raise RuntimeError("every model failed")

    _inject_fake_gateway(monkeypatch, fake)
    result = _run(run_planning_turn(_req()))
    assert result.kind == "fallback"
    assert result.fallback_reason is not None
    assert result.fallback_reason.startswith("gateway_error:")


def test_unsafe_adult_copy_is_gated_then_falls_back(monkeypatch):
    async def fake(**kwargs):
        return _completion(
            '{"action": {"kind": "say", "text": "Use a gun drill to make the kids finish faster."}}'
        )

    _inject_fake_gateway(monkeypatch, fake)
    result = _run(run_planning_turn(_req()))
    # The safety gate rejects both attempts → typed fallback, never "ship it".
    assert result.kind == "fallback"
    assert result.fallback_reason == "validation_retries_exhausted"


def test_parent_workflow_uses_its_own_action_union(monkeypatch):
    async def fake(**kwargs):
        return _completion(
            '{"action": {"kind": "present_ready_for_approval", "summary": '
            '"The plan is ready — approve it from the plan page when you are."}}'
        )

    _inject_fake_gateway(monkeypatch, fake)
    result = _run(
        run_planning_turn(
            _req(
                workflow="parent_holiday_learning",
                actor_role="PARENT",
                allowed_actions=["present_ready_for_approval", "say"],
            )
        )
    )
    assert result.kind == "action"
    assert result.action["kind"] == "present_ready_for_approval"


def test_self_hosted_claim_requires_gateway_attribution(monkeypatch):
    async def fake(**kwargs):
        return _completion(
            '{"action": {"kind": "say", "text": "Done."}}',
            self_hosted=True,
            deployment_id="dep-1",
            artifact_digest="sha256:abc",
            serving_stage="stable",
        )

    _inject_fake_gateway(monkeypatch, fake)
    result = _run(run_planning_turn(_req()))
    assert result.serving.mode == "aivo_self_hosted"
    assert result.serving.artifact_digest == "sha256:abc"


# ── BX08 item 7: the plan tier runs on aivo-reasoner, fails closed typed ──


def test_both_workflows_run_on_the_aivo_reasoner_chain(monkeypatch):
    monkeypatch.delenv("AIVO_AGENT_MODELS_PLAN", raising=False)
    seen: list[list[str]] = []

    async def fake(**kwargs):
        seen.append(list(kwargs["model_chain"]))
        return _completion('{"action": {"kind": "say", "text": "Grade confirmed."}}')

    _inject_fake_gateway(monkeypatch, fake)
    _run(run_planning_turn(_req()))
    _run(
        run_planning_turn(
            _req(
                workflow="parent_holiday_learning",
                actor_role="PARENT",
                allowed_actions=["present_ready_for_approval", "say"],
            )
        )
    )
    assert seen == [["aivo-reasoner"], ["aivo-reasoner"]]


def test_self_hosted_unavailable_is_the_typed_fallback(monkeypatch):
    from ai_svc.routing.errors import SelfHostedUnavailable

    async def fake(**kwargs):
        raise SelfHostedUnavailable(
            task_type=None,
            attempted=[{"model": "aivo-reasoner", "outcome": "skipped_self_hosted_unconfigured"}],
        )

    _inject_fake_gateway(monkeypatch, fake)
    for workflow, role, actions in (
        ("teacher_syllabus", "TEACHER", ["say"]),
        ("parent_holiday_learning", "PARENT", ["say"]),
    ):
        result = _run(
            run_planning_turn(_req(workflow=workflow, actor_role=role, allowed_actions=actions))
        )
        assert result.kind == "fallback"
        assert result.fallback_reason == "self_hosted_unavailable"
        assert result.action is None and result.display_message is None
        assert result.serving.mode != "hosted_fallback"


def test_unattributed_completion_is_never_shipped(monkeypatch):
    async def fake(**kwargs):
        return {
            "content": '{"action": {"kind": "say", "text": "Done."}}',
            "model": "some-vendor/model",
        }

    _inject_fake_gateway(monkeypatch, fake)
    result = _run(run_planning_turn(_req()))
    assert result.kind == "fallback"
    assert result.fallback_reason == "self_hosted_unavailable"


def test_terminal_plane_refusal_is_a_fallback(monkeypatch):
    async def fake(**kwargs):
        return _completion("I can't help with that.", refused=True)

    _inject_fake_gateway(monkeypatch, fake)
    result = _run(run_planning_turn(_req()))
    assert result.kind == "fallback"
    assert result.fallback_reason == "self_hosted_refused"


def test_hosted_plan_override_is_dropped_in_dev(monkeypatch):
    monkeypatch.setenv("AIVO_AGENT_MODELS_PLAN", "anthropic/claude-opus-5, aivo-reasoner")
    for key in ("AIVO_ENV", "APP_ENV", "ENVIRONMENT", "NODE_ENV", "DEPLOY_ENV"):
        monkeypatch.delenv(key, raising=False)
    seen: list[list[str]] = []

    async def fake(**kwargs):
        seen.append(list(kwargs["model_chain"]))
        return _completion('{"action": {"kind": "say", "text": "Grade confirmed."}}')

    _inject_fake_gateway(monkeypatch, fake)
    result = _run(run_planning_turn(_req()))
    assert result.kind == "action"
    assert seen == [["aivo-reasoner"]]


def test_hosted_plan_override_fails_closed_in_production(monkeypatch):
    monkeypatch.setenv("AIVO_AGENT_MODELS_PLAN", "anthropic/claude-opus-5")
    monkeypatch.setenv("NODE_ENV", "production")

    async def fake(**kwargs):  # pragma: no cover — must never run
        raise AssertionError("model must not be called")

    _inject_fake_gateway(monkeypatch, fake)
    result = _run(run_planning_turn(_req()))
    assert result.kind == "fallback"
    assert result.fallback_reason == "self_hosted_unavailable"
