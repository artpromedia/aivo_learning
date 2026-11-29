"""CC-1 / E2E-02, decision D2 option A: typed Homework Helper text.

Every case goes through the real route, ``POST /api/ai/homework/chat`` (and
``/ocr`` for the photo cases), with the real entry point
(``services.homework_text.homework_text_completion``) and the real gateway.
Only the edges are faked: the owned plane, the Anthropic SDK call, the consent
read, the spend ledger and the receipt writer.
"""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.homework as homework_mod
from ai_svc import _observability
from ai_svc.routing.errors import SelfHostedUnavailable
from ai_svc.services import (
    anthropic_test_bridge as tb,
    homework_text,
    llm_gateway as gateway,
    moderation_client,
    third_party_ai_permission as permissions,
)
from ai_svc.vision import homework_adapter

from .homework_coaching_stub import as_action

LEGACY_MODEL = "anthropic/claude-sonnet-4-6"
BRIDGE_TENANT = "tenant-bridge"
FALLBACK_TENANT = "tenant-fallback"
UNLISTED_TENANT = "tenant-unlisted"
LEARNER = "learner-fictional-1"
PROBLEM = "A baker makes 18 muffins and packs them 6 to a box. How many boxes does she fill?"
COACHING_LINE = "What does the 6 tell you about each box?"
PNG_1X1_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="


def _day(offset: int) -> str:
    return (datetime.now(UTC) + timedelta(days=offset)).date().isoformat()


def _owned_unavailable(*_args, **_kwargs):
    raise SelfHostedUnavailable(
        attempted=[{"model": "aivo-tutor", "outcome": "self_hosted_fell_back"}]
    )


class _FakeAnthropic:
    """Stands in for the Anthropic SDK on both hosted paths. It answers with a
    coaching action built from the system prompt it was sent, as a model would."""

    def __init__(self, line: str = COACHING_LINE):
        self.line = line
        self.calls: list[dict] = []
        outer = self

        class _Messages:
            async def create(self, **kwargs):
                return outer.answer(**kwargs)

        self.beta = SimpleNamespace(messages=_Messages())

    def answer(self, **kwargs):
        self.calls.append(kwargs)
        system = kwargs.get("system")
        system_text = (
            "\n".join(block.get("text", "") for block in system)
            if isinstance(system, list)
            else str(system or "")
        )
        return SimpleNamespace(
            id="msg_fictional_1",
            model=str(kwargs.get("model", "claude-opus-5-5")),
            content=[SimpleNamespace(type="text", text=as_action(self.line, system_text))],
            stop_reason="end_turn",
            stop_details=None,
            usage=SimpleNamespace(input_tokens=120, output_tokens=30, cache_read_input_tokens=0),
        )

    async def legacy(self, **kwargs):
        return self.answer(**kwargs)


@pytest.fixture
def plane(monkeypatch):
    """Staging-like settings: both hosted paths enabled, one tenant each, the
    owned plane down, consent granted. Tests change one thing at a time."""
    for name in (
        "NODE_ENV",
        "ENV",
        "AIVO_ENV",
        "APP_ENV",
        "ENVIRONMENT",
        "DEPLOY_ENV",
        "AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL",
        "AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS",
        "AIVO_TEST_BRIDGE_CUTOVER_TENANTS",
        "AIVO_TEST_BRIDGE_KILL_SWITCH",
        "AIVO_HOSTED_BYPASS_SERVICE_IDENTITIES",
        "AIVO_AI_KILL_SWITCH",
        "AIVO_ANTHROPIC_FALLBACK_OWNED_TIMEOUT_SECONDS",
        "AIVO_TEST_BRIDGE_OWNED_TIMEOUT_SECONDS",
    ):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-only-secret")
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_ENABLED", "true")
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_MODEL", LEGACY_MODEL)
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_TENANTS", FALLBACK_TENANT)
    monkeypatch.setenv("AIVO_TEST_BRIDGE_ENABLED", "true")
    monkeypatch.setenv("AIVO_TEST_BRIDGE_TENANTS", BRIDGE_TENANT)
    monkeypatch.setenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", "0")

    tb.get_bridge_metrics().reset()
    vendor = _FakeAnthropic()
    owned = AsyncMock(side_effect=_owned_unavailable)
    consent = AsyncMock(return_value=True)
    ledger = SimpleNamespace(check=AsyncMock(), record=AsyncMock())
    # The strict entry point and the gateway both reach the owned plane
    # through this one function.
    monkeypatch.setattr(gateway, "generate_completion_self_hosted", owned)
    monkeypatch.setattr(homework_adapter, "generate_completion_self_hosted", owned)
    monkeypatch.setattr(gateway, "_anthropic_fallback_messages", vendor.legacy)
    monkeypatch.setattr(tb, "_create_client", lambda cfg: vendor)
    monkeypatch.setattr(gateway, "get_ledger", lambda: ledger)
    monkeypatch.setattr(gateway.hosted_reservations, "get_ledger", lambda: ledger)
    monkeypatch.setattr(gateway, "emit_routing_receipt", Mock(return_value="receipt-1"))
    monkeypatch.setattr(moderation_client, "is_model_disabled", lambda model: False)
    monkeypatch.setattr(permissions, "has_third_party_ai_permission", consent)

    app = FastAPI()
    app.include_router(homework_mod.router)
    client = TestClient(app, headers={"X-Internal-Auth": "dev-tutor-svc-internal"})
    return SimpleNamespace(client=client, vendor=vendor, owned=owned, consent=consent)


