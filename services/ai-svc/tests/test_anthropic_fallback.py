"""Production bridge: owned first, bounded Anthropic egress, honest outcomes."""

import asyncio
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
import yaml

from ai_svc.routing.errors import (
    AnthropicFallbackUnavailable,
    AnthropicOutputRejected,
    HighImpactReviewQueued,
    SelfHostedUnavailable,
)
from ai_svc.routing.orchestrator import RoutingContext
from ai_svc.routing.taxonomy import RoutingSignals
from ai_svc.services import llm_gateway as gateway, moderation_client
from ai_svc.services.anthropic_fallback import anthropic_fallback_config

MODEL = "anthropic/claude-sonnet-4-6"
TEXT = "Try drawing two circles. What do you notice?"


#: Gateway-era finish reasons in the parametrized cases, as Messages API stop reasons.
_STOP_REASONS = {"stop": "end_turn", "length": "max_tokens"}


def reply(content=TEXT, finish_reason="stop", usage=True, category=None):
    """An official-SDK ``BetaMessage``-shaped reply."""
    return SimpleNamespace(
        id="msg_test_1",
        model="claude-sonnet-4-6",
        content=[SimpleNamespace(type="text", text=content)],
        stop_reason=_STOP_REASONS.get(finish_reason, finish_reason),
        stop_details=SimpleNamespace(category=category) if category else None,
        usage=SimpleNamespace(input_tokens=100, output_tokens=20) if usage else None,
    )


@pytest.fixture
def bridge(monkeypatch):
    from ai_svc.services import third_party_ai_permission as permissions

    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_ENABLED", "true")
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_MODEL", MODEL)
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-only-secret")
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_TENANTS", "demo")
    monkeypatch.delenv("AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS", raising=False)
    monkeypatch.delenv("AIVO_HOSTED_BYPASS_SERVICE_IDENTITIES", raising=False)
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_OWNED_TIMEOUT_SECONDS", "0.02")
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_TIMEOUT_SECONDS", "0.1")
    owned = AsyncMock(
        side_effect=SelfHostedUnavailable(
            attempted=[{"model": "aivo-tutor", "outcome": "self_hosted_fell_back"}]
        )
    )
    vendor = AsyncMock(return_value=reply())
    ledger = SimpleNamespace(check=AsyncMock(), record=AsyncMock())
    receipts = Mock(return_value="receipt-anthropic")
    monkeypatch.setattr(gateway, "generate_completion_self_hosted", owned)
    monkeypatch.setattr(gateway, "_anthropic_fallback_messages", vendor)
    monkeypatch.setattr(gateway, "get_ledger", lambda: ledger)
    # Hosted charges settle through hosted_reservations, which reads the ledger itself.
    monkeypatch.setattr(gateway.hosted_reservations, "get_ledger", lambda: ledger)
    monkeypatch.setattr(gateway, "emit_routing_receipt", receipts)
    monkeypatch.setattr(moderation_client, "is_model_disabled", lambda model: False)
    monkeypatch.setattr(permissions, "has_third_party_ai_permission", AsyncMock(return_value=True))
    return SimpleNamespace(owned=owned, vendor=vendor, ledger=ledger, receipts=receipts)


async def complete(**kwargs):
    kwargs.setdefault(
        "routing",
        RoutingContext(
            signals=RoutingSignals(task_type="tutor_conversation"),
            learner_ref="learner-1",
        ),
    )
    return await gateway.generate_completion(
        "Teach with nature examples.", "Explain circles.", tenant_id="demo", **kwargs
    )


@pytest.mark.asyncio
async def test_owned_failure_uses_one_priced_anthropic_model_and_honest_receipt(bridge):
    result = await complete(max_tokens=321)
    bridge.owned.assert_awaited_once()
    bridge.vendor.assert_awaited_once()
    call = bridge.vendor.await_args.kwargs
    assert call["model"] == "claude-sonnet-4-6"
    # Caller budget kept intact; adaptive thinking spends from low-effort headroom.
    assert call["max_tokens"] == 321 + gateway.FALLBACK_THINKING_HEADROOM_TOKENS["low"]
    assert call["timeout"] == 0.1 and "stream" not in call
    assert result["content"] == TEXT and result["self_hosted"] is False
    assert result["provider"] == "anthropic" and result["served_pool"] == "hosted-fallback"
    assert not result.get("artifact_digest") and not result.get("deployment_id")
    assert result["cost_cents"] == 1  # fractions of a cent must not become free
    assert result["validation"]["verdict"] == "pass"
    bridge.ledger.check.assert_awaited_once_with("demo")
    bridge.ledger.record.assert_awaited_once_with("demo", 1)
    receipt = bridge.receipts.call_args.kwargs
    assert receipt["served_model"] == MODEL and receipt["route"][-1]["outcome"] == "served"


