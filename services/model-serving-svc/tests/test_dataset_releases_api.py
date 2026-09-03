"""Dataset release registry (CC-28) against the real migrated schema
(DATABASE_URL required; migration 0256 applied on top of 0214/0250/0253).

Proves, end to end over the DB-backed API: a real fixture release seeded
from its metadata-only plan; idempotent re-seed (recording late
approvals); a second signed release claiming the same id conflicts;
family confusion refused at the API (manifest kind / prefix / principal /
shard key of another family); EVERY fact the signed receipt does not bind
refused (extra shard, record count, reports digest, gate summary,
artifact digest, index, manifest edit, stale seed digest) — the reviewer's
probe — and the row persisted from the receipt; receipt and approval
signatures verified against the keyring (no keyring → 503); two-person
approvals with self-approval and same-person refused; activation only
when approved; deleted records block activation AND rollback (route and
the 0256 status-gate trigger alike); supersede + rollback; revocation
tombstone propagation to consumers, per edition or for every edition;
deletion propagation; a training campaign refused as consumer of a
reference release; runner credential refused; no record text in any row.
Review round 2: a rollback target is BOUND to the release's own family
and dataset (422 at seed even for a re-signed plan, the 0256 previous
gate on SQL, 409 at rollback with the gate disabled and the defect
planted); an override-clock release needs the registry's dev posture.

Every record is a SYNTHETIC fixture from ml/tests/fixtures/release.
"""

from __future__ import annotations

import json
import os
import sys
from dataclasses import replace
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "ml" / "tests" / "fixtures" / "release"))

TOKEN = {"x-service-token": "test-token"}
RUNNER = {"x-runner-token": "runner-token"}
SEEDER = "11111111-1111-4111-8111-111111111111"
OPS = "22222222-2222-4222-8222-222222222222"
LEGAL, EDU = "u-legal-approver", "u-education-approver"
KEY = "test-release-families-key"

TABLES = [
    "dataset_release_events",
    "dataset_release_consumers",
    "dataset_release_approvals",
    "dataset_release_source_refs",
    "dataset_release_indexes",
    "dataset_release_shards",
    "dataset_releases",
]

pytestmark = pytest.mark.skipif(
    not os.environ.get("DATABASE_URL"), reason="DATABASE_URL required (registry-backed tests)"
)


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    monkeypatch.setenv("AIVO_TRAINING_RUNNER_TOKEN", "runner-token")
    # The fixture release is signed with the testkit keyring; the service
    # verifies with the SAME key (a different key refuses — proven below).
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", KEY)
    # Every fixture release runs under a FIXED clock (clockSource=override):
    # the registry accepts it only under its dev posture, set on purpose here
    # and removed in the test that proves the refusal.
    monkeypatch.setenv("AIVO_DATASET_RELEASE_ALLOW_CLOCK_OVERRIDE", "1")


@pytest.fixture()
def db():
    url = os.environ["DATABASE_URL"]
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+psycopg2://", 1)
    elif url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg2://", 1)
    engine = create_engine(url)
    with engine.begin() as conn:
        exists = conn.execute(text("SELECT to_regclass('public.dataset_releases')")).scalar()
        if exists is None:
            pytest.skip("migration 0256 not applied on this DATABASE_URL")
        for user_id, name in ((SEEDER, "Release Seeder"), (OPS, "Release Ops")):
            conn.execute(
                text(
                    """INSERT INTO users (id, name, role) VALUES
                       (CAST(:id AS uuid), :name, 'PLATFORM_ADMIN')
                       ON CONFLICT (id) DO NOTHING"""
                ),
                {"id": user_id, "name": name},
            )
        conn.execute(text(f"TRUNCATE {', '.join(TABLES)} CASCADE"))
    yield engine
    engine.dispose()


@pytest.fixture()
def client(db):
    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


@pytest.fixture()
def fixture_release(tmp_path):
    """A REAL fixture release (shards in a local store) and its seed plan."""
    from aivo_ml.corpus.release_families import LocalReleaseObjectStore, release_family
    from aivo_ml.corpus.seeding import build_seed_plan
    from release_testkit import KEYRING, fixture_request

    store = LocalReleaseObjectStore(tmp_path / "store")
    request = fixture_request("aivo_educore_sft")
    release = release_family(request, store, tmp_path / "releases", keyring=KEYRING)
    return request, store, release, build_seed_plan(release.out_dir)


def _approval(release, kind, approver):
    from aivo_ml.corpus.release_families import ReleaseApproval, digest_of
    from release_testkit import KEYRING, NOW

    manifest = release.release_manifest
    approval = ReleaseApproval(
        release_id=manifest["releaseId"],
        kind=kind,
        approver=approver,
        decided_at=NOW,
        rationale="Reviewed the release manifest, gate report and bill of data.",
        release_manifest_digest_seen=digest_of(manifest),
        reports_digest_seen=manifest["reportsDigest"],
    )
    approval.sign(KEYRING)
    return approval.to_dict()


def _seed(client, plan, expect=200, actor=SEEDER, headers=TOKEN):
    res = client.post(
        "/api/model-serving/internal/model-program/dataset-releases",
        json={**plan, "actorId": actor},
        headers=headers,
    )
    assert res.status_code == expect, res.text
    return res.json()


def _post(client, path, body, expect=200, actor=OPS):
    res = client.post(
        f"/api/model-serving/internal/model-program/dataset-releases/{path}",
        json={**body, "actorId": actor},
        headers=TOKEN,
    )
    assert res.status_code == expect, res.text
    return res.json()


def _get(client, release_id, expect=200):
    res = client.get(f"/api/model-serving/model-program/dataset-releases/{release_id}")
    assert res.status_code == expect, res.text
    return res.json()


def _copy(doc):
    return json.loads(json.dumps(doc))


def _approve_both(client, release, rid):
    _post(client, f"{rid}/approvals", {"approval": _approval(release, "legal_rights", LEGAL)})
    _post(client, f"{rid}/approvals", {"approval": _approval(release, "educational_data", EDU)})


