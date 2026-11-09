"""CC-24 — signed plan verification, the source-card gate, the landing zone,
receipts and the archive guard. Offline; synthetic fixtures only."""

from __future__ import annotations

import copy
import gzip
import io
import json
import sys
import tarfile
import threading
from datetime import UTC, datetime
from pathlib import Path

import pytest

from aivo_ml.acquisition import archive_guard
from aivo_ml.acquisition.archive_guard import ArchiveBounds, detect_archive_kind, inspect_archive
from aivo_ml.acquisition.landing_zone import (
    BucketPostureRefused,
    LandingZone,
    LocalRawObjectStore,
    ObjectCorrupt,
    RealObjectStoreUnavailable,
    S3RawObjectStore,
    WriteOnceViolation,
    open_raw_store,
    raw_object_key,
    snapshot_identity,
    validate_key,
    validate_snapshot_manifest,
)
from aivo_ml.acquisition.plan_verification import (
    AcquisitionPlan,
    PlanEntry,
    PlanRefused,
    entry_card_blockers,
    load_plan_schema,
    load_verified_plan,
    plan_digest,
    validate_plan_document,
    verify_plan,
)
from aivo_ml.acquisition.receipts import find_credential_material, payload_digest
from aivo_ml.acquisition.receipts_corpus import (
    CorpusAcquisitionReceipt,
    ExclusionRow,
    ledger_lines,
    ledger_sha256,
    write_corpus_receipt,
)
from aivo_ml.corpus.source_cards import SchemaUnsupported, schema_issues
from aivo_ml.receipts import SigningKeyring

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "downloader"))
import harness as hx

BODY = b"Mathematics programmes of study: key stage 1 (fixture)\n"


@pytest.fixture(scope="module")
def server():
    with hx.FixtureServer() as srv:
        srv.add("/asset", BODY, headers={"ETag": '"fx-1"'})
        yield srv


def collection_ledger(server, classification="TRAINING_CANDIDATE", decide=True):
    card = hx.bind_card_to_server(
        hx.load_card("gb-nc-2014-collection"), server, "/asset", BODY, etag='"fx-1"'
    )
    return hx.make_ledger([card], {hx.COLLECTION: classification} if decide else None)


def plan_with(server, ledger, **entry_kwargs):
    objects = entry_kwargs.pop("objects", [hx.bulk_object(server, "asset", "/asset")])
    entry = hx.entry_for(
        ledger, hx.COLLECTION, hx.COLLECTION_VERSION, server, objects=objects, **entry_kwargs
    )
    return hx.make_plan([entry])


# ── Plan: schema, signature, digest pin, approvals, window ───────────


def test_plan_schema_uses_only_keywords_the_house_evaluator_implements(server):
    ledger = collection_ledger(server)
    doc, _ = plan_with(server, ledger)
    schema = load_plan_schema()
    assert schema_issues(schema, doc, schema) == []  # never raises SchemaUnsupported
    assert validate_plan_document(doc) == []
    bad = copy.deepcopy(doc)
    bad["entries"][0]["surprise"] = 1
    bad["entries"][0]["network"]["allowedSchemes"] = ["http"]
    issues = validate_plan_document(bad)
    assert any("surprise:unknown-field" in i for i in issues)
    assert any("allowedSchemes" in i for i in issues)
    with pytest.raises(SchemaUnsupported):
        schema_issues({"type": "object", "dependencies": {}}, {}, {})


def test_plan_refuses_unsigned_tampered_unpinned_wrong_digest_and_expired(server):
    ledger = collection_ledger(server)
    doc, digest = plan_with(server, ledger)
    assert verify_plan(doc, digest, hx.NOW, hx.KEYRING) == []
    unsigned = {k: v for k, v in doc.items() if k != "signature"}
    assert any(
        i.startswith("plan-unsigned")
        for i in verify_plan(unsigned, plan_digest(unsigned), hx.NOW, hx.KEYRING)
    )
    tampered = copy.deepcopy(doc)
    tampered["entries"][0]["budgets"]["maxBytes"] *= 2
    issues = verify_plan(tampered, digest, hx.NOW, hx.KEYRING)
    assert any("plan-digest-mismatch" in i for i in issues)
    assert any("plan-signature:payload-digest-mismatch" in i for i in issues)
    assert any("entries-digest-mismatch" in i for i in issues)
    assert any("plan-digest-not-pinned" in i for i in verify_plan(doc, None, hx.NOW, hx.KEYRING))
    assert any(
        "plan-digest-mismatch" in i
        for i in verify_plan(doc, "sha256:" + "0" * 64, hx.NOW, hx.KEYRING)
    )
    after_expiry = hx.shift_iso(hx.PLAN_VALID_UNTIL, days=1)
    assert any("plan-expired" in i for i in verify_plan(doc, digest, after_expiry, hx.KEYRING))
    before_issue = hx.shift_iso(hx.NOW, days=-1)
    assert any(
        "plan-not-yet-valid" in i for i in verify_plan(doc, digest, before_issue, hx.KEYRING)
    )
    assert any("unverifiable" in i for i in verify_plan(doc, digest, hx.NOW, None))
    other = SigningKeyring(keys={1: "another-key"}, active_version=1)
    assert any("signature-mismatch" in i for i in verify_plan(doc, digest, hx.NOW, other))
    with pytest.raises(PlanRefused):
        load_verified_plan(doc, digest, hx.NOW, other)
    plan = load_verified_plan(doc, digest, hx.NOW, hx.KEYRING)
    assert (
        isinstance(plan, AcquisitionPlan)
        and plan.digest == digest
        and plan.approvers == (hx.ADMIN_C, hx.LEGAL_A)
    )


