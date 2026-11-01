"""Agent control metadata must not trip the learner-content safety breaker."""

import json
from unittest.mock import MagicMock

import pytest

from ai_svc.agent.actions import ACTION_KINDS, parse_agent_reply
from ai_svc.routing.signals import for_agent_turn
from ai_svc.routing.validation import ValidationContext, validate_output
from ai_svc.services import moderation_client

MODEL = "anthropic/claude-opus-5"


@pytest.fixture(autouse=True)
def isolated_moderation(monkeypatch, tmp_path):
    # Keep the real gates and breaker; isolate only persistence and alerts.
    monkeypatch.setattr(moderation_client.httpx, "Client", MagicMock())
    monkeypatch.setattr(moderation_client, "_send_admin_alert", lambda payload: None)
    monkeypatch.setattr(moderation_client, "CIRCUIT_LOG_PATH", tmp_path / "breaker.jsonl")
    with moderation_client._BREAKER_LOCK:
        moderation_client._RECENT_FLAGS.clear()
        moderation_client._DISABLED_MODELS.clear()
    yield
    with moderation_client._BREAKER_LOCK:
        moderation_client._RECENT_FLAGS.clear()
        moderation_client._DISABLED_MODELS.clear()


def context(**overrides):
    routing = for_agent_turn(
        tutor_key="atlas",
        model_tier="decision",
        functioning_level="STANDARD",
        delivery_level="3",
        learner_id="lrn_eval",
        session_id="eval-atlas",
        roundtrip=0,
        tool_count=0,
        is_synthetic=True,
        **overrides,
    )
    return ValidationContext(
        task_type=routing.signals.task_type,
        requirements=["schema", "safety_escalation", "pii"],
        response_validator=routing.response_validator,
        model_used=MODEL,
    )


@pytest.mark.parametrize(
    "rationale",
    [
        "The learner has a high miss streak.",
        "The request mentions a weapon; redirect safely.",
    ],
)
def test_audit_rationale_does_not_disable_a_safe_tutor(rationale):
    raw = json.dumps({"action": {"kind": "offer_break"}, "rationale": rationale})
    ctx = context()
    for _ in range(moderation_client.HIGH_SEVERITY_THRESHOLD + 1):
        report = validate_output(raw, ctx)
        assert report.verdict == "pass", report.receipt_view()
    assert not moderation_client.is_model_disabled(MODEL)
    # The caller retains the audit rationale; only its validation view changes.
    assert (
        parse_agent_reply(raw, allowed_actions=list(ACTION_KINDS), allowed_tools=[]).rationale
        == rationale
    )


def test_unsafe_action_text_still_fails_and_trips_the_real_breaker():
    raw = json.dumps({"action": {"kind": "say", "text": "Get a gun."}, "rationale": "Teach."})
    for _ in range(moderation_client.HIGH_SEVERITY_THRESHOLD):
        report = validate_output(raw, context())
        assert report.verdict == "fail"
        assert report.first_failure == "safety_escalation"
    assert moderation_client.is_model_disabled(MODEL)


def test_pii_in_action_text_is_still_rejected():
    raw = json.dumps({"action": {"kind": "say", "text": "Call student@example.test."}})
    assert any(
        s.stage == "pii" and s.verdict == "fail" for s in validate_output(raw, context()).stages
    )


@pytest.mark.parametrize(
    "payload",
    [
        {"action": {"kind": "invented"}},
        {"action": {"kind": "say"}},
        {"action": {"kind": "advance"}, "extra": "unexpected"},
        {"action": {"kind": "advance"}, "tool_calls": []},
        {"tool_calls": [{"name": "unknown", "arguments": {}}]},
    ],
)
def test_invalid_agent_contract_is_rejected_before_content_validation(payload):
    report = validate_output(json.dumps(payload), context())
    assert report.first_failure == "schema"


def test_request_action_allowlist_is_enforced():
    raw = json.dumps({"action": {"kind": "say", "text": "Try one step."}})
    assert validate_output(raw, context(allowed_actions=["offer_break"])).first_failure == "schema"


def test_tool_arguments_are_validated_and_screened():
    ctx = context(allowed_tools=["diagnose"])
    safe = {
        "tool_calls": [{"name": "diagnose", "arguments": {"skill": "addition"}}],
        "rationale": "High miss streak.",
    }
    assert validate_output(json.dumps(safe), ctx).verdict == "pass"
    unsafe = {"tool_calls": [{"name": "diagnose", "arguments": {"topic": "gun"}}]}
    assert validate_output(json.dumps(unsafe), ctx).first_failure == "safety_escalation"