def chat(plane, tenant: str, message: str = "I do not know how to start.", **context):
    return plane.client.post(
        "/api/ai/homework/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": LEARNER,
            "brain_context": {"tenant_id": tenant, "learner_id": LEARNER},
            "messages": [{"role": "user", "content": message}],
            "homework_context": {
                "subject": "math",
                "adapted_problems": [{"problem_number": 1, "adapted": PROBLEM}],
                "current_problem_number": 1,
                "current_expected_answer": "3",
                "rung": "prompt",
                **context,
            },
        },
    )


def help_detail(response) -> dict:
    assert response.status_code == 503, response.text
    error = response.json()["detail"]["error"]
    assert error["code"] in {"self_hosted_unavailable", "dependency-unavailable"}
    return {**error["details"]["homeworkHelp"], "envelopeRetryable": error["retryable"]}


def _count(metric: str, **labels: str) -> float:
    total = 0.0
    for line in _observability.export_metrics().splitlines():
        if not line.startswith(metric + "{"):
            continue
        body, value = line[len(metric) + 1 :].rsplit("} ", 1)
        pairs = {k: v.strip('"') for k, v in (part.split("=", 1) for part in body.split(","))}
        if all(pairs.get(k) == v for k, v in labels.items()):
            total += float(value)
    return total


# ── owned first ───────────────────────────────────────────────────────────


def test_an_owned_model_that_serves_is_used_and_no_vendor_is_called(plane):
    async def owned(system_prompt, user_prompt, **kwargs):
        return {
            "content": as_action(COACHING_LINE, system_prompt),
            "model": "aivo-tutor",
            "self_hosted": True,
        }

    plane.owned.side_effect = owned
    before = _count(homework_text.SERVED_METRIC, surface="chat", served_by="owned")

    response = chat(plane, BRIDGE_TENANT)

    assert response.status_code == 200, response.text
    assert response.json()["response"] == COACHING_LINE
    assert plane.vendor.calls == []
    plane.consent.assert_not_awaited()
    assert _count(homework_text.SERVED_METRIC, surface="chat", served_by="owned") == before + 1


# ── the consented hosted backup (option A) ────────────────────────────────


@pytest.mark.parametrize("tenant", [BRIDGE_TENANT, FALLBACK_TENANT])
def test_a_listed_tenant_with_consent_is_served_typed_text_by_the_backup(plane, tenant):
    before = _count(homework_text.SERVED_METRIC, surface="chat", served_by="hosted_backup")

    response = chat(plane, tenant)

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["response"] == COACHING_LINE
    assert body["coaching"]["source"] == "model"
    plane.consent.assert_awaited_once_with(tenant, LEARNER)
    assert len(plane.vendor.calls) == 1
    assert (
        _count(homework_text.SERVED_METRIC, surface="chat", served_by="hosted_backup") == before + 1
    )


