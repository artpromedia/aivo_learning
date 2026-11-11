"""IEP advisory requests versus the owned plane's admission limits.

Both IEP paths asked the gateway for 3,500 output tokens. model-serving-svc
admits 1,024 at its default limits (production sets no override), so every
AIVO model refused, ``try_self_hosted`` read each 422 as a fall-back, and the
routes answered a generic 503 with the plane up. Worse for the agent: its
prompt scaffold alone (system prompt + the closed-vocabulary OUTPUT SHAPE) is
larger than the plane's 8,192-byte input bound, so NO agent turn is
admissible at default limits whatever the output cap.

What these tests pin, driving the REAL gateway (``generate_completion`` →
``generate_completion_self_hosted``) and running every payload it builds
through model-serving-svc's own admission code (same harness as
test_chat_plane_admission.py):

* at DEFAULT limits neither path sends anything: each refuses up front with
  its own non-retryable code and sizes only;
* under a QUALIFIED profile (the gateway's limits raised, and ai-svc's twin
  bounds raised with them) every payload the routes build is admitted;
* the twins must move together — ai-svc's side alone is still refused by the
  plane, which is the point of calling it a qualification;
* both paths declare the IEP advisory use (``iep_adaptation``, high impact)
  and real-learner traffic, and never allow a hosted provider.

KNOWN GAP (pinned, not hidden): the agent prompt does not fit the default
input bound. Serving IEP agent turns from the owned plane therefore needs a
qualified gateway admission profile for this use — a gateway decision with
its own evidence, not a caller-side setting.
"""

from __future__ import annotations

import json

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.generate as generate_mod
import ai_svc.routes.iep_agent as iep_agent_mod
from ai_svc.contracts.iep_agent import ModelTurnRequest
from ai_svc.prompts.iep_agent_turn import build_iep_agent_turn_prompt
from ai_svc.routing import orchestrator as routing_orchestrator
from ai_svc.services import llm_gateway, self_hosted_route
from ai_svc.services.plane_limits import (
    PLANE_MAX_INPUT_BYTES,
    PLANE_MAX_OUTPUT_TOKENS,
    PLANE_PROMPT_BUDGET_BYTES,
    plane_prompt_bytes,
)

from .test_iep_agent_turn import REQUEST_BODY, VALID_CORE_RESULT
from .test_term_syllabus_plane_admission import plane_controls, plane_refusal

HEADERS = {"X-Internal-Auth": "dev-tutor-svc-internal"}
TENANT = "11111111-1111-1111-1111-111111111111"
AIVO_MODELS = ("aivo-tutor", "aivo-educore", "aivo-reasoner")
DRAFT_BODY = {
    "learner_id": "L1",
    "tenant_id": TENANT,
    "parent_assessment": {"functioningLevel": "SUPPORTED", "strengths": ["reading"], "concerns": ["attention"]},
}
#: A gateway profile qualified for IEP advisory (illustrative numbers — the
#: real ones come out of the gateway's qualification, not from this file).
QUALIFIED = {"max_input_tokens": 32_768, "max_output_tokens": 4_096, "max_context_tokens": 65_536}


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    for var in (
        "AIVO_SELF_HOSTED_FIRST",
        "AIVO_SELF_HOSTED_DEFAULT_MODEL",
        "AIVO_SELF_HOSTED_RETRY_SECONDS",
        "AIVO_SELF_HOSTED_TENANTS",
        "AIVO_SELF_HOSTED_ROLLOUT_PERCENT",
        "AIVO_LLM_REQUIRE_TENANT_BUDGET",
        "AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS",
        "AIVO_FEATURE_DUAL_MODEL_ROUTING",
        "AIVO_DUAL_MODEL_ROLLOUT_STAGE",
        "AI_MOCK",
        iep_agent_mod.MAX_OUTPUT_TOKENS_ENV,
        iep_agent_mod.PROMPT_BUDGET_BYTES_ENV,
        generate_mod.IEP_DRAFT_MAX_OUTPUT_TOKENS_ENV,
        generate_mod.IEP_DRAFT_PROMPT_BUDGET_BYTES_ENV,
    ):
        monkeypatch.delenv(var, raising=False)
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", ",".join(AIVO_MODELS))

    class _Ledger:
        async def check(self, _tenant_id):
            return None

        async def record(self, *_a, **_k):
            return None

    monkeypatch.setattr(llm_gateway, "get_ledger", _Ledger)

    async def _allowed(**_kwargs):
        return {"allowed": True}

    monkeypatch.setattr(generate_mod, "evaluate_responsible_ai", _allowed)
    monkeypatch.setattr(iep_agent_mod, "evaluate_responsible_ai", _allowed)
    self_hosted_route._reset_counters_for_tests()
    yield
    self_hosted_route._reset_counters_for_tests()


