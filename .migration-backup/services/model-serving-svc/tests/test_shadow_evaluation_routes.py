"""CC-35 — the shadow evaluation routes against LOCAL FAKES (no database):
a fake registry resolver stands in for the binding rows, a loopback HTTP
server stands in for the candidate runtime. Proves the governed-gateway
rule (no direct runtime endpoint; egress policy; the same admission bounds
as /invoke), consent/purpose refusals, kill switch, rollback/deactivation,
revocation, drift and restart — and that no response ever carries the
candidate output.
"""

from __future__ import annotations

import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from model_serving_svc import kill_switch, shadow_compare as sc
from model_serving_svc.routes import shadow_evaluation as routes

TOKEN = {"x-service-token": "test-token"}
ARTIFACT = "sha256:" + "a" * 64
BUNDLE = "sha256:" + "b" * 64
TENANT = "7c" * 16
MODEL = "aivo-educore"


class FakeRegistry:
    """Binding rows keyed by deployment id; ``available=False`` = no registry."""

    def __init__(self) -> None:
        self.rows: dict[str, dict] = {}
        self.available = True

    def resolve(self, deployment_id: str):
        if not self.available:
            return "registry-database-unconfigured", None
        row = self.rows.get(deployment_id)
        return "ok", dict(row) if row else None


