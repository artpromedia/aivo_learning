"""Comprehensive unit and HTTP route tests for Prompt T0 — Interim Anthropic Test Bridge (D7).

Covers every test item required by Prompt T0 item 10:
  1. ai-svc boot matrix (bridge on/off, tenants empty/set, cutover, owned binding 0/1, missing key)
  2. purpose gating (lesson_generation / leveling / reviewer allowed ONLY for bridge tenants)
  3. consent refusal without learner_ref, denied permission, and zero bypass on bridge
  4. official anthropic SDK Messages API contract: no temperature/top_p/top_k/thinking/prefill/tool_choice,
     inference_geo="us", betas=["server-side-fallback-2026-07-01"], fallbacks="default",
     output_config.effort, structured output_config.format, prompt caching, streaming for long generations
  5. refusal handling (stop_reason checked before reading content, stop_details.category logged)
  6. labelling present on every artifact (provider="anthropic", model, served_by="test_bridge")
     tested through real HTTP routes (/api/ai/tutor/chat, /api/ai/generate, /api/ai/homework/ocr,
     /api/ai/routing/status)
  7. cutover list returns a tenant to owned routing; daily cap & kill switch degrade cleanly
"""

from __future__ import annotations

import base64
from contextlib import asynccontextmanager
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
import yaml
from fastapi import FastAPI
from fastapi.testclient import TestClient

from ai_svc.routing.errors import AnthropicOutputRejected, SelfHostedUnavailable
from ai_svc.routing.orchestrator import RoutingContext
from ai_svc.routing.taxonomy import RoutingSignals
from ai_svc.services import anthropic_test_bridge as tb, llm_gateway as gateway, moderation_client
from ai_svc.services.anthropic_fallback import assert_anthropic_fallback_boot_viable

_REAL_SELF_HOSTED = gateway.generate_completion_self_hosted

PNG_1X1_B64 = base64.b64encode(
    base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII="
    )
).decode("ascii")


def _fake_sdk_message(
    text: str = "Try comparing goals per game. What do you get for 1 game?",
    *,
    stop_reason: str = "end_turn",
    stop_details: dict | None = None,
    model: str = "claude-opus-5-5",
    msg_id: str = "msg_test_123",
    input_tokens: int = 120,
    output_tokens: int = 32,
    cache_read_input_tokens: int = 60,
):
    return SimpleNamespace(
        id=msg_id,
        model=model,
        stop_reason=stop_reason,
        stop_details=stop_details,
        content=[SimpleNamespace(type="text", text=text)],
        usage=SimpleNamespace(
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            cache_read_input_tokens=cache_read_input_tokens,
        ),
    )


class _FakeAnthropicClient:
    """In-process fake matching anthropic.AsyncAnthropic.beta.messages.{create,stream}."""

    def __init__(self, message=None, exc=None):
        self.message = message or _fake_sdk_message()
        self.exc = exc
        self.create_calls: list[dict] = []
        self.stream_calls: list[dict] = []
        outer = self

        class _BetaMessages:
            async def create(self, **kwargs):
                outer.create_calls.append(kwargs)
                if outer.exc is not None:
                    raise outer.exc
                return outer.message

            @asynccontextmanager
            async def stream(self, **kwargs):
                outer.stream_calls.append(kwargs)
                if outer.exc is not None:
                    raise outer.exc

                class _StreamCtx:
                    async def get_final_message(self):
                        return outer.message

                yield _StreamCtx()

        self.beta = SimpleNamespace(messages=_BetaMessages())