def _plane(monkeypatch, answer: str, **limit_overrides) -> list[tuple[str, dict, list[str]]]:
    """The plane seam: model-serving-svc admission on every payload, at the
    given limits; answers only what it admits (None = the 422)."""
    limits = plane_controls.TenantLimits(requests_per_minute=10_000, **limit_overrides)
    controller = plane_controls.AdmissionController(limits)
    seen: list[tuple[str, dict, list[str]]] = []

    async def seam(model_id, payload, tenant_id=None):
        assert model_id in AIVO_MODELS, model_id
        shape = _shape(payload, limits)
        decision = controller.admit("boundary-test", model_id, shape)
        reasons = [] if decision.admitted else [f"{decision.reason}:{decision.detail}"]
        seen.append((model_id, payload, reasons))
        if reasons:
            return None
        return {"output": {"text": answer}, "deploymentId": "dep", "stage": "production", "artifactDigest": "sha256:abc"}

    monkeypatch.setattr(llm_gateway, "try_self_hosted", seam)
    monkeypatch.setattr(routing_orchestrator, "try_self_hosted", seam)
    return seen


def _shape(payload: dict, limits):
    from .test_term_syllabus_plane_admission import plane_admission

    raw = json.dumps(payload).encode("utf-8")
    measure = plane_admission.measure_body(raw, payload, limits)
    assert plane_admission.structural_rejection(measure) is None
    return plane_admission.request_shape(measure, payload, limits)


def _client(router) -> TestClient:
    app = FastAPI()
    app.include_router(router)
    return TestClient(app, headers=HEADERS)


def _mock_draft() -> dict:
    """A draft that satisfies the route's own validator (the AI_MOCK payload)."""
    import os

    os.environ["AI_MOCK"] = "1"
    try:
        res = _client(generate_mod.router).post("/api/ai/iep/draft", json=DRAFT_BODY)
    finally:
        os.environ.pop("AI_MOCK", None)
    assert res.status_code == 200, res.text
    return res.json()["draft"]


# ── the mirrors and the controls ──────────────────────────────────────────


def test_the_mirrored_bounds_are_the_planes_defaults():
    limits = plane_controls.TenantLimits()
    assert limits.max_output_tokens == PLANE_MAX_OUTPUT_TOKENS == 1024
    assert limits.max_input_tokens == PLANE_MAX_INPUT_BYTES == 8192
    assert PLANE_PROMPT_BUDGET_BYTES < PLANE_MAX_INPUT_BYTES


def test_control_what_both_iep_paths_used_to_ask_for_is_refused():
    reasons = plane_refusal({"prompt": "x", "maxNewTokens": 3500, "temperature": 0.3})
    assert any(r.startswith("output-tokens-exceeded") for r in reasons), reasons


def test_known_gap_the_agent_prompt_scaffold_alone_exceeds_the_default_input_bound():
    request = ModelTurnRequest.model_validate({**REQUEST_BODY, "evidence": [], "facts": [], "input": "x"})
    system_prompt, user_prompt = build_iep_agent_turn_prompt(request)
    scaffold = plane_prompt_bytes(system_prompt, user_prompt)
    # No evidence, no facts, a one-character request — and still too large.
    assert scaffold > PLANE_PROMPT_BUDGET_BYTES, scaffold
    reasons = plane_refusal({"prompt": f"{system_prompt}\n\n{user_prompt}", "maxNewTokens": PLANE_MAX_OUTPUT_TOKENS})
    assert any(r.startswith("input-tokens-exceeded") for r in reasons), reasons


# ── default limits: refuse up front, send nothing ─────────────────────────


def test_default_limits_the_agent_turn_sends_nothing_and_says_why(monkeypatch):
    seen = _plane(monkeypatch, json.dumps(VALID_CORE_RESULT))
    res = _client(iep_agent_mod.router).post("/api/ai/iep-agent/turn", json=REQUEST_BODY)
    assert res.status_code == 503, res.text
    error = res.json()["detail"]["error"]
    assert (error["code"], error["retryable"]) == ("owned-plane-input-exceeded", False)
    assert seen == []


def test_default_limits_the_draft_sends_nothing_and_says_why(monkeypatch):
    seen = _plane(monkeypatch, "{}")
    res = _client(generate_mod.router).post("/api/ai/iep/draft", json=DRAFT_BODY)
    assert res.status_code == 503, res.text
    error = res.json()["detail"]["error"]
    assert (error["code"], error["retryable"]) == ("owned-plane-output-exceeded", False)
    assert error["details"] == {"useCase": "iep_draft", "requiredOutputTokens": 3500, "outputTokenBound": 1024}
    assert seen == []


# ── a qualified profile: everything the routes build is admitted ──────────