class CandidateRuntime:
    """A loopback stand-in for the candidate runtime behind the gateway."""

    def __init__(self, responder) -> None:
        self.requests: list[dict] = []
        runtime = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_a) -> None:
                pass

            def do_POST(self) -> None:
                length = int(self.headers.get("content-length") or 0)
                body = json.loads(self.rfile.read(length) or b"{}")
                runtime.requests.append({"path": self.path, "body": body})
                status, payload = responder(body)
                data = json.dumps(payload).encode()
                self.send_response(status)
                self.send_header("content-type", "application/json")
                self.send_header("content-length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    @property
    def url(self) -> str:
        host, port = self.server.server_address
        return f"http://{host}:{port}"

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()


def _good_candidate(body):
    return 200, {
        "text": "Candidate says: add the ones column first. " + str(body.get("prompt", ""))[:20],
        "modelId": MODEL,
        "modelVersion": "0.2.0",
        "artifactDigest": ARTIFACT,
        "bundleDigest": BUNDLE,
        "usage": {"promptTokens": 9, "completionTokens": 7},
    }


@pytest.fixture()
def registry(monkeypatch) -> FakeRegistry:
    fake = FakeRegistry()
    fake.rows["dep-shadow-1"] = {
        "deployment_id": "dep-shadow-1",
        "model_id": MODEL,
        "model_version": "0.2.0",
        "artifact_digest": ARTIFACT,
        "stage": "shadow",
        "active": True,
        "receipt_status": "verified",
        "rollback_deployment_id": "dep-shadow-0",
    }
    fake.rows["dep-shadow-0"] = {
        "deployment_id": "dep-shadow-0",
        "model_id": MODEL,
        "model_version": "0.1.0",
        "artifact_digest": "sha256:" + "0" * 64,
        "stage": "shadow",
        "active": False,
        "receipt_status": "verified",
        "rollback_deployment_id": None,
    }
    monkeypatch.setattr(routes, "resolve_binding", fake.resolve)
    return fake


@pytest.fixture()
def candidate():
    runtime = CandidateRuntime(_good_candidate)
    yield runtime
    runtime.close()


@pytest.fixture(autouse=True)
def _env(monkeypatch, tmp_path):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("AIVO_MODEL_KILL_SWITCH", raising=False)
    monkeypatch.delenv("AIVO_SHADOW_KILL_SWITCH", raising=False)
    monkeypatch.delenv("AIVO_MODEL_EGRESS_ALLOWLIST", raising=False)
    monkeypatch.setenv(sc.LEDGER_DIR_ENV, str(tmp_path / "ledger"))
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


def _declaration(**over) -> dict:
    body = {
        "campaignId": "shadow-educore-001",
        "modelId": MODEL,
        "candidateDeploymentId": "dep-shadow-1",
        "candidateModelVersion": "0.2.0",
        "candidateArtifactDigest": ARTIFACT,
        "candidateBundleDigest": BUNDLE,
        "rollbackDeploymentId": "dep-shadow-0",
        "sampleTarget": 50,
        "maxDurationSeconds": 3600,
        "stopPolicy": {"minSamplesForRates": 5, "maxCandidateErrorRate": 0.5},
        "declaredTutors": ["nova", "sage"],
        "isolationCanaries": ["CANARY-TENANT-B-77"],
    }
    body.update(over)
    return body


def _compare_body(**over) -> dict:
    body = {
        "request": {"prompt": "What is 12 + 9? Show one hint.", "maxNewTokens": 32},
        "servedOutput": "Served says: add the tens first.",
        "context": {
            "consent": {"modelEvaluation": True},
            "purpose": "model-evaluation",
            "tenantBoundaryHash": TENANT,
            "tutor": "nova",
            "slice": "grade-3-5",
            "requestId": "req-42",
            "servingSource": "hosted-fallback",
            "servedViaFallback": True,
            "servingAttribution": {"provider": "provider-x", "modelVersion": "model-2026-05-01"},
        },
    }
    body.update(over)
    return body


def _declare(client, **over):
    return client.post(
        "/api/model-serving/internal/shadow-evaluations", json=_declaration(**over), headers=TOKEN
    )


def _compare(client, **over):
    return client.post(
        f"/api/model-serving/v1/{MODEL}/shadow-compare", json=_compare_body(**over), headers=TOKEN
    )


# ── declaration is verified against the registry ──────────────────────────


def test_declaration_requires_auth_and_a_registry(client, registry):
    assert (
        client.post(
            "/api/model-serving/internal/shadow-evaluations", json=_declaration()
        ).status_code
        == 401
    )
    registry.available = False
    res = _declare(client)
    assert res.status_code == 503
    assert res.json()["unavailable"]["reasonCodes"] == ["registry-database-unconfigured"]


@pytest.mark.parametrize(
    "mutate, expected",
    [
        (lambda r: r.rows.pop("dep-shadow-1"), "candidate-binding-unknown:dep-shadow-1"),
        (
            lambda r: r.rows["dep-shadow-1"].update(stage="offline"),
            "candidate-not-at-shadow-stage:offline",
        ),
        (lambda r: r.rows["dep-shadow-1"].update(active=False), "candidate-binding-inactive"),
        (
            lambda r: r.rows["dep-shadow-1"].update(receipt_status="unverified_legacy"),
            "candidate-receipt-not-verified:unverified_legacy",
        ),
        (
            lambda r: r.rows["dep-shadow-1"].update(artifact_digest="sha256:" + "9" * 64),
            "candidate-artifact-digest-mismatch",
        ),
        (
            lambda r: r.rows["dep-shadow-1"].update(model_version="0.3.0"),
            "candidate-model-version-mismatch",
        ),
        (
            lambda r: r.rows["dep-shadow-1"].update(rollback_deployment_id="dep-other"),
            "rollback-target-not-the-bindings",
        ),
        (lambda r: r.rows.pop("dep-shadow-0"), "rollback-target-unknown:dep-shadow-0"),
        (
            lambda r: r.rows["dep-shadow-0"].update(model_id="aivo-embed"),
            "rollback-target-model-mismatch",
        ),
    ],
)
def test_declaration_is_refused_when_the_registry_disagrees(client, registry, mutate, expected):
    mutate(registry)
    res = _declare(client)
    assert res.status_code == 422, res.text
    assert expected in res.json()["detail"]["issues"]


def test_declaration_refuses_bad_shapes_and_traffic_stages(client, registry):
    res = _declare(
        client,
        sampleTarget=0,
        maxDurationSeconds=0,
        candidateBundleDigest="latest",
        allowedPurposes=["marketing"],
    )
    assert res.status_code == 422
    issues = res.json()["detail"]["issues"]
    for expected in (
        "sample-target-not-positive",
        "max-duration-not-positive",
        "digest-invalid:candidate_bundle_digest",
        "allowed-purposes-invalid",
    ):
        assert expected in issues
    registry.rows["dep-shadow-1"]["stage"] = "canary"
    res = _declare(client)
    assert (
        res.status_code == 422
        and "candidate-not-at-shadow-stage:canary" in res.json()["detail"]["issues"]
    )


def test_declaration_then_snapshot_and_second_declaration_conflicts(client, registry, tmp_path):
    res = _declare(client)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["declared"] is True and body["ledger"] == "jsonl:shadow-educore-001.jsonl"
    assert body["declarationPersisted"] is True
    assert (tmp_path / "ledger" / "shadow-educore-001.campaign.json").is_file()
    assert body["snapshot"]["campaign"]["retention"]["candidateOutputReturnedToCaller"] is False
    assert body["snapshot"]["learnerStateWrites"] == 0
    snap = client.get(
        "/api/model-serving/internal/shadow-evaluations/shadow-educore-001", headers=TOKEN
    )
    assert snap.status_code == 200 and snap.json()["status"] == "running"
    assert (
        client.get("/api/model-serving/internal/shadow-evaluations/nope", headers=TOKEN).status_code
        == 404
    )
    again = _declare(client, campaignId="shadow-educore-002")
    assert (
        again.status_code == 409
        and "campaign-already-running" in again.json()["detail"]["issues"][0]
    )


# ── compare: governed gateway only, receipts only ────────────────────────


def test_compare_records_a_receipt_and_never_returns_the_candidate_output(
    client, registry, candidate, monkeypatch
):
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL", candidate.url)
    assert _declare(client).status_code == 200
    res = _compare(client)
    assert res.status_code == 200, res.text
    receipt = res.json()
    assert receipt["outcome"] == "recorded" and receipt["status"] == "running"
    serialized = json.dumps(receipt)
    assert "Candidate says" not in serialized and "Served says" not in serialized
    assert "output" not in receipt and "text" not in receipt
    assert (
        receipt["candidateOutputReturnedToCaller"] is False and receipt["learnerStateWrites"] == 0
    )
    assert receipt["candidateDeploymentId"] == "dep-shadow-1"
    assert (
        receipt["candidateArtifactDigest"] == ARTIFACT
        and receipt["candidateBundleDigest"] == BUNDLE
    )
    assert receipt["comparison"]["disagreement"] in ("minor", "major")
    # The candidate runtime saw the BOUNDED request (output cap injected) and no identity.
    forwarded = candidate.requests[-1]["body"]
    assert forwarded["prompt"].startswith("What is 12 + 9") and forwarded["maxNewTokens"] == 32
    assert "tenantBoundaryHash" not in forwarded and "context" not in forwarded
    snapshot = client.get(
        "/api/model-serving/internal/shadow-evaluations/shadow-educore-001", headers=TOKEN
    ).json()
    assert snapshot["counters"]["samples"] == 1 and snapshot["counters"]["coverage"] == {
        "nova/grade-3-5": 1
    }
    assert snapshot["coverageGaps"] == ["sage"]
    assert "Candidate says" not in json.dumps(snapshot)


def test_compare_requires_invoke_auth_a_known_model_and_a_campaign(client, registry, candidate):
    assert (
        client.post(
            f"/api/model-serving/v1/{MODEL}/shadow-compare", json=_compare_body()
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/model-serving/v1/gpt-9/shadow-compare", json=_compare_body(), headers=TOKEN
        ).status_code
        == 404
    )
    res = _compare(client)
    assert res.status_code == 404 and res.json()["detail"]["error"] == "no-shadow-campaign"


def test_compare_refuses_without_consent_or_purpose_before_calling_the_runtime(
    client, registry, candidate, monkeypatch
):
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL", candidate.url)
    assert _declare(client).status_code == 200
    body = _compare_body()
    body["context"]["consent"] = {"modelEvaluation": False}
    res = _compare(client, context=body["context"])
    assert (
        res.status_code == 200
        and res.json()["outcome"] == "refused"
        and res.json()["refusal"] == "consent-missing"
    )
    body = _compare_body()
    body["context"]["purpose"] = "tutor_turn"
    res = _compare(client, context=body["context"])
    assert res.json()["refusal"] == "purpose-not-allowed"
    body = _compare_body()
    body["context"]["learnerId"] = "L-1"
    res = _compare(client, context=body["context"])
    assert res.status_code == 422 and res.json()["reason"] == "identity-in-context"
    assert candidate.requests == []  # the runtime was never called
    snapshot = client.get(
        "/api/model-serving/internal/shadow-evaluations/shadow-educore-001", headers=TOKEN
    ).json()
    assert snapshot["counters"]["refusals"] == {
        "consent-missing": 1,
        "purpose-not-allowed": 1,
        "context:identity-in-context": 1,
    }


def test_compare_applies_the_gateway_bounds(client, registry, candidate, monkeypatch):
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL", candidate.url)
    assert _declare(client).status_code == 200
    res = _compare(client, servedOutput="x" * (2 * 1024 * 1024))
    assert res.status_code == 413
    assert res.json()["reasonCodes"] == ["request-bytes-exceeded"]
    res = _compare(client, request={"prompt": "p", "maxNewTokens": 10_000_000})
    assert res.status_code == 422 and "output-tokens-exceeded" in res.json()["reasonCodes"]
    res = client.post(
        f"/api/model-serving/v1/{MODEL}/shadow-compare", json={"context": {}}, headers=TOKEN
    )
    assert res.status_code == 422 and res.json()["reasonCodes"] == ["shadow-request-missing"]
    assert candidate.requests == []


def test_no_direct_runtime_and_egress_policy_hold_for_the_candidate(client, registry, monkeypatch):
    assert _declare(client).status_code == 200
    monkeypatch.delenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL", raising=False)
    res = _compare(client)
    assert res.json()["refusal"] == "candidate-runtime-unconfigured"
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL", "https://api.openai.com/v1")
    res = _compare(client)
    assert res.json()["refusal"].startswith("egress-policy-denied")
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL", "http://127.0.0.1:9/")
    res = _compare(client)
    assert res.json()["outcome"] == "refused" and res.json()["refusal"].startswith(
        "candidate-runtime-error"
    )
    # A gateway route list check: the runtime is reachable ONLY through /shadow-compare.
    from model_serving_svc.main import app

    paths = set(app.openapi()["paths"])
    assert "/api/model-serving/v1/{model_id}/shadow-compare" in paths
    assert not any("runtime" in p for p in paths)


def test_kill_switch_stops_the_campaign_and_refuses_every_comparison(
    client, registry, candidate, monkeypatch
):
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL", candidate.url)
    assert _declare(client).status_code == 200
    assert _compare(client).json()["outcome"] == "recorded"
    monkeypatch.setenv("AIVO_SHADOW_KILL_SWITCH", MODEL)
    res = _compare(client).json()
    assert res["outcome"] == "refused" and res["refusal"] == "kill-switch:shadow-kill-switch"
    assert res["status"] == "stopped" and res["stopTriggers"] == ["kill_switch"]
    monkeypatch.delenv("AIVO_SHADOW_KILL_SWITCH")
    res = _compare(client).json()
    assert res["refusal"] == "campaign-stopped"  # never restarts
    assert len(candidate.requests) == 1
    # The model kill switch (either lever) has the same effect on a fresh campaign.
    sc.reset_for_tests()
    assert _declare(client, campaignId="shadow-educore-002").status_code == 200
    monkeypatch.setenv("AIVO_MODEL_KILL_SWITCH", MODEL)
    res = _compare(client).json()
    assert res["refusal"] == "kill-switch:kill-switch" and res["stopTriggers"] == ["kill_switch"]


def test_rollback_or_deactivation_of_the_candidate_stops_the_campaign(
    client, registry, candidate, monkeypatch
):
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL", candidate.url)
    assert _declare(client).status_code == 200
    assert _compare(client).json()["outcome"] == "recorded"
    registry.rows["dep-shadow-1"]["active"] = False  # rolled back to dep-shadow-0
    registry.rows["dep-shadow-0"]["active"] = True
    res = _compare(client).json()
    assert res["refusal"] == "candidate-binding-inactive" and res["stopTriggers"] == [
        "candidate_binding_inactive"
    ]
    registry.available = False
    sc.reset_for_tests()
    registry.available = True
    assert (
        _declare(
            client,
            campaignId="shadow-educore-003",
            candidateDeploymentId="dep-shadow-1",
            rollbackDeploymentId="dep-shadow-0",
        ).status_code
        == 422
    )  # inactive candidate cannot start a new campaign either


def test_registry_outage_refuses_comparisons_without_stopping(
    client, registry, candidate, monkeypatch
):
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL", candidate.url)
    assert _declare(client).status_code == 200
    registry.available = False
    res = _compare(client).json()
    assert res["refusal"] == "candidate-binding-unverifiable" and res["status"] == "running"
    registry.available = True
    assert _compare(client).json()["outcome"] == "recorded"


def test_revocation_stop_marks_the_candidate_revoked_and_requires_a_reason(
    client, registry, candidate, monkeypatch
):
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL", candidate.url)
    assert _declare(client).status_code == 200
    url = "/api/model-serving/internal/shadow-evaluations/shadow-educore-001/stop"
    assert client.post(url, json={"reason": "x"}).status_code == 401
    assert client.post(url, json={}, headers=TOKEN).status_code == 422
    assert (
        client.post(url, json={"reason": "x", "trigger": "resume"}, headers=TOKEN).status_code
        == 422
    )
    res = client.post(
        url,
        json={"reason": "artifact revoked by security review", "trigger": "candidate_revoked"},
        headers=TOKEN,
    )
    assert res.status_code == 200
    assert res.json()["stop"]["triggers"] == ["candidate_revoked"]
    assert res.json()["snapshot"]["status"] == "stopped"
    assert _compare(client).json()["refusal"] == "campaign-stopped"
    assert candidate.requests == []


def test_stop_with_a_verbose_incident_reason_is_accepted_and_survives_restart(
    client, registry, candidate, monkeypatch
):
    """Reviewer P1 at the route: a 300-char operator reason must answer 200,
    persist the stop record (clamped), and a restarted replica must restore
    the campaign as STOPPED from the ledger bytes — the revocation path may
    never be resurrected by a verbose reason."""
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL", candidate.url)
    assert _declare(client).status_code == 200
    url = "/api/model-serving/internal/shadow-evaluations/shadow-educore-001/stop"
    verbose = ("security incident: candidate artifact revoked after review; " * 6)[:300]
    assert len(verbose) == 300
    res = client.post(url, json={"reason": verbose, "trigger": "candidate_revoked"}, headers=TOKEN)
    assert res.status_code == 200
    assert res.json()["stop"]["triggers"] == ["candidate_revoked"]
    assert len(res.json()["stop"]["reason"]) <= 200
    assert res.json()["snapshot"]["status"] == "stopped"
    sc.reset_for_tests()  # "replica restart": only the ledger bytes remain
    after = client.get(
        "/api/model-serving/internal/shadow-evaluations/shadow-educore-001", headers=TOKEN
    ).json()
    assert after["status"] == "stopped" and after["stopTriggers"] == ["candidate_revoked"]
    assert _compare(client).json()["refusal"] == "campaign-stopped"
    assert candidate.requests == []


def test_attribution_drift_from_the_candidate_runtime_stops_the_campaign(
    client, registry, monkeypatch
):
    def _dropped_bundle(body):
        status, payload = _good_candidate(body)
        payload.pop("bundleDigest")  # reviewer P2: omitting the field is drift too
        return status, payload

    responders = (
        lambda body: (200, {**_good_candidate(body)[1], "bundleDigest": "sha256:" + "d" * 64}),
        _dropped_bundle,
        lambda body: (200, {**_good_candidate(body)[1], "modelVersion": "9.9.9"}),
    )
    for index, responder in enumerate(responders, start=1):
        drifted = CandidateRuntime(responder)
        try:
            monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL", drifted.url)
            assert _declare(client, campaignId=f"shadow-educore-00{index}").status_code == 200
            res = _compare(client).json()
            assert res["outcome"] == "refused" and res["refusal"] == "attribution-drift"
            assert res["stopTriggers"] == ["attribution_drift"]
        finally:
            drifted.close()


def test_restart_restores_the_campaign_from_the_ledger_directory(
    client, registry, candidate, monkeypatch, tmp_path
):
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL", candidate.url)
    assert _declare(client).status_code == 200
    for _ in range(3):
        assert _compare(client).json()["outcome"] == "recorded"
    before = client.get(
        "/api/model-serving/internal/shadow-evaluations/shadow-educore-001", headers=TOKEN
    ).json()
    sc.reset_for_tests()  # "replica restart": in-process state gone, bytes remain
    after = client.get(
        "/api/model-serving/internal/shadow-evaluations/shadow-educore-001", headers=TOKEN
    ).json()
    assert after["counters"] == before["counters"] and after["status"] == "running"
    assert _compare(client).json()["outcome"] == "recorded"
    assert (
        client.get(
            "/api/model-serving/internal/shadow-evaluations/shadow-educore-001", headers=TOKEN
        ).json()["counters"]["samples"]
        == 4
    )
    ledger = Path(os.environ[sc.LEDGER_DIR_ENV]) / "shadow-educore-001.jsonl"
    text = ledger.read_text()
    assert "Candidate says" not in text and "Served says" not in text and "req-42" not in text


def test_sample_target_and_stop_policy_end_the_campaign_automatically(
    client, registry, candidate, monkeypatch
):
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL", candidate.url)
    assert _declare(client, sampleTarget=2).status_code == 200
    assert _compare(client).json()["status"] == "running"
    done = _compare(client).json()
    assert done["status"] == "stopped" and done["stopTriggers"] == ["sample_target_reached"]
    assert _compare(client).json()["refusal"] == "campaign-stopped"
    assert len(candidate.requests) == 2


# ── the signed serving ceiling (F01) binds this lane too ──────────────────

#: aivo-tutor carries the internal_eval ceiling (serving_ceiling.py):
#: synthetic traffic only. Its max_stage is `shadow`, so DECLARING a shadow
#: campaign is permitted — the traffic-class rule below is what keeps
#: mirrored learner prompts away from the capped candidate.
CAPPED = "aivo-tutor"


@pytest.fixture()
def capped_registry(registry) -> FakeRegistry:
    registry.rows["dep-tutor-1"] = {
        "deployment_id": "dep-tutor-1",
        "model_id": CAPPED,
        "model_version": "0.2.0",
        "artifact_digest": ARTIFACT,
        "stage": "shadow",
        "active": True,
        "receipt_status": "verified",
        "rollback_deployment_id": "dep-tutor-0",
    }
    registry.rows["dep-tutor-0"] = {
        "deployment_id": "dep-tutor-0",
        "model_id": CAPPED,
        "model_version": "0.1.0",
        "artifact_digest": "sha256:" + "1" * 64,
        "stage": "shadow",
        "active": False,
        "receipt_status": "verified",
        "rollback_deployment_id": None,
    }
    return registry


def _declare_capped(client):
    return _declare(
        client,
        campaignId="shadow-tutor-001",
        modelId=CAPPED,
        candidateDeploymentId="dep-tutor-1",
        rollbackDeploymentId="dep-tutor-0",
    )


def _compare_capped(client, **over):
    return client.post(
        f"/api/model-serving/v1/{CAPPED}/shadow-compare", json=_compare_body(**over), headers=TOKEN
    )


def test_capped_shadow_compare_refuses_undeclared_and_learner_traffic_classes(
    client, capped_registry, candidate, monkeypatch
):
    """The F01 gap this pins: an active shadow campaign for a capped model
    with a configured candidate runtime must still refuse the exact payload
    the route's contract names — 'the bounded request the learner path
    used' — with /invoke's envelope and reason codes, before the registry
    is consulted and before the candidate ever sees a byte of prompt."""
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_TUTOR_URL", candidate.url)
    assert _declare_capped(client).status_code == 200

    from model_serving_svc.routes import shadow_evaluation as routes_module

    lookups: list[str] = []
    real_resolve = routes_module.resolve_binding

    def counting_resolve(deployment_id: str):
        lookups.append(deployment_id)
        return real_resolve(deployment_id)

    monkeypatch.setattr(routes_module, "resolve_binding", counting_resolve)

    # Undeclared: could be a learner's words — fail closed, same as /invoke.
    res = _compare_capped(client)
    assert res.status_code == 503, res.text
    envelope = res.json()["unavailable"]
    assert envelope["capabilityId"] == f"model-serving.shadow-compare.{CAPPED}"
    assert envelope["reasonCodes"] == [
        "serving-ceiling-refused:ceiling:internal_eval:traffic-data-class-undeclared"
    ]
    # Mirrored/real learner prompts are exactly what the signed cap excludes.
    for forbidden in ("mirrored_learner", "real_learner"):
        res = _compare_capped(
            client,
            request={
                "prompt": "What is 12 + 9?",
                "maxNewTokens": 32,
                "trafficDataClass": forbidden,
            },
        )
        assert res.status_code == 503
        assert res.json()["unavailable"]["reasonCodes"] == [
            "serving-ceiling-refused:ceiling:internal_eval:"
            f"traffic-data-class-forbidden:{forbidden}"
        ]
    assert candidate.requests == []  # the capped candidate never saw a prompt
    assert lookups == []  # refused before the registry, same as /invoke
    # Accounting stays honest: every ceiling refusal is on the campaign
    # ledger, and a refusal never stops the campaign.
    snapshot = client.get(
        "/api/model-serving/internal/shadow-evaluations/shadow-tutor-001", headers=TOKEN
    ).json()
    assert snapshot["status"] == "running"
    assert snapshot["counters"]["refusals"] == {
        "serving-ceiling-refused:ceiling:internal_eval:traffic-data-class-undeclared": 1,
        "serving-ceiling-refused:ceiling:internal_eval:traffic-data-class-forbidden:mirrored_learner": 1,
        "serving-ceiling-refused:ceiling:internal_eval:traffic-data-class-forbidden:real_learner": 1,
    }


def test_capped_shadow_compare_declared_synthetic_passes_the_ceiling(
    client, capped_registry, candidate, monkeypatch
):
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_TUTOR_URL", candidate.url)
    assert _declare_capped(client).status_code == 200
    res = _compare_capped(
        client,
        request={
            "prompt": "SYNTHETIC-EVAL: what is 12 + 9?",
            "maxNewTokens": 32,
            "trafficDataClass": "synthetic",
        },
    )
    assert res.status_code == 200, res.text
    assert res.json()["outcome"] == "recorded"
    # The declaration travels WITH the forwarded body — the runtime saw the
    # bounded synthetic request, nothing else.
    forwarded = candidate.requests[-1]["body"]
    assert forwarded["trafficDataClass"] == "synthetic" and forwarded["maxNewTokens"] == 32


def test_uncapped_shadow_compare_needs_no_traffic_class_declaration(
    client, registry, candidate, monkeypatch
):
    """aivo-educore carries no signed ceiling: the existing contract —
    comparisons without any trafficDataClass — is unaffected."""
    from model_serving_svc import serving_ceiling

    assert serving_ceiling.ceiling_for(MODEL) is None
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL", candidate.url)
    assert _declare(client).status_code == 200
    res = _compare(client)  # no trafficDataClass anywhere in the body
    assert res.status_code == 200 and res.json()["outcome"] == "recorded"
    assert "trafficDataClass" not in candidate.requests[-1]["body"]