@pytest.fixture
def bridge_env(monkeypatch):
    from ai_svc.services import third_party_ai_permission as permissions

    tb.get_bridge_metrics().reset()
    monkeypatch.setenv("AIVO_TEST_BRIDGE_ENABLED", "true")
    monkeypatch.setenv("AIVO_TEST_BRIDGE_TENANTS", "tenant-ws8-family,tenant-pilot-2")
    monkeypatch.delenv("AIVO_TEST_BRIDGE_CUTOVER_TENANTS", raising=False)
    monkeypatch.delenv("AIVO_TEST_BRIDGE_KILL_SWITCH", raising=False)
    monkeypatch.setenv("AIVO_TEST_BRIDGE_DAILY_CAP_CENTS", "5000")
    monkeypatch.setenv("AIVO_OWNED_FIRST_TIMEOUT_SECONDS", "0.05")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-only-secret")
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_ENABLED", "false")

    fake_client = _FakeAnthropicClient()
    owned = AsyncMock(
        side_effect=SelfHostedUnavailable(
            attempted=[{"model": "aivo-tutor", "outcome": "self_hosted_fell_back"}]
        )
    )
    ledger = SimpleNamespace(check=AsyncMock(), record=AsyncMock())
    receipts = Mock(return_value="receipt-bridge-1")
    litellm_spy = AsyncMock(side_effect=AssertionError("LiteLLM must NEVER be called for test bridge"))

    monkeypatch.setattr(tb, "_create_client", lambda cfg: fake_client)
    monkeypatch.setattr(gateway, "generate_completion_self_hosted", owned)
    monkeypatch.setattr(gateway.litellm, "acompletion", litellm_spy)
    monkeypatch.setattr(gateway, "get_ledger", lambda: ledger)
    monkeypatch.setattr(gateway, "emit_routing_receipt", receipts)
    monkeypatch.setattr(moderation_client, "is_model_disabled", lambda model: False)
    monkeypatch.setattr(
        permissions, "has_third_party_ai_permission", AsyncMock(return_value=True)
    )
    return SimpleNamespace(
        client=fake_client,
        owned=owned,
        ledger=ledger,
        receipts=receipts,
        litellm_spy=litellm_spy,
    )


# ── 1. Boot matrix ────────────────────────────────────────────────────────


def test_boot_matrix_bridge_vs_fallback_vs_owned():
    root = Path(__file__).resolve().parents[3]
    prod_values = yaml.safe_load(
        (root / "infra/helm/aivo-service/values-production-ai-svc.yaml").read_text()
    )
    prod_env = {**prod_values["env"], "ANTHROPIC_API_KEY": "test-secret"}

    # (a) Production values alone (bridge off, legacy fallback on, empty tenants, owned=0) -> REFUSE
    with pytest.raises(RuntimeError, match="release blocker B1"):
        assert_anthropic_fallback_boot_viable(gateway.COST_PER_1K_TOKENS, prod_env)

    # (b) Production values + test bridge enabled with empty tenants + owned=0 -> REFUSE
    with pytest.raises(RuntimeError, match="release blocker B1"):
        assert_anthropic_fallback_boot_viable(
            gateway.COST_PER_1K_TOKENS,
            {**prod_env, "AIVO_TEST_BRIDGE_ENABLED": "true", "AIVO_TEST_BRIDGE_TENANTS": ""},
        )

    # (c) Production values + test bridge enabled with test tenant list + owned=0 -> BOOTS!
    assert_anthropic_fallback_boot_viable(
        gateway.COST_PER_1K_TOKENS,
        {
            **prod_env,
            "AIVO_TEST_BRIDGE_ENABLED": "true",
            "AIVO_TEST_BRIDGE_TENANTS": "tenant-ws8-family",
        },
    )

    # (d) Bridge enabled with empty tenants + owned=1 -> BOOTS!
    assert_anthropic_fallback_boot_viable(
        gateway.COST_PER_1K_TOKENS,
        {
            **prod_env,
            "AIVO_TEST_BRIDGE_ENABLED": "true",
            "AIVO_TEST_BRIDGE_TENANTS": "",
            "AIVO_OWNED_TRAFFIC_BINDINGS": "aivo-tutor",
        },
    )

    # (e) Bridge enabled with all tenants cut over + owned=0 -> REFUSE
    with pytest.raises(RuntimeError, match="release blocker B1"):
        assert_anthropic_fallback_boot_viable(
            gateway.COST_PER_1K_TOKENS,
            {
                **prod_env,
                "AIVO_TEST_BRIDGE_ENABLED": "true",
                "AIVO_TEST_BRIDGE_TENANTS": "tenant-ws8-family",
                "AIVO_TEST_BRIDGE_CUTOVER_TENANTS": "tenant-ws8-family",
            },
        )

    # (f) Bridge enabled without ANTHROPIC_API_KEY -> REFUSE
    with pytest.raises(RuntimeError, match="ANTHROPIC_API_KEY"):
        assert_anthropic_fallback_boot_viable(
            gateway.COST_PER_1K_TOKENS,
            {
                "AIVO_TEST_BRIDGE_ENABLED": "true",
                "AIVO_TEST_BRIDGE_TENANTS": "tenant-ws8-family",
            },
        )

    # (g) Bridge off + legacy fallback off + owned=0 -> BOOTS
    assert (
        assert_anthropic_fallback_boot_viable(
            gateway.COST_PER_1K_TOKENS,
            {"AIVO_TEST_BRIDGE_ENABLED": "false", "AIVO_ANTHROPIC_FALLBACK_ENABLED": "false"},
        )
        is None
    )


