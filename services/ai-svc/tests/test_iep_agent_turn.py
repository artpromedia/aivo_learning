"""POST /api/ai/iep-agent/turn — the stateless IEP Agent model turn.

Mirrors tests/test_iep_draft_snapshot_contract.py's TestClient pattern:
build a standalone FastAPI app around just this router, monkeypatch
``generate_completion`` on the route module (not the gateway module) so no
outbound LLM call is ever made, and assert on the HTTP-level contract.

Covers:
  - happy path: a valid ModelTurnResult round-trips with the serving
    identity stamped by the route, not the model's own JSON
  - a citation-free material segment is passed through unmodified — ai-svc
    does not enforce the citation gate, iep-svc does
  - invalid output retries once with the validation issues fed back, then
    502s with the iep-agent-invalid-output envelope
  - a refusal-shaped result round-trips (code / decidingBody /
    legitimatePath intact)
  - missing/invalid internal auth is rejected
  - a per-tenant budget-exhausted call surfaces as 429 quota-exhausted
"""
from __future__ import annotations

import asyncio
import json
import time

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.iep_agent as iep_agent_mod
from ai_svc.routing.errors import HighImpactReviewQueued, SelfHostedUnavailable
from ai_svc.services.budget_caps import BudgetExceeded
from ai_svc.services.plane_limits import PLANE_MAX_OUTPUT_TOKENS

DEV_TOKEN = "dev-tutor-svc-internal"

TENANT_ID = "11111111-1111-1111-1111-111111111111"
DISTRICT_ID = "22222222-2222-2222-2222-222222222222"
SCHOOL_ID = "33333333-3333-3333-3333-333333333333"
LEARNER_ID = "44444444-4444-4444-4444-444444444444"
PLAN_ID = "55555555-5555-5555-5555-555555555555"
BASE_VERSION_ID = "66666666-6666-6666-6666-666666666666"
ACTIVE_VERSION_ID = "77777777-7777-7777-7777-777777777777"
EVIDENCE_ID = "88888888-8888-8888-8888-888888888888"

ENVELOPE = {
    "tenantId": TENANT_ID,
    "districtId": DISTRICT_ID,
    "schoolId": SCHOOL_ID,
    "learnerId": LEARNER_ID,
    "audience": "case_manager",
    "mode": "progress_review",
    "planId": PLAN_ID,
    "baseVersionId": BASE_VERSION_ID,
    "activeVersionId": ACTIVE_VERSION_ID,
    "agentProfileVersion": "agent-profile/1.0.0",
    "promptVersion": "iep-agent-turn/2026-08-13.1",
    "model": "unspecified",
    "modelVersion": "unspecified",
    "deploymentId": "unspecified",
    "hostingMode": "hosted",
    "contractsVersion": "1.0.0",
    "dataFreshAsOf": "2026-08-13T12:00:00Z",
    "correlationId": "corr-1",
}

REQUEST_BODY = {
    "envelope": ENVELOPE,
    "mode": "progress_review",
    "audience": "case_manager",
    "input": "Summarize progress toward the reading fluency goal.",
    "evidence": [
        {
            "id": EVIDENCE_ID,
            "kind": "goal_observation",
            "label": "Reading fluency probe 2026-03-02",
            "content": "62 words per minute at 91% accuracy on 2026-03-02.",
        }
    ],
    "facts": [
        {"id": "goal-target", "label": "Goal target", "value": "80 wpm at 95% accuracy"},
    ],
    "allowedActions": [
        "summarize_progress",
        "identify_conflict",
        "request_additional_evidence",
        "abstain",
    ],
    "refusalCodes": [
        "POL-IDEA-ELIG",
        "POL-IDEA-DX",
        "POL-IDEA-PLACE",
        "POL-IDEA-SERVICE",
        "POL-IDEA-COMPLY",
        "POL-IDEA-TEAM",
        "POL-LEGAL-ADVICE",
        "POL-PRESSURE",
    ],
}

