"""Gateway behavior against the real registry (DATABASE_URL required):
registration transitions, honest unavailable envelopes, kill switch.
No mock inference exists to test — that is the point.
"""

import copy
import hashlib
import json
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


#: The manifest the fixture scorecards pin — named by CONTENT DIGEST in the
#: binding's scorecard ref, so the authority resolves it without a registry.
FIXTURE_MANIFEST_DIGEST = "sha256:" + "a" * 64
TRAFFIC = ("canary", "production")
#: The steward that authored every fixture campaign (users row, seeded).
FIXTURE_STEWARD = "00000000-0000-4000-8000-00000000c010"
#: (modelId, modelVersion, artifactDigest) → (scorecard ref, document) of the
#: QUALIFIED campaign seeded for that trained artifact. Every traffic-stage
#: binding built afterwards for the same artifact cites THAT scorecard — the
#: authority (CC-10) refuses a traffic document that is not digest-identical
#: to the campaign's qualified record.
_QUALIFIED: dict[tuple[str, str, str], tuple[dict, dict]] = {}


def _sqlalchemy_url(url: str) -> str:
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return url.replace(prefix, "postgresql+psycopg2://", 1)
    return url


def attach_traffic_scorecard(body: dict) -> dict:
    """Give a TRAFFIC-stage binding its scorecard document: the qualified
    campaign's when one was seeded for this artifact (same ref, same
    document), else a fresh document consistent with the binding."""
    key = (body["modelId"], body["modelVersion"], body["artifactDigest"])
    seeded = _QUALIFIED.get(key)
    if seeded is not None:
        ref, document = seeded
        body["scorecard"] = copy.deepcopy(ref)
        body["scorecardDocument"] = copy.deepcopy(document)
    else:
        body["scorecardDocument"] = scorecard_document_for(body)
    return body


def qualified_campaign_record(binding, document=None, *, status="qualified"):
    """The campaign record shape scorecard_authority.CampaignResolver yields
    (what the registry resolver reads from training_campaigns)."""
    return {
        "id": str(
            uuid.uuid5(uuid.NAMESPACE_URL, "campaign:" + binding["scorecard"]["scorecardId"])
        ),
        "status": status,
        "scorecard": copy.deepcopy(
            document if document is not None else binding["scorecardDocument"]
        ),
        "family_member": binding["modelId"],
        "model_version": binding["modelVersion"],
    }


def seed_qualified_campaign(binding, *, status="qualified", store_scorecard=True):
    """Insert the training_campaigns row the promotion authority cross-checks
    for this binding's artifact + signed receipt (DATABASE_URL registry):
    the record a two-person-approved ``evaluating → qualified`` transition
    would have written. Returns the campaign id and remembers the scorecard
    so every later traffic binding for the artifact cites it."""
    from aivo_ml.receipts import TrainingReceipt, payload_sha256
    from sqlalchemy import create_engine, text

    document = binding["scorecardDocument"]
    receipt_digest = "sha256:" + payload_sha256(
        TrainingReceipt.from_dict(binding["receipt"]).payload()
    )
    campaign_id = str(uuid.uuid4())
    engine = create_engine(_sqlalchemy_url(os.environ["DATABASE_URL"]))
    try:
        with engine.begin() as conn:
            conn.execute(
                text(
                    """INSERT INTO users (id, name, role)
                       VALUES (CAST(:id AS uuid), 'Fixture Steward', 'PLATFORM_ADMIN')
                       ON CONFLICT (id) DO NOTHING"""
                ),
                {"id": FIXTURE_STEWARD},
            )
            conn.execute(
                text(
                    """INSERT INTO training_campaigns
                         (id, campaign_name, family_member, model_version, track, config,
                          config_digest, eval_suite_version, code_sha, status, artifact_digest,
                          receipt, receipt_digest, scorecard, created_by)
                       VALUES (CAST(:id AS uuid), :name, :family, :version, 'track-b',
                               CAST('{}' AS jsonb), :config_digest, :suite, :code_sha, :status,
                               :artifact, CAST(:receipt AS jsonb), :receipt_digest,
                               CAST(:scorecard AS jsonb), CAST(:by AS uuid))"""
                ),
                {
                    "id": campaign_id,
                    "name": f"fx-{uuid.uuid4().hex[:12]}",
                    "family": binding["modelId"],
                    "version": binding["modelVersion"],
                    "config_digest": "sha256:" + hashlib.sha256(b"{}").hexdigest(),
                    "suite": document["evalSuiteVersion"],
                    "code_sha": document["codeSha"],
                    "status": status,
                    "artifact": binding["artifactDigest"],
                    "receipt": json.dumps(binding["receipt"]),
                    "receipt_digest": receipt_digest,
                    "scorecard": json.dumps(document) if store_scorecard else None,
                    "by": FIXTURE_STEWARD,
                },
            )
    finally:
        engine.dispose()
    if status == "qualified" and store_scorecard:
        key = (binding["modelId"], binding["modelVersion"], binding["artifactDigest"])
        _QUALIFIED[key] = (copy.deepcopy(binding["scorecard"]), copy.deepcopy(document))
    return campaign_id


