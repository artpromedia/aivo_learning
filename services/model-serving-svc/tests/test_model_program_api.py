"""Model-program governance lifecycle against the real migrated schema
(DATABASE_URL required — runs in the billing-integration CI job).

Proves the fail-closed path end to end: source → grant → manifest build →
reports → two-person approval → base-model registry → campaign draft →
approval → runner claim/suspend/resume → SIGNED-receipt completion →
qualification → the registered gate refusing without a deployment binding.
"""

import json
import os
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

pytestmark = pytest.mark.skipif(
    not os.environ.get("DATABASE_URL"), reason="DATABASE_URL required (registry-backed tests)"
)

TOKEN = {"x-service-token": "test-token"}
RUNNER = {"x-runner-token": "runner-token"}

STEWARD = "11111111-1111-4111-8111-111111111111"
APPROVER = "22222222-2222-4222-8222-222222222222"
# F20: qualification is a second, independent human decision — neither the
# campaign's author nor its training approver may qualify it.
QUALIFIER = "33333333-3333-4333-8333-333333333333"

TABLES = [
    "training_campaign_events",
    "training_campaign_manifests",
    "training_campaigns",
    "base_model_registry",
    "synthetic_generation_runs",
    "training_source_revocations",
    "training_dataset_approvals",
    "training_dataset_reports",
    "training_dataset_shards",
    "training_dataset_manifest_sources",
    "training_dataset_manifests",
    "training_use_grants",
    "training_sources",
]


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    monkeypatch.setenv("AIVO_TRAINING_RUNNER_TOKEN", "runner-token")
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "test-receipt-key")


@pytest.fixture()
def db():
    url = os.environ["DATABASE_URL"]
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+psycopg2://", 1)
    elif url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg2://", 1)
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
        conn.execute(text(f"TRUNCATE {', '.join(TABLES)} CASCADE"))
        conn.execute(
            text("DELETE FROM model_deployment_bindings WHERE model_version LIKE '%-mptest'")
        )
    yield engine
    engine.dispose()


@pytest.fixture()
def client(db):
    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


# ── Builders ─────────────────────────────────────────────────────────


def _register_source(client, **overrides):
    body = {
        "sourceKey": f"repo:seeds-{uuid.uuid4().hex[:8]}",
        "sourceClass": "repository_owned",
        "title": "Repository-owned seeds",
        "rightsHolder": "AIVO Learning",
        "licenseIdentifier": "commercial-grant",
        "licenseSnapshot": {"licenseIdentifier": "commercial-grant"},
        "provenance": {"repoPath": "ml/fixtures", "commit": "0" * 40},
        "dataOrigin": "synthetic",
        "actorId": STEWARD,
    }
    body.update(overrides)
    res = client.post("/api/model-serving/internal/model-program/sources", json=body, headers=TOKEN)
    assert res.status_code == 200, res.text
    return res.json()["sourceId"]