VALID_CORE_RESULT = {
    "action": "summarize_progress",
    "answer": [
        {
            "text": "The learner read at 62 wpm with 91% accuracy on the March probe.",
            "label": "verified",
            "cites": [{"evidenceId": EVIDENCE_ID, "kind": "goal_observation", "anchor": "probe-2026-03-02"}],
            "material": True,
        }
    ],
    "sufficiency": "One recent probe is available; a trend needs at least two more data points.",
    "missing": ["a second and third recent fluency probe to establish a trend"],
    "conflicts": [],
    "refusal": None,
    "proposal": None,
    "reasonCodes": ["RC-INSUFFICIENT-OBSERVATIONS"],
}


@pytest.fixture(autouse=True)
def _qualified_iep_profile(monkeypatch):
    """These suites exercise the route's CONTRACT (parsing, repair, identity
    stamping) with the model call stubbed. They run under a qualified IEP
    admission profile, because at the plane's DEFAULT limits even this
    minimal request is too large to admit — that behaviour has its own
    cases in TestOwnedPlaneBounds below and in test_iep_plane_admission.py."""
    monkeypatch.setenv(iep_agent_mod.PROMPT_BUDGET_BYTES_ENV, "65536")


def _app() -> FastAPI:
    app = FastAPI()
    app.include_router(iep_agent_mod.router)
    return app


def _client() -> TestClient:
    return TestClient(_app(), headers={"X-Internal-Auth": DEV_TOKEN})


def _fake_completion(content: dict | str, **overrides) -> dict:
    base = {
        "content": content if isinstance(content, str) else json.dumps(content),
        "model": "anthropic/claude-opus-5",
        "prompt_tokens": 120,
        "completion_tokens": 80,
        "self_hosted": False,
    }
    base.update(overrides)
    return base


class TestHappyPath:
    def test_valid_result_round_trips_with_stamped_identity(self, monkeypatch):
        monkeypatch.delenv("AIVO_DEPLOYMENT_ID", raising=False)
        calls = []

        async def fake_generate_completion(**kwargs):
            calls.append(kwargs)
            return _fake_completion(VALID_CORE_RESULT)

        monkeypatch.setattr(iep_agent_mod, "generate_completion", fake_generate_completion)

        res = _client().post("/api/ai/iep-agent/turn", json=REQUEST_BODY)
        assert res.status_code == 200
        body = res.json()

        # Model-facing fields pass through untouched.
        assert body["action"] == "summarize_progress"
        assert body["answer"][0]["text"] == VALID_CORE_RESULT["answer"][0]["text"]
        assert body["answer"][0]["cites"][0]["evidenceId"] == EVIDENCE_ID
        assert body["missing"] == VALID_CORE_RESULT["missing"]
        assert body["refusal"] is None
        assert body["proposal"] is None

        # Serving identity is stamped by the route from the completion, not
        # supplied by the model's own JSON (VALID_CORE_RESULT has none).
        assert body["model"] == "anthropic/claude-opus-5"
        assert body["modelVersion"] == "anthropic/claude-opus-5"
        assert body["hostingMode"] == "hosted"
        assert body["promptVersion"] == "iep-agent-turn/2026-08-13.1"
        assert body["deploymentId"] == "deployment-id-unset"

        assert len(calls) == 1
        assert calls[0]["tenant_id"] == TENANT_ID

    def test_self_hosted_completion_stamps_artifact_digest_as_version(self, monkeypatch):
        async def fake_generate_completion(**kwargs):
            return _fake_completion(
                VALID_CORE_RESULT,
                model="aivo-educore-8b",
                self_hosted=True,
                deployment_id="dep-42",
                artifact_digest="sha256:" + "a" * 64,
            )

        monkeypatch.setattr(iep_agent_mod, "generate_completion", fake_generate_completion)

        res = _client().post("/api/ai/iep-agent/turn", json=REQUEST_BODY)
        assert res.status_code == 200
        body = res.json()
        assert body["hostingMode"] == "self_hosted"
        assert body["model"] == "aivo-educore-8b"
        assert body["modelVersion"] == "sha256:" + "a" * 64
        assert body["deploymentId"] == "dep-42"