@pytest.mark.asyncio
async def test_healthy_owned_response_and_terminal_refusal_never_reach_vendor(bridge):
    for owned_result in (
        {"content": TEXT, "model": "aivo-tutor", "self_hosted": True},
        {"content": "I cannot help with that.", "model": "aivo-tutor", "refused": True},
    ):
        bridge.owned.side_effect = None
        bridge.owned.return_value = owned_result
        assert await complete() is owned_result
    bridge.vendor.assert_not_awaited()


@pytest.mark.asyncio
async def test_flag_disable_immediately_restores_owned_only(bridge, monkeypatch):
    await complete()
    bridge.vendor.reset_mock()
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_ENABLED", "false")
    monkeypatch.delenv("ANTHROPIC_API_KEY")
    with pytest.raises(SelfHostedUnavailable):
        await complete(hosted_allowed=True)
    bridge.vendor.assert_not_awaited()


@pytest.mark.asyncio
async def test_unclassified_call_stays_owned_even_when_fallback_enabled(bridge):
    with pytest.raises(SelfHostedUnavailable):
        await gateway.generate_completion(
            "Policy", "Unclassified data", tenant_id="demo", hosted_allowed=True
        )
    bridge.vendor.assert_not_awaited()


@pytest.mark.asyncio
async def test_known_direct_identifiers_in_input_do_not_egress(bridge):
    with pytest.raises(SelfHostedUnavailable) as exc:
        await gateway.generate_completion(
            "Teach",
            "My email is student@example.com",
            tenant_id="demo",
            routing=RoutingContext(
                signals=RoutingSignals(task_type="tutor_conversation"),
                learner_ref="learner-1",
            ),
        )
    assert exc.value.attempted[-1]["outcome"] == "input_transfer_blocked"
    bridge.vendor.assert_not_awaited()


@pytest.mark.asyncio
async def test_explicit_transfer_veto_blocks_vendor_even_when_operator_enabled(bridge):
    with pytest.raises(SelfHostedUnavailable):
        await complete(hosted_allowed=False)
    bridge.owned.assert_awaited_once()
    bridge.vendor.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "task_type,iep", [("assessment_generation", False), ("tutor_conversation", True)]
)
async def test_high_impact_tasks_remain_owned_only(bridge, task_type, iep):
    routing = RoutingContext(signals=RoutingSignals(task_type=task_type, high_impact_iep=iep))
    with pytest.raises(SelfHostedUnavailable):
        await complete(routing=routing)
    bridge.vendor.assert_not_awaited()


@pytest.mark.asyncio
async def test_review_hold_is_never_caught_as_availability(bridge):
    bridge.owned.side_effect = HighImpactReviewQueued(
        task_type="assessment_generation", review_id="review-1", reason_codes=[]
    )
    with pytest.raises(HighImpactReviewQueued):
        await complete()
    bridge.vendor.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "outcome",
    [
        "refused_hosted_entry",
        "skipped_breaker",
        "dual_model_validation_failed",
        "self_hosted_skipped_media",
    ],
)
async def test_non_availability_failure_cannot_authorize_egress(bridge, outcome):
    bridge.owned.side_effect = SelfHostedUnavailable(attempted=[{"outcome": outcome}])
    with pytest.raises(SelfHostedUnavailable):
        await complete()
    bridge.vendor.assert_not_awaited()


@pytest.mark.asyncio
async def test_cold_owned_request_is_cancelled_then_falls_back(bridge):
    cancelled = asyncio.Event()

    async def cold(*args, **kwargs):
        try:
            await asyncio.Event().wait()
        finally:
            cancelled.set()

    bridge.owned.side_effect = cold
    result = await asyncio.wait_for(complete(), timeout=1)
    assert cancelled.is_set() and result["provider"] == "anthropic"
    assert bridge.receipts.call_args.kwargs["route"][0]["outcome"] == "owned_timeout"


