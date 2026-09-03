"""CC-35 — registration + shadow evaluation through the CANONICAL deployment
API against the real registry (DATABASE_URL required):

  offline → shadow (receipt gate, ladder, actor scope) → declare a shadow
  campaign (candidate verified from the registry rows) → asynchronous
  comparisons through /shadow-compare against a loopback candidate → kill
  switch through /internal/kill-switch → rollback through
  /internal/deployments/{id}/rollback → revocation stop → restart from the
  ledger. The candidate output is never in any response.
"""

from __future__ import annotations

import json
import os
import uuid

import pytest
from fastapi.testclient import TestClient

from model_serving_svc import kill_switch, shadow_compare as sc
from tests.test_gateway import _binding
from tests.test_shadow_evaluation_routes import CandidateRuntime

pytestmark = pytest.mark.skipif(
    not os.environ.get("DATABASE_URL"), reason="DATABASE_URL required (registry-backed tests)"
)

TOKEN = {"x-service-token": "test-token"}
MODEL = "aivo-educore"
TENANT = "5e" * 16


@pytest.fixture(autouse=True)
def _env(monkeypatch, tmp_path):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "gateway-test-key")
    monkeypatch.setenv(sc.LEDGER_DIR_ENV, str(tmp_path / "ledger"))
    monkeypatch.delenv("AIVO_MODEL_KILL_SWITCH", raising=False)
    monkeypatch.delenv("AIVO_SHADOW_KILL_SWITCH", raising=False)
    sc.reset_for_tests()
    kill_switch.reset_for_tests()
    yield
    sc.reset_for_tests()
    kill_switch.reset_for_tests()


@pytest.fixture()
def client():
    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c
        # Never leave the shared kill-switch row engaged for another suite.
        c.post(
            "/api/model-serving/internal/kill-switch",
            json={"modelId": MODEL, "engaged": False, "reason": "cc35 test cleanup"},
            headers=TOKEN,
        )


def _register(client, stage, version, **over):
    body = _binding(model_id=MODEL, stage=stage, modelVersion=version, **over)
    res = client.post("/api/model-serving/internal/deployments", json=body, headers=TOKEN)
    assert res.status_code == 200, res.text
    return body


def _ladder(client):
    """offline A → shadow A (the rollback target) → offline B → shadow B (the candidate)."""
    version_a = f"0.1.0-{uuid.uuid4().hex[:8]}"
    version_b = f"0.2.0-{uuid.uuid4().hex[:8]}"
    _register(client, "offline", version_a)
    shadow_a = _register(client, "shadow", version_a)
    _register(client, "offline", version_b)
    shadow_b = _register(client, "shadow", version_b, rollbackDeploymentId=shadow_a["deploymentId"])
    return shadow_a, shadow_b


def _declaration(shadow_a, shadow_b, **over):
    body = {
        "campaignId": f"shadow-{uuid.uuid4().hex[:8]}",
        "modelId": MODEL,
        "candidateDeploymentId": shadow_b["deploymentId"],
        "candidateModelVersion": shadow_b["modelVersion"],
        "candidateArtifactDigest": shadow_b["artifactDigest"],
        "candidateBundleDigest": "sha256:" + "b" * 64,
        "rollbackDeploymentId": shadow_a["deploymentId"],
        "sampleTarget": 20,
        "maxDurationSeconds": 3600,
        "declaredTutors": ["nova"],
    }
    body.update(over)
    return body


def _compare_body():
    return {
        "request": {"prompt": "What is 7 + 5?", "maxNewTokens": 16},
        "servedOutput": "Served: twelve.",
        "context": {
            "consent": {"modelEvaluation": True},
            "purpose": "model-evaluation",
            "tenantBoundaryHash": TENANT,
            "tutor": "nova",
            "slice": "grade-3-5",
            "requestId": f"req-{uuid.uuid4().hex[:8]}",
            "servingSource": "hosted-fallback",
            "servedViaFallback": True,
            "servingAttribution": {"provider": "provider-x", "modelVersion": "model-2026-05-01"},
        },
    }


@pytest.fixture()
def candidate():
    # The runtime must attribute EXACTLY the registered version — the drift
    # check is strict (reviewer P2) — so the test pins the version after the
    # ladder assigns it.
    attribution = {"modelVersion": "unset-until-the-ladder-registers"}

    def responder(body):
        return 200, {
            "text": "Candidate: 12 — add 7 and 5.",
            "modelId": MODEL,
            "modelVersion": attribution["modelVersion"],
            "artifactDigest": "sha256:" + "b" * 64,
            "bundleDigest": "sha256:" + "b" * 64,
            "usage": {"promptTokens": 6, "completionTokens": 5},
        }

    runtime = CandidateRuntime(responder)
    runtime.attribution = attribution
    yield runtime
    runtime.close()