def _second_version(request, store, tmp_path, previous_id):
    from aivo_ml.corpus.release_families import release_family
    from aivo_ml.corpus.seeding import build_seed_plan
    from release_testkit import KEYRING, fixture_request

    v2_request = replace(
        fixture_request("aivo_educore_sft", version="1.0.1"), previous_release_id=previous_id
    )
    v2 = release_family(v2_request, store, tmp_path / "releases", keyring=KEYRING)
    return v2, build_seed_plan(v2.out_dir)


# ── Pure validators (no DB) ──────────────────────────────────────────


def _valid_seed_body():
    from model_serving_svc.model_program import canonical_digest, seed_plan_digest

    sha, msha, isha = "a" * 64, "b" * 64, "c" * 64
    prefix = f"released-shards/aivo-educore-sft/fx-ds/{msha}/"
    shard = {
        "shardIndex": 0,
        "sha256": sha,
        "byteSize": 10,
        "recordCount": 6,
        "storageKey": f"{prefix}{sha}/train-00000.jsonl",
        "split": "train",
    }
    index = {
        "indexKind": "record_index",
        "status": "built",
        "digest": "sha256:" + isha,
        "storageKey": f"{prefix}{isha}/record-index.json",
    }
    artifacts = {
        "bill-of-data.json": {
            "digest": "sha256:" + "d" * 64,
            "storageKey": f"{prefix}{'d' * 64}/bill-of-data.json",
        }
    }
    gates = {"pii_identifiers": {"status": "pass", "measured": 6, "findings": 0}}
    refs = [
        {
            "sourceCardId": "c",
            "sourceCardVersion": "1",
            "rightsSourceId": "r",
            "recordCount": 6,
        }
    ]
    manifest = {
        "manifestKind": "aivo.release.aivo-educore-sft/1",
        "releaseId": "aivo_educore_sft/fx-ds/1.0.0",
        "family": "aivo_educore_sft",
        "datasetName": "fx-ds",
        "datasetVersion": "1.0.0",
        "datasetManifestDigest": "sha256:" + sha,
        "reportsDigest": "sha256:" + sha,
        "reportDigests": {"releaseGateReport": "sha256:" + sha},
        "storeKind": "training",
        "principal": "aivo-model-training-rw",
        "storagePrefix": prefix,
        "shards": [{**shard, "firstRecordId": "r0", "lastRecordId": "r5"}],
        "indexes": [{**index, "entries": 6}],
        "artifacts": artifacts,
        "splits": {"scheme": "grouped", "counts": {"train": 6}},
        "recordCount": 6,
        "gateSummary": gates,
        "sourceRefs": refs,
        "releasedAt": "2026-09-02T00:00:00Z",
        "clockSource": "wall-clock",
        "releaser": "u-r",
        "previousReleaseId": None,
    }
    receipt = {
        "receiptKind": "aivo.release-receipt/1",
        "outcome": "released",
        "releaseId": manifest["releaseId"],
        "family": "aivo_educore_sft",
        "manifestKind": manifest["manifestKind"],
        "releaseManifestDigest": canonical_digest(manifest),
        "releaseManifestKey": f"{prefix}{sha}/release-manifest.json",
        "reportsDigest": manifest["reportsDigest"],
        "storagePrefix": prefix,
        "shards": [
            {k: shard[k] for k in ("sha256", "storageKey", "byteSize", "recordCount", "split")}
        ],
        "indexes": [index],
        "artifacts": artifacts,
        "releasedAt": manifest["releasedAt"],
        "clockSource": "wall-clock",
        "releaser": "u-r",
        "signature": {
            "alg": "hmac-sha256",
            "keyVersion": 1,
            "signer": "x",
            "signedAt": "2026-09-02T00:00:00Z",
            "payloadSha256": "sha256:" + sha,
            "signature": "ab",
        },
    }
    body = {
        "planKind": "aivo.seed-plan/1",
        "releaseId": manifest["releaseId"],
        "family": "aivo_educore_sft",
        "manifestKind": manifest["manifestKind"],
        "datasetName": "fx-ds",
        "datasetVersion": "1.0.0",
        "releaseManifestDigest": receipt["releaseManifestDigest"],
        "releaseManifestKey": receipt["releaseManifestKey"],
        "datasetManifestDigest": manifest["datasetManifestDigest"],
        "reportsDigest": manifest["reportsDigest"],
        "reportDigests": manifest["reportDigests"],
        "storeKind": "training",
        "principal": "aivo-model-training-rw",
        "storagePrefix": prefix,
        "recordCount": 6,
        "shards": [shard],
        "indexes": [{**index, "descriptor": {"entries": 6}}],
        "artifacts": artifacts,
        "gateSummary": gates,
        "sourceRefs": refs,
        "splits": {"train": 6},
        "releaseManifest": manifest,
        "receipt": receipt,
        "releaser": "u-r",
        "releasedAt": manifest["releasedAt"],
        "clockSource": "wall-clock",
        "previousReleaseId": None,
    }
    body["seedDigest"] = seed_plan_digest(body)
    return body


def _rebound(body, **manifest_over):
    """The body with its manifest changed and every repeated fact and digest
    re-bound (the pure validator does not verify the signature)."""
    from model_serving_svc.model_program import canonical_digest, seed_plan_digest

    out = _copy(body)
    out["releaseManifest"].update(manifest_over)
    out["receipt"]["releaseManifestDigest"] = canonical_digest(out["releaseManifest"])
    out["releaseManifestDigest"] = out["receipt"]["releaseManifestDigest"]
    for key, value in manifest_over.items():
        if key in out:
            out[key] = value
        if key in out["receipt"]:
            out["receipt"][key] = value
    out["seedDigest"] = seed_plan_digest(out)
    return out