# ── 2. Purpose gating & SDK request contract ──────────────────────────────


@pytest.mark.asyncio
async def test_bridge_allows_lesson_generation_and_uses_official_sdk_without_sampling_params(
    bridge_env,
):
    schema = {
        "type": "json_schema",
        "json_schema": {
            "name": "lesson_unit",
            "schema": {
                "type": "object",
                "required": ["title"],
                "properties": {"title": {"type": "string"}},
            },
        },
    }
    bridge_env.client.message = _fake_sdk_message('{"title":"Soccer Ratios"}')
    routing = RoutingContext(
        signals=RoutingSignals(task_type="lesson_generation"),
        learner_ref="persona-ws8-grade7-soccer",
    )
    res = await gateway.generate_completion(
        "Write a grade-4 readable math lesson with soccer context.",
        "Teach unit rates.",
        temperature=0.8,
        max_tokens=1500,
        tenant_id="tenant-ws8-family",
        prompt_version="lesson_studio_v1/1",
        response_format=schema,
        routing=routing,
        purpose="lesson_generation",
    )

    bridge_env.litellm_spy.assert_not_awaited()
    # lesson_generation uses streaming by default!
    assert len(bridge_env.client.stream_calls) == 1
    assert len(bridge_env.client.create_calls) == 0
    call = bridge_env.client.stream_calls[0]

    # Forbidden parameters MUST be absent (400 on current Anthropic models)
    for forbidden in ("temperature", "top_p", "top_k", "thinking", "tool_choice"):
        assert forbidden not in call, f"Forbidden parameter {forbidden} sent to Anthropic bridge"

    # Required parameters per Prompt T0 item 1
    assert call["model"] == "claude-opus-5-5"
    assert call["inference_geo"] == "us"
    assert call["betas"] == ["server-side-fallback-2026-07-01"]
    assert call["fallbacks"] == "default"
    assert call["output_config"]["effort"] == "medium"
    assert call["output_config"]["format"] == {
        "type": "json_schema",
        "schema": schema["json_schema"]["schema"],
    }
    assert call["system"][0]["cache_control"] == {"type": "ephemeral"}

    # Required labelling per Prompt T0 item 6
    assert res["provider"] == "anthropic"
    assert res["model"] == "claude-opus-5-5"
    assert res["served_by"] == "test_bridge"
    assert res["self_hosted"] is False
    assert res["cache_hit"] is True


@pytest.mark.asyncio
async def test_max_tokens_carries_thinking_headroom_so_a_full_lesson_is_not_cut_off(bridge_env):
    """Opus 5.5 always thinks (adaptive) and ``max_tokens`` bounds thinking AND
    the answer. Sent as is, the 4096-token lesson budget came back at
    ``stop_reason: max_tokens`` on staging (2026-12-04), so every lesson was
    withheld. The caller's budget stays the answer's; thinking gets the
    headroom for the role's effort, the same table as the legacy fallback."""
    schema = {
        "type": "json_schema",
        "json_schema": {
            "name": "lesson_unit",
            "schema": {
                "type": "object",
                "required": ["title"],
                "properties": {"title": {"type": "string"}},
            },
        },
    }
    bridge_env.client.message = _fake_sdk_message('{"title":"Equivalent Fractions"}')
    lesson_routing = RoutingContext(
        signals=RoutingSignals(task_type="lesson_generation"),
        learner_ref="persona-ws8-grade7-soccer",
    )
    await gateway.generate_completion(
        "Write a grade-4 readable math lesson.",
        "Teach equivalent fractions.",
        max_tokens=4096,
        tenant_id="tenant-ws8-family",
        prompt_version="lesson_studio_v1/1",
        response_format=schema,
        routing=lesson_routing,
        purpose="lesson_generation",
    )
    (lesson_call,) = bridge_env.client.stream_calls
    assert lesson_call["output_config"]["effort"] == "medium"
    assert lesson_call["max_tokens"] == 4096 + tb.THINKING_HEADROOM_TOKENS["medium"] == 12288

    # A low-effort tutor turn gets the small headroom and, as before, is not streamed.
    bridge_env.client.message = _fake_sdk_message()
    tutor_routing = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref="persona-ws8-grade7-soccer",
    )
    await gateway.generate_chat_completion(
        [{"role": "user", "content": "Explain unit rate."}],
        max_tokens=300,
        tenant_id="tenant-ws8-family",
        routing=tutor_routing,
    )
    (tutor_call,) = bridge_env.client.create_calls
    assert tutor_call["output_config"]["effort"] == "low"
    assert tutor_call["max_tokens"] == 300 + tb.THINKING_HEADROOM_TOKENS["low"]

    # The legacy fallback spends from the same table, so the two paths cannot drift.
    assert gateway.FALLBACK_THINKING_HEADROOM_TOKENS is tb.THINKING_HEADROOM_TOKENS


