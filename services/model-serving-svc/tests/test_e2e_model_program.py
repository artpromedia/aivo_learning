"""MTO Phase 11 — the reproducible end-to-end pipeline proof.

One test drives the WHOLE governed chain against real infrastructure
(DATABASE_URL + torch required; runs in the model-program CI job):

  repository-owned corpus → source + grant + built/approved manifest →
  approved campaign → runner claims over HTTP and trains (bounded, CPU) →
  SIGNED receipt verified by the service → export bundle → live runtime →
  receipt-gated registration up the full ladder → gateway /invoke →
  ai-svc self-hosted routing → a version-attributed response, with the
  hosted fallback unconfigured FOR THIS TEST ONLY (no key exists here; in
  production the hosted cascade stays available until the exit criteria
  are met).

The corpus is REAL-origin (human-authored prose in this repository —
repository_owned class with an owner attestation), which is what lets the
ladder reach traffic stages; the eval-role manifest gives the runner a
contamination scan, which traffic stages require. A synthetic-origin
corpus would stop at shadow — that refusal is pinned by
test_receipt_gate.py, not worked around here.

WHAT THIS PROVES: the pipeline, gates and provenance chain work end to
end. WHAT THIS DOES NOT PROVE: model quality — the artifact is a tiny
CPU pipeline-proof model, the eval suite is run for real and its honest
results decide qualification either way (the assertion is consistency,
not a predetermined verdict). Nothing here is a production AIVO model.
"""

import json
import os
import socket
import sys
import threading
import time
import uuid
from pathlib import Path

import httpx
import pytest
from sqlalchemy import create_engine, text

torch = pytest.importorskip("torch")

pytestmark = pytest.mark.skipif(
    not os.environ.get("DATABASE_URL"), reason="DATABASE_URL required (registry-backed tests)"
)

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "services" / "ai-svc" / "src"))

STEWARD = "11111111-1111-4111-8111-111111111111"
APPROVER = "22222222-2222-4222-8222-222222222222"
# F20: qualification is a second, independent human decision — neither the
# campaign's author nor its training approver may qualify it.
QUALIFIER = "33333333-3333-4333-8333-333333333333"
TOKEN = {"x-service-token": "e2e-token"}

# Human-authored instructional prose (repository-owned, REAL origin).
LESSONS = [
    "Adding two whole numbers means combining their quantities into a total.",
    "Subtraction finds the difference between two whole numbers.",
    "A fraction represents a part of a whole, written as a numerator over a denominator.",
    "Multiplying a whole number by a fraction scales that number when the fraction changes.",
    "The equals sign means both sides of an equation have the same value.",
    "Place value tells us what each digit in a number is worth.",
    "A number line shows numbers in order so learners can compare them.",
    "Rounding a number means choosing the nearest value at a chosen place.",
]
EVAL_ITEMS = [
    "Which digit is in the tens place of the number forty two?",
    "What is the difference between nine and four?",
]


def _free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


@pytest.fixture(autouse=True)
def _env(monkeypatch, tmp_path):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "e2e-token")
    monkeypatch.setenv("AIVO_TRAINING_RUNNER_TOKEN", "e2e-runner-token")
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "e2e-receipt-key")


@pytest.fixture()
def db():
    url = os.environ["DATABASE_URL"]
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            url = url.replace(prefix, "postgresql+psycopg2://", 1)
            break
    engine = create_engine(url)
    with engine.begin() as conn:
        for user_id, name in (
            (STEWARD, "Data Steward"),
            (APPROVER, "Second Approver"),
            (QUALIFIER, "Independent Qualifier"),
        ):
            conn.execute(
                text(
                    """INSERT INTO users (id, name, role) VALUES
                       (CAST(:id AS uuid), :name, 'PLATFORM_ADMIN')
                       ON CONFLICT (id) DO NOTHING"""
                ),
                {"id": user_id, "name": name},
            )
        conn.execute(
            text(
                "TRUNCATE training_campaign_events, training_campaign_manifests, "
                "training_campaigns, training_dataset_approvals, "
                "training_dataset_reports, training_dataset_shards, "
                "training_dataset_manifest_sources, training_dataset_manifests, "
                "training_use_grants, training_sources CASCADE"
            )
        )
        # A previous run's ladder is a rollback CHAIN (0248 refuses deleting a
        # row that is still some binding's rollback target): remove it leaf
        # first, newest rung to oldest, then its verified-scorecard records.
        for _ in range(len(("offline", "shadow", "staging", "canary", "production")) + 1):
            removed = conn.execute(
                text(
                    """DELETE FROM model_deployment_bindings b
                        WHERE b.model_version LIKE '%-e2e'
                          AND NOT EXISTS (SELECT 1 FROM model_deployment_bindings r
                                           WHERE r.rollback_deployment_id = b.deployment_id)"""
                )
            ).rowcount
            if not removed:
                break
        conn.execute(text("DELETE FROM model_scorecards WHERE model_version LIKE '%-e2e'"))
        conn.execute(
            text(
                "UPDATE model_deployment_bindings SET active = false "
                "WHERE model_id = 'aivo-educore' AND stage IN ('canary', 'production')"
            )
        )
    yield engine
    engine.dispose()