@pytest.mark.asyncio
async def test_chat_keeps_system_and_multi_turn_history_for_anthropic(bridge):
    messages = [
        {"role": "system", "content": "Teach with nature."},
        {"role": "user", "content": "What is a circle?"},
        {"role": "assistant", "content": "Look at a tree ring."},
        {"role": "user", "content": "Help me draw one."},
    ]
    result, model = await gateway.generate_chat_completion(
        messages,
        tenant_id="demo",
        routing=RoutingContext(
            signals=RoutingSignals(task_type="tutor_conversation"),
            learner_ref="learner-1",
        ),
    )
    call = bridge.vendor.await_args.kwargs
    assert call["system"][0]["text"] == "Teach with nature."
    assert call["messages"] == messages[1:]
    assert model == MODEL and result["receipt_id"] == "receipt-anthropic"


@pytest.mark.asyncio
async def test_schema_contract_is_forwarded_and_enforced(bridge):
    schema = {
        "type": "json_schema",
        "json_schema": {
            "name": "lesson",
            "schema": {
                "type": "object",
                "required": ["lesson"],
                "properties": {"lesson": {"type": "string"}},
            },
        },
    }
    bridge.vendor.return_value = reply('{"lesson":"Look at a leaf."}')
    result = await complete(response_format=schema)
    output_config = bridge.vendor.await_args.kwargs["output_config"]
    assert output_config == {
        "effort": "medium",
        "format": {"type": "json_schema", "schema": schema["json_schema"]["schema"]},
    }
    assert result["content"].startswith('{"lesson"')
    bridge.vendor.return_value = reply('{"other":"Wrong contract."}')
    with pytest.raises(AnthropicFallbackUnavailable):
        await complete(response_format=schema)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "content,finish",
    [
        ("", "stop"),
        ("Try drawing a circle.", "length"),
        ("Try drawing a circle.", "refusal"),
        ("Contact student@example.com", "stop"),
    ],
)
async def test_unservable_output_is_charged_receipted_and_not_served(bridge, content, finish):
    bridge.vendor.return_value = reply(content, finish)
    with pytest.raises(AnthropicOutputRejected) as exc:
        await complete()
    bridge.ledger.record.assert_awaited_once()
    assert bridge.receipts.call_args.kwargs["route"][-1]["outcome"] == "anthropic_validation_failed"
    assert exc.value.model == MODEL
    assert exc.value.prompt_tokens == 100
    assert exc.value.completion_tokens == 20
    assert exc.value.retryable is (finish not in {"refusal", "content_filter"})
    assert "Nothing was sent" not in str(exc.value.envelope())


@pytest.mark.asyncio
async def test_vendor_error_and_timeout_are_bounded_sanitized_failures(bridge, caplog):
    bridge.vendor.side_effect = RuntimeError("secret key private learner text")
    with pytest.raises(AnthropicFallbackUnavailable) as exc:
        await complete()
    assert "private learner" not in str(exc.value.envelope()) + caplog.text

    async def hangs(**kwargs):
        await asyncio.Event().wait()

    bridge.vendor.side_effect = hangs
    with pytest.raises(AnthropicFallbackUnavailable):
        await asyncio.wait_for(complete(), timeout=1)


@pytest.mark.asyncio
async def test_budget_denial_prevents_paid_call(bridge):
    from ai_svc.services.budget_caps import BudgetExceeded

    bridge.ledger.check.side_effect = BudgetExceeded("demo", 100, 100)
    with pytest.raises(BudgetExceeded):
        await complete()
    bridge.vendor.assert_not_awaited()


@pytest.mark.asyncio
async def test_tenant_allowlist_and_missing_tenant_are_closed(bridge, monkeypatch):
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_TENANTS", "investor")
    with pytest.raises(SelfHostedUnavailable):
        await complete()
    with pytest.raises(SelfHostedUnavailable):
        await gateway.generate_completion("Policy", "Text", tenant_id=None)
    bridge.vendor.assert_not_awaited()


@pytest.mark.asyncio
async def test_provider_breaker_prevents_egress(bridge, monkeypatch):
    monkeypatch.setattr(moderation_client, "is_model_disabled", lambda model: model == MODEL)
    with pytest.raises(SelfHostedUnavailable):
        await complete()
    bridge.vendor.assert_not_awaited()