def test_training_plans_need_two_distinct_rights_reviewers_and_signed_approvals(server):
    ledger = collection_ledger(server)
    entry = hx.entry_for(
        ledger,
        hx.COLLECTION,
        hx.COLLECTION_VERSION,
        server,
        objects=[hx.bulk_object(server, "a", "/asset")],
    )
    one, _ = hx.make_plan([entry], approvers=((hx.LEGAL_A, "legal-compliance"),))
    assert any("needs-2-distinct-rights-reviewers:1" in i for i in validate_plan_document(one))
    same_person, _ = hx.make_plan(
        [entry], approvers=((hx.LEGAL_A, "legal-compliance"), (hx.LEGAL_A, "platform-admin"))
    )
    assert any(
        "needs-2-distinct-rights-reviewers:1" in i for i in validate_plan_document(same_person)
    )
    wrong_roles, _ = hx.make_plan(
        [entry], approvers=((hx.LEGAL_A, "curriculum"), (hx.ADMIN_C, "privacy"))
    )
    assert any(
        "needs-2-distinct-rights-reviewers:0" in i for i in validate_plan_document(wrong_roles)
    )
    none_at_all, _ = hx.make_plan([entry], approvers=())
    assert "approvals:empty" in validate_plan_document(none_at_all)
    ref_entry = dict(entry, purpose="reference_retrieval")
    ref_plan, ref_digest = hx.make_plan([ref_entry], approvers=((hx.LEGAL_A, "legal-compliance"),))
    assert verify_plan(ref_plan, ref_digest, hx.NOW, hx.KEYRING) == []
    forged, _digest = plan_with(server, ledger)
    forged["approvals"][0]["approver"] = "u-someone-else"
    issues = verify_plan(forged, plan_digest(forged), hx.NOW, hx.KEYRING)
    assert any("approvals[0].signature:signature-mismatch" in i for i in issues)
    assert any("signer:not-the-approver" in i for i in issues)


def test_plan_structural_rules_urls_budgets_connectors_duplicates(server):
    ledger = collection_ledger(server)
    good = hx.entry_for(
        ledger,
        hx.COLLECTION,
        hx.COLLECTION_VERSION,
        server,
        objects=[hx.bulk_object(server, "a", "/asset")],
    )
    outside = copy.deepcopy(good)
    outside["connector"]["config"]["objects"][0]["url"] = "https://evil.test/asset"
    doc, _ = hx.make_plan([outside])
    assert any(
        "refused-by-own-policy:host_not_allowlisted" in i for i in validate_plan_document(doc)
    )
    plain = copy.deepcopy(good)
    plain["connector"]["config"]["objects"][0]["url"] = server.url("/asset").replace(
        "https://", "http://"
    )
    doc, _ = hx.make_plan([plain])
    assert any("refused-by-own-policy:insecure_scheme" in i for i in validate_plan_document(doc))
    big = copy.deepcopy(good)
    big["budgets"]["maxObjectBytes"] = big["budgets"]["maxBytes"] + 1
    big["budgets"]["maxRequests"] = 10**9
    doc, _ = hx.make_plan([big])
    issues = validate_plan_document(doc)
    assert any("maxObjectBytes:exceeds-maxBytes" in i for i in issues)
    assert any("maxRequests:exceeds-plan-maxTotalRequests" in i for i in issues)
    dup, _ = hx.make_plan([good, copy.deepcopy(good)])
    issues = validate_plan_document(dup)
    assert any("entryId:duplicate" in i for i in issues) and any(
        "duplicate-source-version-purpose" in i for i in issues
    )
    stale = copy.deepcopy(good)
    stale["connector"]["version"] = "0.9.0"
    stale["connector"]["config"]["objects"].append(dict(stale["connector"]["config"]["objects"][0]))
    doc, _ = hx.make_plan([stale])
    issues = validate_plan_document(doc)
    assert any("not-the-deployed-connector" in i for i in issues)
    assert any("objectRef:duplicate" in i for i in issues) and any(
        "url:duplicate" in i for i in issues
    )
    api = copy.deepcopy(good)
    api["connector"] = {
        "kind": "api_json",
        "version": "1.0.0",
        "config": {
            "endpoint": server.url("/api") + "?x=1",
            "query": {"cursor": "a"},
            "itemsPath": "items",
            "cursorPath": "next",
            "cursorParam": "cursor",
            "maxPages": 0,
        },
    }
    doc, _ = hx.make_plan([api])
    issues = validate_plan_document(doc)
    for needle in (
        "endpoint:query-must-live-in-config.query",
        "cursorParam:must-not-be-a-static-query-key",
        "maxPages:out-of-range",
    ):
        assert any(needle in i for i in issues), needle
    assert validate_plan_document("not a plan") == ["plan:not-an-object"]


# ── Source-card gate per entry ───────────────────────────────────────


def entry_obj(server, ledger, purpose="model_training", **kw) -> PlanEntry:
    return PlanEntry.from_dict(
        hx.entry_for(
            ledger,
            hx.COLLECTION,
            hx.COLLECTION_VERSION,
            server,
            objects=[hx.bulk_object(server, "a", "/asset")],
            purpose=purpose,
            **kw,
        )
    )


@pytest.mark.parametrize(
    "classification,purpose,expect",
    [
        ("TRAINING_CANDIDATE", "model_training", []),
        ("TRAINING_CANDIDATE", "reference_retrieval", []),
        ("TRAINING_CANDIDATE", "kt_policy_research", []),
        (
            "TRAINING_CANDIDATE",
            "evaluation",
            ["classification-not-admitted-for-purpose:evaluation:TRAINING_CANDIDATE"],
        ),
        (
            "REFERENCE_OR_RAG_ONLY",
            "model_training",
            [
                "classification-not-admitted-for-purpose:model_training:REFERENCE_OR_RAG_ONLY",
                "training-gate:",
            ],
        ),
        ("REFERENCE_OR_RAG_ONLY", "reference_retrieval", []),
        (
            "EVALUATION_ONLY",
            "model_training",
            [
                "classification-not-admitted-for-purpose:model_training:EVALUATION_ONLY",
                "training-gate:",
            ],
        ),
        ("EVALUATION_ONLY", "evaluation", []),
        (
            "KT_POLICY_RESEARCH_CANDIDATE",
            "model_training",
            ["classification-not-admitted-for-purpose:model_training:KT_POLICY_RESEARCH_CANDIDATE"],
        ),
        ("KT_POLICY_RESEARCH_CANDIDATE", "kt_policy_research", []),
        (
            "HOLD_RIGHTS_UNCLEAR",
            "reference_retrieval",
            [
                "raw-zone:self:classification-forbids-download:HOLD_RIGHTS_UNCLEAR",
                "classification-not-admitted",
            ],
        ),
        (
            "REJECTED",
            "reference_retrieval",
            ["raw-zone:self:classification-forbids-download:REJECTED"],
        ),
    ],
)
def test_entry_gate_admits_only_the_purpose_the_card_was_decided_for(
    server, classification, purpose, expect
):
    ledger = collection_ledger(server, classification)
    blockers, card = entry_card_blockers(entry_obj(server, ledger, purpose), ledger, hx.NOW)
    assert card is not None
    if not expect:
        assert blockers == []
    for needle in expect:
        assert any(needle in b for b in blockers), (needle, blockers)