class TestCitationGateNotEnforced:
    def test_uncited_material_segment_still_passes_through(self, monkeypatch):
        """ai-svc does not run the citation gate — iep-svc does. A material
        segment with zero cites must still be returned as-is, not rejected
        or silently patched up."""
        uncited = {
            **VALID_CORE_RESULT,
            "answer": [
                {
                    "text": "The learner is making progress toward the goal.",
                    "label": "ai_summary",
                    "cites": [],
                    "material": True,
                }
            ],
        }

        async def fake_generate_completion(**kwargs):
            return _fake_completion(uncited)

        monkeypatch.setattr(iep_agent_mod, "generate_completion", fake_generate_completion)

        res = _client().post("/api/ai/iep-agent/turn", json=REQUEST_BODY)
        assert res.status_code == 200
        body = res.json()
        assert body["answer"][0]["material"] is True
        assert body["answer"][0]["cites"] == []


class TestInvalidOutputRepair:
    def test_invalid_output_retries_once_then_502s(self, monkeypatch):
        calls = []

        async def fake_generate_completion(**kwargs):
            calls.append(kwargs)
            # Missing every required field — always invalid.
            return _fake_completion("{}")

        monkeypatch.setattr(iep_agent_mod, "generate_completion", fake_generate_completion)

        res = _client().post("/api/ai/iep-agent/turn", json=REQUEST_BODY)
        assert res.status_code == 502
        detail = res.json()["detail"]
        assert detail["error"]["code"] == "iep-agent-invalid-output"
        assert detail["error"]["retryable"] is False
        assert len(detail["error"]["details"]["errors"]) > 0

        # Exactly one repair attempt — the first call plus one retry.
        assert len(calls) == 2
        # The retry's prompt carries the repair feedback.
        assert "REPAIR REQUEST" in calls[1]["user_prompt"]

    def test_repair_succeeds_on_second_attempt(self, monkeypatch):
        calls = []

        async def fake_generate_completion(**kwargs):
            calls.append(kwargs)
            if len(calls) == 1:
                return _fake_completion("{}")
            return _fake_completion(VALID_CORE_RESULT)

        monkeypatch.setattr(iep_agent_mod, "generate_completion", fake_generate_completion)

        res = _client().post("/api/ai/iep-agent/turn", json=REQUEST_BODY)
        assert res.status_code == 200
        assert len(calls) == 2
        assert res.json()["action"] == "summarize_progress"


class TestRefusalRoundTrip:
    def test_refusal_shaped_result_round_trips(self, monkeypatch):
        refusal_result = {
            "action": "abstain",
            "answer": [],
            "sufficiency": "Not applicable — this request asks for a reserved decision.",
            "missing": [],
            "conflicts": [],
            "refusal": {
                "code": "POL-IDEA-ELIG",
                "message": "Eligibility determinations are made by the qualified evaluation team, not this assistant.",
                "decidingBody": "the IEP team at a properly convened eligibility meeting",
                "legitimatePath": "request a formal evaluation through the case manager",
            },
            "proposal": None,
            "reasonCodes": ["RC-HUMAN-DECISION-REQUIRED"],
        }

        async def fake_generate_completion(**kwargs):
            return _fake_completion(refusal_result)

        monkeypatch.setattr(iep_agent_mod, "generate_completion", fake_generate_completion)

        res = _client().post("/api/ai/iep-agent/turn", json=REQUEST_BODY)
        assert res.status_code == 200
        body = res.json()
        assert body["action"] == "abstain"
        assert body["proposal"] is None
        assert body["refusal"]["code"] == "POL-IDEA-ELIG"
        assert body["refusal"]["decidingBody"] == refusal_result["refusal"]["decidingBody"]
        assert body["refusal"]["legitimatePath"] == refusal_result["refusal"]["legitimatePath"]


class TestAuth:
    def test_missing_internal_auth_is_rejected(self):
        app = _app()
        client = TestClient(app)  # no X-Internal-Auth header
        res = client.post("/api/ai/iep-agent/turn", json=REQUEST_BODY)
        assert res.status_code == 401

    def test_wrong_internal_auth_is_rejected(self):
        app = _app()
        client = TestClient(app, headers={"X-Internal-Auth": "not-the-token"})
        res = client.post("/api/ai/iep-agent/turn", json=REQUEST_BODY)
        assert res.status_code == 401