@pytest.mark.asyncio
async def test_agent_audit_rationale_is_not_screened_as_learner_content(bridge):
    import json

    from ai_svc.routing.signals import for_agent_turn

    routing = for_agent_turn(
        tutor_key="atlas",
        model_tier="decision",
        functioning_level="STANDARD",
        delivery_level="3",
        learner_id=None,
        session_id="eval-atlas",
        roundtrip=0,
        tool_count=0,
        is_synthetic=True,
        allowed_actions=["insert_scaffold"],
        allowed_tools=[],
    )
    payload = {
        "action": {"kind": "insert_scaffold", "scaffold": "Try one small step."},
        "rationale": "The learner has a high miss streak.",
    }
    bridge.vendor.return_value = reply(json.dumps(payload))
    result = await complete(routing=routing, response_format={"type": "json_object"})
    assert result["model"] == MODEL
    assert result["validation"]["verdict"] == "pass"
    assert json.loads(result["content"]) == payload

    payload["action"]["scaffold"] = "Get a gun."
    bridge.vendor.return_value = reply(json.dumps(payload))
    with pytest.raises(AnthropicOutputRejected):
        await complete(routing=routing, response_format={"type": "json_object"})


@pytest.mark.asyncio
async def test_contract_rejection_feedback_names_the_rule_without_echoing_output(bridge):
    import json

    from ai_svc.routing.signals import for_agent_turn

    routing = for_agent_turn(
        tutor_key="vigor",
        model_tier="decision",
        functioning_level="STANDARD",
        delivery_level="3",
        learner_id=None,
        session_id="eval-vigor",
        roundtrip=0,
        tool_count=0,
        is_synthetic=True,
        allowed_actions=["remediate"],
        allowed_tools=[],
    )
    marker = "UNIQUE-REJECTED-TEXT "
    payload = {
        "action": {"kind": "remediate", "focus": "Seated star reaches."},
        "rationale": marker * 40,
    }
    bridge.vendor.return_value = reply(json.dumps(payload))
    with pytest.raises(AnthropicOutputRejected) as exc:
        await complete(routing=routing, response_format={"type": "json_object"})
    assert exc.value.retryable is True
    assert "rationale" in exc.value.feedback
    assert "500 characters" in exc.value.feedback
    assert "UNIQUE-REJECTED-TEXT" not in exc.value.feedback
    assert exc.value.feedback not in str(exc.value.envelope())
    assert "UNIQUE-REJECTED-TEXT" not in str(exc.value)


@pytest.mark.asyncio
async def test_caller_cancellation_never_triggers_fallback(bridge):
    bridge.owned.side_effect = asyncio.CancelledError()
    with pytest.raises(asyncio.CancelledError):
        await complete()
    bridge.vendor.assert_not_awaited()


@pytest.mark.asyncio
async def test_tutor_runtime_helper_reaches_controlled_fallback(bridge):
    from ai_svc.routes.generate import _self_hosted_tutor_chat

    result = await _self_hosted_tutor_chat(
        [{"role": "user", "content": "Help with circles."}],
        max_tokens=512,
        tenant_id="demo",
        routing=RoutingContext(
            signals=RoutingSignals(task_type="tutor_conversation"),
            learner_ref="learner-1",
        ),
    )
    assert result["provider"] == "anthropic"


@pytest.mark.asyncio
@pytest.mark.parametrize("allowed", [True, False])
async def test_learner_linked_fallback_reads_active_permission(bridge, monkeypatch, allowed):
    from ai_svc.services import third_party_ai_permission as permissions

    check = AsyncMock(return_value=allowed)
    monkeypatch.setattr(permissions, "has_third_party_ai_permission", check)
    routing = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"), learner_ref="learner-1"
    )
    if allowed:
        assert (await complete(routing=routing))["provider"] == "anthropic"
    else:
        with pytest.raises(SelfHostedUnavailable) as exc:
            await complete(routing=routing)
        assert exc.value.attempted[-1]["outcome"] == "third_party_ai_permission_missing"
        bridge.vendor.assert_not_awaited()
    check.assert_awaited_once_with("demo", "learner-1")