def scorecard_document_for(binding, *, results=None, **overrides):
    """The pinned scorecard document (aivo_ml.evals.ModelScorecard shape)
    consistent with this binding AND its signed receipt — what a traffic
    stage must present to the promotion authority (CC-10).

    Every suite category is marked `passed` by construction: this is a
    CONTRACT fixture proving the authority's pin/drift checks and the
    gateway mechanics, never a statement about model quality (the e2e test
    runs the real suite and records whatever it measures)."""
    from aivo_ml.evals import CategoryResult, ModelScorecard, get_suite
    from aivo_ml.receipts import TrainingReceipt, payload_sha256

    receipt = TrainingReceipt.from_dict(binding["receipt"])
    suite = get_suite("edu-eval/1.0.0")
    if results is None:
        results = [
            CategoryResult(
                category=category,
                status="passed",
                metrics={"fixture": 1},
                details=["contract fixture: gateway mechanics, not model quality"],
            )
            for category in suite.categories
        ]
    ref = binding["scorecard"]
    pinned = [m for m in ref["datasetManifestIds"] if str(m).startswith("sha256:")]
    document = ModelScorecard(
        scorecard_id=ref["scorecardId"],
        model_id=binding["modelId"],
        model_version=binding["modelVersion"],
        artifact_digest=binding["artifactDigest"],
        receipt_digest="sha256:" + payload_sha256(receipt.payload()),
        dataset_manifest_digests=pinned or [FIXTURE_MANIFEST_DIGEST],
        eval_suite_version=suite.version,
        eval_suite_digest=suite.digest(),
        code_sha="b" * 40,
        runtime_image_digest="sha256:" + "e" * 64,
        data_origin=ref["dataOrigin"],
        evaluated_at=ref["evaluatedAt"],
        results=results,
    ).to_dict()
    document.update(overrides)
    return document