def test_entry_gate_refuses_undecided_revoked_missing_and_stale_or_mismatched_evidence(server):
    ledger = collection_ledger(server, decide=False)
    entry = entry_obj(server, ledger)
    blockers, _ = entry_card_blockers(entry, ledger, hx.NOW)
    assert "raw-zone:self:no-policy-decision:awaiting_review" in blockers
    assert any("no-effective-classification" in b for b in blockers)
    assert any("training-gate:self:no-decision" in b for b in blockers)
    # unapproved version
    wrong = PlanEntry.from_dict({**entry.raw, "sourceCardVersion": "2020-01-01"})
    assert entry_card_blockers(wrong, ledger, hx.NOW)[0] == [
        "source-card-missing-or-ambiguous:gb-dfe-nc-2014@2020-01-01"
    ]
    # decided ledger, but the plan names another card revision / other terms
    decided = collection_ledger(server)
    stale = PlanEntry.from_dict({**entry.raw, "sourceCardDigest": "sha256:" + "1" * 64})
    assert any(
        "source-card-digest-mismatch" in b for b in entry_card_blockers(stale, decided, hx.NOW)[0]
    )
    terms = PlanEntry.from_dict({**entry.raw, "licenceSnapshotSha256": "2" * 64})
    assert any("terms-digest-mismatch" in b for b in entry_card_blockers(terms, decided, hx.NOW)[0])
    robots = PlanEntry.from_dict({**entry.raw, "robotsSnapshotSha256": "3" * 64})
    assert any("robots/API terms" in b for b in entry_card_blockers(robots, decided, hx.NOW)[0])
    # revoked after the plan was signed
    decided.decide(
        hx.COLLECTION,
        hx.COLLECTION_VERSION,
        hx.LEGAL_A,
        "legal-compliance",
        "revoked",
        hx.NOW,
        kind="revoke",
        keyring=hx.KEYRING,
    )
    good = entry_obj(server, ledger)
    blockers, _ = entry_card_blockers(good, decided, hx.NOW)
    assert any(b.startswith("revoked:") for b in blockers) and any(
        "raw-zone:self:revoked" in b for b in blockers
    )


def test_collection_cannot_launder_an_ineligible_descendant_unless_excluded_by_id(server):
    collection = hx.bind_card_to_server(
        hx.load_card("gb-nc-2014-collection"), server, "/asset", BODY
    )
    doc = hx.load_card("gb-nc-2014-maths-ks1")
    figure = hx.load_card("gb-nc-2014-maths-ks1-figure")
    ledger = hx.make_ledger(
        [collection, doc, figure],
        {
            hx.COLLECTION: "TRAINING_CANDIDATE",
            hx.DOCUMENT: "TRAINING_CANDIDATE",
            hx.FIGURE: "REJECTED",
        },
    )
    entry = entry_obj(server, ledger)
    blockers, _ = entry_card_blockers(entry, ledger, hx.NOW)
    assert any(f"descendant-ineligible-not-excluded:{hx.FIGURE}" in b for b in blockers)
    excluded = PlanEntry.from_dict({**entry.raw, "expectedExclusions": [hx.FIGURE]})
    assert entry_card_blockers(excluded, ledger, hx.NOW)[0] == []


# ── Landing zone ─────────────────────────────────────────────────────


def test_keys_are_validated_against_the_closed_layout():
    assert validate_key("raw/gb-dfe-nc-2014/2014-09-01/" + "a" * 64) == []
    for bad in (
        "raw/../x/" + "a" * 64,
        "raw/gb/2014/notahash",
        "elsewhere/x",
        "raw/gb/2014/" + "a" * 64 + "/extra",
        "raw/GB DFE/2014/" + "a" * 64,
    ):
        assert validate_key(bad), bad
    with pytest.raises(ValueError):
        raw_object_key("Bad Id", "2014", "a" * 64)


def test_local_store_is_write_once_content_addressed_and_honest_about_itself(tmp_path):
    store = LocalRawObjectStore(tmp_path / "zone")
    assert (
        store.describe()["authoritative"] is False
        and store.describe()["encryptionAtRest"] == "none"
    )
    data = b"raw bytes"
    key = raw_object_key(hx.COLLECTION, hx.COLLECTION_VERSION, hx.sha256_hex(data))
    assert store.put(key, data) == hx.sha256_hex(data)
    assert store.put(key, data) == hx.sha256_hex(data)  # identical re-put: idempotent
    assert [a["op"] for a in store.audit] == ["put", "put-idempotent"]
    with pytest.raises(ValueError):
        store.put(
            raw_object_key(hx.COLLECTION, hx.COLLECTION_VERSION, "b" * 64), data
        )  # key digest != bytes
    snap_key = f"snapshots/{hx.COLLECTION}/{hx.COLLECTION_VERSION}/raw-{'c' * 32}.json"
    store.put(snap_key, b"{}")
    with pytest.raises(WriteOnceViolation):
        store.put(snap_key, b"{ }")
    path = tmp_path / "zone" / Path(*key.split("/"))
    assert oct(path.stat().st_mode & 0o777) == "0o444"
    path.chmod(0o644)
    path.write_bytes(b"tampered!")
    with pytest.raises(ObjectCorrupt):
        store.get(key)
    assert store.list_keys("raw/") == [key]