@pytest.mark.asyncio
async def test_trusted_brain_permission_assertion_requires_service_allowlist(
    bridge, monkeypatch, caplog
):
    from ai_svc.services import third_party_ai_permission as permissions

    check = AsyncMock(side_effect=AssertionError("brain already verified permission"))
    monkeypatch.setattr(permissions, "has_third_party_ai_permission", check)
    routing = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref="learner-1",
        caller_service="brain-svc",
    )
    # Without explicit AIVO_HOSTED_BYPASS_SERVICE_IDENTITIES, hosted_allowed=True is refused.
    with pytest.raises(SelfHostedUnavailable) as exc:
        await complete(routing=routing, hosted_allowed=True)
    assert exc.value.attempted[-1]["outcome"] == "third_party_ai_bypass_unauthorized"
    bridge.vendor.assert_not_awaited()

    # With brain-svc explicitly allow-listed, hosted_allowed=True succeeds and emits audit event.
    monkeypatch.setenv("AIVO_HOSTED_BYPASS_SERVICE_IDENTITIES", "brain-svc")
    with caplog.at_level("INFO", logger="ai-svc.llm_gateway"):
        assert (await complete(routing=routing, hosted_allowed=True))["provider"] == "anthropic"
    check.assert_not_awaited()
    assert any("hosted_consent_bypass_authorized" in r.message for r in caplog.records)


@pytest.mark.asyncio
async def test_http_tutor_chat_serves_and_attributes_anthropic(bridge, monkeypatch):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from ai_svc.routes import generate
    from ai_svc.services import third_party_ai_permission as permissions

    monkeypatch.setattr(permissions, "has_third_party_ai_permission", AsyncMock(return_value=True))
    monkeypatch.setattr(
        generate, "evaluate_responsible_ai", AsyncMock(return_value={"allowed": True})
    )
    app = FastAPI()
    app.include_router(generate.router)
    with TestClient(app, headers={"X-Internal-Auth": "dev-tutor-svc-internal"}) as client:
        response = client.post(
            "/api/ai/tutor/chat",
            json={
                "tutor_sku": "ADDON_TUTOR_MATH",
                "learner_id": "learner-1",
                "brain_context": {"tenant_id": "demo", "learner_id": "learner-1"},
                "messages": [{"role": "user", "content": "Help me draw a circle."}],
            },
        )
    assert response.status_code == 200, response.text
    assert response.json()["model"] == MODEL
    assert response.json()["response"] == TEXT
    bridge.vendor.assert_awaited_once()


@pytest.mark.parametrize(
    "name,value",
    [
        ("AIVO_ANTHROPIC_FALLBACK_ENABLED", "maybe"),
        ("AIVO_ANTHROPIC_FALLBACK_MODEL", "openai/example"),
        ("AIVO_ANTHROPIC_FALLBACK_MODEL", "anthropic/unpriced"),
        ("ANTHROPIC_API_KEY", ""),
        ("AIVO_ANTHROPIC_FALLBACK_OWNED_TIMEOUT_SECONDS", "nan"),
        ("AIVO_ANTHROPIC_FALLBACK_TIMEOUT_SECONDS", "inf"),
        ("AIVO_ANTHROPIC_FALLBACK_TIMEOUT_SECONDS", "0"),
    ],
)
def test_invalid_enabled_configuration_fails_closed(name, value):
    env = {
        "AIVO_ANTHROPIC_FALLBACK_ENABLED": "true",
        "AIVO_ANTHROPIC_FALLBACK_MODEL": MODEL,
        "ANTHROPIC_API_KEY": "test",
    }
    env[name] = value
    with pytest.raises(RuntimeError):
        anthropic_fallback_config(gateway.COST_PER_1K_TOKENS, env)


def test_unset_allowlist_cutover_and_lesson_generation_exclusion():
    base = {
        "AIVO_ANTHROPIC_FALLBACK_ENABLED": "true",
        "AIVO_ANTHROPIC_FALLBACK_MODEL": MODEL,
        "ANTHROPIC_API_KEY": "test-secret",
    }
    unset_cfg = anthropic_fallback_config(gateway.COST_PER_1K_TOKENS, base)
    assert unset_cfg is not None
    assert unset_cfg.allows("demo") is False

    explicit_cfg = anthropic_fallback_config(
        gateway.COST_PER_1K_TOKENS,
        {
            **base,
            "AIVO_ANTHROPIC_FALLBACK_TENANTS": "demo,pilot-1",
            "AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS": "pilot-1",
        },
    )
    assert explicit_cfg is not None
    assert explicit_cfg.allows("demo") is True
    assert explicit_cfg.allows("pilot-1") is False
    assert explicit_cfg.allows("demo", purpose="lesson_generation") is False