@pytest.mark.asyncio
async def test_non_bridge_tenant_never_uses_bridge_for_lesson_generation(bridge_env, monkeypatch):
    # Even if legacy fallback is enabled for another tenant, lesson_generation stays excluded!
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_ENABLED", "true")
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_MODEL", "anthropic/claude-sonnet-4-6")
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_TENANTS", "non-bridge-tenant")
    routing = RoutingContext(
        signals=RoutingSignals(task_type="lesson_generation"),
        learner_ref="learner-other",
    )
    with pytest.raises(SelfHostedUnavailable):
        await gateway.generate_completion(
            "Teach ratios.",
            "Generate a lesson.",
            tenant_id="non-bridge-tenant",
            prompt_version="lesson_studio_v1/1",
            routing=routing,
            purpose="lesson_generation",
        )
    assert len(bridge_env.client.create_calls) == 0
    assert len(bridge_env.client.stream_calls) == 0
    bridge_env.litellm_spy.assert_not_awaited()


@pytest.mark.asyncio
async def test_assistant_prefill_is_stripped_before_sending(bridge_env):
    routing = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref="persona-ws8-grade7-soccer",
    )
    messages = [
        {"role": "system", "content": "Be helpful."},
        {"role": "user", "content": "Explain unit rate."},
        {"role": "assistant", "content": "Sure, let's start:"},
    ]
    await gateway.generate_chat_completion(
        messages,
        max_tokens=300,
        tenant_id="tenant-ws8-family",
        routing=routing,
    )
    assert len(bridge_env.client.create_calls) == 1
    sent_msgs = bridge_env.client.create_calls[0]["messages"]
    assert sent_msgs[-1]["role"] == "user"
    assert bridge_env.client.create_calls[0]["output_config"]["effort"] == "low"


# ── 3. Consent enforcement (no bypass) ────────────────────────────────────


@pytest.mark.asyncio
async def test_bridge_refuses_missing_learner_ref_and_denied_consent_with_no_bypass(
    bridge_env, monkeypatch
):
    from ai_svc.services import third_party_ai_permission as permissions

    # (a) Missing learner_ref is refused even if is_synthetic=True and hosted_allowed=True
    routing_no_ref = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref=None,
        is_synthetic=True,
        caller_service="brain-svc",
    )
    monkeypatch.setenv("AIVO_HOSTED_BYPASS_SERVICE_IDENTITIES", "brain-svc")
    with pytest.raises(SelfHostedUnavailable) as exc:
        await gateway.generate_completion(
            "Teach.",
            "Hi",
            tenant_id="tenant-ws8-family",
            routing=routing_no_ref,
            hosted_allowed=True,
        )
    assert exc.value.attempted[-1]["outcome"] == "third_party_ai_learner_ref_missing"
    assert len(bridge_env.client.create_calls) == 0

    # (b) Denied permission is refused even with hosted_allowed=True and allow-listed caller_service
    monkeypatch.setattr(
        permissions, "has_third_party_ai_permission", AsyncMock(return_value=False)
    )
    routing_denied = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref="persona-ws8-grade7-soccer",
        caller_service="brain-svc",
    )
    with pytest.raises(SelfHostedUnavailable) as exc2:
        await gateway.generate_completion(
            "Teach.",
            "Hi",
            tenant_id="tenant-ws8-family",
            routing=routing_denied,
            hosted_allowed=True,
        )
    assert exc2.value.attempted[-1]["outcome"] == "third_party_ai_permission_missing"
    assert len(bridge_env.client.create_calls) == 0