@pytest.mark.parametrize("tenant", [BRIDGE_TENANT, FALLBACK_TENANT])
def test_only_text_is_sent_to_the_backup(plane, tenant):
    chat(plane, tenant)

    sent = plane.vendor.calls[0]
    for message in sent["messages"]:
        assert isinstance(message["content"], str)
    assert "image" not in json.dumps(sent, default=str).lower()


@pytest.mark.parametrize("tenant", [BRIDGE_TENANT, FALLBACK_TENANT])
def test_a_backup_reply_that_gives_the_answer_is_withheld(plane, tenant):
    plane.vendor.line = "The answer is 3 boxes."

    response = chat(plane, tenant, message="Just tell me the answer.")

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["answer_withholding"]["outcome"] in {"rewrite", "block"}
    assert "3 boxes" not in body["response"] and "answer is 3" not in body["response"]
    assert body["coaching"]["source"] != "model"


# ── refusals: typed, counted, and nothing leaves ──────────────────────────


@pytest.mark.parametrize("tenant", [BRIDGE_TENANT, FALLBACK_TENANT])
def test_without_guardian_consent_nothing_is_sent_and_the_reason_is_typed(plane, tenant, caplog):
    plane.consent.return_value = False
    before = _count(
        homework_text.UNAVAILABLE_METRIC, surface="chat", reason="guardian_consent_required"
    )

    with caplog.at_level("WARNING", logger="ai-svc.homework_text"):
        detail = help_detail(chat(plane, tenant))

    assert detail == {
        "reason": "guardian_consent_required",
        "hostedText": "refused",
        "retryable": False,
        "envelopeRetryable": False,
    }
    assert plane.vendor.calls == []
    assert (
        _count(homework_text.UNAVAILABLE_METRIC, surface="chat", reason="guardian_consent_required")
        == before + 1
    )
    assert "homework_help_unavailable" in caplog.text
    assert LEARNER not in caplog.text and PROBLEM not in caplog.text


@pytest.mark.parametrize("tenant", [BRIDGE_TENANT, FALLBACK_TENANT])
def test_outside_the_production_window_no_listed_tenant_reaches_a_vendor(
    plane, monkeypatch, tenant
):
    """The legacy fallback has no date check of its own (finding N-01); the
    homework entry point applies the window to both hosted paths."""
    monkeypatch.setenv("AIVO_ENV", "production")
    monkeypatch.setenv("AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL", _day(-1))

    detail = help_detail(chat(plane, tenant))

    assert detail["reason"] == "hosted_window_closed"
    assert detail["hostedText"] == "not_permitted" and detail["retryable"] is False
    assert plane.vendor.calls == []
    plane.consent.assert_not_awaited()


@pytest.mark.parametrize("tenant", [BRIDGE_TENANT, FALLBACK_TENANT])
def test_inside_the_production_window_a_consented_listed_tenant_is_served(
    plane, monkeypatch, tenant
):
    monkeypatch.setenv("AIVO_ENV", "production")
    monkeypatch.setenv("AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL", _day(3))

    response = chat(plane, tenant)

    assert response.status_code == 200, response.text
    assert len(plane.vendor.calls) == 1


def test_production_with_no_window_date_is_closed(plane, monkeypatch):
    monkeypatch.setenv("AIVO_ENV", "production")

    assert help_detail(chat(plane, FALLBACK_TENANT))["reason"] == "hosted_window_closed"
    assert plane.vendor.calls == []


def test_a_tenant_on_neither_list_is_told_help_is_unavailable(plane):
    detail = help_detail(chat(plane, UNLISTED_TENANT))

    assert detail["reason"] == "tenant_not_listed" and detail["retryable"] is False
    assert plane.vendor.calls == []
    plane.consent.assert_not_awaited()


def test_a_tenant_cut_over_to_owned_serving_is_not_sent_to_the_backup(plane, monkeypatch):
    monkeypatch.setenv("AIVO_TEST_BRIDGE_CUTOVER_TENANTS", BRIDGE_TENANT)

    assert help_detail(chat(plane, BRIDGE_TENANT))["reason"] == "tenant_not_listed"
    assert plane.vendor.calls == []