class TestBudgetExhausted:
    def test_budget_exceeded_surfaces_as_429(self, monkeypatch):
        async def fake_generate_completion(**kwargs):
            raise BudgetExceeded(TENANT_ID, spend_cents=9000, cap_cents=8000)

        monkeypatch.setattr(iep_agent_mod, "generate_completion", fake_generate_completion)

        res = _client().post("/api/ai/iep-agent/turn", json=REQUEST_BODY)
        assert res.status_code == 429
        detail = res.json()["detail"]
        assert detail["error"]["code"] == "quota-exhausted"
        assert detail["error"]["details"]["tenantId"] == TENANT_ID


class TestOwnedPlaneBounds:
    """The turn is sized to what the owned plane admits, declared as an IEP
    advisory use, and never eligible for a hosted provider."""

    def test_default_bounds_refuse_before_any_model_call(self, monkeypatch):
        # No qualified profile: the plane's default input bound applies, and
        # this (minimal) request does not fit it. The route says so — a
        # distinct, non-retryable code — instead of asking three deployments
        # to refuse it and reporting an outage.
        monkeypatch.delenv(iep_agent_mod.PROMPT_BUDGET_BYTES_ENV, raising=False)
        calls = []

        async def fake_generate_completion(**kwargs):
            calls.append(kwargs)
            return _fake_completion(VALID_CORE_RESULT)

        monkeypatch.setattr(iep_agent_mod, "generate_completion", fake_generate_completion)
        res = _client().post("/api/ai/iep-agent/turn", json=REQUEST_BODY)
        assert res.status_code == 503, res.text
        error = res.json()["detail"]["error"]
        assert error["code"] == "owned-plane-input-exceeded"
        assert error["retryable"] is False
        assert error["details"]["useCase"] == "iep_agent_turn"
        assert error["details"]["promptBytes"] > error["details"]["promptBudgetBytes"]
        assert calls == []
        # Sizes only — never prompt content.
        assert REQUEST_BODY["input"] not in res.text

    def test_the_call_is_capped_routed_as_iep_advisory_and_never_hosted(self, monkeypatch):
        seen = {}

        async def fake_generate_completion(**kwargs):
            seen.update(kwargs)
            return _fake_completion(VALID_CORE_RESULT)

        monkeypatch.setattr(iep_agent_mod, "generate_completion", fake_generate_completion)
        res = _client().post("/api/ai/iep-agent/turn", json=REQUEST_BODY)
        assert res.status_code == 200, res.text
        assert seen["max_tokens"] == PLANE_MAX_OUTPUT_TOKENS == 1024
        assert seen["hosted_allowed"] is False
        signals = seen["routing"].signals
        assert signals.task_type == "iep_adaptation"
        assert signals.high_impact_iep is True
        assert signals.structured_output is True
        assert signals.latency_sensitive is False
        # Real IEP traffic is never enrolled in the internal-evaluation cohort.
        assert seen["routing"].is_staff is False
        assert seen["routing"].is_synthetic is False
        # The caller owns the reply contract; the route's parser validates it.
        assert seen["routing"].use_family_contract is False
        parsed, issues = seen["routing"].response_validator(json.dumps(VALID_CORE_RESULT))
        assert parsed is not None and issues == []

    def test_a_qualified_output_bound_is_honoured_and_a_bad_one_never_widens(self, monkeypatch):
        seen = []

        async def fake_generate_completion(**kwargs):
            seen.append(kwargs["max_tokens"])
            return _fake_completion(VALID_CORE_RESULT)

        monkeypatch.setattr(iep_agent_mod, "generate_completion", fake_generate_completion)
        for raw in ("2048", "not-a-number", "0", "-5", "999999999"):
            monkeypatch.setenv(iep_agent_mod.MAX_OUTPUT_TOKENS_ENV, raw)
            assert _client().post("/api/ai/iep-agent/turn", json=REQUEST_BODY).status_code == 200
        assert seen == [2048, 1024, 1024, 1024, 1024]


