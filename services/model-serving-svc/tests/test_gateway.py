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
    # ADR 0018: registration verifies signed receipts — the suite holds the key.
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "gateway-test-key")


@pytest.fixture()
def client():
    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


def signed_receipt_for(binding, data_origin="real", gpu_profile="single-h100-qlora"):
    """A SIGNED receipt matching this binding's identity and artifact —
    what the campaign pipeline hands to registration (ADR 0018).

    gpu_profile defaults to a GPU profile because most callers register
    traffic stages, which the Phase 18 gate refuses for "cpu-proof"
    receipts — this is a test fixture simulating what a GPU run hands
    registration, never a claim that a GPU ran. The cpu-proof refusal
    itself is covered in test_receipt_gate.py."""
    from aivo_ml.receipts import (
        TrainingInputs,
        TrainingReceipt,
        TrainingRun,
        keyring_from_env,
        sign_receipt,
    )

    receipt = TrainingReceipt(
        model_id=binding["modelId"],
        model_version=binding["modelVersion"],
        track="track-b",
        artifact_digest=binding["artifactDigest"],
        inputs=TrainingInputs(
            corpus_manifest_digest="sha256:" + "1" * 64,
            tokenizer_digest="sha256:" + "2" * 64,
            config_digest="sha256:" + "3" * 64,
            dedup_report_digest="sha256:" + "4" * 64,
            contamination_report_digest="sha256:" + "5" * 64,
            data_origin=data_origin,
        ),
        run=TrainingRun(
            status="completed",
            started_at="2026-07-01T00:00:00Z",
            finished_at="2026-07-01T01:00:00Z",
            steps_completed=100,
            steps_planned=100,
            tokens_seen=1_000_000,
            final_loss=2.0,
            gpu_profile=gpu_profile,
        ),
    )
    sign_receipt(receipt, signer="gateway-test", keyring=keyring_from_env())
    return receipt.to_dict()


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
    # ADR 0018: registration requires the signed receipt for the artifact.
    base.setdefault("receipt", signed_receipt_for(base))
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


# ── EP-25 / EP-26 / EP-31: attribution verification, stage-aware canary
#    cohorts, usage pass-through. The stub below is NOT a mock model — it is
#    a loopback wire endpoint whose exact JSON the test dictates, so every
#    assertion is about what the GATEWAY does with a runtime's bytes.


@pytest.fixture()
def stub_runtime():
    """Loopback HTTP endpoint answering POST /invoke with a test-set JSON
    payload (loopback is egress-allowed by default). Tests mutate
    state['payload'] to stamp — or omit — runtime self-attribution/usage."""
    import json as jsonlib
    import threading
    from http.server import BaseHTTPRequestHandler, HTTPServer

    state = {"payload": {}}

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):  # http.server handler API name
            self.rfile.read(int(self.headers.get("Content-Length") or 0))
            body = jsonlib.dumps(state["payload"]).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *_args):  # keep pytest output clean
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield f"http://127.0.0.1:{server.server_address[1]}", state
    server.shutdown()
    server.server_close()
    thread.join(timeout=5)


def _runtime_env_key(model_id):
    return "AIVO_MODEL_RUNTIME_" + model_id.upper().replace("-", "_") + "_URL"


BOUND_DIGEST = "sha256:" + "b" * 64  # the digest _binding() registers


def test_invoke_refuses_runtime_artifact_digest_mismatch(client, monkeypatch, stub_runtime):
    url, state = stub_runtime
    model = "aivo-safety"
    version = f"1.0.0-{uuid.uuid4().hex[:8]}"
    _seed_production(client, model_id=model, version=version)
    monkeypatch.setenv(_runtime_env_key(model), url)
    # The runtime stamps a DIFFERENT artifact than the binding row: the
    # gateway must refuse rather than attribute the wrong weights.
    state["payload"] = {"output": "x", "artifactDigest": "sha256:" + "f" * 64}
    res = client.post(f"/api/model-serving/v1/{model}/invoke", json={"prompt": "p"}, headers=TOKEN)
    assert res.status_code == 502
    envelope = res.json()["unavailable"]
    assert envelope["reasonCodes"] == ["artifact-digest-mismatch"]
    assert envelope["fallback"] == "none"


def test_invoke_marks_missing_runtime_digest_as_unverified(client, monkeypatch, stub_runtime):
    url, state = stub_runtime
    model = "aivo-safety"
    version = f"1.0.0-{uuid.uuid4().hex[:8]}"
    _seed_production(client, model_id=model, version=version)
    monkeypatch.setenv(_runtime_env_key(model), url)
    # No self-stamped digest: served, but truthfully marked — never a
    # fabricated verification.
    state["payload"] = {"output": "x"}
    res = client.post(f"/api/model-serving/v1/{model}/invoke", json={"prompt": "p"}, headers=TOKEN)
    assert res.status_code == 200
    body = res.json()
    assert body["reasonCodes"] == ["runtime-attribution-unverified"]
    assert body["output"] == {"output": "x"}
    assert "usage" not in body  # runtime reported none — none invented