def test_snapshot_identity_is_content_derived_and_manifests_are_validated(tmp_path):
    ident = snapshot_identity(
        hx.COLLECTION, hx.COLLECTION_VERSION, ["b" * 64, "a" * 64], "1" * 64, None
    )
    assert ident == snapshot_identity(
        hx.COLLECTION, hx.COLLECTION_VERSION, ["a" * 64, "b" * 64], "1" * 64, None
    )
    assert ident != snapshot_identity(
        hx.COLLECTION, hx.COLLECTION_VERSION, ["a" * 64], "1" * 64, None
    )
    assert ident != snapshot_identity(
        hx.COLLECTION, hx.COLLECTION_VERSION, ["a" * 64, "b" * 64], "2" * 64, None
    )
    zone = LandingZone(LocalRawObjectStore(tmp_path / "zone"))
    manifest = {
        "snapshotManifestVersion": "1.0.0",
        "rawZoneManifestVersion": "1.0.0",
        "snapshotId": snapshot_identity(
            hx.COLLECTION, hx.COLLECTION_VERSION, ["a" * 64], "1" * 64, None
        ),
        "sourceCardId": hx.COLLECTION,
        "sourceCardVersion": hx.COLLECTION_VERSION,
        "sourceCardDigest": "sha256:" + "0" * 64,
        "termsSnapshotSha256": "1" * 64,
        "purpose": "model_training",
        "reviewState": "awaiting_review",
        "divergence": [],
        "objects": [
            {
                "objectKey": raw_object_key(hx.COLLECTION, hx.COLLECTION_VERSION, "a" * 64),
                "path": raw_object_key(hx.COLLECTION, hx.COLLECTION_VERSION, "a" * 64),
                "sha256": "a" * 64,
                "mediaType": "text/plain",
                "sourceCardId": hx.COLLECTION,
                "sourceCardVersion": hx.COLLECTION_VERSION,
                "authorityId": hx.COLLECTION,
                "authorityVersion": hx.COLLECTION_VERSION,
                "finalUrl": "https://fixture.test/asset",
            }
        ],
        "acquisitionPlanDigest": "sha256:" + "0" * 64,
        "createdAtUtc": hx.NOW,
        "connector": {"kind": "http_bulk", "version": "1.0.0"},
    }
    assert validate_snapshot_manifest(manifest) == []
    key = zone.write_snapshot(manifest)
    assert zone.write_snapshot(manifest) == key
    assert zone.list_snapshot_ids(hx.COLLECTION, hx.COLLECTION_VERSION) == [manifest["snapshotId"]]
    bad = copy.deepcopy(manifest)
    bad["objects"][0]["objectKey"] = "raw/other-source/2014-09-01/" + "a" * 64
    bad["objects"][0]["finalUrl"] = "https://u:p@fixture.test/asset?token=1"
    issues = validate_snapshot_manifest(bad)
    assert any("not-content-addressed-under-this-source" in i for i in issues)
    assert any("finalUrl:query-or-fragment-present" in i for i in issues) and any(
        "userinfo" in i for i in issues
    )
    forged = copy.deepcopy(manifest)
    forged["snapshotId"] = "raw-" + "f" * 32
    assert "snapshot.snapshotId:not-derived-from-content" in validate_snapshot_manifest(forged)
    different = copy.deepcopy(manifest)
    different["objects"][0]["mediaType"] = "text/html"  # same identity fields ⇒ idempotent
    assert zone.write_snapshot(different) == key
    from aivo_ml.corpus.normalize.pipeline import RawSnapshotManifest

    assert (
        RawSnapshotManifest.from_dict(manifest).snapshot_id == manifest["snapshotId"]
    )  # CC-25 consumes it


def test_snapshot_approvals_need_two_kinds_from_two_people_and_verify_signatures(tmp_path):
    zone = LandingZone(LocalRawObjectStore(tmp_path / "zone"))
    sid, ver = hx.COLLECTION, hx.COLLECTION_VERSION
    snap_id = snapshot_identity(sid, ver, ["a" * 64], "1" * 64, None)
    manifest = _manifest(sid, ver, snap_id)
    zone.write_snapshot(manifest)
    zone.record_approval(sid, ver, snap_id, "legal_rights", hx.LEGAL_A, "ok", hx.NOW, hx.KEYRING)
    assert zone.approved_snapshot_ids(sid, ver, hx.KEYRING) == []
    zone.record_approval(
        sid, ver, snap_id, "educational_data", hx.LEGAL_A, "ok", hx.NOW, hx.KEYRING
    )
    assert (
        zone.approved_snapshot_ids(sid, ver, hx.KEYRING) == []
    )  # same person twice is not two people
    zone.record_approval(
        sid, ver, snap_id, "educational_data", hx.ADMIN_C, "ok", hx.NOW, hx.KEYRING
    )
    assert zone.approved_snapshot_ids(sid, ver, hx.KEYRING) == [snap_id]
    assert zone.approved_snapshot_ids(sid, ver, None) == []  # unverifiable ⇒ not approved
    assert (
        zone.approved_snapshot_ids(sid, ver, SigningKeyring(keys={1: "other"}, active_version=1))
        == []
    )
    with pytest.raises(ValueError):
        zone.record_approval(
            sid, ver, snap_id, "legal_rights", "someone@example.com", "ok", hx.NOW, hx.KEYRING
        )
    with pytest.raises(ValueError):
        zone.record_approval(sid, ver, snap_id, "made-up", hx.LEGAL_A, "ok", hx.NOW, hx.KEYRING)
    # a forged approval document (no signature) is ignored
    zone.store.put(
        f"approvals/{sid}/{ver}/{snap_id}/forged.json",
        json.dumps({"kind": "legal_rights", "approver": "u-x"}).encode(),
    )
    assert len(zone.approvals(sid, ver, snap_id, hx.KEYRING)) == 3


def _manifest(sid, ver, snap_id, sha="a" * 64):
    key = raw_object_key(sid, ver, sha)
    return {
        "snapshotManifestVersion": "1.0.0",
        "rawZoneManifestVersion": "1.0.0",
        "snapshotId": snap_id,
        "sourceCardId": sid,
        "sourceCardVersion": ver,
        "sourceCardDigest": "sha256:" + "0" * 64,
        "termsSnapshotSha256": "1" * 64,
        "purpose": "model_training",
        "reviewState": "awaiting_review",
        "divergence": [],
        "objects": [
            {
                "objectKey": key,
                "path": key,
                "sha256": sha,
                "mediaType": "text/plain",
                "sourceCardId": sid,
                "sourceCardVersion": ver,
                "authorityId": sid,
                "authorityVersion": ver,
            }
        ],
        "acquisitionPlanDigest": "sha256:" + "0" * 64,
        "createdAtUtc": hx.NOW,
        "connector": {"kind": "http_bulk", "version": "1.0.0"},
    }