def test_qualified_profile_the_agent_turn_is_admitted_and_served(monkeypatch):
    monkeypatch.setenv(iep_agent_mod.PROMPT_BUDGET_BYTES_ENV, str(QUALIFIED["max_input_tokens"] - 512))
    seen = _plane(monkeypatch, json.dumps(VALID_CORE_RESULT), **QUALIFIED)
    res = _client(iep_agent_mod.router).post("/api/ai/iep-agent/turn", json=REQUEST_BODY)
    assert res.status_code == 200, res.text
    assert [reasons for _m, _p, reasons in seen] == [[]]
    model, payload, _ = seen[0]
    # Output stays at the default cap unless ITS twin is raised too.
    assert payload["maxNewTokens"] == PLANE_MAX_OUTPUT_TOKENS
    assert payload["trafficDataClass"] == "real_learner"
    body = res.json()
    # Served identity is the plane's, stamped by the route — never the model's own claim.
    assert body["model"] == model
    assert body["hostingMode"] == "self_hosted"


def test_qualified_profile_the_draft_is_admitted_and_served(monkeypatch):
    draft = _mock_draft()
    monkeypatch.setenv(generate_mod.IEP_DRAFT_MAX_OUTPUT_TOKENS_ENV, str(QUALIFIED["max_output_tokens"]))
    seen = _plane(monkeypatch, json.dumps(draft), **QUALIFIED)
    res = _client(generate_mod.router).post("/api/ai/iep/draft", json=DRAFT_BODY)
    assert res.status_code == 200, res.text
    assert [reasons for _m, _p, reasons in seen] == [[]]
    assert seen[0][1]["maxNewTokens"] == generate_mod.IEP_DRAFT_OUTPUT_TOKENS
    assert seen[0][1]["trafficDataClass"] == "real_learner"
    assert len(res.json()["draft"]["goals"]) >= 3


def test_the_twins_move_together_raising_only_the_callers_side_is_still_refused_by_the_plane(monkeypatch):
    # ai-svc told it may send a large agent prompt and a 3,500-token draft,
    # while the gateway still runs its DEFAULT limits: the plane refuses, and
    # with no hosted path the routes answer the availability code.
    monkeypatch.setenv(iep_agent_mod.PROMPT_BUDGET_BYTES_ENV, "65536")
    monkeypatch.setenv(generate_mod.IEP_DRAFT_MAX_OUTPUT_TOKENS_ENV, "4096")
    seen = _plane(monkeypatch, json.dumps(VALID_CORE_RESULT))
    agent = _client(iep_agent_mod.router).post("/api/ai/iep-agent/turn", json=REQUEST_BODY)
    draft = _client(generate_mod.router).post("/api/ai/iep/draft", json=DRAFT_BODY)
    assert agent.status_code == 503 and agent.json()["detail"]["error"]["code"] == "self_hosted_unavailable"
    assert draft.status_code == 503 and draft.json()["detail"]["error"]["code"] == "self_hosted_unavailable"
    assert seen and all(reasons for _m, _p, reasons in seen)
    assert {r.split(":")[0] for _m, _p, reasons in seen for r in reasons} == {"input-tokens-exceeded", "output-tokens-exceeded"}


# ── deliberate routing, never a hosted provider ───────────────────────────


@pytest.mark.parametrize("path", ["agent", "draft"])
def test_both_paths_declare_the_iep_advisory_use_and_forbid_a_hosted_provider(monkeypatch, path):
    captured = {}

    async def fake_generate_completion(**kwargs):
        captured.update(kwargs)
        raise llm_gateway.SelfHostedUnavailable(task_type="iep_adaptation")

    if path == "agent":
        monkeypatch.setenv(iep_agent_mod.PROMPT_BUDGET_BYTES_ENV, "65536")
        monkeypatch.setattr(iep_agent_mod, "generate_completion", fake_generate_completion)
        res = _client(iep_agent_mod.router).post("/api/ai/iep-agent/turn", json=REQUEST_BODY)
    else:
        monkeypatch.setenv(generate_mod.IEP_DRAFT_MAX_OUTPUT_TOKENS_ENV, "4096")
        monkeypatch.setattr(generate_mod, "generate_completion", fake_generate_completion)
        res = _client(generate_mod.router).post("/api/ai/iep/draft", json=DRAFT_BODY)
    assert res.status_code == 503, res.text
    assert captured["hosted_allowed"] is False
    signals = captured["routing"].signals
    assert (signals.task_type, signals.high_impact_iep, signals.latency_sensitive) == ("iep_adaptation", True, False)
    assert captured["routing"].is_staff is False
    assert captured["routing"].is_synthetic is False
    assert captured["routing"].use_family_contract is False
    # High impact: the policy never makes this task eligible for the hosted fallback.
    from ai_svc.routing.taxonomy import HIGH_IMPACT_TASKS, MANDATORY_ADVANCED_TASKS

    assert signals.task_type in HIGH_IMPACT_TASKS
    assert signals.task_type in MANDATORY_ADVANCED_TASKS