def test_invoke_passes_runtime_usage_through_verbatim(client, monkeypatch, stub_runtime):
    url, state = stub_runtime
    model = "aivo-safety"
    version = f"1.0.0-{uuid.uuid4().hex[:8]}"
    _seed_production(client, model_id=model, version=version)
    monkeypatch.setenv(_runtime_env_key(model), url)
    usage = {"promptTokens": 12, "completionTokens": 34}
    state["payload"] = {"output": "x", "artifactDigest": BOUND_DIGEST, "usage": usage}
    res = client.post(f"/api/model-serving/v1/{model}/invoke", json={"prompt": "p"}, headers=TOKEN)
    assert res.status_code == 200
    body = res.json()
    assert body["usage"] == usage  # verbatim from the runtime
    # Verified attribution: matching stamp → no unverified marker.
    assert "reasonCodes" not in body


def _seed_canary_and_production(client, model_id, version):
    """_seed_production climbs offline→…→canary→production; the canary
    deactivation is per-(model, stage), so BOTH canary and production stay
    active. Returns (canary_deployment_id, production_deployment_id)."""
    prod = _seed_production(client, model_id=model_id, version=version)
    listed = client.get(
        "/api/model-serving/deployments", params={"modelId": model_id, "active": True}
    ).json()["deployments"]
    canary_ids = [d["deployment_id"] for d in listed if d["stage"] == "canary"]
    assert len(canary_ids) == 1, "expected exactly one active canary binding"
    return canary_ids[0], prod["deploymentId"]


def test_canary_and_production_active_no_header_serves_production(
    client, monkeypatch, stub_runtime
):
    url, state = stub_runtime
    model = "aivo-kt"
    _canary_id, prod_id = _seed_canary_and_production(
        client, model, f"1.0.0-{uuid.uuid4().hex[:8]}"
    )
    monkeypatch.setenv(_runtime_env_key(model), url)
    monkeypatch.setenv("AIVO_MODEL_ROLLOUT_PERCENT_AIVO_KT", "100")
    state["payload"] = {"output": "x", "artifactDigest": BOUND_DIGEST}
    # Even at percent 100: no cohort key → production is authoritative.
    res = client.post(f"/api/model-serving/v1/{model}/invoke", json={"prompt": "p"}, headers=TOKEN)
    assert res.status_code == 200
    body = res.json()
    assert body["stage"] == "production"
    assert body["deploymentId"] == prod_id


def _key_with_bucket(model_id, predicate):
    """Deterministically search for a cohort key whose bucket satisfies the
    predicate — the test computes real buckets, never assumes them."""
    from model_serving_svc.routes.invoke import _rollout_bucket

    for i in range(1000):
        key = f"cohort-{i}"
        if predicate(_rollout_bucket(model_id, key)):
            return key
    pytest.fail("no cohort key found in 1000 candidates")


def test_rollout_key_below_percent_serves_canary_above_serves_production(
    client, monkeypatch, stub_runtime
):
    url, state = stub_runtime
    model = "aivo-kt"
    canary_id, prod_id = _seed_canary_and_production(
        client, model, f"2.0.0-{uuid.uuid4().hex[:8]}"
    )
    monkeypatch.setenv(_runtime_env_key(model), url)
    monkeypatch.setenv("AIVO_MODEL_ROLLOUT_PERCENT_AIVO_KT", "50")
    state["payload"] = {"output": "x", "artifactDigest": BOUND_DIGEST}

    below = _key_with_bucket(model, lambda b: b < 50)
    res = client.post(
        f"/api/model-serving/v1/{model}/invoke",
        json={"prompt": "p"},
        headers={**TOKEN, "x-aivo-rollout-key": below},
    )
    assert res.status_code == 200
    assert res.json()["stage"] == "canary"
    assert res.json()["deploymentId"] == canary_id

    above = _key_with_bucket(model, lambda b: b >= 50)
    res = client.post(
        f"/api/model-serving/v1/{model}/invoke",
        json={"prompt": "p"},
        headers={**TOKEN, "x-aivo-rollout-key": above},
    )
    assert res.status_code == 200
    assert res.json()["stage"] == "production"
    assert res.json()["deploymentId"] == prod_id


def test_rollout_percent_zero_always_serves_production(client, monkeypatch, stub_runtime):
    url, state = stub_runtime
    model = "aivo-kt"
    _canary_id, prod_id = _seed_canary_and_production(
        client, model, f"3.0.0-{uuid.uuid4().hex[:8]}"
    )
    monkeypatch.setenv(_runtime_env_key(model), url)
    state["payload"] = {"output": "x", "artifactDigest": BOUND_DIGEST}
    # A cohort key that WOULD be admitted at percent 50 is still refused
    # when the percent env is unset (default 0) or explicitly "0".
    lowest = _key_with_bucket(model, lambda b: b < 50)
    for percent_env in (None, "0"):
        if percent_env is None:
            monkeypatch.delenv("AIVO_MODEL_ROLLOUT_PERCENT_AIVO_KT", raising=False)
        else:
            monkeypatch.setenv("AIVO_MODEL_ROLLOUT_PERCENT_AIVO_KT", percent_env)
        res = client.post(
            f"/api/model-serving/v1/{model}/invoke",
            json={"prompt": "p"},
            headers={**TOKEN, "x-aivo-rollout-key": lowest},
        )
        assert res.status_code == 200
        assert res.json()["stage"] == "production"
        assert res.json()["deploymentId"] == prod_id