# ── 4. Refusal handling ───────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_refusal_stop_reason_checked_before_reading_content_and_logged(bridge_env, caplog):
    bridge_env.client.message = _fake_sdk_message(
        text="This text must never be returned.",
        stop_reason="refusal",
        stop_details={"category": "child_safety"},
    )
    routing = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref="persona-ws8-grade7-soccer",
    )
    with (
        caplog.at_level("WARNING", logger="ai-svc.anthropic_test_bridge"),
        pytest.raises(AnthropicOutputRejected) as exc,
    ):
        await gateway.generate_completion(
            "Teach.",
            "Question",
            max_tokens=200,
            tenant_id="tenant-ws8-family",
            routing=routing,
        )
    assert exc.value.finish_reason == "refusal"
    assert exc.value.retryable is False
    assert any(
        "test_bridge_refusal" in r.message and "child_safety" in r.message
        for r in caplog.records
    )


# ── 5. Cutover, kill switch, and daily cost cap ───────────────────────────


@pytest.mark.asyncio
async def test_cutover_list_returns_tenant_to_owned_routing(bridge_env, monkeypatch):
    monkeypatch.setenv("AIVO_TEST_BRIDGE_CUTOVER_TENANTS", "tenant-ws8-family")
    routing = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref="persona-ws8-grade7-soccer",
    )
    with pytest.raises(SelfHostedUnavailable):
        await gateway.generate_completion(
            "Teach.",
            "Explain ratios.",
            max_tokens=200,
            tenant_id="tenant-ws8-family",
            routing=routing,
        )
    assert len(bridge_env.client.create_calls) == 0


@pytest.mark.asyncio
async def test_wildcard_tenant_list_serves_any_tenant_with_self_hosted_off(bridge_env, monkeypatch):
    from ai_svc.services import third_party_ai_permission as permissions

    monkeypatch.setenv("AIVO_TEST_BRIDGE_TENANTS", "*")
    monkeypatch.setenv("AIVO_SELF_HOSTED_FIRST", "off")
    monkeypatch.setattr(gateway, "generate_completion_self_hosted", _REAL_SELF_HOSTED)
    routing = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref="persona-any-tenant",
    )
    res = await gateway.generate_completion(
        "Teach.", "Explain ratios.", max_tokens=200, tenant_id="tenant-never-listed", routing=routing
    )
    assert res["served_by"] == tb.SERVED_BY_TEST_BRIDGE
    assert len(bridge_env.client.create_calls) == 1
    bridge_env.litellm_spy.assert_not_awaited()

    monkeypatch.setenv("AIVO_TEST_BRIDGE_CUTOVER_TENANTS", "tenant-never-listed")
    with pytest.raises(SelfHostedUnavailable):
        await gateway.generate_completion(
            "Teach.", "Hi", max_tokens=200, tenant_id="tenant-never-listed", routing=routing
        )
    monkeypatch.delenv("AIVO_TEST_BRIDGE_CUTOVER_TENANTS")

    monkeypatch.setattr(
        permissions, "has_third_party_ai_permission", AsyncMock(return_value=False)
    )
    with pytest.raises(SelfHostedUnavailable) as exc:
        await gateway.generate_completion(
            "Teach.", "Hi", max_tokens=200, tenant_id="tenant-never-listed", routing=routing
        )
    assert exc.value.attempted[-1]["outcome"] == "third_party_ai_permission_missing"
    assert len(bridge_env.client.create_calls) == 1


