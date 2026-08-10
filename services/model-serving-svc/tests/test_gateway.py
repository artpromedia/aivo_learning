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
    # Keep the scorecard describing the bound model (id + version) so a
    # version override does not trip the scorecard-mismatch rule.
    base["scorecard"]["modelId"] = base["modelId"]
    base["scorecard"]["modelVersion"] = base["modelVersion"]
    return base


# GL-A8-5: a traffic stage is only registrable after the whole ladder below
# it. This seeds offline→shadow→staging→canary so `target` is registrable,
# and returns the canary deployment id (the natural rollback pointer).
_LADDER = ("offline", "shadow", "staging", "canary")


def _seed_ladder(client, model_id="aivo-embed", version="1.0.0", up_to="canary"):
    last_id = None
    for stage in _LADDER:
        b = _binding(model_id=model_id, stage=stage, modelVersion=version)
        if last_id:
            b["rollbackDeploymentId"] = last_id
        r = client.post("/api/model-serving/internal/deployments", json=b, headers=TOKEN)
        assert r.status_code == 200, r.text
        last_id = b["deploymentId"]
        if stage == up_to:
            break
    return last_id


def _seed_production(client, model_id="aivo-embed", version="1.0.0"):
    rollback = _seed_ladder(client, model_id, version)
    prod = _binding(model_id=model_id, stage="production", modelVersion=version)
    prod["rollbackDeploymentId"] = rollback
    r = client.post("/api/model-serving/internal/deployments", json=prod, headers=TOKEN)
    assert r.status_code == 200, r.text
    return prod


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
    model = "aivo-rerank"
    first = _seed_production(client, model_id=model, version="1.0.0")
    second = _seed_production(client, model_id=model, version="2.0.0")
    # Both were registered at production; the second deactivates the first.
    listed = client.get(
        "/api/model-serving/deployments",
        params={"modelId": model, "active": True},
    ).json()["deployments"]
    prod_active = {d["deployment_id"] for d in listed if d["stage"] == "production"}
    assert second["deploymentId"] in prod_active
    assert first["deploymentId"] not in prod_active


def test_stage_progression_ladder_is_enforced(client):
    model = "aivo-policy"
    # Unique version so a prior run's ladder never pre-satisfies the check.
    version = f"1.0.0-{uuid.uuid4().hex[:8]}"
    # Jumping straight to production is refused.
    prod = _binding(model_id=model, stage="production", modelVersion=version)
    res = client.post("/api/model-serving/internal/deployments", json=prod, headers=TOKEN)
    assert res.status_code == 422
    assert any(
        i.startswith("stage-progression-violation") for i in res.json()["detail"]["issues"]
    )
    # After seeding the ladder, the same production binding is accepted.
    prod["rollbackDeploymentId"] = _seed_ladder(client, model_id=model, version=version)
    ok = client.post("/api/model-serving/internal/deployments", json=prod, headers=TOKEN)
    assert ok.status_code == 200, ok.text


def test_invoke_without_runtime_is_honestly_unavailable(client, monkeypatch):
    monkeypatch.delenv("AIVO_MODEL_RUNTIME_AIVO_EMBED_URL", raising=False)
    _seed_production(client)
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


def test_shadow_invoke_without_production_is_unavailable(client):
    res = client.post("/api/model-serving/v1/aivo-tts/shadow-invoke", json={}, headers=TOKEN)
    assert res.status_code == 503
    codes = res.json()["unavailable"]["reasonCodes"]
    assert any(code.startswith("no-active-traffic-deployment") for code in codes)


def test_shadow_invoke_without_runtime_is_unavailable(client, monkeypatch):
    monkeypatch.delenv("AIVO_MODEL_RUNTIME_AIVO_RERANK_URL", raising=False)
    _seed_production(client, model_id="aivo-rerank", version="9.0.0")
    res = client.post("/api/model-serving/v1/aivo-rerank/shadow-invoke", json={}, headers=TOKEN)
    # The served (production) runtime is unavailable → honest envelope, and
    # the shadow evaluation never manufactures a result to fill the gap.
    assert res.status_code == 503
    assert any(
        code.startswith("runtime-unavailable") for code in res.json()["unavailable"]["reasonCodes"]
    )


def test_shadow_invoke_requires_token(client):
    res = client.post("/api/model-serving/v1/aivo-embed/shadow-invoke", json={})
    assert res.status_code == 401
