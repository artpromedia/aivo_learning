"""Tests for /internal/monitor/evaluate (Deliverable 1 — Monitor Agent in ai-svc)."""

from __future__ import annotations

import json
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from ai_svc.internal_secret import internal_sender_secret
from ai_svc.main import app


def _sample_request(shadow: bool = True) -> dict[str, Any]:
    return {
        "shadow": shadow,
        "learnerId": "00000000-0000-4000-8000-000000000101",
        "tenantId": "00000000-0000-4000-8000-000000000201",
        "allowedEvidenceIds": ["fnd-1", "ev-1"],
        "context": {
            "governedProfile": {"gradeLevel": "4", "gradeBand": "4", "deliveryLevel": "3"},
            "observedSkillStates": {
                "math.nf.1": {"p": 0.42, "n": 6, "trend": "declining", "barrier": 1}
            },
            "accessPlan": {"accommodations": {"readAloud": True}},
            "activeRelationships": [{"role": "parent"}, {"role": "teacher"}],
            "openFindings": [
                {
                    "id": "fnd-1",
                    "findingType": "sustained_regression",
                    "subjectKey": "math",
                    "skillId": "math.nf.1",
                    "confidence": 0.84,
                }
            ],
            "previousRecommendations": [],
            "observations": [
                {
                    "role": "caregiver",
                    "category": "Fatigue",
                    "notes": "After-school sessions showed fatigue.",
                }
            ],
        },
        "prompt": "Synthesize context.",
        "promptVersion": "monitor-agent-prompt-v1",
        "modelVersion": "monitor-agent-v1",
        "responseFormat": "json",
    }


def _svc_headers() -> dict[str, str]:
    return {"x-service-token": internal_sender_secret("INTERNAL_SERVICE_TOKEN")}


def _ai_headers() -> dict[str, str]:
    return {"X-Internal-Auth": internal_sender_secret("INTERNAL_AI_TOKEN")}


def test_monitor_evaluate_requires_internal_auth() -> None:
    client = TestClient(app)
    res_missing = client.post("/internal/monitor/evaluate", json=_sample_request())
    assert res_missing.status_code == 401

    res_wrong = client.post(
        "/internal/monitor/evaluate",
        headers={"x-service-token": "wrong-token"},
        json=_sample_request(),
    )
    assert res_wrong.status_code == 401


def test_monitor_evaluate_shadow_deterministic_fallback_without_model_weights(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("AIVO_MODEL_GATEWAY_URL", raising=False)
    monkeypatch.delenv("AIVO_KILL_MONITOR_AGENTIC_MODE", raising=False)

    client = TestClient(app)
    res = client.post(
        "/internal/monitor/evaluate",
        headers=_svc_headers(),
        json=_sample_request(shadow=True),
    )
    assert res.status_code == 200
    body = res.json()
    assert body["shadow"] is True
    assert body["servingMode"] == "deterministic_fallback"
    assert body["sideEffectsCommitted"] is False
    assert len(body["proposals"]) == 1
    assert body["output"]["proposals"] == body["proposals"]

    proposal = body["proposals"][0]
    assert proposal["learnerId"] == "00000000-0000-4000-8000-000000000101"
    assert proposal["tenantId"] == "00000000-0000-4000-8000-000000000201"
    assert set(proposal["evidenceIds"]).issubset({"fnd-1", "ev-1"})
    assert "caused by" not in proposal["explanation"].lower()


def test_monitor_evaluate_strict_input_schema_rejects_unknown_fields() -> None:
    client = TestClient(app)
    bad = _sample_request(shadow=True)
    bad["unexpectedField"] = "disallowed"
    res = client.post(
        "/internal/monitor/evaluate",
        headers=_ai_headers(),
        json=bad,
    )
    assert res.status_code == 422


def test_monitor_evaluate_rejects_hallucinated_model_citations_and_falls_back(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://self-hosted-gateway.internal")
    monkeypatch.setenv("AIVO_MONITOR_MODEL", "aivo-reasoner-8b")

    async def fake_post(self: httpx.AsyncClient, url: str, **kwargs: Any) -> httpx.Response:
        hallucinated = {
            "proposals": [
                {
                    "findingType": "explanation",
                    "learnerId": "00000000-0000-4000-8000-000000000101",
                    "tenantId": "00000000-0000-4000-8000-000000000201",
                    "subjectKey": "math",
                    "skillId": "math.nf.1",
                    "evidenceIds": ["hallucinated-id-999"],
                    "currentState": "p=0.4",
                    "priorState": "p=0.8",
                    "trend": "declining",
                    "confidence": 0.7,
                    "evidenceSufficiency": "adequate",
                    "conflicts": [],
                    "possibleContributingFactors": [],
                    "explanation": "Decline observed across sessions.",
                    "proposedAction": None,
                    "requiredAudience": ["parent", "teacher"],
                    "requiredApprovals": ["parent"],
                    "iepRelevant": False,
                    "expiresAt": None,
                    "modelVersion": "monitor-agent-v1",
                    "promptVersion": "monitor-agent-prompt-v1",
                    "policyVersion": "monitor-policy-v1",
                }
            ]
        }
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": json.dumps(hallucinated)}}]},
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)

    client = TestClient(app)
    res = client.post(
        "/internal/monitor/evaluate",
        headers=_svc_headers(),
        json=_sample_request(shadow=True),
    )
    assert res.status_code == 200
    body = res.json()
    assert body["servingMode"] == "deterministic_fallback"
    assert body["sideEffectsCommitted"] is False
    assert set(body["proposals"][0]["evidenceIds"]).issubset({"fnd-1", "ev-1"})


def test_monitor_evaluate_honors_kill_switch(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AIVO_KILL_MONITOR_AGENTIC_MODE", "true")
    client = TestClient(app)
    res = client.post(
        "/internal/monitor/evaluate",
        headers=_svc_headers(),
        json=_sample_request(shadow=False),
    )
    assert res.status_code == 200
    body = res.json()
    assert body["servingMode"] == "killed_fallback"
    assert body["proposals"] == []
    assert body["sideEffectsCommitted"] is False