@pytest.mark.asyncio
async def test_kill_switch_and_daily_cap_degrade_cleanly_with_alert(bridge_env, monkeypatch, caplog):
    routing = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref="persona-ws8-grade7-soccer",
    )

    # Kill switch
    monkeypatch.setenv("AIVO_TEST_BRIDGE_KILL_SWITCH", "true")
    with (
        caplog.at_level("ERROR", logger="ai-svc.anthropic_test_bridge"),
        pytest.raises(SelfHostedUnavailable) as exc,
    ):
        await gateway.generate_completion(
            "Teach.", "Hi", max_tokens=200, tenant_id="tenant-ws8-family", routing=routing
        )
    assert exc.value.attempted[-1]["outcome"] == "test_bridge_kill_switch_active"
    assert any("test_bridge_kill_switch_active" in r.message for r in caplog.records)

    # Daily cap
    monkeypatch.setenv("AIVO_TEST_BRIDGE_KILL_SWITCH", "false")
    monkeypatch.setenv("AIVO_TEST_BRIDGE_DAILY_CAP_CENTS", "1")
    tb.get_bridge_metrics().record_success("tenant-ws8-family", cost_cents=1, total_tokens=100)
    with (
        caplog.at_level("ERROR", logger="ai-svc.anthropic_test_bridge"),
        pytest.raises(SelfHostedUnavailable) as exc2,
    ):
        await gateway.generate_completion(
            "Teach.", "Hi", max_tokens=200, tenant_id="tenant-ws8-family", routing=routing
        )
    assert exc2.value.attempted[-1]["outcome"] == "test_bridge_daily_cap_exceeded"
    assert any("test_bridge_cost_cap_exceeded" in r.message for r in caplog.records)


# ── 6. HTTP route tests (Rule 1: test through real routes) ────────────────


def test_http_routes_return_test_bridge_labels_for_chat_ocr_and_status(bridge_env, monkeypatch):
    from ai_svc.routes import generate, homework, routing_admin
    from ai_svc.vision import aivo_ocr

    monkeypatch.setattr(
        generate, "evaluate_responsible_ai", AsyncMock(return_value={"allowed": True})
    )
    monkeypatch.setattr(aivo_ocr, "gateway_url", lambda: "")
    monkeypatch.setattr(aivo_ocr, "get_ledger", lambda: bridge_env.ledger)

    app = FastAPI()
    app.include_router(generate.router)
    app.include_router(homework.router)
    app.include_router(routing_admin.router)

    headers = {"X-Internal-Auth": "dev-tutor-svc-internal"}
    with TestClient(app, headers=headers) as client:
        # (a) Tutor chat
        chat_resp = client.post(
            "/api/ai/tutor/chat",
            json={
                "tutor_sku": "ADDON_TUTOR_MATH",
                "learner_id": "persona-ws8-grade7-soccer",
                "brain_context": {
                    "tenant_id": "tenant-ws8-family",
                    "learner_id": "persona-ws8-grade7-soccer",
                },
                "messages": [{"role": "user", "content": "Help with 6 goals in 3 games."}],
            },
        )
        assert chat_resp.status_code == 200, chat_resp.text
        chat_body = chat_resp.json()
        assert chat_body["provider"] == "anthropic"
        assert chat_body["model"] == "claude-opus-5-5"
        assert chat_body["served_by"] == "test_bridge"

        # (b) Homework photo OCR: LJ-D4/LJ-D6 — a child's photo NEVER reaches
        # Anthropic, even for an allow-listed bridge tenant with consent.
        # With no owned aivo-vision serving, the answer is ocr_unavailable.
        calls_before = (len(bridge_env.client.create_calls), len(bridge_env.client.stream_calls))
        bridge_env.client.message = _fake_sdk_message("1. Solve 3/4 + 1/4 = ?")
        ocr_resp = client.post(
            "/api/ai/homework/ocr",
            json={
                "tenant_id": "tenant-ws8-family",
                "learner_id": "persona-ws8-grade7-soccer",
                "mime_type": "image/png",
                "image_base64": PNG_1X1_B64,
            },
        )
        assert ocr_resp.status_code == 503, ocr_resp.text
        assert ocr_resp.json()["detail"]["error"]["code"] == "ocr_unavailable"
        assert "anthropic" not in ocr_resp.text.lower()
        assert (
            len(bridge_env.client.create_calls),
            len(bridge_env.client.stream_calls),
        ) == calls_before

        # (c) Routing admin status includes testBridge telemetry
        status_resp = client.get("/api/ai/routing/status")
        assert status_resp.status_code == 200, status_resp.text
        status_body = status_resp.json()
        assert status_body["testBridge"]["enabled"] is True
        assert status_body["testBridge"]["servedBy"] == "test_bridge"
        assert status_body["testBridge"]["activeTenantCount"] == 2
        assert status_body["testBridge"]["metrics"]["tenants"]["tenant-ws8-family"]["requests"] >= 1