def test_seed_validator_binds_the_predecessor_and_the_clock_source():
    from model_serving_svc.model_program import (
        release_clock_override_allowed,
        release_previous_binding_issues,
        seed_plan_digest,
        validate_release_seed,
    )

    body = _valid_seed_body()
    assert validate_release_seed(body) == []
    cases = {
        "curriculum_reference_graph/fx-ds/1.0.0": "previousReleaseId:not-the-same-family-and-dataset",
        "aivo_educore_sft/other-ds/1.0.0": "previousReleaseId:not-the-same-family-and-dataset",
        "aivo_educore_sft/fx-ds/1.0.0": "previousReleaseId:names-itself",
        "not a release id": "previousReleaseId:invalid-format",
    }
    for previous, expected in cases.items():
        issues = validate_release_seed(_rebound(body, previousReleaseId=previous))
        assert any(i.startswith(expected) for i in issues), (previous, issues)
    assert (
        validate_release_seed(_rebound(body, previousReleaseId="aivo_educore_sft/fx-ds/0.9.0"))
        == []
    )
    assert validate_release_seed(_rebound(body, clockSource="system")) == [
        "clockSource:unknown:system"
    ]
    assert validate_release_seed(_rebound(body, clockSource="override")) == []
    unbound = _copy(body)
    unbound["clockSource"] = "override"
    unbound["seedDigest"] = seed_plan_digest(unbound)
    issues = validate_release_seed(unbound)
    assert {"clockSource:not-bound-by-receipt", "clockSource:not-bound-by-manifest"} <= set(issues)
    row = {"family": "aivo_educore_sft", "dataset_name": "fx-ds", "release_id": "x"}
    assert release_previous_binding_issues(row, {**row, "release_id": "y"}) == []
    assert release_previous_binding_issues(
        row, {"family": "curriculum_reference_graph", "dataset_name": "fx-ds", "release_id": "y"}
    ) == ["previousReleaseId:not-the-same-family-and-dataset:y"]
    assert release_previous_binding_issues(
        row,
        {"family": "aivo_educore_sft", "dataset_name": "other", "release_id": "z"},
        "previous-release-",
    ) == ["previous-release-not-the-same-family-and-dataset:z"]
    assert release_clock_override_allowed({}) is False
    assert (
        release_clock_override_allowed({"AIVO_DATASET_RELEASE_ALLOW_CLOCK_OVERRIDE": "1"}) is True
    )
    assert (
        release_clock_override_allowed({"AIVO_DATASET_RELEASE_ALLOW_CLOCK_OVERRIDE": "yes"})
        is False
    )


def test_seed_validator_refuses_family_confusion_and_content():
    from model_serving_svc.model_program import validate_release_seed

    base = _valid_seed_body()
    sha, msha = "a" * 64, "b" * 64
    assert validate_release_seed(base) == []
    assert any(
        "manifestKind:not-the-family-kind" in i
        for i in validate_release_seed(
            {**base, "manifestKind": "aivo.release.curriculum-reference-graph/1"}
        )
    )
    assert any(
        "storagePrefix:outside-family-prefix" in i
        for i in validate_release_seed(
            {**base, "storagePrefix": f"retrieval-index/reference-graph/fx-ds/{msha}/"}
        )
    )
    assert any(
        "principal:not-the-family-principal" in i
        for i in validate_release_seed({**base, "principal": "aivo-evaluation-registry-rw"})
    )
    foreign_shard = {
        **base["shards"][0],
        "storageKey": f"evaluation/released-suites/fx-ds/{msha}/{sha}/eval-00000.jsonl",
    }
    issues = validate_release_seed({**base, "shards": [foreign_shard]})
    assert any(
        "shards[0].storageKey:key-belongs-to-family:evaluation_only_suites" in i for i in issues
    )
    assert any("content-key:$.records" in i for i in validate_release_seed({**base, "records": []}))
    assert any(
        "content-key:$.gateSummary.prompt" in i
        for i in validate_release_seed({**base, "gateSummary": {"prompt": "x"}})
    )
    assert any(
        "datasetVersion:mutable" in i
        for i in validate_release_seed(
            {**base, "datasetVersion": "latest", "releaseId": "aivo_educore_sft/fx-ds/latest"}
        )
    )
    assert any(
        "family:unknown" in i for i in validate_release_seed({**base, "family": "aivo_generic"})
    )


def test_seed_validator_binds_every_fact_to_the_signed_receipt():
    from model_serving_svc.model_program import seed_plan_digest, validate_release_seed

    base = _valid_seed_body()

    def issues_for(mutate):
        altered = _copy(base)
        mutate(altered)
        altered["seedDigest"] = seed_plan_digest(altered)
        return validate_release_seed(altered)

    first = base["shards"][0]
    extra = {
        **first,
        "shardIndex": 1,
        "sha256": "e" * 64,
        "storageKey": first["storageKey"].replace(first["sha256"], "e" * 64),
    }
    assert any(
        i.startswith("shard-not-bound-by-receipt")
        for i in issues_for(lambda b: b["shards"].append(extra))
    )
    assert any(
        i.startswith("recordCount:not-the-receipt-shard-total")
        for i in issues_for(lambda b: b.update(recordCount=999))
    )
    assert "reportsDigest:not-bound-by-receipt" in issues_for(
        lambda b: b.update(reportsDigest="sha256:" + "e" * 64)
    )
    assert "gateSummary:not-bound-by-manifest" in issues_for(
        lambda b: b["gateSummary"]["pii_identifiers"].update(status="fail")
    )
    assert "release-manifest-digest-not-bound-by-receipt" in issues_for(
        lambda b: b["releaseManifest"].update(recordCount=999)
    )
    assert "artifacts:not-bound-by-receipt" in issues_for(
        lambda b: b["artifacts"]["bill-of-data.json"].update(digest="sha256:" + "f" * 64)
    )
    assert any(
        i.startswith("index-not-bound-by-receipt")
        for i in issues_for(
            lambda b: b["indexes"].append(
                {**base["indexes"][0], "indexKind": "search_index", "descriptor": {}}
            )
        )
    )
    assert "releaseManifest:required" in validate_release_seed(
        {k: v for k, v in base.items() if k != "releaseManifest"}
    )
    assert "artifacts:required" in validate_release_seed({**base, "artifacts": {}})
    # The declared seed digest must be the digest of THIS plan.
    assert "seedDigest:not-the-digest-of-this-plan" in validate_release_seed(
        {**base, "seedDigest": "sha256:" + "f" * 64}
    )