def test_production_and_staging_values_enable_priced_fallback_without_embedded_key():
    root = Path(__file__).resolve().parents[3]
    expected = {"staging": "anthropic/claude-opus-5-5", "production": "anthropic/claude-opus-5-5"}
    for stage, model in expected.items():
        values = yaml.safe_load(
            (root / f"infra/helm/aivo-service/values-{stage}-ai-svc.yaml").read_text()
        )
        env = values["env"]
        assert "ANTHROPIC_API_KEY" not in env
        if stage == "production":
            # DV-1a rollback: off in production; the model stays priced for re-enablement.
            assert env["AIVO_ANTHROPIC_FALLBACK_ENABLED"] == "false"
            assert anthropic_fallback_config(gateway.COST_PER_1K_TOKENS, env) is None
            env = {**env, "AIVO_ANTHROPIC_FALLBACK_ENABLED": "true"}
        # Unset AIVO_ANTHROPIC_FALLBACK_TENANTS fails closed (allows no tenant).
        config = anthropic_fallback_config(
            gateway.COST_PER_1K_TOKENS, {**env, "ANTHROPIC_API_KEY": "test-secret"}
        )
        assert config and config.model == model and config.allows("demo") is False
        # Explicitly allow-listing a tenant permits tutoring, never lesson generation.
        allowlisted = anthropic_fallback_config(
            gateway.COST_PER_1K_TOKENS,
            {**env, "ANTHROPIC_API_KEY": "test-secret", "AIVO_ANTHROPIC_FALLBACK_TENANTS": "demo"},
        )
        assert allowlisted and allowlisted.allows("demo") is True
        assert allowlisted.allows("demo", purpose="lesson_generation") is False


def test_pr1_b1_boot_guard_refuses_empty_tenants_when_no_owned_binding_exists():
    from ai_svc.services.anthropic_fallback import assert_anthropic_fallback_boot_viable

    base = {
        "AIVO_ANTHROPIC_FALLBACK_ENABLED": "true",
        "AIVO_ANTHROPIC_FALLBACK_MODEL": MODEL,
        "ANTHROPIC_API_KEY": "test-secret",
    }
    # Fails fast at boot when tenants are empty and MODEL_PROGRAM_TRUTH activeTrafficBindings=0
    with pytest.raises(RuntimeError, match="release blocker B1"):
        assert_anthropic_fallback_boot_viable(gateway.COST_PER_1K_TOKENS, base)

    # Boots cleanly once explicit pilot tenants are injected
    cfg = assert_anthropic_fallback_boot_viable(
        gateway.COST_PER_1K_TOKENS,
        {**base, "AIVO_ANTHROPIC_FALLBACK_TENANTS": "pilot-tenant-1"},
    )
    assert cfg is not None and cfg.allows("pilot-tenant-1") is True

    # Boots cleanly once an owned model traffic binding is active
    cfg_owned = assert_anthropic_fallback_boot_viable(
        gateway.COST_PER_1K_TOKENS,
        {**base, "AIVO_OWNED_TRAFFIC_BINDINGS": "aivo-tutor"},
    )
    assert cfg_owned is not None and cfg_owned.allows("any") is False


# ?? claude-opus-5-5 backup on the official SDK (A1, A2, A4) ?????????????????

OPUS_55 = "anthropic/claude-opus-5-5"


def test_opus_5_5_never_gets_disabled_thinking(monkeypatch):
    """A1: opus-5-5 answers ``thinking: disabled`` with a 400 at every effort."""
    for setting in ("", "adaptive", "disabled"):
        monkeypatch.setenv("AIVO_LLM_THINKING", setting)
        assert gateway._thinking_config(OPUS_55) is None
        assert gateway._thinking_config("claude-opus-5-5") is None
    monkeypatch.delenv("AIVO_LLM_THINKING")
    assert gateway._thinking_config("anthropic/claude-opus-5") == {"type": "disabled"}