def test_tombstones_are_signed_append_only_and_propagate_from_revoked_cards(tmp_path, server):
    zone = LandingZone(LocalRawObjectStore(tmp_path / "zone"))
    sid, ver = hx.COLLECTION, hx.COLLECTION_VERSION
    snap_id = snapshot_identity(sid, ver, ["a" * 64], "1" * 64, None)
    zone.write_snapshot(_manifest(sid, ver, snap_id))
    ledger = collection_ledger(server)
    assert zone.propagate_revocations(ledger, "u-ops", hx.NOW, hx.KEYRING) == []  # nothing revoked
    ledger.decide(
        sid,
        ver,
        hx.LEGAL_A,
        "legal-compliance",
        "rights withdrawn",
        hx.NOW,
        kind="revoke",
        keyring=hx.KEYRING,
    )
    written = zone.propagate_revocations(ledger, "u-ops", hx.NOW, hx.KEYRING)
    assert len(written) == 1 and written[0].startswith(f"tombstones/{sid}/{ver}/")
    assert zone.propagate_revocations(ledger, "u-ops", hx.NOW, hx.KEYRING) == []  # idempotent
    stones = zone.tombstones(sid, ver)
    assert stones[0]["reason"] == "source-card-revoked" and stones[0]["snapshotIds"] == [snap_id]
    assert stones[0]["signature"]["signer"] == "u-ops"
    with pytest.raises(ValueError):
        zone.record_approval(
            sid, ver, snap_id, "legal_rights", hx.LEGAL_A, "ok", hx.NOW, hx.KEYRING
        )


class FakeS3Client:
    """Minimal boto3-shaped client: posture calls + conditional put + get."""

    def __init__(self, versioning="Enabled", lock="Enabled", sse="aws:kms"):
        self.versioning, self.lock, self.sse = versioning, lock, sse
        self.objects: dict[str, bytes] = {}
        self.puts: list[dict] = []
        #: "file" when the Body was streamed from an open handle, "bytes" otherwise.
        self.body_kinds: list[str] = []

    def get_bucket_versioning(self, Bucket):
        return {"Status": self.versioning}

    def get_object_lock_configuration(self, Bucket):
        return {"ObjectLockConfiguration": {"ObjectLockEnabled": self.lock}}

    def get_bucket_encryption(self, Bucket):
        return {
            "ServerSideEncryptionConfiguration": {
                "Rules": [{"ApplyServerSideEncryptionByDefault": {"SSEAlgorithm": self.sse}}]
            }
        }

    def put_object(self, **kwargs):
        self.puts.append(kwargs)
        body = kwargs["Body"]
        self.body_kinds.append("file" if hasattr(body, "read") else "bytes")
        data = body.read() if hasattr(body, "read") else body
        if kwargs["Key"] in self.objects:
            err = RuntimeError("precondition")
            err.response = {"Error": {"Code": "PreconditionFailed"}}  # type: ignore[attr-defined]
            raise err
        self.objects[kwargs["Key"]] = data
        return {}

    def get_object(self, Bucket, Key):
        return {"Body": io.BytesIO(self.objects[Key])}

    def head_object(self, Bucket, Key):
        if Key not in self.objects:
            raise RuntimeError("404")
        return {}

    def list_objects_v2(self, **kwargs):
        keys = sorted(k for k in self.objects if k.startswith(kwargs["Prefix"]))
        return {"Contents": [{"Key": k} for k in keys], "IsTruncated": False}


def test_authoritative_store_requires_versioning_lock_kms_and_writes_once():
    for bad in ({"versioning": "Suspended"}, {"lock": "Disabled"}, {"sse": "AES256"}):
        with pytest.raises(BucketPostureRefused):
            S3RawObjectStore(FakeS3Client(**bad), "bucket", "kms-key")
    client = FakeS3Client()
    store = S3RawObjectStore(client, "bucket", "kms-key")
    assert store.describe() == {
        "kind": "s3",
        "authoritative": True,
        "encryptionAtRest": "sse-kms",
        "writeOnce": True,
        "versioned": True,
        "objectLock": True,
        "landingZoneVersion": "1.0.0",
    }
    data = b"payload"
    key = raw_object_key(hx.COLLECTION, hx.COLLECTION_VERSION, hx.sha256_hex(data))
    store.put(key, data)
    put = client.puts[0]
    assert (
        put["IfNoneMatch"] == "*"
        and put["ServerSideEncryption"] == "aws:kms"
        and put["SSEKMSKeyId"] == "kms-key"
    )
    assert put["ChecksumSHA256"]
    store.put(key, data)  # 412 + identical bytes ⇒ idempotent
    assert [a["op"] for a in store.audit] == ["put", "get", "put-idempotent"]
    snap = "snapshots/x/y/raw-" + "a" * 32 + ".json"
    store.put(snap, b"{}")
    with pytest.raises(WriteOnceViolation):
        store.put(snap, b"{ }")
    client.objects[key] = b"tampered"
    with pytest.raises(ObjectCorrupt):
        store.get(key)
    assert store.exists(key) and not store.exists("raw/x/y/" + "0" * 64)
    assert store.list_keys("snapshots/") == [snap]


def test_open_raw_store_refuses_without_named_credentials_and_unknown_specs(tmp_path):
    assert isinstance(open_raw_store(f"local:{tmp_path / 'z'}"), LocalRawObjectStore)
    with pytest.raises(RealObjectStoreUnavailable) as exc:
        open_raw_store("s3", env={})
    assert "AIVO_RAW_ZONE_BUCKET" in str(exc.value) and "BLOCKED_REAL_ENV" in str(exc.value)
    with pytest.raises(RealObjectStoreUnavailable):
        open_raw_store("gs://bucket")


# ── Receipts + ledger ────────────────────────────────────────────────