# ── DB-backed lifecycle ──────────────────────────────────────────────


def test_seed_is_idempotent_records_late_approvals_and_a_second_release_conflicts(
    client, fixture_release, tmp_path
):
    from aivo_ml.corpus.release_families import release_family
    from aivo_ml.corpus.seeding import build_seed_plan
    from release_testkit import KEYRING

    request, store, release, plan = fixture_release
    first = _seed(client, plan)
    assert first["seeded"] is True and first["approvalState"] == "pending"
    again = _seed(client, plan)
    assert again["seeded"] is False and again["idempotent"] is True
    assert again["seedDigest"] == plan["seedDigest"] and again["approvalsRecorded"] == []
    # A stale seed digest on the same facts is a 422: the registry recomputes it.
    body = _seed(client, {**plan, "seedDigest": "sha256:" + "f" * 64}, expect=422)
    assert "seedDigest:not-the-digest-of-this-plan" in body["detail"]["issues"]
    # A re-seed carrying an approval the row lacks records it (same facts).
    late = _seed(client, {**plan, "approvals": [_approval(release, "legal_rights", LEGAL)]})
    assert late["idempotent"] is True and late["approvalsRecorded"] == ["legal_rights"]
    detail = _get(client, plan["releaseId"])
    assert [a["kind"] for a in detail["approvals"]] == ["legal_rights"]
    assert detail["release"]["family"] == "aivo_educore_sft"
    assert detail["release"]["status"] == "released"
    assert len(detail["shards"]) == len(release.release_manifest["shards"])
    assert {s["storage_key"] for s in detail["shards"]} == {
        s["storageKey"] for s in release.release_manifest["shards"]
    }
    # Persisted FROM the receipt / the manifest it signs.
    assert detail["release"]["record_count"] == sum(
        s["recordCount"] for s in release.release_receipt["shards"]
    )
    assert detail["release"]["reports_digest"] == release.release_receipt["reportsDigest"]
    assert detail["artifacts"] == release.release_receipt["artifacts"]
    assert detail["releaseManifest"] == release.release_manifest
    assert [e["kind"] for e in detail["events"]] == [
        "seeded",
        "seed-idempotent",
        "seed-idempotent",
    ]
    assert detail["events"][-1]["details"]["approvalsRecorded"] == ["legal_rights"]
    # No record text anywhere in what the registry holds.
    text_blob = json.dumps(detail)
    for r in request.records:
        assert r["content"]["response"] not in text_blob
    listing = client.get("/api/model-serving/model-program/dataset-releases").json()
    assert [r["release_id"] for r in listing["releases"]] == [plan["releaseId"]]
    assert listing["releases"][0]["shard_count"] == len(detail["shards"])
    # A second SIGNED release claiming the same id is a conflict, never an overwrite.
    other = release_family(
        replace(request, now="2026-09-02T00:01:00Z"), store, tmp_path / "elsewhere", keyring=KEYRING
    )
    other_plan = build_seed_plan(other.out_dir)
    assert other_plan["seedDigest"] != plan["seedDigest"]
    _seed(client, other_plan, expect=409)
    assert _get(client, plan["releaseId"])["release"]["seed_digest"] == plan["seedDigest"]


def test_family_confusion_is_refused_by_the_api_and_the_schema(client, fixture_release):
    _request, _store, _release, plan = fixture_release
    foreign_kind = {**plan, "manifestKind": "aivo.release.curriculum-reference-graph/1"}
    body = _seed(client, foreign_kind, expect=422)
    assert any("manifestKind:not-the-family-kind" in i for i in body["detail"]["issues"])
    shards = _copy(plan["shards"])
    shards[0]["storageKey"] = shards[0]["storageKey"].replace(
        "released-shards/aivo-educore-sft/", "evaluation/released-suites/"
    )
    body = _seed(client, {**plan, "shards": shards}, expect=422)
    assert any(
        "key-belongs-to-family:evaluation_only_suites" in i for i in body["detail"]["issues"]
    )
    body = _seed(client, {**plan, "records": [{"prompt": "leak"}]}, expect=422)
    assert any(i.startswith("content-key:") for i in body["detail"]["issues"])