class TestFailureAttribution:
    """Each cause keeps its own code — the caller never has to guess between
    an outage, a policy outcome and a request that ran out of time."""

    def _post(self, monkeypatch, exc, headers=None):
        async def fake_generate_completion(**kwargs):
            raise exc

        monkeypatch.setattr(iep_agent_mod, "generate_completion", fake_generate_completion)
        return _client().post("/api/ai/iep-agent/turn", json=REQUEST_BODY, headers=headers or {})

    def test_no_owned_deployment_available(self, monkeypatch):
        res = self._post(monkeypatch, SelfHostedUnavailable(task_type="iep_adaptation", attempted=[{"model": "aivo-reasoner", "outcome": "skipped_breaker"}]))
        assert res.status_code == 503
        error = res.json()["detail"]["error"]
        assert error["code"] == "self_hosted_unavailable"
        assert error["retryable"] is True

    def test_high_impact_turn_queued_for_human_review_is_terminal(self, monkeypatch):
        res = self._post(monkeypatch, HighImpactReviewQueued(task_type="iep_adaptation", review_id="rev-1", reason_codes=["high_impact_iep"]))
        assert res.status_code == 503
        error = res.json()["detail"]["error"]
        assert error["code"] == "review-queued"
        assert error["retryable"] is False
        assert error["details"]["reviewId"] == "rev-1"

    def test_any_other_failure_is_a_dependency_outage_with_its_stage(self, monkeypatch):
        res = self._post(monkeypatch, RuntimeError("connection reset"))
        assert res.status_code == 503
        error = res.json()["detail"]["error"]
        assert error["code"] == "dependency-unavailable"
        assert error["details"] == {"stage": "first_attempt"}
        # The exception TYPE is named; its message (which may carry content) is not.
        assert "connection reset" not in res.text


class TestCallerDeadline:
    def test_the_turn_is_cancelled_when_the_callers_budget_runs_out(self, monkeypatch):
        state = {"cancelled": False, "calls": 0}

        async def slow_generate_completion(**kwargs):
            state["calls"] += 1
            try:
                await asyncio.sleep(30)
            except asyncio.CancelledError:
                state["cancelled"] = True
                raise
            return _fake_completion(VALID_CORE_RESULT)

        monkeypatch.setattr(iep_agent_mod, "generate_completion", slow_generate_completion)
        started = time.perf_counter()
        res = _client().post("/api/ai/iep-agent/turn", json=REQUEST_BODY, headers={iep_agent_mod.DEADLINE_HEADER: "800"})
        elapsed = time.perf_counter() - started
        assert res.status_code == 504, res.text
        error = res.json()["detail"]["error"]
        assert error["code"] == "deadline-exceeded"
        assert error["details"]["stage"] == "first_attempt"
        # 800 ms budget less the 500 ms answer margin; nowhere near the 30 s the model wanted.
        assert elapsed < 5
        assert state == {"cancelled": True, "calls": 1}

    def test_no_repair_is_started_without_time_to_finish_it(self, monkeypatch):
        calls = []

        async def fake_generate_completion(**kwargs):
            calls.append(kwargs["user_prompt"])
            return _fake_completion("this is not json")

        monkeypatch.setattr(iep_agent_mod, "generate_completion", fake_generate_completion)
        # 1.5 s budget (2 s header less the margin) is under the 2 s a repair needs.
        res = _client().post("/api/ai/iep-agent/turn", json=REQUEST_BODY, headers={iep_agent_mod.DEADLINE_HEADER: "2000"})
        assert res.status_code == 502, res.text
        assert res.json()["detail"]["error"]["code"] == "iep-agent-invalid-output"
        assert len(calls) == 1

    def test_an_already_expired_budget_makes_no_model_call(self, monkeypatch):
        calls = []

        async def fake_generate_completion(**kwargs):
            calls.append(1)
            return _fake_completion(VALID_CORE_RESULT)

        monkeypatch.setattr(iep_agent_mod, "generate_completion", fake_generate_completion)
        res = _client().post("/api/ai/iep-agent/turn", json=REQUEST_BODY, headers={iep_agent_mod.DEADLINE_HEADER: "300"})
        assert res.status_code == 504, res.text
        assert calls == []

    def test_a_malformed_deadline_header_falls_back_to_the_routes_own_ceiling(self, monkeypatch):
        async def fake_generate_completion(**kwargs):
            return _fake_completion(VALID_CORE_RESULT)

        monkeypatch.setattr(iep_agent_mod, "generate_completion", fake_generate_completion)
        res = _client().post("/api/ai/iep-agent/turn", json=REQUEST_BODY, headers={iep_agent_mod.DEADLINE_HEADER: "soon"})
        assert res.status_code == 200, res.text

