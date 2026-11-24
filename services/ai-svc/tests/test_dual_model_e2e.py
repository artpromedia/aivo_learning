"""ADR 0024 — end to end through the FastAPI routes: a learner-facing
tutor chat served by the default pool, a hint escalated to the advanced
pool, an OCR upload refused before any model, and a baseline that fails
safely into the review queue — with the plane stubbed at the ONE sanctioned
seam (self_hosted_route.try_self_hosted) and the hosted cascade stubbed at
the vendor SDK."""

from __future__ import annotations

import base64
import json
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
from ai_svc.routing.taxonomy import assert_client_safe
from ai_svc.services import llm_gateway, self_hosted_route
from ai_svc.services.homework_coaching import COACHING_ACTION_SCHEMA

from .homework_coaching_stub import as_action, prompt_of_payload

HEADERS = {"X-Internal-Auth": "dev-tutor-svc-internal"}
DIGEST = "sha256:" + "c" * 64
TUTOR_OK = json.dumps(
    {
        "reply": "Nice start! What do you get when you add the tens first?",
        "next_step": None,
        "check_for_understanding": None,
    }
)


@pytest.fixture(autouse=True)
def _rai_allowed(monkeypatch):
    # Mandatory safety now fail-closes to the withholding ladder when the
    # responsible-AI service is unreachable; these suites assert the plane
    # routing, so safety answers "allowed".
    async def _allowed(**_kwargs):
        return {"allowed": True}

    monkeypatch.setattr(generate_mod, "evaluate_responsible_ai", _allowed)
    monkeypatch.setattr(homework_mod, "evaluate_responsible_ai", _allowed)


@pytest.fixture(autouse=True)
def _env(monkeypatch):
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
    yield
    self_hosted_route._reset_counters_for_tests()


def _client(router):
    app = FastAPI()
    app.include_router(router)
    return TestClient(app)


def _stub_plane(monkeypatch, script):
    calls = []

    async def fake_try(model, payload, tenant_id=None):
        calls.append((model, payload, tenant_id))
        queue = script.get(model)
        if not queue:
            return None
        answer = queue.pop(0) if len(queue) > 1 else queue[0]
        if answer is None:
            return None
        return {
            "modelId": model,
            "deploymentId": f"dep-{model}",
            "modelVersion": "1.0.0",
            "artifactDigest": DIGEST,
            "stage": "production",
            "latencyMs": 2,
            "output": {"text": answer, "usage": {"inputTokens": 5, "outputTokens": 9}},
        }

    monkeypatch.setattr(orchestrator, "try_self_hosted", fake_try)
    return calls


def _stub_hosted(monkeypatch):
    calls = []

    async def fake_acompletion(**kwargs):
        calls.append(kwargs["model"])
        usage = types.SimpleNamespace(prompt_tokens=1, completion_tokens=1)
        message = types.SimpleNamespace(content="hosted answer")
        return types.SimpleNamespace(choices=[types.SimpleNamespace(message=message)], usage=usage)

    monkeypatch.setattr(llm_gateway.litellm, "acompletion", fake_acompletion)
    return calls


def test_tutor_chat_is_served_by_the_default_pool_and_exposes_no_internals(monkeypatch):
    plane = _stub_plane(monkeypatch, {"aivo-tutor": [TUTOR_OK]})
    hosted = _stub_hosted(monkeypatch)
    client = _client(generate_mod.router)
    res = client.post(
        "/api/ai/tutor/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "lrn-1",
            "brain_context": {"tenant_id": "t1", "grade": "3", "delivery_level": "3"},
            "messages": [{"role": "user", "content": "What is 24 + 38?"}],
        },
        headers=HEADERS,
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["response"].startswith("Nice start!") and body["gated"] is False
    assert assert_client_safe(body) == []
    assert hosted == [] and [m for m, _, _ in plane] == ["aivo-tutor"]
    _model, payload, tenant = plane[0]
    assert tenant == "t1" and payload["runtimeOptions"] == {"thinking": "non_thinking"}
    assert "Response contract (tutor_conversation" in payload["messages"][0]["content"]