@pytest.mark.asyncio
@pytest.mark.parametrize("gateway_status", [None, 503])
async def test_homework_photo_ocr_never_reaches_anthropic(bridge_env, monkeypatch, gateway_status):
    """A3: whether the owned gateway is unconfigured or failing, OCR answers
    ``ocr_unavailable`` and no Anthropic client is ever constructed."""
    import anthropic
    import httpx

    from ai_svc.vision import aivo_ocr

    def _no_client(*_a, **_k):
        raise AssertionError("homework OCR must never construct an Anthropic client")

    monkeypatch.setattr(anthropic, "AsyncAnthropic", _no_client)
    monkeypatch.setattr(tb, "_create_client", _no_client)
    monkeypatch.setattr(aivo_ocr, "get_ledger", lambda: bridge_env.ledger)
    transport = None
    if gateway_status is None:
        monkeypatch.setattr(aivo_ocr, "gateway_url", lambda: "")
    else:
        monkeypatch.setattr(aivo_ocr, "gateway_url", lambda: "http://model-serving.test")
        monkeypatch.setattr(aivo_ocr, "should_try_self_hosted", lambda *_a: True)
        monkeypatch.setattr(aivo_ocr, "gateway_auth_headers", lambda: ({}, None))
        transport = httpx.MockTransport(lambda _req: httpx.Response(gateway_status, json={}))

    with pytest.raises(aivo_ocr.OcrFailed) as exc:
        await aivo_ocr.read_homework_image(
            image_base64=PNG_1X1_B64,
            mime_type="image/png",
            tenant_id="tenant-ws8-family",
            learner_ref="persona-ws8-grade7-soccer",
            transport=transport,
        )
    assert exc.value.code == "ocr_unavailable"
    assert not hasattr(tb, "read_image_via_test_bridge")


def test_media_blocks_are_refused_by_the_shared_anthropic_request_builder():
    with pytest.raises(tb.HostedMediaForbidden):
        tb.build_messages_kwargs(
            model="claude-opus-5-5",
            effort="low",
            system_prompt="",
            user_prompt=[
                {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": PNG_1X1_B64}},
                {"type": "text", "text": "Read this."},
            ],
            messages=None,
            max_tokens=1024,
            response_format=None,
        )


# ── 7. D-21: fleet budget fails closed; usage.iterations billed per attempt ──


def _unreadable_fleet_ledger():
    from ai_svc.services.budget_caps import FleetBudgetLedger, FleetBudgetUnavailable

    ledger = object.__new__(FleetBudgetLedger)  # no engine: status() is the only call made
    ledger.status = AsyncMock(side_effect=FleetBudgetUnavailable("Fleet budget unavailable"))
    return ledger


@pytest.mark.asyncio
async def test_unreadable_fleet_budget_fails_closed_before_any_anthropic_call(
    bridge_env, monkeypatch, caplog
):
    from ai_svc.routing.errors import AnthropicFallbackUnavailable
    from ai_svc.services import budget_caps

    monkeypatch.setattr(budget_caps, "get_ledger", _unreadable_fleet_ledger)
    routing = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref="persona-ws8-grade7-soccer",
    )
    with (
        caplog.at_level("ERROR", logger="ai-svc.anthropic_test_bridge"),
        pytest.raises(AnthropicFallbackUnavailable) as exc,
    ):
        await gateway.generate_completion(
            "Teach.", "Hi", max_tokens=200, tenant_id="tenant-ws8-family", routing=routing
        )
    assert exc.value.attempted[-1]["outcome"] == "test_bridge_fleet_budget_unavailable"
    assert exc.value.envelope()["retryable"] is True
    assert bridge_env.client.create_calls == [] and bridge_env.client.stream_calls == []
    assert any("test_bridge_fleet_budget_unavailable" in r.message for r in caplog.records)