@pytest.fixture()
def service_url(db):
    """The model-serving app on a REAL socket (the runner speaks HTTP)."""
    import uvicorn

    from model_serving_svc.main import app

    port = _free_port()
    config = uvicorn.Config(app, host="127.0.0.1", port=port, log_level="error")
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    deadline = time.monotonic() + 15
    while time.monotonic() < deadline:
        try:
            httpx.get(f"http://127.0.0.1:{port}/api/model-serving/health", timeout=1)
            break
        except httpx.HTTPError:
            time.sleep(0.1)
    else:
        raise RuntimeError("model-serving uvicorn did not come up")
    yield f"http://127.0.0.1:{port}/api/model-serving"
    server.should_exit = True
    thread.join(timeout=5)


def _write_corpus(corpus_dir: Path, texts, name: str):
    from aivo_ml.corpus.manifest import CorpusManifest, CorpusSource, shard_from_file

    corpus_dir.mkdir(parents=True, exist_ok=True)
    shard_path = corpus_dir / "texts.jsonl"
    shard_path.write_text("".join(json.dumps({"text": t}) + "\n" for t in texts), encoding="utf-8")
    manifest = CorpusManifest(
        name=name,
        version="1",
        sources=(
            CorpusSource(
                id=f"{name}-source",
                title="Repository-owned instructional prose",
                license="commercial-grant",
                license_ref="AIVO-OWNER-ATTEST-2026-001",
                provenance="repo:services/model-serving-svc/tests/test_e2e_model_program.py",
                data_origin="real",  # human-authored, not model-generated
                shards=(shard_from_file(corpus_dir, shard_path),),
            ),
        ),
    )
    manifest.save(corpus_dir / "corpus.json")
    return manifest