def test_homework_hint_escalates_when_the_default_pool_leaks_the_answer(monkeypatch):
    # C2: homework chat owns its reply contract — each pool answers with a
    # homework-coaching-action/1 object, not the generic hint family's reply.
    plane = []
    replies = {
        "aivo-tutor": "The answer is 42.",
        "aivo-reasoner": "Try counting by sixes, seven times.",
    }

    async def fake_try(model, payload, tenant_id=None):
        plane.append((model, payload, tenant_id))
        return {
            "modelId": model,
            "deploymentId": f"dep-{model}",
            "modelVersion": "1.0.0",
            "artifactDigest": DIGEST,
            "stage": "production",
            "latencyMs": 2,
            "output": {
                "text": as_action(replies[model], prompt_of_payload(payload)),
                "usage": {"inputTokens": 5, "outputTokens": 9},
            },
        }

    monkeypatch.setattr(orchestrator, "try_self_hosted", fake_try)
    _stub_hosted(monkeypatch)
    client = _client(homework_mod.router)
    res = client.post(
        "/api/ai/homework/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "lrn-1",
            "brain_context": {"tenant_id": "t1", "grade": "4"},
            "homework_context": {
                "adapted_problems": [
                    {
                        "problem_number": 1,
                        "adapted": "6 x 7 = ?",
                        "current": True,
                        "expected_answer": "42",
                    }
                ]
            },
            "messages": [{"role": "user", "content": "I am stuck on number 1"}],
        },
        headers=HEADERS,
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert "42" not in body["response"] and "counting by sixes" in body["response"]
    assert [m for m, _, _ in plane] == ["aivo-tutor", "aivo-reasoner"]
    assert assert_client_safe(body) == []
    # The routed pools were asked for the coaching action — its schema as the
    # responseSchema, its contract block in the system turn, and no generic
    # hint-family contract beside it.
    for _model, payload, _tenant in plane:
        assert payload["responseSchema"] == COACHING_ACTION_SCHEMA
        system = payload["messages"][0]["content"]
        assert "Coaching contract (homework-coaching-action/1)" in system
        assert "Response contract (hint" not in system
    assert body["coaching"]["outcome"] == "pass"
    assert body["coaching"]["action"]["question"] == "Try counting by sixes, seven times."


def test_ocr_upload_is_refused_before_any_model_sees_it(monkeypatch):
    plane = _stub_plane(monkeypatch, {"aivo-reasoner": ["{}"]})
    client = _client(homework_mod.router)
    bad = base64.b64encode(b"<html>not an image</html>").decode()
    res = client.post(
        "/api/ai/homework/ocr",
        json={"image_base64": bad, "mime_type": "image/png", "tenant_id": "t1"},
        headers=HEADERS,
    )
    assert res.status_code == 415 and res.json()["detail"]["code"] == "upload-signature-mismatch"
    res = client.post(
        "/api/ai/homework/ocr",
        json={"image_base64": bad, "mime_type": "image/svg+xml", "tenant_id": "t1"},
        headers=HEADERS,
    )
    assert res.status_code == 415
    assert plane == []


def test_baseline_fails_safely_into_review_instead_of_a_lesser_model(monkeypatch):
    plane = _stub_plane(monkeypatch, {"aivo-reasoner": ["not a baseline payload"]})
    hosted = _stub_hosted(monkeypatch)
    client = _client(generate_mod.router)
    res = client.post(
        "/api/ai/generate-baseline",
        json={"parent_assessment": {"learnerId": "lrn-1", "gradeLevel": "3"}, "tenant_id": "t1"},
        headers=HEADERS,
    )
    assert res.status_code == 503, res.text
    detail = res.json()["detail"]
    assert detail["code"] == "review-queued" and detail["retryable"] is False
    assert detail["details"]["taskType"] == "assessment_generation"
    # the hosted cascade never saw the assessment; the advanced pool got one bounded retry
    assert hosted == [] and [m for m, _, _ in plane] == ["aivo-reasoner", "aivo-reasoner"]
    assert plane[0][1]["runtimeOptions"] == {"thinking": "thinking"}


def test_kill_switch_never_sends_tutor_chat_to_a_hosted_vendor(monkeypatch):
    # Model policy (owner, 2026-10-25): with the routed pools killed, tutor
    # chat falls to the AIVO-only plane ladder — never the hosted cascade.
    # Nothing self-hosted serving is the typed, retryable 503.
    monkeypatch.setenv(flags.KILL_ENV, "1")
    plane = _stub_plane(monkeypatch, {"aivo-tutor": [TUTOR_OK]})
    hosted = _stub_hosted(monkeypatch)
    client = _client(generate_mod.router)
    res = client.post(
        "/api/ai/tutor/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "lrn-1",
            "brain_context": {"tenant_id": "t1"},
            "messages": [{"role": "user", "content": "hi"}],
        },
        headers=HEADERS,
    )
    assert res.status_code == 503, res.text
    error = res.json()["detail"]["error"]
    assert error["code"] == "self_hosted_unavailable" and error["retryable"] is True
    assert plane == [] and hosted == []