def test_the_registry_refuses_every_fact_the_signed_receipt_does_not_bind(
    client, db, fixture_release
):
    """The reviewer's live probe, re-run against the fixed route: a plan with
    an extra shard, recordCount 999 and a reports digest the receipt never
    signed is refused (422) and nothing is registered — even when the seed
    digest is recomputed over the altered plan. Then the same facts planted
    straight into the schema are refused by the 0256 binding CHECKs and
    triggers."""
    from model_serving_svc.model_program import seed_plan_digest

    _request, _store, release, plan = fixture_release
    rid = plan["releaseId"]
    first = plan["shards"][0]
    probe = _copy(plan)
    probe["shards"].append(
        {
            **first,
            "shardIndex": 9,
            "sha256": "d" * 64,
            "storageKey": first["storageKey"].replace(first["sha256"], "d" * 64),
        }
    )
    probe["recordCount"] = 999
    probe["reportsDigest"] = "sha256:" + "e" * 64
    probe["seedDigest"] = seed_plan_digest(probe)
    body = _seed(client, probe, expect=422)
    issues = body["detail"]["issues"]
    assert any(i.startswith("shard-not-bound-by-receipt") for i in issues)
    assert any(i.startswith("recordCount:not-the-receipt-shard-total") for i in issues)
    assert "reportsDigest:not-bound-by-receipt" in issues
    _get(client, rid, expect=404)
    for mutate, needle in (
        (lambda p: p["gateSummary"]["pii_identifiers"].update(status="fail"), "gateSummary"),
        (lambda p: p["releaseManifest"].update(recordCount=999), "release-manifest-digest"),
        (
            lambda p: p["artifacts"]["dataset-card.json"].update(digest="sha256:" + "a" * 64),
            "artifacts",
        ),
        (lambda p: p["sourceRefs"].pop(), "sourceRefs"),
        (lambda p: p.update(releaser="u-attacker"), "releaser"),
    ):
        altered = _copy(plan)
        mutate(altered)
        altered["seedDigest"] = seed_plan_digest(altered)
        body = _seed(client, altered, expect=422)
        assert any(needle in i for i in body["detail"]["issues"]), (needle, body)
        _get(client, rid, expect=404)

    # The schema alone: plant the same facts with SQL (bypassing the route).
    _seed(client, plan)
    manifest, receipt = release.release_manifest, release.release_receipt
    with db.begin() as conn:
        row = (
            conn.execute(
                text(
                    "SELECT id, receipt, storage_prefix FROM dataset_releases WHERE release_id = :rid"
                ),
                {"rid": rid},
            )
            .mappings()
            .one()
        )

    def planted(statement, params):
        with pytest.raises(IntegrityError) as exc, db.begin() as conn:
            conn.execute(text(statement), params)
        return str(exc.value.orig).splitlines()[0]

    assert "not bound by the release's signed receipt" in planted(
        """INSERT INTO dataset_release_shards
             (release_id, shard_index, sha256, byte_size, record_count, storage_key, split)
           VALUES (:rid, 9, :sha, 10, 1, :key, 'train')""",
        {
            "rid": str(row["id"]),
            "sha": "d" * 64,
            "key": first["storageKey"].replace(first["sha256"], "d" * 64),
        },
    )
    assert "facts are immutable" in planted(
        "UPDATE dataset_releases SET record_count = 999 WHERE id = :id", {"id": str(row["id"])}
    )
    # Refused by the receipt-binding OR the manifest-binding CHECK (both
    # disagree with record_count 999; PostgreSQL reports whichever it
    # evaluates first).
    assert "_binding_ck" in planted(
        """INSERT INTO dataset_releases
             (release_id, family, manifest_kind, dataset_name, dataset_version,
              release_manifest_digest, release_manifest_key, dataset_manifest_digest,
              reports_digest, report_digests, store_kind, principal, storage_prefix,
              gate_summary, splits, record_count, receipt, release_manifest, artifact_digests,
              seed_digest, releaser, released_at, seeded_by)
           VALUES (:rid, :family, :kind, :name, '9.9.9', :rmd, :rmk, :dmd, :rpd,
                   CAST(:rds AS jsonb), :store, :principal, :prefix, CAST(:gates AS jsonb),
                   CAST(:splits AS jsonb), 999, CAST(:receipt AS jsonb),
                   CAST(:manifest AS jsonb), CAST(:artifacts AS jsonb), :seed, :releaser,
                   CAST(:released AS timestamptz), CAST(:actor AS uuid))""",
        {
            "rid": f"aivo_educore_sft/{manifest['datasetName']}/9.9.9",
            "family": "aivo_educore_sft",
            "kind": manifest["manifestKind"],
            "name": manifest["datasetName"],
            "rmd": receipt["releaseManifestDigest"],
            "rmk": receipt["releaseManifestKey"],
            "dmd": manifest["datasetManifestDigest"],
            "rpd": receipt["reportsDigest"],
            "rds": json.dumps(manifest["reportDigests"]),
            "store": manifest["storeKind"],
            "principal": manifest["principal"],
            "prefix": manifest["storagePrefix"],
            "gates": json.dumps(manifest["gateSummary"]),
            "splits": json.dumps(manifest["splits"]["counts"]),
            "receipt": json.dumps(receipt),
            "manifest": json.dumps(manifest),
            "artifacts": json.dumps(receipt["artifacts"]),
            "seed": "sha256:" + "9" * 64,
            "releaser": receipt["releaser"],
            "released": receipt["releasedAt"],
            "actor": SEEDER,
        },
    )


def test_receipt_and_approvals_are_verified_against_the_keyring(
    client, fixture_release, monkeypatch
):
    from model_serving_svc.model_program import seed_plan_digest

    _request, _store, release, plan = fixture_release
    # An UNBOUND receipt field edited after signing: the signature refuses.
    forged = _copy(plan)
    forged["receipt"]["store"]["authoritative"] = True
    forged["seedDigest"] = seed_plan_digest(forged)
    body = _seed(client, forged, expect=422)
    assert any(i.startswith("receipt-signature") for i in body["detail"]["issues"])
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "another-key")
    body = _seed(client, plan, expect=422)
    assert any(i.startswith("receipt-signature") for i in body["detail"]["issues"])
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1")
    _seed(client, plan, expect=503)
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", KEY)
    _seed(client, plan)
    approval = _approval(release, "legal_rights", LEGAL)
    tampered = {
        **approval,
        "approver": "u-forger",
        "signature": {**approval["signature"], "signer": "u-forger"},
    }
    body = _post(client, f"{plan['releaseId']}/approvals", {"approval": tampered}, expect=409)
    assert any(i.startswith("approval-signature") for i in body["detail"]["issues"])