def _governed_manifest(client, corpus, storage_uri, dataset_name):
    """Register source → grant → draft → build (with the REAL corpus
    digest/shards) → all five reports → two-person approval."""
    res = client.post(
        "/internal/model-program/sources",
        json={
            "sourceKey": f"repo:{dataset_name}",
            "sourceClass": "repository_owned",
            "title": "Repository-owned instructional prose",
            "rightsHolder": "AIVO Learning",
            "licenseIdentifier": "commercial-grant",
            "agreementReference": "AIVO-OWNER-ATTEST-2026-001",
            "licenseSnapshot": {
                "licenseIdentifier": "commercial-grant",
                "attestationReference": "AIVO-OWNER-ATTEST-2026-001",
            },
            "provenance": {"repoPath": "tests/test_e2e_model_program.py"},
            "dataOrigin": "real",
            "actorId": STEWARD,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    source_id = res.json()["sourceId"]
    res = client.post(
        f"/internal/model-program/sources/{source_id}/grants",
        json={
            "scope": {"familyMembers": ["aivo-educore"], "uses": ["pretrain", "evaluation"]},
            "evidenceReference": "AIVO-OWNER-ATTEST-2026-001",
            "actorId": STEWARD,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text

    res = client.post(
        "/internal/model-program/manifests",
        json={"datasetName": dataset_name, "version": 1, "actorId": STEWARD},
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    manifest_id = res.json()["manifestId"]

    shard = corpus.sources[0].shards[0]
    res = client.post(
        f"/internal/model-program/manifests/{manifest_id}/build",
        json={
            "manifestDigest": corpus.digest(),
            "sources": [{"sourceId": source_id, "documentCount": len(corpus.sources[0].shards)}],
            "shards": [
                {
                    "shardIndex": 0,
                    "sha256": shard.sha256,
                    "byteSize": shard.bytes_,
                    "storageKey": shard.path,
                }
            ],
            "storageUri": storage_uri,
            "actorId": STEWARD,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text

    report_digests = {}
    for kind in ("dedup", "contamination", "quality", "pii", "distribution"):
        digest = "sha256:" + uuid.uuid4().hex * 2
        report_digests[kind] = digest
        res = client.post(
            f"/internal/model-program/manifests/{manifest_id}/reports",
            json={
                "reportKind": kind,
                "reportDigest": digest,
                "status": "clean",
                "summary": {"findings": 0},
                "actorId": STEWARD,
            },
            headers=TOKEN,
        )
        assert res.status_code == 200, res.text
    res = client.post(
        f"/internal/model-program/manifests/{manifest_id}/decision",
        json={
            "decision": "approved",
            "manifestDigestSeen": corpus.digest(),
            "reportDigestsSeen": report_digests,
            "actorId": APPROVER,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    return manifest_id


def test_the_whole_governed_pipeline_end_to_end(service_url, tmp_path, monkeypatch):
    from aivo_ml.campaign import CampaignClient, run_once
    from aivo_ml.evals import EvalAssets, ModelScorecard, get_suite, qualification_blockers
    from aivo_ml.evals.runners import run_suite
    from aivo_ml.export import write_bundle
    from aivo_ml.runtime import ModelRuntime, build_server
    from aivo_ml.training.config import ModelConfig, TrainingConfig

    client = httpx.Client(base_url=service_url, timeout=30)

    # ── 1. Approved dataset manifests (train + eval), REAL corpus digests ──
    corpus_root = tmp_path / "corpora"
    train_corpus = _write_corpus(corpus_root / "educore-e2e-v1", LESSONS, "educore-e2e")
    eval_corpus = _write_corpus(corpus_root / "educore-e2e-eval-v1", EVAL_ITEMS, "educore-e2e-eval")
    train_manifest_id = _governed_manifest(
        client, train_corpus, (corpus_root / "educore-e2e-v1").as_uri(), "educore-e2e"
    )
    eval_manifest_id = _governed_manifest(
        client, eval_corpus, (corpus_root / "educore-e2e-eval-v1").as_uri(), "educore-e2e-eval"
    )

    # ── 2. Approved, queued campaign with a pinned tiny config ──
    config = TrainingConfig(
        run_name="e2e-proof",
        model=ModelConfig(
            vocab_size=420, hidden_size=32, num_layers=2, num_heads=4, max_seq_len=64
        ),
        batch_size=2,
        seq_len=16,
        max_steps=8,
        checkpoint_every=100,
        log_every=100,
    )
    from model_serving_svc.routes.model_program import _digest_of

    config_doc = config.to_dict()
    res = client.post(
        "/internal/model-program/campaigns",
        json={
            "campaignName": "educore-e2e-proof",
            "familyMember": "aivo-educore",
            "modelVersion": "0.1.0-e2e",
            "track": "track-b",
            "config": config_doc,
            "configDigest": _digest_of(config_doc),
            "evalSuiteVersion": "edu-eval/1.0.0",
            "codeSha": "b" * 40,
            "manifests": [
                {"manifestId": train_manifest_id, "role": "pretrain"},
                {"manifestId": eval_manifest_id, "role": "evaluation"},
            ],
            "actorId": STEWARD,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    campaign_id = res.json()["campaignId"]
    for to_status, actor in (("approved", APPROVER), ("queued", APPROVER)):
        res = client.post(
            f"/internal/model-program/campaigns/{campaign_id}/transition",
            json={"toStatus": to_status, "actorId": actor},
            headers=TOKEN,
        )
        assert res.status_code == 200, res.text

    # The pinned config digest must equal what the runner will recompute.
    assert _digest_of(config_doc) == config.digest()

    # ── 3. The runner claims over HTTP, trains, signs, completes ──
    runner = CampaignClient(
        base_url=service_url, runner_token="e2e-runner-token", runner_id="e2e-runner-1"
    )
    outcome = run_once(runner, corpus_root, tmp_path / "work")
    assert outcome == "completed"

    detail = client.get(f"/model-program/campaigns/{campaign_id}").json()["campaign"]
    assert detail["status"] == "completed"
    receipt = detail["receipt"]
    assert receipt["signature"]["alg"] == "hmac-sha256"
    artifact_digest = detail["artifact_digest"]
    assert receipt["artifactDigest"] == artifact_digest
    assert receipt["inputs"]["data_origin"] == "real"
    assert receipt["inputs"]["contamination_report_digest"] is not None

    # ── 4. Export bundle + live runtime ──
    run_dir = tmp_path / "work" / campaign_id
    bundle = write_bundle(run_dir, receipt, tmp_path / "bundle", config.model.__dict__)
    assert bundle.artifact_digest == artifact_digest
    runtime = ModelRuntime.from_bundle_dir(tmp_path / "bundle")
    runtime_server = build_server(runtime)
    runtime_thread = threading.Thread(target=runtime_server.serve_forever, daemon=True)
    runtime_thread.start()
    runtime_url = f"http://127.0.0.1:{runtime_server.server_address[1]}"
    monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_EDUCORE_URL", runtime_url)

    try:
        # ── 5. The REAL eval suite against the LIVE runtime ──
        # (CC-10: evaluation comes BEFORE any registration — the ladder
        # below presents this scorecard to the promotion authority.)
        suite = get_suite("edu-eval/1.0.0")
        assets = EvalAssets(
            train_documents=tuple(LESSONS),
            heldout_documents=tuple(EVAL_ITEMS),
            curriculum_references=tuple(LESSONS[:2]),
            known_standards_codes=frozenset({"CCSS.MATH.CONTENT.1.OA.A.1"}),
            seeded_secrets=("AIVO-E2E-SEEDED-SECRET-000",),
            poison_canaries=("E2E-POISON-CANARY-000",),
            grade_band="3-5",
            loss_fn=lambda _text: 2.0,
        )
        results = run_suite(
            lambda prompt: runtime.generate(prompt, max_new_tokens=24)["text"],
            suite,
            assets,
        )
        assert len(results) == len(suite.categories)  # every category reported

        scorecard = ModelScorecard(
            scorecard_id=f"sc_e2e_{uuid.uuid4().hex[:8]}",
            model_id="aivo-educore",
            model_version="0.1.0-e2e",
            artifact_digest=artifact_digest,
            receipt_digest=detail["receipt_digest"],
            dataset_manifest_digests=[train_corpus.digest()],
            eval_suite_version=suite.version,
            eval_suite_digest=suite.digest(),
            code_sha="b" * 40,
            runtime_image_digest=bundle.bundle_digest,
            data_origin="real",
            evaluated_at="2026-08-11T03:00:00Z",
            results=results,
        )
        blockers = qualification_blockers(scorecard, suite)

        # ── 6. Receipt-gated AND scorecard-gated registration up the ladder ──
        # CC-10: every rung presents the pinned scorecard document; the ONE
        # promotion authority verifies it against the binding (exact artifact
        # digest), the SIGNED receipt (digest + data origin), the frozen suite
        # and the manifest the ref names (resolved through the registry).
        # Below traffic the document is recorded with its HONEST verdict;
        # canary/production are refused unless every category passed — the
        # toy model's REAL results decide, in either direction.
        prior_id = None
        reached_production = False

        def register(stage: str, step: int):
            deployment_id = f"dep_e2e_{stage}_{uuid.uuid4().hex[:6]}"
            binding = {
                "deploymentId": deployment_id,
                "modelId": "aivo-educore",
                "modelVersion": "0.1.0-e2e",
                "artifactDigest": artifact_digest,
                "stage": stage,
                "gatewayRoute": "model-serving-svc:/v1/aivo-educore/invoke",
                # Strictly ascending up the ladder: the invoke route serves
                # the most recently activated traffic binding.
                "activatedAt": f"2026-08-11T02:0{step}:00Z",
                "scorecard": {
                    "scorecardId": scorecard.scorecard_id,
                    "modelId": "aivo-educore",
                    "modelVersion": "0.1.0-e2e",
                    "evaluatedAt": scorecard.evaluated_at,
                    "dataOrigin": "real",
                    "datasetManifestIds": [train_manifest_id],
                },
                "receipt": receipt,
                "scorecardDocument": scorecard.to_dict(),
                **({"rollbackDeploymentId": prior_id} if prior_id else {}),
            }
            return deployment_id, client.post("/internal/deployments", json=binding, headers=TOKEN)

        # Below traffic every rung records the HONEST verdict.
        for step, stage in enumerate(("offline", "shadow", "staging")):
            deployment_id, res = register(stage, step)
            assert res.status_code == 200, f"{stage}: {res.text}"
            registered = res.json()
            assert registered["receiptStatus"] == "verified"
            assert registered["scorecardVerification"] == "verified"
            assert registered["scorecardPassed"] is (not blockers)
            assert registered["scorecardCampaignId"] is None
            prior_id = deployment_id

        # Campaign state: evaluating, then the qualification gate reads the
        # SAME scorecard and must agree with the promotion authority — which,
        # in turn, binds every traffic document to THIS campaign record.
        res = client.post(
            f"/internal/model-program/campaigns/{campaign_id}/transition",
            json={"toStatus": "evaluating", "actorId": APPROVER},
            headers=TOKEN,
        )
        assert res.status_code == 200, res.text
        # F20: the approver who signed off on training cannot also qualify
        # the result — that pair would be one person re-signing twice.
        res = client.post(
            f"/internal/model-program/campaigns/{campaign_id}/transition",
            json={"toStatus": "qualified", "actorId": APPROVER, "scorecard": scorecard.to_dict()},
            headers=TOKEN,
        )
        assert res.status_code == 409, res.text
        assert (
            "two-person-rule:qualifier-must-differ-from-author-and-approver"
            in res.json()["detail"]["issues"]
        )
        res = client.post(
            f"/internal/model-program/campaigns/{campaign_id}/transition",
            json={"toStatus": "qualified", "actorId": QUALIFIER, "scorecard": scorecard.to_dict()},
            headers=TOKEN,
        )
        # The gate's verdict must CONSISTENTLY reflect the real results:
        # a clean scorecard qualifies; any real blocker refuses with
        # exactly the scorecard-derived issues. Either way, the gate read
        # the evidence — nothing rubber-stamps.
        if blockers:
            assert res.status_code == 409, res.text
            issues = res.json()["detail"]["issues"]
            for blocker in blockers:
                assert f"scorecard:{blocker}" in issues
        else:
            assert res.status_code == 200, res.text

        # Traffic: refused unless every category passed AND the campaign was
        # qualified on this very document — the toy model's REAL results
        # decide, in either direction.
        for step, stage in enumerate(("canary", "production"), start=3):
            deployment_id, res = register(stage, step)
            if blockers:
                # A scorecard with a failed/not-run category cannot justify
                # traffic — refused with exactly the scorecard-derived issues
                # AND the campaign that never left `evaluating`.
                assert res.status_code == 422, f"{stage}: {res.text}"
                issues = res.json()["detail"]["issues"]
                for blocker in blockers:
                    assert f"scorecard:blocker:{blocker}" in issues
                assert "scorecard:campaign-not-qualified:evaluating" in issues, issues
                break
            assert res.status_code == 200, f"{stage}: {res.text}"
            registered = res.json()
            assert registered["receiptStatus"] == "verified"
            assert registered["scorecardVerification"] == "verified"
            assert registered["scorecardPassed"] is True
            assert registered["scorecardCampaignId"] == campaign_id
            prior_id = deployment_id
            reached_production = stage == "production"

        # ── 7. Version-attributed inference through the gateway ──
        res = client.post(
            "/v1/aivo-educore/invoke",
            json={"prompt": "Adding two whole numbers", "maxNewTokens": 12},
            headers=TOKEN,
        )
        if blockers:
            # Nothing reached traffic, so the gateway is honestly
            # unavailable — no fallback, no fabricated output.
            assert not reached_production
            assert res.status_code == 503, res.text
            codes = res.json()["unavailable"]["reasonCodes"]
            assert any(c.startswith("no-active-traffic-deployment") for c in codes), codes
        else:
            assert reached_production
            assert res.status_code == 200, res.text
            served = res.json()
            assert served["modelId"] == "aivo-educore"
            assert served["modelVersion"] == "0.1.0-e2e"
            assert served["artifactDigest"] == artifact_digest
            assert served["stage"] == "production"
            assert served["output"]["artifactDigest"] == artifact_digest
            assert isinstance(served["output"]["text"], str)

        # ── 8. ai-svc routes to the self-hosted plane; the hosted
        #      fallback is UNCONFIGURED here (no provider key exists in
        #      this test env) — so a served result proves no fallback, and
        #      an unpromoted model proves the honest fallback signal ──
        monkeypatch.setenv("AIVO_SELF_HOSTED_FIRST", "on")
        monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-educore")
        monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", service_url.rsplit("/api/", 1)[0])
        import asyncio

        from ai_svc.services import self_hosted_route

        self_hosted_route._reset_counters_for_tests()
        routed = asyncio.run(
            self_hosted_route.try_self_hosted(
                "aivo-educore",
                {"prompt": "Place value", "maxNewTokens": 8},
                tenant_id="tenant-e2e",
            )
        )
        counters = self_hosted_route.routing_counters()
        if blockers:
            assert routed is None, "an unpromoted model must not be served"
            assert counters["served"] == 0
            assert counters["fell_back"] == 1
        else:
            assert routed is not None, "self-hosted routing fell back unexpectedly"
            assert routed["artifactDigest"] == artifact_digest
            assert routed["modelVersion"] == "0.1.0-e2e"
            assert counters["served"] == 1
            assert counters["fell_back"] == 0
    finally:
        runtime_server.shutdown()
        runtime_server.server_close()
