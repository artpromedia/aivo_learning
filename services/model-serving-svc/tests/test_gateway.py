"""Gateway behavior against the real registry (DATABASE_URL required):
registration transitions, honest unavailable envelopes, kill switch.
No mock inference exists to test — that is the point.
"""
import os
import uuid

import pytest
from fastapi.testclient import TestClient

pytestmark = pytest.mark.skipif(
    not os.environ.get("DATABASE_URL"), reason="DATABASE_URL required (registry-backed tests)"
)

TOKEN = {"x-service-token": "test-token"}


@pytest.fixture(autouse=True)
def _token_env(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")


@pytest.fixture()
def client():
    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


def _binding(model_id="aivo-embed", stage="production", **overrides):
    base = {
        "deploymentId": f"dep_{uuid.uuid4().hex[:12]}",
        "modelId": model_id,
        "modelVersion": "1.0.0",
        "artifactDigest": "sha256:" + "b" * 64,
        "stage": stage,
        "gatewayRoute": f"model-serving-svc:/v1/{model_id}/invoke",
        "activatedAt": "2026-08-01T00:00:00Z",
        "rollbackDeploymentId": "dep_prior",
        "scorecard": {
            "scorecardId": f"sc_{uuid.uuid4().hex[:8]}",
            "modelId": model_id,
            "modelVersion": "1.0.0",
            "evaluatedAt": "2026-07-01T00:00:00Z",
            "dataOrigin": "real",
            "datasetManifestIds": ["dsm_1"],
        },
    }
    base.update(overrides)
    return base


def test_registration_requires_token(client):
    res = client.post("/api/model-serving/internal/deployments", json=_binding())
    assert res.status_code == 401


def test_violating_binding_refused_with_full_issue_list(client):
    bad = _binding()
    bad["scorecard"]["dataOrigin"] = "synthetic"
    bad.pop("rollbackDeploymentId")
    res = client.post("/api/model-serving/internal/deployments", json=bad, headers=TOKEN)
    assert res.status_code == 422
    issues = res.json()["detail"]["issues"]
    assert "traffic-stage-requires-real-scorecard" in issues
    assert "traffic-stage-requires-rollback-target" in issues


def test_registration_deactivates_previous_and_lists(client):
    first = _binding()
    second = _binding()
    r1 = client.post("/api/model-serving/internal/deployments", json=first, headers=TOKEN)
    assert r1.status_code == 200, r1.text
    r2 = client.post("/api/model-serving/internal/deployments", json=second, headers=TOKEN)
    assert r2.status_code == 200, r2.text
    assert r2.json()["deactivatedPrevious"] == first["deploymentId"]
    listed = client.get(
        "/api/model-serving/deployments",
        params={"modelId": "aivo-embed", "active": True},
    ).json()["deployments"]
    active_ids = {d["deployment_id"] for d in listed}
    assert second["deploymentId"] in active_ids
    assert first["deploymentId"] not in active_ids


def test_invoke_without_runtime_is_honestly_unavailable(client, monkeypatch):
    monkeypatch.delenv("AIVO_MODEL_RUNTIME_AIVO_EMBED_URL", raising=False)
    binding = _binding()
    client.post("/api/model-serving/internal/deployments", json=binding, headers=TOKEN)
    res = client.post("/api/model-serving/v1/aivo-embed/invoke", json={"input": "x"}, headers=TOKEN)
    assert res.status_code == 503
    envelope = res.json()["unavailable"]
    assert envelope["state"] == "unavailable"
    assert any(code.startswith("runtime-unconfigured") for code in envelope["reasonCodes"])
    assert envelope["fallback"] == "none"


def test_invoke_without_any_deployment_is_honestly_unavailable(client):
    res = client.post("/api/model-serving/v1/aivo-vision/invoke", json={}, headers=TOKEN)
    assert res.status_code == 503
    codes = res.json()["unavailable"]["reasonCodes"]
    assert any(code.startswith("no-active-traffic-deployment") for code in codes)


def test_kill_switch_wins(client, monkeypatch):
    monkeypatch.setenv("AIVO_MODEL_KILL_SWITCH", "aivo-embed")
    res = client.post("/api/model-serving/v1/aivo-embed/invoke", json={}, headers=TOKEN)
    assert res.status_code == 503
    assert res.json()["unavailable"]["reasonCodes"] == ["kill-switch"]


def test_unknown_model_is_404_not_a_fallback(client):
    res = client.post("/api/model-serving/v1/gpt-9/invoke", json={}, headers=TOKEN)
    assert res.status_code == 404
