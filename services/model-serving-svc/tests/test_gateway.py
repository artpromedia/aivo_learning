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


def signed_receipt_for(binding, data_origin="real"):
    """A SIGNED receipt matching this binding's identity and artifact —
    what the campaign pipeline hands to registration (ADR 0018)."""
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


# ═══════════════════════════════════════════════════════════════════════
# Workstream 12C — the runtime identity guard at /invoke. A local fake
# runtime (stdlib http.server, the same technique test_e2e_model_program.py
# uses for the real ml/aivo_ml/runtime.py server) lets this test drive the
# actual httpx round trip rather than mocking it away — the digest
# comparison runs against a REAL response body.
# ═══════════════════════════════════════════════════════════════════════


def _fake_runtime_server(report_digest_holder):
    """An HTTP server whose /invoke and /healthz responses report whatever
    digest `report_digest_holder[0]` currently holds — mutable so one
    server can flip from mismatched to matching within a test."""
    import json as _json
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_args):
            pass

        def _reply(self, status, payload):
            data = _json.dumps(payload).encode("utf-8")
            self.send_response(status)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            if self.path == "/healthz":
                self._reply(200, {"status": "ok", "artifactDigest": report_digest_holder[0]})
            else:
                self._reply(404, {"error": "not_found"})

        def do_POST(self):
            self._reply(200, {"text": "hi", "artifactDigest": report_digest_holder[0]})

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    return server


def test_invoke_refuses_when_runtime_reports_a_different_artifact(client, monkeypatch):
    import threading

    registered = _seed_production(client, model_id="aivo-safety", version=f"9.1.{uuid.uuid4().hex[:6]}")
    digest_holder = [registered["artifactDigest"][:-1] + "0"]  # deliberately WRONG
    server = _fake_runtime_server(digest_holder)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        monkeypatch.setenv(
            "AIVO_MODEL_RUNTIME_AIVO_SAFETY_URL", f"http://127.0.0.1:{server.server_address[1]}"
        )
        res = client.post(
            "/api/model-serving/v1/aivo-safety/invoke", json={"prompt": "x"}, headers=TOKEN
        )
        assert res.status_code == 503
        envelope = res.json()["unavailable"]
        assert any(code.startswith("runtime-identity-mismatch") for code in envelope["reasonCodes"])
    finally:
        server.shutdown()


def test_invoke_serves_when_runtime_identity_matches(client, monkeypatch):
    import threading

    registered = _seed_production(client, model_id="aivo-policy", version=f"9.2.{uuid.uuid4().hex[:6]}")
    digest_holder = [registered["artifactDigest"]]  # matches exactly
    server = _fake_runtime_server(digest_holder)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        monkeypatch.setenv(
            "AIVO_MODEL_RUNTIME_AIVO_POLICY_URL", f"http://127.0.0.1:{server.server_address[1]}"
        )
        res = client.post(
            "/api/model-serving/v1/aivo-policy/invoke", json={"prompt": "x"}, headers=TOKEN
        )
        assert res.status_code == 200, res.text
        assert res.json()["output"]["artifactDigest"] == registered["artifactDigest"]
    finally:
        server.shutdown()


def test_invoke_serves_when_runtime_reports_no_identity_at_all(client, monkeypatch):
    """A runtime that does not (yet) report artifactDigest is unchanged
    behavior — the guard only refuses a PROVEN mismatch, never absence."""
    import json as _json
    import threading
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

    class NoIdentityHandler(BaseHTTPRequestHandler):
        def log_message(self, *_args):
            pass

        def do_POST(self):
            data = _json.dumps({"text": "hi"}).encode("utf-8")
            self.send_response(200)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    server = ThreadingHTTPServer(("127.0.0.1", 0), NoIdentityHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        _seed_production(client, model_id="aivo-kt", version=f"9.3.{uuid.uuid4().hex[:6]}")
        monkeypatch.setenv(
            "AIVO_MODEL_RUNTIME_AIVO_KT_URL", f"http://127.0.0.1:{server.server_address[1]}"
        )
        res = client.post(
            "/api/model-serving/v1/aivo-kt/invoke", json={"prompt": "x"}, headers=TOKEN
        )
        assert res.status_code == 200, res.text
    finally:
        server.shutdown()