def test_with_no_hosted_path_enabled_the_reason_is_the_owned_model(plane, monkeypatch):
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_ENABLED", "false")
    monkeypatch.setenv("AIVO_TEST_BRIDGE_ENABLED", "false")

    detail = help_detail(chat(plane, BRIDGE_TENANT))

    assert detail["reason"] == "owned_model_unavailable" and detail["hostedText"] == "not_permitted"
    assert plane.vendor.calls == []


def test_a_backup_that_fails_is_retryable_and_says_so(plane, monkeypatch):
    async def failing(**kwargs):
        raise RuntimeError("provider said something private about the prompt")

    monkeypatch.setattr(gateway, "_anthropic_fallback_messages", failing)

    response = chat(plane, FALLBACK_TENANT)
    detail = help_detail(response)

    assert detail["reason"] == "backup_unavailable" and detail["hostedText"] == "attempted"
    assert detail["retryable"] is True and detail["envelopeRetryable"] is True
    assert "private" not in response.text


def test_the_global_ai_kill_switch_is_typed_and_not_retryable(plane, monkeypatch):
    monkeypatch.setenv("AIVO_AI_KILL_SWITCH", "1")

    detail = help_detail(chat(plane, BRIDGE_TENANT))

    assert detail["reason"] == "ai_paused" and detail["retryable"] is False
    assert plane.vendor.calls == []


def test_an_unexpected_failure_is_a_typed_envelope_with_no_exception_text(plane, caplog):
    plane.owned.side_effect = RuntimeError(f"boom with {PROBLEM}")

    with caplog.at_level("ERROR", logger="ai-svc.homework"):
        response = chat(plane, UNLISTED_TENANT)
    detail = help_detail(response)

    assert detail["reason"] == "internal_error" and detail["retryable"] is True
    assert "boom" not in response.text and PROBLEM not in response.text
    assert PROBLEM not in caplog.text


def test_every_refusal_reason_is_in_the_closed_vocabulary(plane):
    for tenant in (BRIDGE_TENANT, FALLBACK_TENANT, UNLISTED_TENANT):
        plane.consent.return_value = False
        assert help_detail(chat(plane, tenant))["reason"] in homework_text.REASONS


# ── the strict entry point stays strict ───────────────────────────────────


@pytest.mark.asyncio
async def test_self_hosted_completion_never_reaches_a_vendor_for_a_listed_tenant(plane):
    """Before CC-1 this function fell back to the test bridge for a listed
    tenant whenever a routing context was passed."""
    from ai_svc.routing.orchestrator import RoutingContext
    from ai_svc.routing.taxonomy import RoutingSignals

    with pytest.raises(SelfHostedUnavailable) as exc:
        await homework_adapter.self_hosted_completion(
            "system",
            "user",
            model_chain=homework_adapter.HOMEWORK_CHAT_MODEL_CHAIN,
            tenant_id=BRIDGE_TENANT,
            routing=RoutingContext(signals=RoutingSignals(task_type="hint"), learner_ref=LEARNER),
        )

    assert not isinstance(exc.value, homework_text.HomeworkHelpUnavailable)
    assert plane.vendor.calls == []
    plane.consent.assert_not_awaited()


def test_homework_adaptation_stays_on_owned_models_for_a_listed_tenant(plane):
    response = plane.client.post(
        "/api/ai/homework/adapt",
        json={
            "extracted_problems": [{"number": 1, "problem_text": PROBLEM}],
            "brain_context": {"tenant_id": BRIDGE_TENANT, "learner_id": LEARNER},
            "subject": "math",
            "tenant_id": BRIDGE_TENANT,
        },
    )

    assert response.status_code == 503, response.text
    assert response.json()["detail"]["error"]["code"] == "self_hosted_unavailable"
    assert plane.vendor.calls == []


# ── photos: never hosted, and handled honestly ────────────────────────────