def _entry_doc(outcome, planned=1, landed=1, exclusions=()):
    return {
        "entryId": "e-1",
        "sourceCardId": hx.COLLECTION,
        "sourceCardVersion": hx.COLLECTION_VERSION,
        "sourceCardDigest": "sha256:" + "0" * 64,
        "termsSnapshotSha256": "1" * 64,
        "purpose": "model_training",
        "objects": [
            {
                "objectRef": "a",
                "objectKey": raw_object_key(hx.COLLECTION, hx.COLLECTION_VERSION, "a" * 64),
                "sha256": "a" * 64,
                "byteSize": 3,
                "requestedUrl": "https://fixture.test/asset",
                "finalUrl": "https://fixture.test/asset",
                "retrievedAtUtc": hx.NOW,
            }
        ][:landed],
        "counts": {"planned": planned, "landed": landed, "excluded": len(exclusions)},
        "exclusions": [{"kind": k, "reason": "r"} for k in exclusions],
        "divergence": [],
        "outcome": outcome,
    }


def _receipt(**kw):
    base = {
        "run_id": "acqrun-" + "a" * 16,
        "plan_id": "acq-plan-test",
        "plan_digest": "sha256:" + "0" * 64,
        "started_at": hx.NOW,
        "finished_at": hx.NOW,
        "fixture_mode": True,
        "landing_zone": {"kind": "local", "authoritative": False, "encryptionAtRest": "none"},
    }
    base.update(kw)
    return CorpusAcquisitionReceipt(**base)


def test_receipt_outcome_cannot_overstate_its_rows():
    honest = _receipt(outcome="completed", entries=[_entry_doc("landed")])
    honest.sign("tests", hx.KEYRING)
    assert honest.verify(hx.KEYRING) == []
    overstated = _receipt(
        outcome="completed",
        entries=[_entry_doc("partial", planned=2, landed=1, exclusions=("failed",))],
    )
    assert any(i == "outcome-overstated:completed>partial" for i in overstated.validate())
    assert (
        _receipt(
            outcome="partial",
            entries=[_entry_doc("partial", planned=2, landed=1, exclusions=("failed",))],
        ).validate()
        == []
    )
    refused_only = _receipt(
        outcome="partial",
        entries=[_entry_doc("refused", planned=0, landed=0, exclusions=("refused",))],
    )
    assert "outcome-overstated:partial>failed" in refused_only.validate()
    cancelled = _receipt(outcome="completed", cancelled=True, entries=[_entry_doc("landed")])
    assert "cancelled-run-must-report-cancelled" in cancelled.validate()
    diverged = _receipt(
        outcome="completed",
        entries=[dict(_entry_doc("landed"), divergence=["content-sha256-changed:a"])],
    )
    assert any("landed-with-divergence-must-be-review-required" in i for i in diverged.validate())
    unsigned = _receipt(outcome="completed", entries=[_entry_doc("landed")])
    assert "completed-without-signature" in unsigned.validate()
    not_authoritative = _receipt(
        outcome="completed", entries=[_entry_doc("landed")], fixture_mode=False
    )
    assert "non-authoritative-landing-zone-without-fixture-mode" in not_authoritative.validate()
    claims_encrypted = _receipt(
        outcome="completed",
        entries=[_entry_doc("landed")],
        landing_zone={"kind": "s3", "authoritative": True, "encryptionAtRest": "none"},
    )
    assert "authoritative-landing-zone-not-encrypted" in claims_encrypted.validate()


def test_receipt_refuses_credentials_queries_and_tamper(tmp_path):
    leaky = _receipt(outcome="failed", issues=["Authorization: Bearer abcdefgh12345678"])
    assert any(i.startswith("credential-material-in-receipt") for i in leaky.validate())
    with pytest.raises(ValueError):
        write_corpus_receipt(tmp_path / "r.json", leaky)
    entry = _entry_doc("landed")
    entry["objects"][0]["finalUrl"] = "https://fixture.test/asset?sig=abc"
    assert any(
        "finalUrl:query-or-fragment-present" in i
        for i in _receipt(outcome="completed", entries=[entry]).validate()
    )
    signed = _receipt(outcome="completed", entries=[_entry_doc("landed")])
    signed.sign("tests", hx.KEYRING)
    path = write_corpus_receipt(tmp_path / "r.json", signed)
    doc = json.loads(path.read_text())
    assert payload_digest(doc) == signed.digest()  # CC-28's digest_of(<whole file>) convention
    doc["outcome"] = "partial"
    reloaded = CorpusAcquisitionReceipt.from_dict(doc)
    assert "payload-digest-mismatch" in reloaded.verify(hx.KEYRING)
    assert "missing:signature" in _receipt(outcome="failed", issues=["x"]).verify(hx.KEYRING)
    rows = [
        ExclusionRow(
            "acqrun-" + "a" * 16,
            "e-1",
            hx.COLLECTION,
            hx.COLLECTION_VERSION,
            "refused",
            "budget-exceeded:bytes",
            hx.NOW,
            "a",
        )
    ]
    lines = ledger_lines(rows)
    assert (
        json.loads(lines[0])["reason"] == "budget-exceeded:bytes"
        and len(ledger_sha256(lines)) == 64
    )
    assert find_credential_material({"x": "hf_" + "A" * 20}) == ["$.x"]


# ── Archive guard ────────────────────────────────────────────────────


def test_gzip_bomb_is_refused_by_the_bounded_decompressor(tmp_path):
    bomb = tmp_path / "bomb.gz"
    bomb.write_bytes(hx.gzip_bomb(64))
    assert bomb.stat().st_size < 1024 * 1024
    issues = inspect_archive(bomb, ArchiveBounds(max_decompressed_bytes=1024 * 1024))
    assert issues and issues[0].startswith("archive-bomb:decompressed-exceeds")
    import gzip

    ratio = tmp_path / "ratio.gz"
    ratio.write_bytes(gzip.compress(b"\x00" * 200_000))
    issues = inspect_archive(
        ratio, ArchiveBounds(max_decompressed_bytes=10_000_000, max_ratio=50.0)
    )
    assert issues and issues[0].startswith("archive-bomb:ratio-exceeds")
    fine = tmp_path / "fine.gz"
    fine.write_bytes(gzip.compress(b"hello world " * 100))
    assert (
        inspect_archive(fine, ArchiveBounds(max_decompressed_bytes=10_000, max_ratio=200.0)) == []
    )


