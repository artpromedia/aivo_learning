"""DV1-1: real /generate route requests the responsible-AI verdict in block mode."""

from __future__ import annotations

import json
from pathlib import Path

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.generate as generate_mod

FIXTURE = json.loads(
    (
        Path(__file__).resolve().parents[3]
        / "services/responsible-ai-svc/src/__tests__/fixtures/generate-support-profiles.json"
    ).read_text(encoding="utf-8")
)
PROFILES = FIXTURE["profiles"]
HEADERS = {"X-Internal-Auth": "dev-tutor-svc-internal"}


def _generate_request(profile: dict) -> dict:
    request = profile["request"]
    summary = request["learnerProfileSummary"]
    output = request["output"]
    return {
        "subject": output["subject"],
        "topic": output["topic"],
        "grade_target": "4",
        "delivery_level": "4",
        "functioning_level": summary["functioningLevel"],
        "content_type": "LESSON",
        "brain_context": {
            "learner_id": request["learnerId"],
            "active_accommodations": summary["accommodations"],
        },
    }


def _client(monkeypatch, verdict: dict):
    calls: dict = {"model": 0, "rai": []}
    content = PROFILES[0]["request"]["output"]["content"]

    async def stub_completion(**kwargs) -> dict:
        calls["model"] += 1
        return {
            "content": content,
            "model": "stub-generation",
            "prompt_tokens": 11,
            "completion_tokens": 7,
            "receipt_id": "receipt-support-profiles",
        }

    def transport(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/api/responsible-ai/evaluate"
        calls["rai"].append(json.loads(request.content))
        return httpx.Response(200, json=verdict)

    real_init = httpx.AsyncClient.__init__

    def _wrapped(self, *args, **kwargs) -> None:
        kwargs["transport"] = httpx.MockTransport(transport)
        real_init(self, *args, **kwargs)

    async def stub_audit(**_kwargs) -> None:
        return None

    monkeypatch.setenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", "true")
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "unit-token")
    monkeypatch.setattr(httpx.AsyncClient, "__init__", _wrapped)
    monkeypatch.setattr(generate_mod, "generate_completion", stub_completion)
    monkeypatch.setattr(generate_mod, "emit_ai_audit", stub_audit)

    app = FastAPI()
    app.include_router(generate_mod.router)
    return TestClient(app, headers=HEADERS), calls


@pytest.mark.parametrize("profile", PROFILES, ids=lambda profile: profile["name"])
def test_generate_sends_each_support_profile_to_the_real_responsible_ai_client(monkeypatch, profile):
    allowed = {
        "allowed": True,
        "severity": "none",
        "violations": [],
        "recommendedAction": "allow",
    }

    client, calls = _client(monkeypatch, allowed)
    response = client.post("/api/ai/generate", json=_generate_request(profile))

    assert response.status_code == 200, f"{profile['name']}: {response.text}"
    assert response.json()["content"] == profile["request"]["output"]["content"]
    assert calls["model"] == 1
    assert calls["rai"] == [profile["request"]]


def test_generate_refuses_when_responsible_ai_denies(monkeypatch):
    denied = {
        "allowed": False,
        "severity": "critical",
        "violations": [{"code": "hallucinated_profile_fact", "message": "blocked"}],
        "recommendedAction": "escalate",
    }
    client, calls = _client(monkeypatch, denied)

    response = client.post("/api/ai/generate", json=_generate_request(PROFILES[0]))

    assert response.status_code == 503
    assert response.json()["detail"]["error"]["code"] == "safety_denied"
    assert calls["rai"][0]["policyMode"] == "block"
