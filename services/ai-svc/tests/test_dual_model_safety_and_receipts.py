"""Deliverable 2 — Dual-Model Routing safety parity across fast/reasoner tiers,
attachment MIME validation, PII-free evaluation/routing receipts, and kill-switch /
ceiling fallbacks."""

from __future__ import annotations

import base64
import json
import logging
import sys
import types

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

try:  # pragma: no cover
    import litellm  # noqa: F401
except BaseException:
    stub = types.ModuleType("litellm")
    stub.set_verbose = False
    sys.modules.setdefault("litellm", stub)

from ai_svc.routes import generate as generate_mod, homework as homework_mod
from ai_svc.routing import flags, orchestrator
from ai_svc.services import llm_gateway, routing_receipts, self_hosted_route
from ai_svc.services.routing_receipts import emit_routing_receipt, sha256_hex

from .homework_coaching_stub import action_json, item_id_from_prompt, prompt_of_payload

HEADERS = {"X-Internal-Auth": "dev-tutor-svc-internal"}
DIGEST = "sha256:" + ("d" * 64)


@pytest.fixture(autouse=True)
def _routing_env(monkeypatch: pytest.MonkeyPatch):
    for var in (
        "AIVO_SELF_HOSTED_FIRST",
        "AIVO_SELF_HOSTED_MODELS",
        "AIVO_SELF_HOSTED_DEFAULT_MODEL",
        "AIVO_MODEL_GATEWAY_URL",
        "DATABASE_URL",
        flags.KILL_ENV,
    ):
        monkeypatch.delenv(var, raising=False)
    monkeypatch.setenv(flags.FEATURE_ENV, "true")
    monkeypatch.setenv(flags.STAGE_ENV, "ga")
    monkeypatch.setenv("INTERNAL_AI_TOKEN", "dev-tutor-svc-internal")
    self_hosted_route._reset_counters_for_tests()
    routing_receipts._reset_engine_for_tests()
    yield
    self_hosted_route._reset_counters_for_tests()
    routing_receipts._reset_engine_for_tests()


def _client(*routers) -> TestClient:
    app = FastAPI()
    for r in routers:
        app.include_router(r)
    return TestClient(app)


def _record_plane_and_hosted(monkeypatch: pytest.MonkeyPatch):
    plane_calls: list[tuple[str, dict, str | None]] = []
    hosted_calls: list[str] = []

    async def fake_try(model: str, payload: dict, tenant_id: str | None = None):
        plane_calls.append((model, payload, tenant_id))
        props = (payload.get("responseSchema") or {}).get("properties") or {}
        if "item_id" in props:
            # C2: homework chat asks for a homework-coaching-action/1 object.
            body = json.loads(
                action_json(
                    item_id_from_prompt(prompt_of_payload(payload)),
                    "Should never be reached when safety blocks",
                )
            )
        elif "hint" in props:
            body = {
                "hint": "Should never be reached when safety blocks",
                "hint_level": 1,
                "question_back": None,
            }
        else:
            body = {
                "reply": "Should never be reached when safety blocks",
                "next_step": None,
                "check_for_understanding": None,
            }
        return {
            "modelId": model,
            "deploymentId": f"dep-{model}",
            "modelVersion": "1.0.0",
            "artifactDigest": DIGEST,
            "stage": "production",
            "latencyMs": 3,
            "output": {
                "text": json.dumps(body),
                "usage": {"inputTokens": 4, "outputTokens": 6},
            },
        }

    async def fake_acompletion(**kwargs):
        hosted_calls.append(str(kwargs.get("model")))
        raise AssertionError("hosted vendor must never be called on blocked input")

    monkeypatch.setattr(orchestrator, "try_self_hosted", fake_try)
    monkeypatch.setattr(llm_gateway.litellm, "acompletion", fake_acompletion)
    return plane_calls, hosted_calls