def test_two_person_approval_then_activation_supersede_and_rollback(
    client, fixture_release, tmp_path
):
    _request, store, release, plan = fixture_release
    rid = plan["releaseId"]
    _seed(client, plan)
    body = _post(client, f"{rid}/activate", {}, expect=409)
    assert any(i.startswith("not-approved:approval-missing") for i in body["detail"]["issues"])
    body = _post(
        client,
        f"{rid}/approvals",
        {"approval": _approval(release, "legal_rights", "u-releaser")},
        expect=409,
    )
    assert any("self-approval" in i for i in body["detail"]["issues"])
    legal = _post(
        client, f"{rid}/approvals", {"approval": _approval(release, "legal_rights", LEGAL)}
    )
    assert legal["approvalState"] == "pending"
    body = _post(
        client,
        f"{rid}/approvals",
        {"approval": _approval(release, "educational_data", LEGAL)},
        expect=409,
    )
    assert any("two distinct approvers" in i for i in body["detail"]["issues"])
    edu = _post(
        client, f"{rid}/approvals", {"approval": _approval(release, "educational_data", EDU)}
    )
    assert edu["approvalState"] == "approved"
    _post(
        client,
        f"{rid}/approvals",
        {"approval": _approval(release, "educational_data", "u-third")},
        expect=409,
    )
    activated = _post(client, f"{rid}/activate", {})
    assert activated == {"activated": True, "idempotent": False, "releaseId": rid, "superseded": []}
    assert _post(client, f"{rid}/activate", {})["idempotent"] is True
    assert _get(client, rid)["release"]["status"] == "active"

    # Version 1.0.1 supersedes, then rolls back to 1.0.0.
    v2, v2_plan = _second_version(_request, store, tmp_path, rid)
    _seed(client, v2_plan)
    v2_id = v2_plan["releaseId"]
    _approve_both(client, v2, v2_id)
    activated = _post(client, f"{v2_id}/activate", {})
    assert activated["superseded"] == [rid]
    assert _get(client, rid)["release"]["status"] == "superseded"
    body = _post(client, f"{rid}/rollback", {"reason": "x"}, expect=409)
    assert any(i.startswith("not-active") for i in body["detail"]["issues"])
    rolled = _post(client, f"{v2_id}/rollback", {"reason": "regression in validation"})
    assert rolled == {"rolledBack": True, "from": v2_id, "to": rid}
    assert _get(client, rid)["release"]["status"] == "active"
    assert _get(client, v2_id)["release"]["status"] == "rolled_back"
    kinds = [e["kind"] for e in _get(client, v2_id)["events"]]
    assert kinds[-1] == "rolled-back"


def test_revocation_and_deletion_propagate_to_releases_and_consumers(client, fixture_release):
    _request, _store, release, plan = fixture_release
    rid = plan["releaseId"]
    _seed(client, plan)
    _approve_both(client, release, rid)
    _post(client, f"{rid}/activate", {})
    _post(
        client,
        f"{rid}/consumers",
        {"consumerKind": "training_campaign", "consumerRef": "campaign:fx"},
    )
    result = _post(
        client,
        "tombstone-source",
        {
            "sourceCardId": "fx-rel-oer-lessons-a",
            "sourceCardVersion": "2026-01",
            "reason": "rights holder withdrew permission",
        },
    )
    assert [r["release_id"] for r in result["affectedReleases"]] == [rid]
    assert result["affectedReleases"][0]["status"] == "revoked"
    assert result["affectedConsumers"][0]["consumer_ref"] == "campaign:fx"
    assert result["allEditions"] is False
    detail = _get(client, rid)
    assert detail["release"]["contains_revoked_source"] is True
    assert detail["consumers"][0]["contains_revoked_source"] is True
    assert (
        next(r for r in detail["sourceRefs"] if r["source_card_id"] == "fx-rel-oer-lessons-a")[
            "tombstoned"
        ]
        is True
    )
    body = _post(client, f"{rid}/activate", {}, expect=409)
    assert "contains-revoked-source" in body["detail"]["issues"]
    # An unrelated edition touches nothing; "*" reaches every edition.
    result = _post(
        client,
        "tombstone-source",
        {"sourceCardId": "fx-rel-oer-lessons-b", "sourceCardVersion": "2025-12", "reason": "x"},
    )
    assert result["affectedReleases"] == []
    result = _post(
        client,
        "tombstone-source",
        {"sourceCardId": "fx-rel-oer-lessons-b", "sourceCardVersion": "*", "reason": "withdrawn"},
    )
    assert result["allEditions"] is True
    assert [r["release_id"] for r in result["affectedReleases"]] == [rid]
    assert all(r["tombstoned"] for r in _get(client, rid)["sourceRefs"])
    # Deletion propagation (record hashes are resolved by the CLI; the API
    # receives counts + a digest, never content).
    result = _post(
        client,
        "deletions",
        {
            "affected": [
                {"releaseId": rid, "recordCount": 2, "recordHashesDigest": "sha256:" + "c" * 64}
            ],
            "reason": "learner deletion request #fx",
        },
    )
    assert result == {"affectedReleases": [rid]}
    detail = _get(client, rid)
    assert detail["release"]["contains_deleted_records"] is True
    assert detail["release"]["deleted_record_count"] == 2
    assert detail["consumers"][0]["contains_deleted_records"] is True


def test_deleted_records_block_activation_and_rollback_in_the_route_and_the_schema(
    client, db, fixture_release, tmp_path
):
    """The reviewer's probe: deletions against a released (not yet active)
    release, then activate → refused; a superseded release whose records
    were deleted is never a rollback target; and the 0256 status-gate
    trigger refuses the transition even when the route is bypassed."""
    request, store, release, plan = fixture_release
    rid = plan["releaseId"]
    _seed(client, plan)
    _approve_both(client, release, rid)
    _post(
        client,
        "deletions",
        {
            "affected": [
                {"releaseId": rid, "recordCount": 1, "recordHashesDigest": "sha256:" + "c" * 64}
            ],
            "reason": "learner deletion request #fx",
        },
    )
    detail = _get(client, rid)
    assert detail["release"]["status"] == "released"
    assert detail["release"]["contains_deleted_records"] is True
    body = _post(client, f"{rid}/activate", {}, expect=409)
    assert any(i.startswith("contains-deleted-records:1") for i in body["detail"]["issues"])
    assert _get(client, rid)["release"]["status"] == "released"
    # Bypass the route: the schema's status gate refuses the same transition.
    with pytest.raises(IntegrityError) as exc, db.begin() as conn:
        conn.execute(
            text("UPDATE dataset_releases SET status = 'active' WHERE release_id = :rid"),
            {"rid": rid},
        )
    assert "contains deleted records" in str(exc.value.orig)
    assert _get(client, rid)["release"]["status"] == "released"
    # The gate also refuses the other terminal transitions when bypassed:
    # a superseded release re-activated while its records are deleted, and
    # an approval-less activation.
    v2, v2_plan = _second_version(request, store, tmp_path, None)
    v2_id = v2_plan["releaseId"]
    _seed(client, v2_plan)
    with pytest.raises(IntegrityError) as exc, db.begin() as conn:
        conn.execute(
            text("UPDATE dataset_releases SET status = 'active' WHERE release_id = :rid"),
            {"rid": v2_id},
        )
    assert "is not approved" in str(exc.value.orig)
    _approve_both(client, v2, v2_id)
    _post(client, f"{v2_id}/activate", {})
    with pytest.raises(IntegrityError) as exc, db.begin() as conn:
        conn.execute(
            text(
                "UPDATE dataset_releases SET contains_deleted_records = true WHERE release_id = :rid"
            ),
            {"rid": v2_id},
        )
    assert "cannot stay active" in str(exc.value.orig)
    assert _get(client, v2_id)["release"]["status"] == "active"