def test_shadow_registration_and_evaluation_through_the_canonical_api(
    client, candidate, monkeypatch
):
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL", candidate.url)
    shadow_a, shadow_b = _ladder(client)
    candidate.attribution["modelVersion"] = shadow_b["modelVersion"]
    listed = client.get(
        "/api/model-serving/deployments", params={"modelId": MODEL, "active": True}, headers=TOKEN
    ).json()["deployments"]
    active_shadow = {d["deployment_id"] for d in listed if d["stage"] == "shadow"}
    assert (
        shadow_b["deploymentId"] in active_shadow and shadow_a["deploymentId"] not in active_shadow
    )

    # A declaration naming the WRONG artifact / an unknown rollback / a canary
    # stage is refused from the registry rows, not from the caller's say-so.
    res = client.post(
        "/api/model-serving/internal/shadow-evaluations",
        json=_declaration(shadow_a, shadow_b, candidateArtifactDigest="sha256:" + "9" * 64),
        headers=TOKEN,
    )
    assert (
        res.status_code == 422
        and "candidate-artifact-digest-mismatch" in res.json()["detail"]["issues"]
    )
    res = client.post(
        "/api/model-serving/internal/shadow-evaluations",
        json=_declaration(shadow_a, shadow_b, rollbackDeploymentId="dep_nope"),
        headers=TOKEN,
    )
    assert (
        res.status_code == 422
        and "rollback-target-unknown:dep_nope" in res.json()["detail"]["issues"]
    )
    res = client.post(
        "/api/model-serving/internal/shadow-evaluations",
        json=_declaration(
            shadow_a,
            shadow_b,
            candidateDeploymentId=shadow_a["deploymentId"],
            candidateModelVersion=shadow_a["modelVersion"],
            rollbackDeploymentId=shadow_b["deploymentId"],
        ),
        headers=TOKEN,
    )
    assert res.status_code == 422 and "candidate-binding-inactive" in res.json()["detail"]["issues"]

    declaration = _declaration(shadow_a, shadow_b)
    res = client.post(
        "/api/model-serving/internal/shadow-evaluations", json=declaration, headers=TOKEN
    )
    assert res.status_code == 200, res.text
    campaign_id = declaration["campaignId"]

    receipt = client.post(
        f"/api/model-serving/v1/{MODEL}/shadow-compare", json=_compare_body(), headers=TOKEN
    ).json()
    assert receipt["outcome"] == "recorded", receipt
    assert receipt["candidateDeploymentId"] == shadow_b["deploymentId"]
    assert "Candidate:" not in json.dumps(receipt) and "twelve" not in json.dumps(receipt)

    # Kill switch through the canonical API (registry-backed, cluster-wide lever).
    res = client.post(
        "/api/model-serving/internal/kill-switch",
        json={"modelId": MODEL, "engaged": True, "reason": "cc35 shadow kill switch proof"},
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    kill_switch.reset_for_tests()  # drop the replica cache so the shared row is re-read
    receipt = client.post(
        f"/api/model-serving/v1/{MODEL}/shadow-compare", json=_compare_body(), headers=TOKEN
    ).json()
    assert receipt["refusal"] == "kill-switch:kill-switch" and receipt["stopTriggers"] == [
        "kill_switch"
    ]
    res = client.post(
        "/api/model-serving/internal/kill-switch",
        json={"modelId": MODEL, "engaged": False, "reason": "proof done"},
        headers=TOKEN,
    )
    assert res.status_code == 200
    kill_switch.reset_for_tests()
    assert (
        client.post(
            f"/api/model-serving/v1/{MODEL}/shadow-compare", json=_compare_body(), headers=TOKEN
        ).json()["refusal"]
        == "campaign-stopped"
    )

    # Restart: the stopped campaign is restored from the ledger directory.
    sc.reset_for_tests()
    snapshot = client.get(
        f"/api/model-serving/internal/shadow-evaluations/{campaign_id}", headers=TOKEN
    ).json()
    assert snapshot["status"] == "stopped" and snapshot["counters"]["samples"] == 1
    sc.reset_for_tests()

    # A second campaign for the same candidate; then ROLLBACK through the API
    # deactivates the candidate and the next comparison stops the campaign.
    second = _declaration(shadow_a, shadow_b)
    assert (
        client.post(
            "/api/model-serving/internal/shadow-evaluations", json=second, headers=TOKEN
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/model-serving/v1/{MODEL}/shadow-compare", json=_compare_body(), headers=TOKEN
        ).json()["outcome"]
        == "recorded"
    )
    res = client.post(
        f"/api/model-serving/internal/deployments/{shadow_b['deploymentId']}/rollback",
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    assert res.json()["activated"] == shadow_a["deploymentId"]
    receipt = client.post(
        f"/api/model-serving/v1/{MODEL}/shadow-compare", json=_compare_body(), headers=TOKEN
    ).json()
    assert receipt["refusal"] == "candidate-binding-inactive" and receipt["stopTriggers"] == [
        "candidate_binding_inactive"
    ]
    # The rolled-back candidate can no longer start a campaign at all.
    sc.reset_for_tests()
    res = client.post(
        "/api/model-serving/internal/shadow-evaluations",
        json=_declaration(shadow_a, shadow_b),
        headers=TOKEN,
    )
    assert res.status_code == 422 and "candidate-binding-inactive" in res.json()["detail"]["issues"]
    assert len(candidate.requests) == 2


def test_revocation_stop_through_the_api_marks_the_candidate_revoked(
    client, candidate, monkeypatch
):
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL", candidate.url)
    shadow_a, shadow_b = _ladder(client)
    declaration = _declaration(shadow_a, shadow_b)
    assert (
        client.post(
            "/api/model-serving/internal/shadow-evaluations", json=declaration, headers=TOKEN
        ).status_code
        == 200
    )
    res = client.post(
        f"/api/model-serving/internal/shadow-evaluations/{declaration['campaignId']}/stop",
        json={"reason": "artifact revoked: base licence withdrawn", "trigger": "candidate_revoked"},
        headers=TOKEN,
    )
    assert res.status_code == 200 and res.json()["stop"]["triggers"] == ["candidate_revoked"]
    receipt = client.post(
        f"/api/model-serving/v1/{MODEL}/shadow-compare", json=_compare_body(), headers=TOKEN
    ).json()
    assert receipt["refusal"] == "campaign-stopped"
    assert candidate.requests == []
    sc.reset_for_tests()
    restored = client.get(
        f"/api/model-serving/internal/shadow-evaluations/{declaration['campaignId']}", headers=TOKEN
    ).json()
    assert restored["status"] == "stopped" and restored["stopTriggers"] == ["candidate_revoked"]