def _binding(model_id="aivo-embed", stage="production", **overrides):
    base = {
        "deploymentId": f"dep_{uuid.uuid4().hex[:12]}",
        "modelId": model_id,
        "modelVersion": "1.0.0",
        "artifactDigest": "sha256:" + "b" * 64,
        "stage": stage,
        "gatewayRoute": f"model-serving-svc:/v1/{model_id}/invoke",
        "activatedAt": "2026-08-01T00:00:00Z",
        # A traffic stage must NAME a rollback target (contract); callers
        # replace this placeholder with the real ladder rung before a row
        # can exist — migration 0248's trigger refuses a target that does
        # not exist, so a below-traffic binding carries none by default.
        **({"rollbackDeploymentId": "dep_prior"} if stage in TRAFFIC else {}),
        "scorecard": {
            "scorecardId": f"sc_{uuid.uuid4().hex[:8]}",
            "modelId": model_id,
            "modelVersion": "1.0.0",
            "evaluatedAt": "2026-07-01T00:00:00Z",
            "dataOrigin": "real",
            "datasetManifestIds": [FIXTURE_MANIFEST_DIGEST],
        },
    }
    base.update(overrides)
    # Keep the scorecard describing the bound model (id + version) so a
    # version override does not trip the scorecard-mismatch rule.
    base["scorecard"]["modelId"] = base["modelId"]
    base["scorecard"]["modelVersion"] = base["modelVersion"]
    # ADR 0018: registration requires the signed receipt for the artifact.
    base.setdefault("receipt", signed_receipt_for(base))
    # CC-10: a TRAFFIC stage requires the pinned scorecard document bound to
    # that receipt AND digest-identical to the artifact's qualified campaign
    # record (attach_traffic_scorecard). Below traffic it is optional (tests
    # that re-sign the receipt afterwards would otherwise carry a stale
    # document).
    if base["stage"] in TRAFFIC and "scorecardDocument" not in base:
        attach_traffic_scorecard(base)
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
        if stage in TRAFFIC:
            # Qualification precedes the first traffic rung: the authority
            # binds the canary/production document to this campaign record.
            # Seeded every time (idempotent — the same document again) so a
            # suite that truncates training_campaigns earlier in the run can
            # never leave a stale in-process entry behind.
            seed_qualified_campaign(b)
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
    # Jumping straight to production is refused — even with a qualified
    # campaign behind the document, the ladder below is missing.
    prod = _binding(model_id=model, stage="production", modelVersion=version)
    seed_qualified_campaign(prod)
    res = client.post("/api/model-serving/internal/deployments", json=prod, headers=TOKEN)
    assert res.status_code == 422
    assert any(i.startswith("stage-progression-violation") for i in res.json()["detail"]["issues"])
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


@pytest.mark.parametrize("model_id", ("aivo-vision", "aivo-image", "aivo-video"))
def test_invoke_without_any_deployment_is_honestly_unavailable(client, model_id):
    res = client.post(f"/api/model-serving/v1/{model_id}/invoke", json={}, headers=TOKEN)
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


def test_shadow_control_stays_on_production_when_a_newer_canary_is_active(client, monkeypatch):
    from model_serving_svc.routes import invoke as gateway

    model = "aivo-embed"
    production = _seed_production(client, model, version="1.4." + uuid.uuid4().hex[:6])
    canary_id = _seed_ladder(client, model, version="1.5." + uuid.uuid4().hex[:6])
    # Make the canary strictly newer than the production binding: both are
    # activated with now(), and on a fast database the two can share a
    # timestamp, in which case the traffic lookup's tie-break prefers
    # production and the scenario under test never arises.
    from sqlalchemy import text as sql_text

    from model_serving_svc.db import registry_query

    def _activate_canary_later(session):
        session.execute(sql_text(
            "UPDATE model_deployment_bindings SET activated_at = ("
            "  SELECT max(activated_at) FROM model_deployment_bindings WHERE model_id = :mid"
            ") + interval '1 second' WHERE deployment_id = :did"
        ), {"mid": model, "did": canary_id})
        session.commit()

    registry_query(_activate_canary_later)
    selected, newest = gateway._lookup_traffic_binding(model)
    assert selected == "ok" and newest["stage"] == "canary"

    async def baseline_runtime(_url, _body, _timeout):
        return 200, {
            "text": "fixture", "artifactDigest": production["artifactDigest"],
            "modelId": model, "modelVersion": production["modelVersion"], "stage": "production",
        }

    monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_EMBED_URL", "http://127.0.0.1:9123")
    monkeypatch.setattr(gateway, "_post_to_runtime", baseline_runtime)
    monkeypatch.setattr(gateway, "_active_binding", lambda _model, _stages: None)
    res = client.post(f"/api/model-serving/v1/{model}/shadow-invoke", json={}, headers=TOKEN)
    assert res.status_code == 200, res.text
    assert res.json()["deploymentId"] == production["deploymentId"]
    assert res.json()["stage"] == "production"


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
        body = res.json()
        assert body["output"]["artifactDigest"] == registered["artifactDigest"]
        # F07-A: the receipt distinguishes the registry's expectation from the
        # runtime-proven identity — and attests only a verified one.
        assert body["runtimeArtifactDigest"] == registered["artifactDigest"]
        assert body["identityVerified"] is True
    finally:
        server.shutdown()