def test_zip_traversal_nesting_member_count_and_encryption_are_refused(tmp_path):
    trav = tmp_path / "trav.zip"
    trav.write_bytes(hx.zip_bytes({"../../etc/passwd": b"root", "ok.txt": b"fine"}))
    assert any(
        "archive-member-unsafe" in i and "traversal" in i
        for i in inspect_archive(trav, ArchiveBounds())
    )
    absolute = tmp_path / "abs.zip"
    absolute.write_bytes(hx.zip_bytes({"/etc/passwd": b"root"}))
    assert any("absolute" in i for i in inspect_archive(absolute, ArchiveBounds()))
    inner = hx.zip_bytes({"inner.txt": b"x" * 100})
    nested = tmp_path / "nested.zip"
    nested.write_bytes(hx.zip_bytes({"a.zip": inner}))
    assert any(
        "nesting-exceeds" in i for i in inspect_archive(nested, ArchiveBounds(max_nesting_depth=0))
    )
    assert inspect_archive(nested, ArchiveBounds(max_nesting_depth=1)) == []
    deeper = tmp_path / "deeper.zip"
    deeper.write_bytes(hx.zip_bytes({"b.zip": hx.zip_bytes({"a.zip": inner})}))
    assert any(
        "nesting-exceeds" in i for i in inspect_archive(deeper, ArchiveBounds(max_nesting_depth=1))
    )
    many = tmp_path / "many.zip"
    many.write_bytes(hx.zip_bytes({f"f{i}.txt": b"x" for i in range(20)}))
    assert any("members-exceed" in i for i in inspect_archive(many, ArchiveBounds(max_members=10)))
    declared = tmp_path / "declared.zip"
    declared.write_bytes(hx.zip_bytes({"big.bin": b"\x00" * 500_000}))
    assert any(
        "declared-exceeds" in i or "ratio" in i
        for i in inspect_archive(declared, ArchiveBounds(max_decompressed_bytes=100_000))
    )


def test_tar_special_members_and_traversal_are_refused_and_tar_gz_is_one_level(tmp_path):
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w") as tar:
        link = tarfile.TarInfo("link")
        link.type = tarfile.SYMTYPE
        link.linkname = "/etc/passwd"
        tar.addfile(link)
        bad = tarfile.TarInfo("../escape.txt")
        bad.size = 1
        tar.addfile(bad, io.BytesIO(b"x"))
        good = tarfile.TarInfo("ok.txt")
        good.size = 2
        tar.addfile(good, io.BytesIO(b"ok"))
    plain = tmp_path / "x.tar"
    plain.write_bytes(buffer.getvalue())
    issues = inspect_archive(plain, ArchiveBounds())
    assert any("archive-member-special" in i for i in issues) and any(
        "traversal" in i for i in issues
    )
    import gzip

    clean = io.BytesIO()
    with tarfile.open(fileobj=clean, mode="w") as tar:
        info = tarfile.TarInfo("doc.txt")
        info.size = 5
        tar.addfile(info, io.BytesIO(b"hello"))
    targz = tmp_path / "x.tar.gz"
    targz.write_bytes(gzip.compress(clean.getvalue()))
    assert inspect_archive(targz, ArchiveBounds(max_nesting_depth=0, max_ratio=1000.0)) == []
    assert detect_archive_kind(b"\x28\xb5\x2f\xfd") == "zstd"
    zst = tmp_path / "x.zst"
    zst.write_bytes(b"\x28\xb5\x2f\xfd" + b"\x00" * 16)
    assert any("archive-unsupported" in i for i in inspect_archive(zst, ArchiveBounds()))
    text = tmp_path / "plain.txt"
    text.write_bytes(b"just text\n")
    assert inspect_archive(text, ArchiveBounds()) == []
    assert inspect_archive(text, ArchiveBounds(max_ratio=0.5))[0].startswith(
        "archive-bounds-invalid"
    )


# ── Review-fix round: corrupt archives, tamper + structure, store races, clock ──


@pytest.mark.parametrize(
    ("name", "builder", "expected"),
    [
        ("bad-crc.zip", hx.zip_bad_crc, "archive-corrupt:bad-crc.zip/doc.txt:zip:BadZipFile"),
        ("forged-size.zip", hx.zip_forged_sizes, "archive-corrupt:forged-size.zip/doc.txt:zip:"),
        (
            "name-mismatch.zip",
            hx.zip_name_mismatch,
            "archive-corrupt:name-mismatch.zip/doc.txt:zip:",
        ),
        ("truncated.tar", hx.tar_truncated, "archive-corrupt:truncated.tar:tar:ReadError"),
        ("truncated.tar.gz", hx.targz_truncated, "archive-corrupt:truncated.tar.gz:gzip:truncated"),
        (
            "multi-member-bomb.gz",
            hx.gzip_multi_member_bomb,
            "archive-bomb:decompressed-exceeds:multi-member-bomb.gz:",
        ),
        (
            "nested-bad-crc.zip",
            lambda: hx.zip_bytes({"inner.zip": hx.zip_bad_crc()}),
            "archive-corrupt:nested-bad-crc.zip/inner.zip/doc.txt:zip:BadZipFile",
        ),
        (
            "trailing.gz",
            lambda: gzip.compress(b"fine") + b"garbage",
            "archive-corrupt:trailing.gz:gzip:trailing-data",
        ),
        ("garbage.zip", lambda: b"PK\x03\x04" + b"\x00" * 100, "archive-corrupt:garbage.zip:zip:"),
        ("magic-only.gz", lambda: b"\x1f\x8b", "archive-corrupt:magic-only.gz:gzip:truncated"),
    ],
)
def test_corrupt_and_forged_archives_are_refused_without_raising(tmp_path, name, builder, expected):
    """Planted defect: every one of these made the stdlib reader raise out of
    the guard (BadZipFile / ReadError) and crash the run after objects had
    landed. Now each is an issue, and the object is refused."""
    target = tmp_path / name
    target.write_bytes(builder())
    issues = inspect_archive(target, ArchiveBounds(max_decompressed_bytes=1024 * 1024))
    assert issues and issues[0].startswith(expected), issues


