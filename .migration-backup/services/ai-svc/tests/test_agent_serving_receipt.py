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