@pytest.mark.asyncio
async def test_opus_5_5_request_is_official_sdk_shape_with_low_effort_for_tutoring(
    bridge, monkeypatch
):
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_MODEL", OPUS_55)
    result = await complete(max_tokens=1024, temperature=0.9)
    call = bridge.vendor.await_args.kwargs
    for forbidden in ("thinking", "temperature", "top_p", "top_k", "response_format", "api_key"):
        assert forbidden not in call
    assert all(m["role"] != "assistant" for m in call["messages"])  # no prefill
    assert call["model"] == "claude-opus-5-5"
    assert call["output_config"] == {"effort": "low"}
    assert call["max_tokens"] == 1024 + gateway.FALLBACK_THINKING_HEADROOM_TOKENS["low"]
    assert call["betas"] == ["server-side-fallback-2026-07-01"]
    assert call["fallbacks"] == "default"
    assert call["system"][0]["text"] == "Teach with nature examples."
    assert call["messages"] == [{"role": "user", "content": "Explain circles."}]
    assert result["model"] == OPUS_55 and result["content"] == TEXT


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "routing_signals,response_format",
    [
        ({"task_type": "tutor_conversation"}, {"type": "json_object"}),
        ({"task_type": "tutor_conversation", "structured_output": True}, None),
        ({"task_type": "tutor_conversation", "requested_thinking": "thinking"}, None),
    ],
)
async def test_structured_or_reasoning_turns_use_medium_effort_and_more_headroom(
    bridge, routing_signals, response_format
):
    bridge.vendor.return_value = reply('{"answer": "a circle"}')
    await complete(
        max_tokens=600,
        response_format=response_format,
        routing=RoutingContext(signals=RoutingSignals(**routing_signals), learner_ref="learner-1"),
    )
    call = bridge.vendor.await_args.kwargs
    assert call["output_config"]["effort"] == "medium"
    assert call["max_tokens"] == 600 + gateway.FALLBACK_THINKING_HEADROOM_TOKENS["medium"]


@pytest.mark.asyncio
async def test_refusal_is_checked_before_content_and_never_served(bridge, monkeypatch):
    bridge.vendor.return_value = reply("partial unsafe text", "refusal", category="cyber")
    warnings: list[str] = []
    monkeypatch.setattr(
        gateway.logger, "warning", lambda msg, *args, **_: warnings.append(msg % args)
    )
    with pytest.raises(AnthropicOutputRejected) as exc:
        await complete()
    assert exc.value.retryable is False and exc.value.finish_reason == "refusal"
    logged = "\n".join(warnings)
    assert "category=cyber" in logged and "partial unsafe text" not in logged
    assert bridge.receipts.call_args.kwargs["response_content"] == ""


@pytest.mark.asyncio
async def test_small_requests_use_create_and_large_ones_stream(monkeypatch):
    calls = []

    class _Stream:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc):
            return False

        async def get_final_message(self):
            return "streamed"

    class _Messages:
        async def create(self, **kwargs):
            calls.append(("create", kwargs))
            return "created"

        def stream(self, **kwargs):
            calls.append(("stream", kwargs))
            return _Stream()

    class _Client:
        def __init__(self, **kwargs):
            calls.append(("client", kwargs))
            self.beta = SimpleNamespace(messages=_Messages())

    import anthropic

    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-only-secret")
    monkeypatch.setattr(anthropic, "AsyncAnthropic", _Client)
    threshold = gateway.STREAMING_MAX_TOKENS_THRESHOLD
    small = {"model": "m", "max_tokens": threshold - 1}
    large = {"model": "m", "max_tokens": threshold}
    assert await gateway._anthropic_fallback_messages(timeout=3, **small) == "created"
    assert await gateway._anthropic_fallback_messages(timeout=3, **large) == "streamed"
    assert [c[0] for c in calls] == ["client", "create", "client", "stream"]
    assert calls[0][1]["max_retries"] == 0 and calls[0][1]["timeout"] == 3


def test_server_side_fallback_iterations_are_each_billed():
    usage = SimpleNamespace(
        input_tokens=2000,
        output_tokens=200,
        iterations=[
            {"model": "claude-opus-5-5", "input_tokens": 1000, "output_tokens": 0},
            {"model": "unpriced-model", "input_tokens": 1000, "output_tokens": 200},
        ],
    )
    # Every attempt bills at no less than the configured opus-5-5 rate.
    single = gateway._fallback_cost_cents(
        SimpleNamespace(input_tokens=2000, output_tokens=200), OPUS_55
    )
    assert gateway._fallback_cost_cents(usage, OPUS_55) == single > 0


@pytest.mark.parametrize("key", ["NODE_ENV", "ENVIRONMENT", "AIVO_ENV"])
def test_test_bridge_refuses_to_boot_when_any_env_name_says_production(key):
    """A4: ``NODE_ENV=production`` (the chart default) counts as production."""
    from ai_svc.services.anthropic_fallback import assert_anthropic_fallback_boot_viable

    env = {
        "AIVO_TEST_BRIDGE_ENABLED": "true",
        "AIVO_TEST_BRIDGE_TENANTS": "tenant-a",
        "ANTHROPIC_API_KEY": "test-secret",
        "ENVIRONMENT": "staging",
        key: "production",
    }
    with pytest.raises(RuntimeError, match="forbidden in production"):
        assert_anthropic_fallback_boot_viable(gateway.COST_PER_1K_TOKENS, env)
    assert (
        assert_anthropic_fallback_boot_viable(gateway.COST_PER_1K_TOKENS, {**env, key: "staging"})
        is None
    )