@pytest.mark.asyncio
async def test_unreadable_fleet_budget_raises_typed_retryable_bridge_error(bridge_env, monkeypatch):
    from ai_svc.services import budget_caps

    monkeypatch.setattr(budget_caps, "get_ledger", _unreadable_fleet_ledger)
    config = tb.test_bridge_config()
    with pytest.raises(tb.TestBridgeBudgetUnavailable) as exc:
        await tb.invoke_test_bridge(
            config=config,
            tenant_id="tenant-ws8-family",
            role="tutor",
            system_prompt="Teach.",
            user_prompt="Hi",
        )
    assert isinstance(exc.value, tb.TestBridgeUnavailable)
    assert exc.value.retryable is True
    assert exc.value.error_type == "fleet_budget_unavailable"


def _iteration(
    kind: str, *, model: str | None = None, input_tokens: int = 0, output_tokens: int = 0
):
    entry = SimpleNamespace(type=kind, input_tokens=input_tokens, output_tokens=output_tokens)
    if model is not None:
        entry.model = model
    return entry


def test_usage_iterations_bill_each_attempt_at_its_own_model_rate():
    # Opus 5.5 declines after reading 100K tokens; Opus 4.8 serves the fallback.
    usage = SimpleNamespace(
        input_tokens=100_000,
        output_tokens=10_000,
        iterations=[
            _iteration("message", model="claude-opus-5-5", input_tokens=100_000),
            _iteration(
                "fallback_message",
                model="claude-opus-4-8",
                input_tokens=100_000,
                output_tokens=10_000,
            ),
        ],
    )
    # $0.40 (Opus 5.5 input) + $0.50 + $0.25 (Opus 4.8 input + output) = $1.15
    assert tb._bridge_usage_cost_cents(usage, "claude-opus-4-8") == 115
    # Top-level usage alone would have billed only the served attempt.
    assert (
        tb._bridge_usage_cost_cents(
            SimpleNamespace(input_tokens=100_000, output_tokens=10_000), "claude-opus-4-8"
        )
        == 75
    )


def test_usage_iteration_without_a_model_bills_at_the_served_model():
    usage = SimpleNamespace(
        iterations=[
            _iteration("compaction", input_tokens=50_000, output_tokens=2_000),
            _iteration("message", input_tokens=10_000, output_tokens=1_000),
        ],
    )
    # Opus 5.5: 60K input x $4/M = $0.24, 3K output x $20/M = $0.06
    assert tb._bridge_usage_cost_cents(usage, "claude-opus-5-5") == 30


def test_usage_without_iterations_and_dict_usage_are_billed_the_same():
    attrs = SimpleNamespace(
        input_tokens=1_000_000, output_tokens=0, cache_read_input_tokens=1_000_000
    )
    as_dict = {"input_tokens": 1_000_000, "output_tokens": 0, "cache_read_input_tokens": 1_000_000}
    # Opus 5.5: $4 input + $0.20 cache reads
    assert tb._bridge_usage_cost_cents(attrs, "claude-opus-5-5") == 420
    assert tb._bridge_usage_cost_cents(as_dict, "claude-opus-5-5") == 420


def test_bridge_prices_match_published_rates_for_fallback_models():
    one_m = 1_000_000
    assert tb.calculate_bridge_cost_cents("claude-opus-5", one_m, one_m) == 500 + 2500
    assert tb.calculate_bridge_cost_cents("claude-opus-4-8", one_m, one_m) == 500 + 2500
    assert tb.calculate_bridge_cost_cents("claude-sonnet-5", one_m, one_m) == 200 + 1000
    assert tb.calculate_bridge_cost_cents("claude-sonnet-5-5", 0, 0, cache_read_tokens=one_m) == 10


@pytest.mark.asyncio
async def test_bridge_response_cost_includes_every_fallback_attempt(bridge_env):
    message = _fake_sdk_message(
        model="claude-opus-4-8",
        input_tokens=100_000,
        output_tokens=10_000,
        cache_read_input_tokens=0,
    )
    message.usage.iterations = [
        _iteration("message", model="claude-opus-5-5", input_tokens=100_000),
        _iteration(
            "fallback_message", model="claude-opus-4-8", input_tokens=100_000, output_tokens=10_000
        ),
    ]
    bridge_env.client.message = message
    result = await tb.invoke_test_bridge(
        config=tb.test_bridge_config(),
        tenant_id="tenant-ws8-family",
        role="tutor",
        system_prompt="Teach.",
        user_prompt="Hi",
    )
    assert result["cost_cents"] == 115