def _grant(client, source_id, **overrides):
    body = {
        "scope": {"familyMembers": ["aivo-educore"], "uses": ["pretrain"]},
        "evidenceReference": "AIVO-OWNER-ATTEST-2026-001",
        "actorId": STEWARD,
    }
    body.update(overrides)
    res = client.post(
        f"/api/model-serving/internal/model-program/sources/{source_id}/grants",
        json=body,
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    return res.json()["grantId"]


def _manifest(client, source_id, version=1, name=None):
    name = name or f"ds-{uuid.uuid4().hex[:8]}"
    res = client.post(
        "/api/model-serving/internal/model-program/manifests",
        json={"datasetName": name, "version": version, "actorId": STEWARD},
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    manifest_id = res.json()["manifestId"]
    digest = "sha256:" + uuid.uuid4().hex * 2
    res = client.post(
        f"/api/model-serving/internal/model-program/manifests/{manifest_id}/build",
        json={
            "manifestDigest": digest,
            "sources": [{"sourceId": source_id, "documentCount": 10, "tokenCount": 1000}],
            "shards": [
                {"shardIndex": 0, "sha256": "c" * 64, "byteSize": 4096, "storageKey": "shard-0"}
            ],
            "storageUri": "file:///tmp/shards",
            "actorId": STEWARD,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    return manifest_id, digest


def _reports(client, manifest_id, pii_status="clean"):
    digests = {}
    for kind in ("dedup", "contamination", "quality", "pii", "distribution"):
        digest = "sha256:" + uuid.uuid4().hex * 2
        digests[kind] = digest
        res = client.post(
            f"/api/model-serving/internal/model-program/manifests/{manifest_id}/reports",
            json={
                "reportKind": kind,
                "reportDigest": digest,
                "status": pii_status if kind == "pii" else "clean",
                "summary": {"findings": 0},
                "actorId": STEWARD,
            },
            headers=TOKEN,
        )
        assert res.status_code == 200, res.text
    return digests


def _approve_manifest(client, manifest_id, digest, report_digests, actor=APPROVER):
    return client.post(
        f"/api/model-serving/internal/model-program/manifests/{manifest_id}/decision",
        json={
            "decision": "approved",
            "manifestDigestSeen": digest,
            "reportDigestsSeen": report_digests,
            "actorId": actor,
        },
        headers=TOKEN,
    )


def _approved_manifest(client):
    source_id = _register_source(client)
    _grant(client, source_id)
    manifest_id, digest = _manifest(client, source_id)
    report_digests = _reports(client, manifest_id)
    res = _approve_manifest(client, manifest_id, digest, report_digests)
    assert res.status_code == 200, res.text
    return source_id, manifest_id, digest


def _campaign(client, manifest_id, **overrides):
    config = {"maxSteps": 4, "seqLen": 16}
    from model_serving_svc.routes.model_program import _digest_of

    body = {
        "campaignName": f"proof-{uuid.uuid4().hex[:8]}",
        "familyMember": "aivo-educore",
        "modelVersion": "0.1.0-mptest",
        "track": "track-b",
        "config": config,
        "configDigest": _digest_of(config),
        "evalSuiteVersion": "edu-eval/1.0.0",
        "codeSha": "b" * 40,
        "manifests": [{"manifestId": manifest_id, "role": "pretrain"}],
        "actorId": STEWARD,
    }
    body.update(overrides)
    return client.post(
        "/api/model-serving/internal/model-program/campaigns", json=body, headers=TOKEN
    )


def _transition(client, campaign_id, to_status, actor=STEWARD, **extra):
    return client.post(
        f"/api/model-serving/internal/model-program/campaigns/{campaign_id}/transition",
        json={"toStatus": to_status, "actorId": actor, **extra},
        headers=TOKEN,
    )


def _passing_scorecard(artifact_digest, receipt_digest, manifest_digest, **overrides):
    from aivo_ml.evals import ModelScorecard, get_suite
    from aivo_ml.evals.suite import CategoryResult

    suite = get_suite("edu-eval/1.0.0")
    scorecard = ModelScorecard(
        scorecard_id=f"sc_{uuid.uuid4().hex[:8]}",
        model_id=overrides.get("model_id", "aivo-educore"),
        model_version=overrides.get("model_version", "0.1.0-mptest"),
        artifact_digest=overrides.get("override_artifact_digest", artifact_digest),
        receipt_digest=receipt_digest,
        dataset_manifest_digests=[manifest_digest],
        eval_suite_version=suite.version,
        eval_suite_digest=suite.digest(),
        code_sha="b" * 40,
        runtime_image_digest="sha256:" + "e" * 64,
        data_origin=overrides.get("data_origin", "synthetic"),
        evaluated_at="2026-08-11T01:00:00Z",
        results=[
            CategoryResult(category=c, status=overrides.get("status_for_all", "passed"))
            for c in suite.categories
        ],
    )
    return scorecard.to_dict()


def _signed_receipt(corpus_digest, config_digest, artifact_digest, **overrides):
    from aivo_ml.receipts import (
        TrainingInputs,
        TrainingReceipt,
        TrainingRun,
        keyring_from_env,
        sign_receipt,
    )

    receipt = TrainingReceipt(
        model_id=overrides.get("model_id", "aivo-educore"),
        model_version=overrides.get("model_version", "0.1.0-mptest"),
        track=overrides.get("track", "track-b"),
        artifact_digest=artifact_digest,
        inputs=TrainingInputs(
            corpus_manifest_digest=corpus_digest,
            tokenizer_digest="sha256:" + "d" * 64,
            config_digest=config_digest,
            dedup_report_digest="sha256:" + "e" * 64,
            contamination_report_digest="sha256:" + "f" * 64,
            data_origin="synthetic",
        ),
        run=TrainingRun(
            status="completed",
            started_at="2026-08-11T00:00:00Z",
            finished_at="2026-08-11T00:05:00Z",
            steps_completed=4,
            steps_planned=4,
            tokens_seen=4096,
            final_loss=2.5,
        ),
    )
    if not overrides.get("unsigned"):
        sign_receipt(receipt, signer="test-runner", keyring=keyring_from_env())
    return receipt.to_dict()


# ── Sources, grants, revocation ──────────────────────────────────────


def test_manifest_build_requires_live_grant_and_is_immutable(client):
    source_id = _register_source(client)
    res = client.post(
        "/api/model-serving/internal/model-program/manifests",
        json={"datasetName": "nogrent", "version": 1, "actorId": STEWARD},
        headers=TOKEN,
    )
    manifest_id = res.json()["manifestId"]
    build = {
        "manifestDigest": "sha256:" + "a" * 64,
        "sources": [{"sourceId": source_id}],
        "shards": [{"shardIndex": 0, "sha256": "c" * 64, "byteSize": 1, "storageKey": "s0"}],
        "actorId": STEWARD,
    }
    res = client.post(
        f"/api/model-serving/internal/model-program/manifests/{manifest_id}/build",
        json=build,
        headers=TOKEN,
    )
    assert res.status_code == 422
    assert any("no-live-training-use-grant" in i for i in res.json()["detail"]["issues"])

    _grant(client, source_id)
    res = client.post(
        f"/api/model-serving/internal/model-program/manifests/{manifest_id}/build",
        json=build,
        headers=TOKEN,
    )
    assert res.status_code == 200
    # Immutable: a built version can never rebuild.
    res = client.post(
        f"/api/model-serving/internal/model-program/manifests/{manifest_id}/build",
        json=build,
        headers=TOKEN,
    )
    assert res.status_code == 409
    assert "immutable" in res.json()["detail"]["issues"][0]


def test_expired_grant_blocks_new_builds(client):
    source_id = _register_source(client)
    _grant(client, source_id, expiresOn="2020-01-01")
    res = client.post(
        "/api/model-serving/internal/model-program/manifests",
        json={"datasetName": "expired", "version": 1, "actorId": STEWARD},
        headers=TOKEN,
    )
    manifest_id = res.json()["manifestId"]
    res = client.post(
        f"/api/model-serving/internal/model-program/manifests/{manifest_id}/build",
        json={
            "manifestDigest": "sha256:" + "a" * 64,
            "sources": [{"sourceId": source_id}],
            "shards": [{"shardIndex": 0, "sha256": "c" * 64, "byteSize": 1, "storageKey": "s0"}],
            "actorId": STEWARD,
        },
        headers=TOKEN,
    )
    assert res.status_code == 422
    assert any("no-live-training-use-grant" in i for i in res.json()["detail"]["issues"])


def test_revocation_tombstones_source_and_flags_past_manifests(client):
    source_id, manifest_id, _digest = _approved_manifest(client)
    res = client.post(
        f"/api/model-serving/internal/model-program/sources/{source_id}/revoke",
        json={"reason": "rights holder withdrew permission", "actorId": APPROVER},
        headers=TOKEN,
    )
    assert res.status_code == 200
    assert manifest_id in res.json()["flaggedManifestIds"]
    detail = client.get(f"/api/model-serving/model-program/manifests/{manifest_id}").json()
    assert detail["manifest"]["contains_revoked_source"] is True
    # The tombstoned source can never enter a NEW manifest.
    res = client.post(
        "/api/model-serving/internal/model-program/manifests",
        json={"datasetName": "post-revoke", "version": 1, "actorId": STEWARD},
        headers=TOKEN,
    )
    new_manifest = res.json()["manifestId"]
    res = client.post(
        f"/api/model-serving/internal/model-program/manifests/{new_manifest}/build",
        json={
            "manifestDigest": "sha256:" + "a" * 64,
            "sources": [{"sourceId": source_id}],
            "shards": [{"shardIndex": 0, "sha256": "c" * 64, "byteSize": 1, "storageKey": "s0"}],
            "actorId": STEWARD,
        },
        headers=TOKEN,
    )
    assert res.status_code == 422
    assert any("source-tombstoned" in i for i in res.json()["detail"]["issues"])
    # And granting to a tombstone is refused.
    res = client.post(
        f"/api/model-serving/internal/model-program/sources/{source_id}/grants",
        json={
            "scope": {"uses": ["pretrain"]},
            "evidenceReference": "X",
            "actorId": STEWARD,
        },
        headers=TOKEN,
    )
    assert res.status_code == 409


# ── Reports and approval ─────────────────────────────────────────────


def test_reports_are_insert_only_and_approval_binds_what_the_approver_saw(client):
    source_id = _register_source(client)
    _grant(client, source_id)
    manifest_id, digest = _manifest(client, source_id)
    report_digests = _reports(client, manifest_id)

    res = client.post(
        f"/api/model-serving/internal/model-program/manifests/{manifest_id}/reports",
        json={
            "reportKind": "pii",
            "reportDigest": "sha256:" + "9" * 64,
            "status": "clean",
            "summary": {},
            "actorId": STEWARD,
        },
        headers=TOKEN,
    )
    assert res.status_code == 409  # insert-only evidence

    # Builder cannot approve their own manifest.
    res = _approve_manifest(client, manifest_id, digest, report_digests, actor=STEWARD)
    assert res.status_code == 409
    assert any("two-person-rule" in i for i in res.json()["detail"]["issues"])

    # Approver must have seen the CURRENT digests.
    res = _approve_manifest(
        client, manifest_id, "sha256:" + "0" * 64, report_digests, actor=APPROVER
    )
    assert res.status_code == 409
    assert any("manifest-digest-seen-mismatch" in i for i in res.json()["detail"]["issues"])

    stale = dict(report_digests, pii="sha256:" + "0" * 64)
    res = _approve_manifest(client, manifest_id, digest, stale, actor=APPROVER)
    assert res.status_code == 409
    assert any("report-digest-seen-mismatch:pii" in i for i in res.json()["detail"]["issues"])

    res = _approve_manifest(client, manifest_id, digest, report_digests, actor=APPROVER)
    assert res.status_code == 200


def test_pii_findings_block_approval(client):
    source_id = _register_source(client)
    _grant(client, source_id)
    manifest_id, digest = _manifest(client, source_id)
    report_digests = _reports(client, manifest_id, pii_status="findings")
    res = _approve_manifest(client, manifest_id, digest, report_digests)
    assert res.status_code == 409
    assert any("report-not-approvable:pii:findings" in i for i in res.json()["detail"]["issues"])


# ── Base-model registry ──────────────────────────────────────────────


def test_base_model_approval_requires_evaluation_and_two_people(client):
    res = client.post(
        "/api/model-serving/internal/model-program/base-models",
        json={
            "modelRef": "hf:example/open-1b@rev0",
            "displayName": "Example Open 1B",
            "licenseIdentifier": "Apache-2.0",
            "terms": {"url": "https://example.com/license", "retrievedAt": "2026-08-11"},
            "provenance": {"hub": "example"},
            "actorId": STEWARD,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200
    base_id = res.json()["baseModelId"]

    # Downloadable ≠ approved: no evaluation, no approval.
    res = client.post(
        f"/api/model-serving/internal/model-program/base-models/{base_id}/decision",
        json={"decision": "approved", "actorId": APPROVER},
        headers=TOKEN,
    )
    assert res.status_code == 409
    assert any("not-evaluated" in i for i in res.json()["detail"]["issues"])

    res = client.post(
        f"/api/model-serving/internal/model-program/base-models/{base_id}/evaluation",
        json={
            "evaluationReport": {"capability": "ok", "safety": "ok"},
            "weightsDigest": "sha256:" + "1" * 64,
            "actorId": STEWARD,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200

    res = client.post(
        f"/api/model-serving/internal/model-program/base-models/{base_id}/decision",
        json={"decision": "approved", "actorId": STEWARD},
        headers=TOKEN,
    )
    assert res.status_code == 409
    assert any("two-person-rule" in i for i in res.json()["detail"]["issues"])

    res = client.post(
        f"/api/model-serving/internal/model-program/base-models/{base_id}/decision",
        json={"decision": "approved", "actorId": APPROVER},
        headers=TOKEN,
    )
    assert res.status_code == 200


# ── Campaigns ────────────────────────────────────────────────────────


def test_campaign_creation_gates(client):
    _source, manifest_id, _digest = _approved_manifest(client)

    res = _campaign(client, manifest_id, familyMember="aivo-safety")
    assert res.status_code == 422
    assert any("model_family_member_not_planned" in i for i in res.json()["detail"]["issues"])

    res = _campaign(client, manifest_id, configDigest="sha256:" + "0" * 64)
    assert res.status_code == 422
    assert any("does-not-match-canonical-config" in i for i in res.json()["detail"]["issues"])

    res = _campaign(client, str(uuid.uuid4()))
    assert res.status_code == 422
    assert any("manifest-unknown" in i for i in res.json()["detail"]["issues"])

    res = _campaign(client, manifest_id, track="track-a", baseModelRef="hf:no/such@rev")
    assert res.status_code == 422
    assert any("baseModelRef:not-approved" in i for i in res.json()["detail"]["issues"])

    res = _campaign(client, manifest_id)
    assert res.status_code == 200, res.text


def test_campaign_refuses_unapproved_manifest(client):
    source_id = _register_source(client)
    _grant(client, source_id)
    manifest_id, _digest = _manifest(client, source_id)  # built, NOT approved
    res = _campaign(client, manifest_id)
    assert res.status_code == 422
    assert any("manifest-not-approved" in i for i in res.json()["detail"]["issues"])


def test_full_campaign_lifecycle_with_signed_receipt(client, db):
    _source, manifest_id, manifest_digest = _approved_manifest(client)
    res = _campaign(client, manifest_id)
    campaign_id = res.json()["campaignId"]
    detail = client.get(f"/api/model-serving/model-program/campaigns/{campaign_id}").json()
    config_digest = detail["campaign"]["config_digest"]

    # Two-person rule: the author cannot approve their own campaign.
    res = _transition(client, campaign_id, "approved", actor=STEWARD)
    assert res.status_code == 409
    assert any("two-person-rule" in i for i in res.json()["detail"]["issues"])
    assert _transition(client, campaign_id, "approved", actor=APPROVER).status_code == 200
    assert _transition(client, campaign_id, "queued", actor=APPROVER).status_code == 200

    # The transition map is closed — no shortcut to running via the API.
    res = _transition(client, campaign_id, "completed", actor=APPROVER)
    assert res.status_code == 422
    assert "toStatus:runner-protocol-only:completed" in res.json()["detail"]["issues"]

    # Runner protocol: wrong token refused.
    res = client.post(
        "/api/model-serving/internal/model-program/campaigns/claim",
        json={"runnerId": "runner-1"},
        headers={"x-runner-token": "wrong"},
    )
    assert res.status_code == 401

    res = client.post(
        "/api/model-serving/internal/model-program/campaigns/claim",
        json={"runnerId": "runner-1"},
        headers=RUNNER,
    )
    assert res.status_code == 200
    claimed = res.json()
    assert claimed["claimed"] is True
    assert claimed["campaign"]["id"] == campaign_id
    assert claimed["campaign"]["manifests"][0]["manifest_digest"] == manifest_digest

    # Heartbeat extends only for the lease holder.
    res = client.post(
        f"/api/model-serving/internal/model-program/campaigns/{campaign_id}/heartbeat",
        json={"runnerId": "runner-2"},
        headers=RUNNER,
    )
    assert res.status_code == 409
    res = client.post(
        f"/api/model-serving/internal/model-program/campaigns/{campaign_id}/heartbeat",
        json={"runnerId": "runner-1"},
        headers=RUNNER,
    )
    assert res.status_code == 200

    # Clean suspension → claimable again (resume).
    res = client.post(
        f"/api/model-serving/internal/model-program/campaigns/{campaign_id}/suspend",
        json={"runnerId": "runner-1", "checkpoint": {"step": 2, "dataIndex": 8}},
        headers=RUNNER,
    )
    assert res.status_code == 200
    res = client.post(
        "/api/model-serving/internal/model-program/campaigns/claim",
        json={"runnerId": "runner-2"},
        headers=RUNNER,
    )
    assert res.json()["claimed"] is True

    artifact = "sha256:" + "a" * 64

    # An UNSIGNED receipt cannot complete a campaign.
    unsigned = _signed_receipt(manifest_digest, config_digest, artifact, unsigned=True)
    res = client.post(
        f"/api/model-serving/internal/model-program/campaigns/{campaign_id}/complete",
        json={"runnerId": "runner-2", "artifactDigest": artifact, "receipt": unsigned},
        headers=RUNNER,
    )
    assert res.status_code == 409
    assert "missing:signature" in res.json()["detail"]["issues"]

    # A receipt for a DIFFERENT corpus cannot complete this campaign.
    wrong_corpus = _signed_receipt("sha256:" + "9" * 64, config_digest, artifact)
    res = client.post(
        f"/api/model-serving/internal/model-program/campaigns/{campaign_id}/complete",
        json={"runnerId": "runner-2", "artifactDigest": artifact, "receipt": wrong_corpus},
        headers=RUNNER,
    )
    assert res.status_code == 409
    assert "receipt-corpus-manifest-not-pinned-by-campaign" in res.json()["detail"]["issues"]

    good = _signed_receipt(manifest_digest, config_digest, artifact)
    res = client.post(
        f"/api/model-serving/internal/model-program/campaigns/{campaign_id}/complete",
        json={"runnerId": "runner-2", "artifactDigest": artifact, "receipt": good},
        headers=RUNNER,
    )
    assert res.status_code == 200, res.text
    receipt_digest = res.json()["receiptDigest"]

    assert _transition(client, campaign_id, "evaluating", actor=APPROVER).status_code == 200
    res = _transition(client, campaign_id, "qualified", actor=APPROVER)
    assert res.status_code == 409  # scorecard required

    # A structurally-empty scorecard cannot qualify anything.
    res = _transition(
        client,
        campaign_id,
        "qualified",
        actor=APPROVER,
        scorecard={"scorecardId": "sc-1", "dataOrigin": "synthetic"},
    )
    assert res.status_code == 409

    # A perfect scorecard for a DIFFERENT artifact qualifies nothing here.
    wrong = _passing_scorecard(
        artifact,
        receipt_digest,
        manifest_digest,
        override_artifact_digest="sha256:" + "f" * 64,
    )
    res = _transition(client, campaign_id, "qualified", actor=APPROVER, scorecard=wrong)
    assert res.status_code == 409
    assert any("binding-mismatch:artifactDigest" in i for i in res.json()["detail"]["issues"])

    # A scorecard with an unpassed category is refused.
    unpassed = _passing_scorecard(
        artifact, receipt_digest, manifest_digest, status_for_all="not_run"
    )
    res = _transition(client, campaign_id, "qualified", actor=APPROVER, scorecard=unpassed)
    assert res.status_code == 409
    assert any("category-not-run" in i for i in res.json()["detail"]["issues"])

    # F20 two-person rule on qualification: with a PASSING document in hand,
    # neither the author (STEWARD) nor the training approver (APPROVER) may
    # qualify — the campaign stays at `evaluating` until a third person does.
    good = _passing_scorecard(artifact, receipt_digest, manifest_digest)
    for insider in (STEWARD, APPROVER):
        res = _transition(client, campaign_id, "qualified", actor=insider, scorecard=good)
        assert res.status_code == 409, res.text
        assert (
            "two-person-rule:qualifier-must-differ-from-author-and-approver"
            in res.json()["detail"]["issues"]
        )
        detail = client.get(f"/api/model-serving/model-program/campaigns/{campaign_id}").json()
        assert detail["campaign"]["status"] == "evaluating"
    res = _transition(client, campaign_id, "qualified", actor=QUALIFIER, scorecard=good)
    assert res.status_code == 200, res.text

    # REGISTERED requires an actual deployment binding at offline.
    res = _transition(client, campaign_id, "registered", actor=APPROVER)
    assert res.status_code == 409
    assert any("no-deployment-binding" in i for i in res.json()["detail"]["issues"])

    # A well-formed (0248 scorecard_keys_ck) offline binding whose receipt
    # evidence is missing — the honest `unverified_legacy` shape.
    legacy_scorecard = {
        "scorecardId": "sc-1",
        "modelId": "aivo-educore",
        "modelVersion": "0.1.0-mptest",
        "evaluatedAt": "2026-07-01T00:00:00Z",
        "dataOrigin": "real",
        "datasetManifestIds": [manifest_digest],
    }
    with db.begin() as conn:
        conn.execute(
            text(
                """INSERT INTO model_deployment_bindings
                    (deployment_id, model_id, model_version, artifact_digest, stage,
                     scorecard, gateway_route, activated_at, active, receipt_status)
                   VALUES ('dep_mptest_1', 'aivo-educore', '0.1.0-mptest', :digest,
                           'offline', CAST(:scorecard AS jsonb),
                           'model-serving-svc:/v1/aivo-educore/invoke', now(), false,
                           'unverified_legacy')"""
            ),
            {"digest": artifact, "scorecard": json.dumps(legacy_scorecard)},
        )
    assert _transition(client, campaign_id, "registered", actor=APPROVER).status_code == 200

    events = client.get(f"/api/model-serving/model-program/campaigns/{campaign_id}").json()[
        "campaign"
    ]["events"]
    transitions = [(e["from_status"], e["to_status"]) for e in events]
    assert ("draft", "approved") in transitions
    assert ("evaluating", "qualified") in transitions
    assert ("qualified", "registered") in transitions
    # The audit trail names the third person — the refused attempts left none.
    qualified_events = [e for e in events if e["to_status"] == "qualified"]
    assert [e["actor"] for e in qualified_events] == [f"user-unverified:{QUALIFIER}"]


def test_runner_failure_and_attempt_cap(client):
    _source, manifest_id, _digest = _approved_manifest(client)
    res = _campaign(client, manifest_id, maxAttempts=1)
    campaign_id = res.json()["campaignId"]
    assert _transition(client, campaign_id, "approved", actor=APPROVER).status_code == 200
    assert _transition(client, campaign_id, "queued", actor=APPROVER).status_code == 200

    res = client.post(
        "/api/model-serving/internal/model-program/campaigns/claim",
        json={"runnerId": "runner-1"},
        headers=RUNNER,
    )
    assert res.json()["claimed"] is True
    res = client.post(
        f"/api/model-serving/internal/model-program/campaigns/{campaign_id}/fail",
        json={"runnerId": "runner-1", "reason": "OOM on step 3"},
        headers=RUNNER,
    )
    assert res.status_code == 200

    # failed → queued is allowed, but the attempt cap stops the claim.
    assert _transition(client, campaign_id, "queued", actor=APPROVER).status_code == 200
    res = client.post(
        "/api/model-serving/internal/model-program/campaigns/claim",
        json={"runnerId": "runner-1"},
        headers=RUNNER,
    )
    assert res.json()["claimed"] is False


def test_cancellation_requires_reason_and_is_terminal(client):
    _source, manifest_id, _digest = _approved_manifest(client)
    campaign_id = _campaign(client, manifest_id).json()["campaignId"]
    res = _transition(client, campaign_id, "cancelled", actor=STEWARD)
    assert res.status_code == 409
    assert any("reason:required" in i for i in res.json()["detail"]["issues"])
    res = _transition(client, campaign_id, "cancelled", actor=STEWARD, reason="superseded")
    assert res.status_code == 200
    res = _transition(client, campaign_id, "approved", actor=APPROVER)
    assert res.status_code == 409  # terminal