def test_rollback_refuses_a_previous_release_with_deleted_records(
    client, fixture_release, tmp_path
):
    request, store, release, plan = fixture_release
    rid = plan["releaseId"]
    _seed(client, plan)
    _approve_both(client, release, rid)
    _post(client, f"{rid}/activate", {})
    v2, v2_plan = _second_version(request, store, tmp_path, rid)
    v2_id = v2_plan["releaseId"]
    _seed(client, v2_plan)
    _approve_both(client, v2, v2_id)
    assert _post(client, f"{v2_id}/activate", {})["superseded"] == [rid]
    _post(
        client,
        "deletions",
        {
            "affected": [
                {"releaseId": rid, "recordCount": 2, "recordHashesDigest": "sha256:" + "d" * 64}
            ],
            "reason": "learner deletion request #fx-2",
        },
    )
    assert _get(client, rid)["release"]["status"] == "superseded"
    body = _post(client, f"{v2_id}/rollback", {"reason": "regression"}, expect=409)
    assert any(
        i.startswith("previous-release-contains-deleted-records") for i in body["detail"]["issues"]
    )
    assert _get(client, v2_id)["release"]["status"] == "active"
    assert _get(client, rid)["release"]["status"] == "superseded"
    # A deleted (formerly active) release cannot be re-activated either.
    _post(client, f"{v2_id}/rollback", {"reason": "x"}, expect=409)
    _post(
        client,
        "deletions",
        {
            "affected": [
                {"releaseId": v2_id, "recordCount": 1, "recordHashesDigest": "sha256:" + "e" * 64}
            ],
            "reason": "learner deletion request #fx-3",
        },
    )
    assert _get(client, v2_id)["release"]["status"] == "deleted"
    body = _post(client, f"{v2_id}/activate", {}, expect=409)
    assert "status-not-activatable:deleted" in body["detail"]["issues"]


def test_a_rollback_target_is_bound_to_the_same_family_and_dataset_in_the_route_and_the_schema(
    client, db, fixture_release, tmp_path
):
    """The reviewer's probe: SFT v1 superseded by v2; a reference-graph
    release whose RE-SIGNED plan names SFT v1 as predecessor → 422 at seed
    and nothing registered (a never-seeded predecessor → 422 too); the 0256
    previous gate refuses the same planted by SQL; with the gate disabled
    and the defect planted, the rollback route still refuses (409) — while
    SFT v2 is active and after it left service — and every dataset keeps
    exactly its own active release."""
    from aivo_ml.corpus.release_families import release_family
    from aivo_ml.corpus.seeding import build_seed_plan
    from release_testkit import KEYRING, fixture_request, resigned_plan

    request, store, release, plan = fixture_release
    rid = plan["releaseId"]
    _seed(client, plan)
    _approve_both(client, release, rid)
    _post(client, f"{rid}/activate", {})
    v2, v2_plan = _second_version(request, store, tmp_path, rid)
    v2_id = v2_plan["releaseId"]
    _seed(client, v2_plan)
    _approve_both(client, v2, v2_id)
    assert _post(client, f"{v2_id}/activate", {})["superseded"] == [rid]

    ref_request = fixture_request("curriculum_reference_graph")
    ref = release_family(ref_request, store, tmp_path / "releases", keyring=KEYRING)
    ref_plan = build_seed_plan(ref.out_dir)
    ref_id = ref_plan["releaseId"]
    forged = resigned_plan(ref_plan, previousReleaseId=rid)
    body = _seed(client, forged, expect=422)
    assert any(
        i.startswith("previousReleaseId:not-the-same-family-and-dataset")
        for i in body["detail"]["issues"]
    )
    _get(client, ref_id, expect=404)
    ghost = resigned_plan(
        ref_plan, previousReleaseId=f"{ref_request.family_id}/{ref_request.dataset_name}/0.9.0"
    )
    body = _seed(client, ghost, expect=422)
    assert any(i.startswith("previousReleaseId:unknown") for i in body["detail"]["issues"])
    _get(client, ref_id, expect=404)
    _seed(client, ref_plan)
    _approve_both(client, ref, ref_id)
    _post(client, f"{ref_id}/activate", {})

    plant = text(
        """UPDATE dataset_releases
           SET previous_release_id = (SELECT id FROM dataset_releases WHERE release_id = :sft)
           WHERE release_id = :ref"""
    )
    with pytest.raises(IntegrityError) as exc, db.begin() as conn:
        conn.execute(plant, {"sft": rid, "ref": ref_id})
    assert "another family or dataset" in str(exc.value.orig)
    assert _get(client, ref_id)["release"]["previous_release_id"] is None
    # Defence in depth: the gate disabled, the defect planted, the gate back.
    with db.begin() as conn:
        conn.execute(
            text("ALTER TABLE dataset_releases DISABLE TRIGGER dataset_releases_previous_gate_trg")
        )
        conn.execute(plant, {"sft": rid, "ref": ref_id})
        conn.execute(
            text("ALTER TABLE dataset_releases ENABLE TRIGGER dataset_releases_previous_gate_trg")
        )
    assert _get(client, ref_id)["release"]["previous_release_id"] is not None
    body = _post(client, f"{ref_id}/rollback", {"reason": "regression"}, expect=409)
    assert any(
        i.startswith("previous-release-not-the-same-family-and-dataset")
        for i in body["detail"]["issues"]
    )
    _post(
        client,
        "deletions",
        {
            "affected": [
                {"releaseId": v2_id, "recordCount": 1, "recordHashesDigest": "sha256:" + "f" * 64}
            ],
            "reason": "learner deletion request #fx-4",
        },
    )
    assert _get(client, v2_id)["release"]["status"] == "deleted"
    body = _post(client, f"{ref_id}/rollback", {"reason": "regression"}, expect=409)
    assert any(
        i.startswith("previous-release-not-the-same-family-and-dataset")
        for i in body["detail"]["issues"]
    )
    assert _get(client, ref_id)["release"]["status"] == "active"
    assert _get(client, rid)["release"]["status"] == "superseded"
    listing = client.get("/api/model-serving/model-program/dataset-releases").json()["releases"]
    active = [(r["family"], r["dataset_name"]) for r in listing if r["status"] == "active"]
    assert active == [("curriculum_reference_graph", ref_request.dataset_name)]