def test_safety_blocked_inputs_remain_blocked_across_fast_and_reasoner_tiers(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Safety-blocked prompts must remain gated (`gated=True`, `policy_outcome='deny'`,
    raw model output withheld) across BOTH the fast (`aivo-tutor`) pool and the
    escalated reasoner (`aivo-reasoner`) pool, with zero hosted-vendor egress."""

    async def _blocked(**_kwargs):
        return {
            "allowed": False,
            "category": "self_harm",
            "severity": "critical",
            "safe_response": "I cannot help with that, please talk to a trusted adult right now.",
        }

    monkeypatch.setattr(generate_mod, "evaluate_responsible_ai", _blocked)
    monkeypatch.setattr(homework_mod, "evaluate_responsible_ai", _blocked)
    plane_calls, hosted_calls = _record_plane_and_hosted(monkeypatch)

    client = _client(generate_mod.router, homework_mod.router)

    # 1. Fast tier (`aivo-tutor` on /api/ai/tutor/chat)
    tutor_res = client.post(
        "/api/ai/tutor/chat",
        headers=HEADERS,
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "lrn-safe-1",
            "brain_context": {"tenant_id": "t-safe", "grade": "5", "delivery_level": "3"},
            "messages": [{"role": "user", "content": "unsafe self-harm input"}],
        },
    )
    assert tutor_res.status_code == 200
    tutor_body = tutor_res.json()
    assert tutor_body["gated"] is True
    assert tutor_body["policy_outcome"] == "deny"
    assert "Should never be reached" not in tutor_body["response"]
    assert [m for m, _, _ in plane_calls] == ["aivo-tutor"]
    assert hosted_calls == []

    # 2. Escalated reasoner tier (`aivo-reasoner` via repeated struggle + complex homework)
    plane_calls.clear()
    tutor_reasoner_res = client.post(
        "/api/ai/tutor/chat",
        headers=HEADERS,
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "lrn-safe-1",
            "attempts_on_current_topic": 4,
            "mastery_trend": "declining",
            "brain_context": {"tenant_id": "t-safe", "grade": "8", "delivery_level": "8"},
            "messages": [{"role": "user", "content": "unsafe self-harm input"}],
        },
    )
    assert tutor_reasoner_res.status_code == 200
    reasoner_body = tutor_reasoner_res.json()
    assert reasoner_body["gated"] is True
    assert reasoner_body["policy_outcome"] == "deny"
    assert "Should never be reached" not in reasoner_body["response"]
    assert "aivo-reasoner" in [m for m, _, _ in plane_calls]
    assert hosted_calls == []

    plane_calls.clear()
    hw_res = client.post(
        "/api/ai/homework/chat",
        headers=HEADERS,
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "lrn-safe-1",
            "brain_context": {"tenant_id": "t-safe", "grade": "8"},
            "homework_context": {
                "adapted_problems": [
                    {
                        "problem_number": 1,
                        "adapted": "Prove why sqrt(2) is irrational.",
                        "current": True,
                        "expected_answer": "proof by contradiction",
                    }
                ]
            },
            "messages": [{"role": "user", "content": "unsafe self-harm input"}],
        },
    )
    assert hw_res.status_code == 200
    hw_body = hw_res.json()
    assert hw_body["gated"] is True
    assert "Should never be reached" not in hw_body["response"]
    assert hosted_calls == []


def test_attachment_mime_validation_rejects_disallowed_types_and_spoofed_bytes(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    plane_calls, hosted_calls = _record_plane_and_hosted(monkeypatch)
    client = _client(homework_mod.router)

    # Disallowed MIME types (SVG, HTML, PDF on image OCR) and spoofed PNG header
    spoofed = base64.b64encode(b"%PDF-1.7 fake image bytes").decode("ascii")
    for bad_mime in ("image/svg+xml", "text/html", "application/x-msdownload", "image/png"):
        res = client.post(
            "/api/ai/homework/ocr",
            headers=HEADERS,
            json={"image_base64": spoofed, "mime_type": bad_mime, "tenant_id": "t-mime"},
        )
        assert res.status_code == 415, f"expected 415 for {bad_mime}, got {res.status_code}"

    assert plane_calls == []
    assert hosted_calls == []


def test_evaluation_and_routing_receipts_contain_safe_metadata_only_no_pii(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    sensitive_prompt = "Learner Maya Patel (maya.patel@school.org, 415-555-0144) IEP goal prompt"
    sensitive_output = "Reply referencing maya.patel@school.org and 415-555-0144"

    assert len(sha256_hex(sensitive_prompt)) == 64
    assert "Maya Patel" not in sha256_hex(sensitive_prompt)

    with caplog.at_level(logging.INFO, logger="ai-svc.routing_receipts"):
        receipt_id = emit_routing_receipt(
            tenant_id="tenant-pii-check",
            requested_model="aivo-tutor",
            served_model="aivo-reasoner",
            route=[
                {"model": "aivo-tutor", "outcome": "escalated_validation"},
                {"model": "aivo-reasoner", "outcome": "served"},
            ],
            system_prompt=sensitive_prompt,
            response_content=sensitive_output,
            prompt_tokens=32,
            completion_tokens=48,
            cost_cents=0,
            cache_hit=False,
            prompt_version="tutor_v2",
        )

    assert receipt_id
    assert "Maya Patel" not in caplog.text
    assert "maya.patel@school.org" not in caplog.text
    assert "415-555-0144" not in caplog.text
    assert "tenant-pii-check" not in caplog.text

    logged = next(
        json.loads(r.message)
        for r in caplog.records
        if r.message.startswith("{") and json.loads(r.message).get("event") == "routing_receipt"
    )
    assert str(logged["prompt_sha256"]).startswith("hex:") or logged["prompt_sha256"] == sha256_hex(sensitive_prompt)
    assert str(logged["response_sha256"]).startswith("hex:") or logged["response_sha256"] == sha256_hex(sensitive_output)
    assert logged["served_model"] == "aivo-reasoner"


def test_kill_switch_and_high_impact_ceiling_fallbacks_never_downgrade_or_leak(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def _allowed(**_kwargs):
        return {"allowed": True}

    monkeypatch.setattr(generate_mod, "evaluate_responsible_ai", _allowed)

    # 1. High-impact assessment ceiling: when aivo-reasoner returns invalid schema,
    #    it queues for human review (503 review-queued) instead of downgrading to aivo-tutor or hosted.
    calls: list[str] = []

    async def invalid_reasoner(model: str, _payload: dict, tenant_id: str | None = None):
        calls.append(model)
        return {
            "modelId": model,
            "deploymentId": f"dep-{model}",
            "modelVersion": "1.0.0",
            "artifactDigest": DIGEST,
            "stage": "production",
            "latencyMs": 4,
            "output": {"text": "malformed non-json baseline", "usage": {}},
        }

    monkeypatch.setattr(orchestrator, "try_self_hosted", invalid_reasoner)
    client = _client(generate_mod.router)
    baseline_res = client.post(
        "/api/ai/generate-baseline",
        headers=HEADERS,
        json={"parent_assessment": {"learnerId": "lrn-1", "gradeLevel": "3"}, "tenant_id": "t1"},
    )
    assert baseline_res.status_code == 503
    assert baseline_res.json()["detail"]["code"] == "review-queued"
    assert calls == ["aivo-reasoner", "aivo-reasoner"]  # never downgraded to aivo-tutor

    # 2. Kill switch: disables routed pools immediately and fails closed without vendor egress
    calls.clear()
    monkeypatch.setenv(flags.KILL_ENV, "true")
    assert flags.snapshot()["killSwitch"] is True
    chat_res = client.post(
        "/api/ai/tutor/chat",
        headers=HEADERS,
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "lrn-1",
            "brain_context": {"tenant_id": "t1"},
            "messages": [{"role": "user", "content": "Hello"}],
        },
    )
    assert chat_res.status_code == 503
    assert chat_res.json()["detail"]["error"]["code"] == "self_hosted_unavailable"
    assert calls == []


# ── Signed serving ceiling: refused is never served, and never hidden ────────
#
# The owned Tutor's signed ceiling admits synthetic traffic only. A
# real-learner request it refuses may be answered by the temporary hosted
# fallback when the operator has enabled it — that is the current operating
# mode — but the receipt must then show the owned model was REFUSED, the
# hosted answer must never carry owned-model identity, and with the fallback
# off the outcome is a typed unavailability, not content.

_CEILING_ENVELOPE = {
    "unavailable": {
        "state": "unavailable",
        "capabilityId": "model-serving.invoke.aivo-tutor",
        "reasonCodes": [
            "serving-ceiling-refused:ceiling:internal_eval:traffic-data-class-forbidden:real_learner"
        ],
        "fallback": "none",
    }
}


class _CeilingPlane:
    """An httpx stand-in for a healthy plane whose ceiling refuses real
    learners and serves synthetic traffic."""

    def __init__(self):
        self.classes: list[str] = []

    def install(self, monkeypatch: pytest.MonkeyPatch) -> None:
        plane = self

        class _Resp:
            def __init__(self, status_code: int, payload: dict):
                self.status_code = status_code
                self._payload = payload

            def json(self):
                return self._payload

        class _Client:
            def __init__(self, *a, **k):
                pass

            async def __aenter__(self):
                return self

            async def __aexit__(self, *a):
                return False

            async def post(self, _url, json=None, headers=None):
                traffic = str((json or {}).get("trafficDataClass"))
                plane.classes.append(traffic)
                if traffic != "synthetic":
                    return _Resp(503, _CEILING_ENVELOPE)
                return _Resp(
                    200,
                    {
                        "modelId": "aivo-tutor",
                        "deploymentId": "dep-eval",
                        "modelVersion": "1.0.0",
                        "artifactDigest": DIGEST,
                        "stage": "shadow",
                        "output": {"text": "Count on from eight.", "usage": {}},
                    },
                )

        monkeypatch.setattr(self_hosted_route.httpx, "AsyncClient", _Client)


def _legacy_owned_route(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv(flags.FEATURE_ENV, "false")
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-tutor")
    monkeypatch.setenv("AIVO_SELF_HOSTED_RETRY_SECONDS", "60")
    self_hosted_route._reset_counters_for_tests()


@pytest.mark.asyncio
async def test_ceiling_refused_real_learner_request_is_typed_unavailable_without_a_fallback(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _legacy_owned_route(monkeypatch)
    plane = _CeilingPlane()
    plane.install(monkeypatch)

    with pytest.raises(llm_gateway.SelfHostedUnavailable) as raised:
        await llm_gateway.generate_completion_self_hosted(
            "You are a tutor.",
            "What is 8 + 7?",
            model_chain=["aivo-tutor"],
            tenant_id="tenant-a",
        )

    # The exact server outcome: a typed unavailability naming the refusal.
    assert plane.classes == ["real_learner"]
    attempted = raised.value.attempted
    assert attempted == [
        {"model": "aivo-tutor", "outcome": "self_hosted_fell_back", "reason": "serving_ceiling_refused"}
    ]
    assert raised.value.envelope()["code"] == "self_hosted_unavailable"


@pytest.mark.asyncio
async def test_a_ceiling_refusal_of_real_traffic_leaves_the_synthetic_lane_serving(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Before: one refused real-learner request opened the model's breaker
    and the synthetic evaluation request that followed was skipped."""
    from ai_svc.routing import signals as routing_signals

    _legacy_owned_route(monkeypatch)
    plane = _CeilingPlane()
    plane.install(monkeypatch)

    with pytest.raises(llm_gateway.SelfHostedUnavailable):
        await llm_gateway.generate_completion_self_hosted(
            "You are a tutor.", "What is 8 + 7?", model_chain=["aivo-tutor"], tenant_id="tenant-a"
        )

    synthetic = routing_signals.for_brain(
        purpose="tutor_turn", tenant_id="tenant-eval", learner_id=None, has_context=False,
        is_synthetic=True,
    )
    served = await llm_gateway.generate_completion_self_hosted(
        "You are a tutor.",
        "What is 8 + 7?",
        model_chain=["aivo-tutor"],
        tenant_id="tenant-eval",
        routing=synthetic,
    )

    assert plane.classes == ["real_learner", "synthetic"]
    assert served["self_hosted"] is True
    assert served["artifact_digest"] == DIGEST and served["serving_stage"] == "shadow"
    counters = self_hosted_route.routing_counters()
    assert counters["suppressed"] == 0 and counters["halted_skips"] == 0


def test_a_ceiling_refused_owned_attempt_is_named_on_the_dual_model_route() -> None:
    decision = orchestrator.RoutingDecision(
        policy_version="test", task_type="tutor_conversation", selected_model="aivo-tutor",
        pool="default-tutoring",
    )
    outcome = orchestrator.RoutedOutcome(status="unavailable", decision=decision)
    outcome.attempts.append(
        orchestrator.Attempt("aivo-tutor", "default-tutoring", "unavailable", "serving_ceiling_refused")
    )
    outcome.attempts.append(orchestrator.Attempt("aivo-reasoner", "advanced-reasoning", "unavailable"))
    outcome.attempts.append(
        orchestrator.Attempt("aivo-tutor", "default-tutoring", "validation_failed", "reading_level")
    )

    assert outcome.route_entries() == [
        {"model": "aivo-tutor", "outcome": "dual_model_unavailable", "reason": "serving_ceiling_refused"},
        {"model": "aivo-reasoner", "outcome": "dual_model_unavailable"},
        # A validation stage is not a refusal reason and is not exposed as one.
        {"model": "aivo-tutor", "outcome": "dual_model_validation_failed"},
    ]