def _no_identity_runtime_server():
    """A runtime that reports NO artifactDigest at all — a stock server not
    fronted by the AIVO runtime contract, or a misdeployed process."""
    import json as _json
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

    return ThreadingHTTPServer(("127.0.0.1", 0), NoIdentityHandler)


def test_invoke_refuses_when_runtime_reports_no_identity(client, monkeypatch):
    """F07-A flips the old permissive rule: a runtime that reports no
    artifactDigest is UNVERIFIED, and unverified identity is never served —
    the receipt would otherwise attest the registry's expected digest as the
    served identity with no proof at all. Mirrors runtime_identity.py's
    documented rule that absence of a claim is never a match."""
    import threading

    server = _no_identity_runtime_server()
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
        assert res.status_code == 503, res.text
        codes = res.json()["unavailable"]["reasonCodes"]
        assert any(code.startswith("runtime-identity-unverified") for code in codes), codes
    finally:
        server.shutdown()


def test_shadow_invoke_refuses_missing_production_identity(client, monkeypatch):
    """The shadow route serves the PRODUCTION binding, so its receipt is
    gated by the same fail-closed identity guard as /invoke."""
    import threading

    server = _no_identity_runtime_server()
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        _seed_production(client, model_id="aivo-formative", version=f"9.4.{uuid.uuid4().hex[:6]}")
        monkeypatch.setenv(
            "AIVO_MODEL_RUNTIME_AIVO_FORMATIVE_URL",
            f"http://127.0.0.1:{server.server_address[1]}",
        )
        res = client.post(
            "/api/model-serving/v1/aivo-formative/shadow-invoke",
            json={"prompt": "x"},
            headers=TOKEN,
        )
        assert res.status_code == 503, res.text
        codes = res.json()["unavailable"]["reasonCodes"]
        assert any(code.startswith("runtime-identity-unverified") for code in codes), codes
    finally:
        server.shutdown()


def test_shadow_invoke_refuses_mismatched_production_identity(client, monkeypatch):
    # aivo-math: a family id no OTHER suite promotes — aivo-tts/aivo-vision
    # must stay unpromoted for the no-deployment tests above.
    import threading

    registered = _seed_production(client, model_id="aivo-math", version=f"9.5.{uuid.uuid4().hex[:6]}")
    digest_holder = [registered["artifactDigest"][:-1] + "0"]  # deliberately WRONG
    server = _fake_runtime_server(digest_holder)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        monkeypatch.setenv(
            "AIVO_MODEL_RUNTIME_AIVO_MATH_URL", f"http://127.0.0.1:{server.server_address[1]}"
        )
        res = client.post(
            "/api/model-serving/v1/aivo-math/shadow-invoke", json={"prompt": "x"}, headers=TOKEN
        )
        assert res.status_code == 503, res.text
        codes = res.json()["unavailable"]["reasonCodes"]
        assert any(code.startswith("runtime-identity-mismatch") for code in codes), codes
    finally:
        server.shutdown()


# ═══════════════════════════════════════════════════════════════════════
# F02 — placeholder pins are refused at registration: the repo's HOLD
# markers (all-zero digest, PLACEHOLDER deploymentId) can never enter the
# registry through the gateway.
# ═══════════════════════════════════════════════════════════════════════


def test_registration_refuses_placeholder_artifact_digest(client):
    bad = _binding(artifactDigest="sha256:" + "0" * 64)
    res = client.post("/api/model-serving/internal/deployments", json=bad, headers=TOKEN)
    assert res.status_code == 422
    assert "artifact-digest-placeholder" in res.json()["detail"]["issues"]


def test_registration_refuses_placeholder_deployment_id(client):
    bad = _binding(deploymentId="dep-aivo-embed-PLACEHOLDER-shadow")
    res = client.post("/api/model-serving/internal/deployments", json=bad, headers=TOKEN)
    assert res.status_code == 422
    assert "deployment-id-placeholder" in res.json()["detail"]["issues"]