@pytest.mark.parametrize(
    ("offset_days", "boots"), [(0, True), (14, True), (15, False), (-1, False)]
)
def test_test_bridge_boots_in_production_only_inside_the_dated_window(offset_days, boots):
    from datetime import UTC, datetime, timedelta

    from ai_svc.services.anthropic_fallback import assert_anthropic_fallback_boot_viable

    until = (datetime.now(UTC).date() + timedelta(days=offset_days)).isoformat()
    env = {
        "AIVO_TEST_BRIDGE_ENABLED": "true",
        "AIVO_TEST_BRIDGE_TENANTS": "*",
        "ANTHROPIC_API_KEY": "test-secret",
        "NODE_ENV": "production",
        "AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL": until,
    }
    if boots:
        assert assert_anthropic_fallback_boot_viable(gateway.COST_PER_1K_TOKENS, env) is None
    else:
        with pytest.raises(RuntimeError, match="forbidden in production"):
            assert_anthropic_fallback_boot_viable(gateway.COST_PER_1K_TOKENS, env)


def test_test_bridge_stops_serving_production_when_the_window_closes(monkeypatch):
    from datetime import UTC, datetime, timedelta

    from ai_svc.services.anthropic_test_bridge import test_bridge_config

    today = datetime.now(UTC).date()
    config = test_bridge_config(
        {
            "AIVO_TEST_BRIDGE_ENABLED": "true",
            "AIVO_TEST_BRIDGE_TENANTS": "*",
            "ANTHROPIC_API_KEY": "test-secret",
        }
    )
    assert config is not None
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.setenv("AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL", today.isoformat())
    assert config.allows("tenant-a")
    monkeypatch.setenv(
        "AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL", (today - timedelta(days=1)).isoformat()
    )
    assert not config.allows("tenant-a")


def _legacy_production_env(until: str | None) -> dict[str, str]:
    env = {
        "AIVO_ANTHROPIC_FALLBACK_ENABLED": "true",
        "AIVO_ANTHROPIC_FALLBACK_MODEL": MODEL,
        "AIVO_ANTHROPIC_FALLBACK_TENANTS": "tenant-a",
        "ANTHROPIC_API_KEY": "test-secret",
        "NODE_ENV": "production",
    }
    if until is not None:
        env["AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL"] = until
    return env


@pytest.mark.parametrize(
    ("offset_days", "serves"), [(0, True), (14, True), (-1, False), (15, False), (None, False)]
)
def test_d1_legacy_fallback_is_time_boxed_in_production(offset_days, serves):
    from datetime import UTC, datetime, timedelta

    until = (
        None
        if offset_days is None
        else (datetime.now(UTC).date() + timedelta(days=offset_days)).isoformat()
    )
    config = anthropic_fallback_config(gateway.COST_PER_1K_TOKENS, _legacy_production_env(until))
    assert (config is not None) is serves


def test_d1_legacy_fallback_window_does_not_apply_outside_production():
    env = {**_legacy_production_env(None), "NODE_ENV": "staging"}
    assert anthropic_fallback_config(gateway.COST_PER_1K_TOKENS, env) is not None


def test_d1_invalid_legacy_configuration_still_fails_closed_after_the_window():
    env = {**_legacy_production_env("2020-01-01"), "AIVO_ANTHROPIC_FALLBACK_MODEL": "gpt-4o"}
    with pytest.raises(RuntimeError, match="priced anthropic/ model"):
        anthropic_fallback_config(gateway.COST_PER_1K_TOKENS, env)


@pytest.mark.asyncio
async def test_d1_running_pod_stops_legacy_egress_when_the_window_closes(bridge, monkeypatch):
    from datetime import UTC, datetime, timedelta

    today = datetime.now(UTC).date()
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.setenv(
        "AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL", (today - timedelta(days=1)).isoformat()
    )
    with pytest.raises(SelfHostedUnavailable):
        await complete(hosted_allowed=True)
    bridge.owned.assert_awaited_once()
    bridge.vendor.assert_not_awaited()