def test_an_override_clock_release_needs_the_registry_dev_posture(
    client, fixture_release, tmp_path, monkeypatch
):
    """A fixture release's signed manifest says clockSource=override: without
    AIVO_DATASET_RELEASE_ALLOW_CLOCK_OVERRIDE=1 the registry refuses to seed
    it (422, nothing registered) and, once seeded under the posture, to
    activate it (409); the clock source is bound to the receipt; a genuine
    wall-clock release needs no posture."""
    from aivo_ml.corpus.release_families import release_family
    from aivo_ml.corpus.seeding import build_seed_plan
    from release_testkit import KEYRING

    from model_serving_svc.model_program import seed_plan_digest

    request, store, release, plan = fixture_release
    rid = plan["releaseId"]
    assert plan["clockSource"] == "override"
    monkeypatch.delenv("AIVO_DATASET_RELEASE_ALLOW_CLOCK_OVERRIDE")
    body = _seed(client, plan, expect=422)
    assert any(
        i.startswith("clockSource:override-refused-without-dev-posture")
        for i in body["detail"]["issues"]
    )
    _get(client, rid, expect=404)
    monkeypatch.setenv("AIVO_DATASET_RELEASE_ALLOW_CLOCK_OVERRIDE", "1")
    _seed(client, plan)
    _approve_both(client, release, rid)
    assert _get(client, rid)["release"]["clock_source"] == "override"
    monkeypatch.delenv("AIVO_DATASET_RELEASE_ALLOW_CLOCK_OVERRIDE")
    body = _post(client, f"{rid}/activate", {}, expect=409)
    assert "clock-source-override-refused-without-dev-posture" in body["detail"]["issues"]
    assert _get(client, rid)["release"]["status"] == "released"
    monkeypatch.setenv("AIVO_DATASET_RELEASE_ALLOW_CLOCK_OVERRIDE", "1")
    assert _post(client, f"{rid}/activate", {})["activated"] is True
    unbound = _copy(plan)
    unbound["clockSource"] = "wall-clock"
    unbound["seedDigest"] = seed_plan_digest(unbound)
    body = _seed(client, unbound, expect=422)
    assert "clockSource:not-bound-by-receipt" in body["detail"]["issues"]
    # A wall-clock release seeds and activates without any posture.
    monkeypatch.delenv("AIVO_DATASET_RELEASE_ALLOW_CLOCK_OVERRIDE")
    honest = release_family(
        replace(request, dataset_version="2.0.0", now=None, clock_source="wall-clock"),
        store,
        tmp_path / "wall",
        keyring=KEYRING,
    )
    honest_plan = build_seed_plan(honest.out_dir)
    assert honest_plan["clockSource"] == "wall-clock"
    assert _seed(client, honest_plan)["seeded"] is True
    assert _get(client, honest_plan["releaseId"])["release"]["clock_source"] == "wall-clock"


def test_a_training_campaign_cannot_consume_a_reference_release(client, tmp_path):
    from aivo_ml.corpus.release_families import LocalReleaseObjectStore, release_family
    from aivo_ml.corpus.seeding import build_seed_plan
    from release_testkit import KEYRING, fixture_request

    request = fixture_request("curriculum_reference_graph")
    release = release_family(
        request, LocalReleaseObjectStore(tmp_path / "store"), tmp_path / "releases", keyring=KEYRING
    )
    plan = build_seed_plan(release.out_dir)
    _seed(client, plan)
    rid = plan["releaseId"]
    body = _post(
        client,
        f"{rid}/consumers",
        {"consumerKind": "training_campaign", "consumerRef": "campaign:x"},
        expect=409,
    )
    assert any("consumer-kind-incompatible" in i for i in body["detail"]["issues"])
    _post(client, f"{rid}/consumers", {"consumerKind": "retrieval_index", "consumerRef": "index:x"})
    detail = _get(client, rid)
    assert detail["release"]["principal"] == "aivo-retrieval-index-rw"
    assert detail["release"]["storage_prefix"].startswith("retrieval-index/reference-graph/")
    assert len(detail["indexes"]) == 3 and len(detail["artifacts"]) == 5
    assert (
        client.get(
            "/api/model-serving/model-program/dataset-releases?family=aivo_educore_sft"
        ).json()["releases"]
        == []
    )
    assert (
        client.get("/api/model-serving/model-program/dataset-releases?family=nope").status_code
        == 422
    )


def test_runner_credential_and_anonymous_writes_are_refused(client, fixture_release):
    _request, _store, _release, plan = fixture_release
    res = client.post(
        "/api/model-serving/internal/model-program/dataset-releases",
        json={**plan, "actorId": SEEDER},
        headers=RUNNER,
    )
    assert res.status_code in (401, 403), res.text
    res = client.post(
        "/api/model-serving/internal/model-program/dataset-releases",
        json={**plan, "actorId": SEEDER},
    )
    assert res.status_code in (401, 403), res.text
    assert (
        client.get("/api/model-serving/model-program/dataset-releases/nope/x/1").status_code == 404
    )