def test_a_photo_with_no_vision_model_is_a_typed_refusal_and_never_reaches_a_vendor(
    plane, monkeypatch
):
    import anthropic

    from ai_svc.vision import aivo_ocr

    def no_client(*_args, **_kwargs):
        raise AssertionError("a homework photo must never construct an Anthropic client")

    monkeypatch.setattr(anthropic, "AsyncAnthropic", no_client)
    monkeypatch.setattr(tb, "_create_client", no_client)
    monkeypatch.setattr(aivo_ocr, "gateway_url", lambda: "")

    response = plane.client.post(
        "/api/ai/homework/ocr",
        json={
            "image_base64": PNG_1X1_B64,
            "mime_type": "image/png",
            "tenant_id": BRIDGE_TENANT,
            "learner_id": LEARNER,
        },
    )

    assert response.status_code == 503, response.text
    error = response.json()["detail"]["error"]
    assert error["code"] == "ocr_unavailable"
    assert plane.vendor.calls == []


def test_capabilities_report_typed_entry_and_no_photo_reading_for_a_listed_tenant(
    plane, monkeypatch
):
    from ai_svc.vision import aivo_ocr

    monkeypatch.setattr(aivo_ocr, "gateway_url", lambda: "")

    body = plane.client.get(
        "/api/ai/homework/capabilities", params={"tenant_id": BRIDGE_TENANT}
    ).json()

    assert body["ocr"] == "unavailable" and body["typed_entry"] is True
    assert body["ocr_reason"]


# ── chat availability, said up front (no model is called) ─────────────────


def capabilities(plane, tenant: str, learner: str | None = LEARNER) -> dict:
    params = {"tenant_id": tenant, **({"learner_id": learner} if learner else {})}
    response = plane.client.get("/api/ai/homework/capabilities", params=params)
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.parametrize("tenant", [BRIDGE_TENANT, FALLBACK_TENANT])
def test_capabilities_say_the_backup_will_serve_a_consented_listed_learner(plane, tenant):
    body = capabilities(plane, tenant)

    assert (body["chat"], body["chat_reason"], body["chat_served_by"]) == (
        "available",
        None,
        "hosted_backup",
    )
    plane.owned.assert_not_awaited()
    assert plane.vendor.calls == []


def test_capabilities_say_a_grown_up_must_give_permission(plane):
    plane.consent.return_value = False

    body = capabilities(plane, BRIDGE_TENANT)

    assert (body["chat"], body["chat_reason"]) == ("unavailable", "guardian_consent_required")
    assert body["typed_entry"] is True


def test_capabilities_without_a_learner_cannot_claim_consent(plane):
    body = capabilities(plane, BRIDGE_TENANT, learner=None)

    assert (body["chat"], body["chat_reason"]) == ("unavailable", "guardian_consent_required")
    plane.consent.assert_not_awaited()


def test_capabilities_report_the_closed_window_and_the_unlisted_tenant(plane, monkeypatch):
    assert capabilities(plane, UNLISTED_TENANT)["chat_reason"] == "tenant_not_listed"

    monkeypatch.setenv("AIVO_ENV", "production")
    monkeypatch.setenv("AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL", _day(-1))

    assert capabilities(plane, FALLBACK_TENANT)["chat_reason"] == "hosted_window_closed"
    plane.consent.assert_not_awaited()


def test_capabilities_report_the_kill_switch(plane, monkeypatch):
    monkeypatch.setenv("AIVO_AI_KILL_SWITCH", "1")

    assert capabilities(plane, BRIDGE_TENANT)["chat_reason"] == "ai_paused"


def test_capabilities_say_an_owned_model_will_serve_when_one_is_configured(plane, monkeypatch):
    from ai_svc.services import serving_ceiling_preflight

    monkeypatch.setenv("AIVO_SELF_HOSTED_FIRST", "on")
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.test")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-tutor")
    monkeypatch.setenv("AIVO_SELF_HOSTED_TENANTS", "*")
    monkeypatch.setenv("AIVO_SELF_HOSTED_ROLLOUT_PERCENT", "100")
    plane.consent.return_value = False

    # Today's signed ceiling caps aivo-tutor at shadow with synthetic traffic,
    # so a real learner is not served by it and the answer stays truthful.
    assert capabilities(plane, UNLISTED_TENANT)["chat"] == "unavailable"

    monkeypatch.setattr(homework_text, "chain_refused_by_ceiling", lambda *a, **k: None)
    assert serving_ceiling_preflight.ceiling_for("aivo-tutor") is not None
    body = capabilities(plane, UNLISTED_TENANT)

    assert (body["chat"], body["chat_served_by"]) == ("available", "owned")
    plane.consent.assert_not_awaited()