def test_archive_guard_never_lets_an_exception_escape_and_accepts_legit_multi_member_gzip(
    tmp_path, monkeypatch
):
    legit = tmp_path / "two.gz"
    legit.write_bytes(gzip.compress(b"member one\n") + gzip.compress(b"member two\n"))
    assert inspect_archive(legit, ArchiveBounds(max_ratio=1000.0)) == []

    def explode(*_args, **_kwargs):
        raise KeyError("a reader bug nobody planned for")

    monkeypatch.setattr(archive_guard, "_inspect_stream", explode)
    assert inspect_archive(legit, ArchiveBounds()) == ["archive-corrupt:two.gz:unexpected:KeyError"]
    monkeypatch.undo()
    # memory posture: the decompressed stream is spooled, never held as one bytes object
    assert archive_guard._SPOOL_MEMORY_BYTES <= 16 * 1024 * 1024
    bomb = tmp_path / "bomb.gz"
    bomb.write_bytes(hx.gzip_bomb(32))
    assert inspect_archive(bomb, ArchiveBounds(max_decompressed_bytes=64 * 1024 * 1024)) == [
        "archive-bomb:ratio-exceeds:bomb.gz:"
        + f"{32 * 1024 * 1024 / bomb.stat().st_size:.1f}>100.0"
    ]


def test_verify_plan_reports_tamper_even_when_the_tamper_breaks_a_structural_rule(server):
    """A tamper that also violates a cross-field rule used to surface ONLY as
    `plan-invalid:*`, hiding that the document changed after signing."""
    ledger = collection_ledger(server)
    doc, digest = plan_with(server, ledger)
    tampered = copy.deepcopy(doc)
    tampered["entries"][0]["budgets"]["maxBytes"] = tampered["budgets"]["maxTotalBytes"] * 2
    issues = verify_plan(tampered, digest, hx.NOW, hx.KEYRING)
    assert any(i.startswith("plan-invalid:") and "exceeds-plan-maxTotalBytes" in i for i in issues)
    assert any(i.startswith("plan-digest-mismatch") for i in issues)
    assert "plan-signature:payload-digest-mismatch" in issues
    with pytest.raises(PlanRefused):
        load_verified_plan(tampered, digest, hx.NOW, hx.KEYRING)
    assert verify_plan("not a plan", digest, hx.NOW, hx.KEYRING) == [
        "plan-invalid:plan:not-an-object"
    ]
    unsigned_and_invalid = {k: v for k, v in tampered.items() if k != "signature"}
    issues = verify_plan(unsigned_and_invalid, digest, hx.NOW, hx.KEYRING)
    assert any(i.startswith("plan-invalid:") for i in issues)
    assert any(i.startswith("plan-unsigned") for i in issues)


def test_local_store_concurrent_identical_puts_never_share_a_staging_file(tmp_path):
    """Two workers landing identical bytes under one key (duplicate content is
    legitimate) must not race on a shared `<key>.tmp`."""
    store = LocalRawObjectStore(tmp_path / "zone")
    data = b"identical bytes landed by several workers\n" * 4000
    key = raw_object_key(hx.COLLECTION, hx.COLLECTION_VERSION, hx.sha256_hex(data))
    staged = tmp_path / "staged.bin"
    staged.write_bytes(data)
    errors: list[BaseException] = []
    barrier = threading.Barrier(8)

    def worker(index: int) -> None:
        barrier.wait()
        for _ in range(25):
            try:
                if index % 2:
                    store.put_file(key, staged)
                else:
                    store.put(key, data)
            except BaseException as exc:  # collected for the assertion below
                errors.append(exc)

    threads = [threading.Thread(target=worker, args=(i,)) for i in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert errors == []
    assert store.get(key) == data
    assert not list((tmp_path / "zone").rglob("*.tmp"))
    path = tmp_path / "zone" / Path(*key.split("/"))
    assert oct(path.stat().st_mode & 0o777) == "0o444"
    ops = {a["op"] for a in store.audit}
    assert ops <= {"put", "put-idempotent", "get"} and "put" in ops


def test_authoritative_store_streams_files_and_digests_remote_objects_in_chunks(tmp_path):
    client = FakeS3Client()
    store = S3RawObjectStore(client, "bucket", "kms-key")
    data = b"streamed payload " * 4096
    staged = tmp_path / "staged.bin"
    staged.write_bytes(data)
    key = raw_object_key(hx.COLLECTION, hx.COLLECTION_VERSION, hx.sha256_hex(data))
    store.put_file(key, staged)
    assert client.body_kinds == ["file"]  # an open handle, never read_bytes()
    assert client.objects[key] == data
    store.put_file(key, staged)  # 412 → remote digest streamed in chunks → idempotent
    assert client.body_kinds == ["file", "file"]
    assert [a["op"] for a in store.audit] == ["put", "get", "put-idempotent"]
    # a raw/ key refuses mismatching bytes before any request; a non-raw key
    # (no digest in the key) goes to the store and is refused by write-once
    with pytest.raises(ValueError):
        store.put_file(raw_object_key(hx.COLLECTION, hx.COLLECTION_VERSION, "0" * 64), staged)
    snap = "snapshots/x/y/raw-" + "b" * 32 + ".json"
    store.put_file(snap, staged)
    staged.write_bytes(data + b"!")
    with pytest.raises(WriteOnceViolation):
        store.put_file(snap, staged)
    assert client.body_kinds == ["file"] * 4
    assert client.puts[0]["ChecksumSHA256"] and client.puts[0]["IfNoneMatch"] == "*"


def test_harness_clock_is_anchored_to_the_real_clock(server):
    """Guards the review finding: the fixture plan expired on a fixed date
    while `acquire_corpus` and the CLI verify against the real clock."""
    real_now = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    assert hx.DECIDED_LEGAL_AT < hx.DECIDED_ADMIN_AT < hx.NOW < real_now < hx.PLAN_VALID_UNTIL
    ledger = collection_ledger(server)
    doc, digest = plan_with(server, ledger)
    assert verify_plan(doc, digest, None, hx.KEYRING) == []  # the REAL clock, as the run uses it
    assert verify_plan(doc, digest, hx.shift_iso(real_now, days=30), hx.KEYRING) == []
    assert validate_plan_document(doc) == []  # +90 d sits inside the 180-day rule
    assert hx.shift_iso("2026-09-01T00:00:00Z", days=1, hours=2) == "2026-09-02T02:00:00Z"
