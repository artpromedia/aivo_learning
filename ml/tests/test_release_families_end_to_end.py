"""The fixture family end to end (CC-28): release → verify → two signed
approvals → idempotent seed → activate → a second version → rollback →
source revocation / tombstone propagation → deletion propagation →
corrupt-shard refusal (planted bit flip) → disaster restore from the
receipt. Plus the emitted bill of data, attribution bundle, dataset card,
known limitations, excluded-source ledger and release receipt — every one
BOUND into the manifest the approvers sign and into the signed receipt —
and the proof that no record text leaves the release directory in a seed
plan, that a seed plan is bound to the signed receipt (a shard, count,
gate summary or reports digest the receipt does not vouch for is
refused), that the local canonical store verifies the receipt signature,
and that deleted records keep a release out of service (activation and
rollback both refuse). Review round 2: a rollback target is BOUND to the
release's own family and dataset (release time, seed time even for a
re-signed plan, and rollback on a hand-edited ledger), and the release
clock is recorded — an override needs the store's dev posture.

Every fixture is SYNTHETIC (tests/fixtures/release).
"""

from __future__ import annotations

import hashlib
import json
import sys
from dataclasses import replace
from datetime import UTC, datetime
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "release"))

from release_testkit import KEYRING, NOW, RELEASER, fixture_request, resigned_plan

from aivo_ml.acquisition.receipts import sign_document, verify_document_signature
from aivo_ml.corpus.bill_of_data import ARTIFACT_NAMES, write_release_artifacts
from aivo_ml.corpus.release_families import (
    APPROVAL_KINDS,
    RELEASE_SIGNER,
    FamilyReleaseRefused,
    IncompatibleRelease,
    LocalReleaseObjectStore,
    ReleaseApproval,
    ShardCorrupt,
    approvals_issues,
    digest_of,
    load_approvals,
    principal_for_family,
    release_family,
    verify_release,
)
from aivo_ml.corpus.restore import RestoreRefused, restore_release
from aivo_ml.corpus.seeding import (
    LocalCanonicalStore,
    ModelServingCanonicalStore,
    RealEnvironmentUnavailable,
    SeedConflict,
    SeedRefused,
    build_seed_plan,
    open_canonical_store,
    previous_release_binding_issues,
    receipt_binding_issues,
    seed_plan_digest,
)
from aivo_ml.evals.fingerprints import content_field_leaks
from aivo_ml.receipts import SigningKeyring

LEGAL, EDU = "u-legal-approver", "u-education-approver"


@pytest.fixture(autouse=True)
def _key(monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "test-release-families-key")


def _approve(
    release_dir: Path, manifest: dict, kind: str, approver: str, keyring=KEYRING
) -> ReleaseApproval:
    approval = ReleaseApproval(
        release_id=manifest["releaseId"],
        kind=kind,
        approver=approver,
        decided_at=NOW,
        rationale="Reviewed the release manifest, gate report and bill of data.",
        release_manifest_digest_seen=digest_of(manifest),
        reports_digest_seen=manifest["reportsDigest"],
    )
    approval.sign(keyring)
    (release_dir / "approvals").mkdir(parents=True, exist_ok=True)
    (release_dir / "approvals" / f"{kind}.json").write_text(
        json.dumps(approval.to_dict(), indent=2, sort_keys=True)
    )
    return approval


@pytest.fixture()
def released(tmp_path):
    request = fixture_request("aivo_educore_sft")
    store = LocalReleaseObjectStore(tmp_path / "store")
    release = release_family(request, store, tmp_path / "releases", keyring=KEYRING)
    return request, store, release


def _copy(doc):
    return json.loads(json.dumps(doc))


# ── Release + verification ───────────────────────────────────────────


def test_every_released_shard_verifies_to_its_manifest_and_signed_receipt(released):
    request, store, release = released
    manifest, receipt = release.release_manifest, release.release_receipt
    assert verify_release(store, manifest, receipt, KEYRING, release_dir=release.out_dir) == []
    payload = {k: v for k, v in receipt.items() if k not in ("signature", "unsignedAllowed")}
    assert verify_document_signature(payload, receipt["signature"], KEYRING) == []
    assert receipt["releaseManifestDigest"] == digest_of(manifest)
    assert {s["sha256"] for s in receipt["shards"]} == {s["sha256"] for s in manifest["shards"]}
    principal = principal_for_family(release.family, "rw")
    for shard in manifest["shards"]:
        assert shard["storageKey"].startswith(release.family.key_prefix)
        assert (
            hashlib.sha256(store.get(principal, shard["storageKey"])).hexdigest() == shard["sha256"]
        )
    # Shards live in the store, outside the release dir's artifacts and outside Git.
    assert not any(p.suffix == ".jsonl" for p in (release.out_dir).iterdir())
    assert store.root.is_relative_to(Path("/tmp")) or "scratch" in str(store.root)
    # The signed receipt carries no workstation path (the store is named by a digest).
    assert "root" not in receipt["store"] and receipt["store"]["rootDigest"].startswith("sha256:")
    assert str(store.root) not in json.dumps(receipt)
    # A release version is immutable: releasing it again is refused.
    with pytest.raises(FamilyReleaseRefused, match="release-already-exists"):
        release_family(request, store, release.out_dir.parents[2], keyring=KEYRING)


def test_a_tampered_manifest_or_receipt_no_longer_verifies(released):
    _, store, release = released
    manifest = _copy(release.release_manifest)
    manifest["recordCount"] = 99
    assert "release-manifest-digest-mismatch" in verify_release(
        store, manifest, release.release_receipt, KEYRING
    )
    receipt = _copy(release.release_receipt)
    receipt["releaser"] = "someone-else"
    assert any(
        i.startswith("receipt-signature")
        for i in verify_release(store, release.release_manifest, receipt, KEYRING)
    )
    other_key = SigningKeyring(keys={1: "another-key"}, active_version=1)
    assert any(
        i.startswith("receipt-signature")
        for i in verify_release(store, release.release_manifest, release.release_receipt, other_key)
    )


def test_release_artifacts_are_emitted_bound_and_carry_no_record_text(released):
    request, store, release = released
    out = release.out_dir
    manifest, receipt = release.release_manifest, release.release_receipt
    for name in (
        *ARTIFACT_NAMES,
        "release-receipt.json",
        "ATTRIBUTION.md",
        "DATASET_CARD.md",
        "gate-report.json",
        "artifact-digests.json",
    ):
        assert (out / name).exists(), name
    # Every artifact is bound: its digest is in the manifest (which the
    # approvals sign), in the signed receipt, in the release-dir index, and
    # the stored object hashes to it.
    assert set(manifest["artifacts"]) == set(ARTIFACT_NAMES)
    assert receipt["artifacts"] == manifest["artifacts"]
    local_index = json.loads((out / "artifact-digests.json").read_text())
    principal = principal_for_family(release.family, "ro")
    for name, ref in manifest["artifacts"].items():
        doc = json.loads((out / name).read_text())
        assert digest_of(doc) == ref["digest"] == local_index[name]
        assert ref["storageKey"].startswith(release.family.key_prefix)
        stored = store.get(principal, ref["storageKey"])
        assert "sha256:" + hashlib.sha256(stored).hexdigest() == ref["digest"]
        assert doc["releaseId"] == release.request_id
        assert doc["reportsDigest"] == manifest["reportsDigest"]
    assert release.artifact_refs == manifest["artifacts"]
    bill = release.artifacts["bill-of-data.json"]
    assert sum(s["recordCount"] for s in bill["sources"]) == len(request.records)
    assert {s["rightsSourceId"] for s in bill["sources"]} == {"fx.oer.a", "fx.oer.b"}
    attribution = release.artifacts["attribution-bundle.json"]
    assert [a["sourceCardId"] for a in attribution["attributions"]] == ["fx-rel-oer-lessons-a"]
    card = release.artifacts["dataset-card.json"]
    assert (
        card["family"] == "aivo_educore_sft"
        and card["storage"]["principal"] == "aivo-model-training-rw"
    )
    limitations = release.artifacts["known-limitations.json"]
    assert any(i["id"] == "fixture-scale" for i in limitations["items"])
    responses = [r["content"]["response"] for r in request.records]
    for name in (
        *ARTIFACT_NAMES,
        "release-receipt.json",
        "release-manifest.json",
        "gate-report.json",
    ):
        text = (out / name).read_text()
        assert not any(resp in text for resp in responses), name
    # The compat writer re-writes the BOUND artifacts; it never regenerates.
    assert write_release_artifacts(release) == {
        n: r["digest"] for n, r in release.artifact_refs.items()
    }


@pytest.mark.parametrize("name", ARTIFACT_NAMES)
def test_a_tampered_bound_artifact_no_longer_verifies_nor_do_the_approvals_cover_it(
    released, tmp_path, name
):
    _, store, release = released
    manifest, receipt = release.release_manifest, release.release_receipt
    assert verify_release(store, manifest, receipt, KEYRING, release_dir=release.out_dir) == []
    # 1. The release-directory copy is edited (e.g. the licence in the bill
    #    of data): verify names the artifact.
    path = release.out_dir / name
    doc = json.loads(path.read_text())
    doc["licence"] = "PROPRIETARY-ALL-RIGHTS-RESERVED"
    path.write_text(json.dumps(doc))
    issues = verify_release(store, manifest, receipt, KEYRING, release_dir=release.out_dir)
    assert f"{name}:artifact-digest-mismatch-in-release-dir" in issues
    # 2. The stored object is edited: refused on read (bytes no longer hash
    #    to the key) by verify AND by restore, as a whole.
    key = manifest["artifacts"][name]["storageKey"]
    obj = store.root / Path(*key.split("/"))
    raw = bytearray(obj.read_bytes())
    raw[len(raw) // 2] ^= 0x01
    obj.write_bytes(bytes(raw))
    issues = verify_release(store, manifest, receipt, KEYRING)
    assert any(i.startswith(f"{name}:corrupt") for i in issues)
    with pytest.raises(RestoreRefused) as exc:
        restore_release(store, receipt, tmp_path / "restored", KEYRING)
    assert any(i.startswith(f"{name}:corrupt") for i in exc.value.issues)
    assert not (tmp_path / "restored" / "release-manifest.json").exists()
    # 3. A manifest naming another digest for the artifact is another
    #    manifest: the approvals signed over the real one do not cover it,
    #    and the receipt does not verify it.
    altered = _copy(manifest)
    altered["artifacts"][name]["digest"] = "sha256:" + "0" * 64
    legal = _approve(release.out_dir / "a", manifest, "legal_rights", LEGAL)
    assert "release-manifest-digest-seen-mismatch" in legal.validate(
        digest_of(altered), manifest["reportsDigest"], RELEASER, KEYRING
    )
    assert "release-manifest-digest-mismatch" in verify_release(store, altered, receipt, KEYRING)
    forged_receipt = {**receipt, "artifacts": altered["artifacts"]}
    assert any(
        i.startswith("receipt-signature")
        for i in verify_release(store, manifest, forged_receipt, KEYRING)
    )


# ── Approvals ────────────────────────────────────────────────────────


def test_two_signed_approvals_from_distinct_people_over_the_final_digests(released):
    _, _, release = released
    manifest = release.release_manifest
    legal = _approve(release.out_dir, manifest, "legal_rights", LEGAL)
    edu = _approve(release.out_dir, manifest, "educational_data", EDU)
    assert (
        approvals_issues(
            [legal, edu], digest_of(manifest), manifest["reportsDigest"], RELEASER, KEYRING
        )
        == []
    )
    assert [a.kind for a in load_approvals(release.out_dir)] == ["educational_data", "legal_rights"]
    # One approval alone is not approval.
    assert "approval-missing:educational_data" in approvals_issues(
        [legal], digest_of(manifest), manifest["reportsDigest"], RELEASER, KEYRING
    )
    # The digest the approvers sign covers the five bound artifacts.
    assert set(manifest["artifacts"]) == set(ARTIFACT_NAMES)


def test_self_approval_same_person_stale_digest_and_unsigned_are_refused(released):
    _, _, release = released
    manifest = release.release_manifest
    digest, reports = digest_of(manifest), manifest["reportsDigest"]
    releaser_approval = _approve(release.out_dir / "x1", manifest, "legal_rights", RELEASER)
    assert any(
        "self-approval" in i
        for i in approvals_issues([releaser_approval], digest, reports, RELEASER, KEYRING)
    )
    same_a = _approve(release.out_dir / "x2", manifest, "legal_rights", LEGAL)
    same_b = _approve(release.out_dir / "x2", manifest, "educational_data", LEGAL)
    assert (
        "approvers-not-distinct:legal_rights-and-educational_data-need-two-people"
        in approvals_issues([same_a, same_b], digest, reports, RELEASER, KEYRING)
    )
    stale = ReleaseApproval(
        manifest["releaseId"], "legal_rights", LEGAL, NOW, "ok", "sha256:" + "0" * 64, reports
    )
    stale.sign(KEYRING)
    assert any(
        "release-manifest-digest-seen-mismatch" in i
        for i in stale.validate(digest, reports, RELEASER, KEYRING)
    )
    unsigned = ReleaseApproval(
        manifest["releaseId"], "legal_rights", LEGAL, NOW, "ok", digest, reports
    )
    assert "unsigned-approval" in unsigned.validate(digest, reports, RELEASER, KEYRING)
    forged = ReleaseApproval.from_dict({**same_a.to_dict(), "approver": "u-forger"})
    assert any(
        i.startswith("approval-signature")
        for i in forged.validate(digest, reports, RELEASER, KEYRING)
    )
    assert set(APPROVAL_KINDS) == {"legal_rights", "educational_data"}


# ── Seeding, activation, rollback ───────────────────────────────────


def test_seed_is_idempotent_metadata_only_and_activation_needs_both_approvals(released, tmp_path):
    request, _, release = released
    canonical = LocalCanonicalStore(tmp_path / "canonical", KEYRING, allow_clock_override=True)
    plan = build_seed_plan(release.out_dir)
    assert content_field_leaks(plan) == []
    assert receipt_binding_issues(plan) == []
    text = json.dumps(plan)
    assert not any(r["content"]["response"] in text for r in request.records)
    assert plan["seedDigest"] == seed_plan_digest(plan)
    first = canonical.seed_release(plan, "u-seeder")
    assert first["seeded"] is True and first["idempotent"] is False
    again = canonical.seed_release(plan, "u-seeder")
    assert again["seeded"] is False and again["idempotent"] is True
    assert again["seedDigest"] == plan["seedDigest"] and again["approvalsRecorded"] == []
    # A stale digest on the same facts is refused: the store recomputes it.
    with pytest.raises(SeedRefused, match="seed-digest-mismatch"):
        canonical.seed_release({**plan, "seedDigest": "sha256:" + "f" * 64}, "u-seeder")
    with pytest.raises(SeedRefused, match="not-approved"):
        canonical.activate(plan["releaseId"], "u-ops")
    manifest = release.release_manifest
    # An approval added on disk after the first seed rides with a re-seed:
    # the facts (and so the seed digest) are unchanged; the approval is recorded.
    _approve(release.out_dir, manifest, "legal_rights", LEGAL)
    plan_two = build_seed_plan(release.out_dir)
    assert plan_two["seedDigest"] == plan["seedDigest"]
    reseed = canonical.seed_release(plan_two, "u-seeder")
    assert reseed["idempotent"] is True and reseed["approvalsRecorded"] == ["legal_rights"]
    assert reseed["approvalState"] == "pending"
    with pytest.raises(SeedRefused, match="not-approved"):
        canonical.activate(plan["releaseId"], "u-ops")
    canonical.record_approval(
        plan["releaseId"],
        _approve(release.out_dir, manifest, "educational_data", EDU).to_dict(),
        "u-ops",
    )
    with pytest.raises(SeedRefused, match="approval-kind-duplicated"):
        canonical.record_approval(
            plan["releaseId"],
            _approve(release.out_dir / "dup", manifest, "educational_data", "u-third").to_dict(),
            "u-ops",
        )
    activated = canonical.activate(plan["releaseId"], "u-ops")
    assert activated["activated"] is True
    assert canonical.activate(plan["releaseId"], "u-ops")["idempotent"] is True
    row = canonical.get_release(plan["releaseId"])
    assert row["status"] == "active" and row["approvalState"] == "approved"
    assert "records" not in row
    assert not any(r["content"]["response"] in json.dumps(row) for r in request.records)
    # The ledger describes itself without an absolute path.
    assert "path" not in canonical.describe() and "ledgerDigest" in canonical.describe()


def test_a_second_signed_release_claiming_the_same_id_is_a_conflict_never_an_overwrite(
    released, tmp_path
):
    request, store, release = released
    canonical = LocalCanonicalStore(tmp_path / "canonical", KEYRING, allow_clock_override=True)
    plan = build_seed_plan(release.out_dir)
    canonical.seed_release(plan, "u-seeder")
    # The same request released again (elsewhere, a minute later) is a
    # different signed release with the same id: its facts differ.
    other = release_family(
        replace(request, now="2026-09-02T00:01:00Z"), store, tmp_path / "elsewhere", keyring=KEYRING
    )
    other_plan = build_seed_plan(other.out_dir)
    assert receipt_binding_issues(other_plan) == []
    assert other_plan["seedDigest"] != plan["seedDigest"]
    with pytest.raises(SeedConflict):
        canonical.seed_release(other_plan, "u-seeder")
    assert canonical.get_release(plan["releaseId"])["seedDigest"] == plan["seedDigest"]


def test_seed_refuses_a_plan_with_content_or_a_foreign_prefix(released, tmp_path):
    _, _, release = released
    canonical = LocalCanonicalStore(tmp_path / "canonical", KEYRING, allow_clock_override=True)
    plan = build_seed_plan(release.out_dir)
    with pytest.raises(SeedRefused, match="forbidden-key-in-plan"):
        canonical.seed_release({**plan, "records": [{"prompt": "x"}]}, "u")
    with pytest.raises(SeedRefused, match="storage-prefix-outside-family"):
        canonical.seed_release({**plan, "storagePrefix": "retrieval-index/reference-graph/x/"}, "u")
    with pytest.raises(SeedRefused, match="manifest-kind-mismatch"):
        canonical.seed_release(
            {**plan, "manifestKind": "aivo.release.evaluation-only-suite/1"}, "u"
        )
    unsigned = _copy(plan)
    unsigned["receipt"]["signature"] = None
    with pytest.raises(SeedRefused, match="receipt-unsigned"):
        canonical.seed_release(unsigned, "u")


def test_seed_refuses_every_fact_the_signed_receipt_does_not_bind(released, tmp_path):
    """The reviewer's probe: an extra shard, a record count and a reports
    digest the receipt never signed — plus a gate summary, an artifact
    digest, an index and a manifest edit — each refused, even when the
    attacker recomputes the seed digest over the altered plan."""
    _, _, release = released
    canonical = LocalCanonicalStore(tmp_path / "canonical", KEYRING, allow_clock_override=True)
    plan = build_seed_plan(release.out_dir)

    def refused(mutate, match):
        altered = _copy(plan)
        mutate(altered)
        altered["seedDigest"] = seed_plan_digest(altered)
        with pytest.raises(SeedRefused, match=match):
            canonical.seed_release(altered, "u-attacker")
        assert canonical.get_release(plan["releaseId"]) is None

    first = plan["shards"][0]
    extra = {
        **first,
        "shardIndex": 9,
        "sha256": "d" * 64,
        "storageKey": first["storageKey"].replace(first["sha256"], "d" * 64),
    }
    refused(lambda p: p["shards"].append(extra), "shard-not-bound-by-receipt")
    refused(lambda p: p["shards"].pop(), "receipt-shard-missing-from-plan")
    refused(
        lambda p: p["shards"][0].update(recordCount=first["recordCount"] + 1), "shard-not-bound"
    )
    refused(lambda p: p.update(recordCount=999), "recordCount:not-the-receipt-shard-total")
    refused(lambda p: p.update(reportsDigest="sha256:" + "e" * 64), "reportsDigest:not-bound")
    refused(
        lambda p: p["gateSummary"]["pii_identifiers"].update(status="fail"),
        "gateSummary:not-bound-by-manifest",
    )
    refused(
        lambda p: p["artifacts"]["bill-of-data.json"].update(digest="sha256:" + "a" * 64),
        "artifacts:not-bound-by-receipt",
    )
    refused(
        lambda p: p["indexes"].append(
            {
                "indexKind": "search_index",
                "status": "built",
                "digest": plan["indexes"][0]["digest"],
                "storageKey": plan["indexes"][0]["storageKey"],
                "descriptor": {},
            }
        ),
        "index-not-bound-by-receipt",
    )
    refused(
        lambda p: p["releaseManifest"].update(recordCount=999),
        "release-manifest-digest-not-bound-by-receipt",
    )
    refused(lambda p: p.update(releaser="u-attacker"), "releaser:not-bound")
    refused(lambda p: p["sourceRefs"].pop(), "sourceRefs:not-bound-by-manifest")
    refused(lambda p: p.pop("releaseManifest"), "release-manifest-missing-from-plan")


def test_local_store_verifies_the_receipt_signature_and_needs_a_keyring(
    released, tmp_path, monkeypatch
):
    _, _, release = released
    plan = build_seed_plan(release.out_dir)
    canonical = LocalCanonicalStore(tmp_path / "canonical", KEYRING, allow_clock_override=True)
    # A receipt whose UNBOUND field was edited after signing: the signature
    # no longer verifies, and the local store refuses exactly as the service.
    forged = _copy(plan)
    forged["receipt"]["store"]["authoritative"] = True
    forged["seedDigest"] = seed_plan_digest(forged)
    with pytest.raises(SeedRefused, match="receipt-signature:payload-digest-mismatch"):
        canonical.seed_release(forged, "u")
    # A receipt signed under another key.
    other_key = SigningKeyring(keys={1: "another-key"}, active_version=1)
    resigned = _copy(plan)
    payload = {
        k: v for k, v in plan["receipt"].items() if k not in ("signature", "unsignedAllowed")
    }
    resigned["receipt"]["signature"] = sign_document(payload, RELEASE_SIGNER, other_key, NOW)
    resigned["seedDigest"] = seed_plan_digest(resigned)
    with pytest.raises(SeedRefused, match="receipt-signature:signature-mismatch"):
        canonical.seed_release(resigned, "u")
    assert canonical.get_release(plan["releaseId"]) is None
    # No keyring at all: BLOCKED_REAL_ENV, never an unverified seed.
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1")
    unkeyed = LocalCanonicalStore(tmp_path / "unkeyed")
    assert unkeyed.keyring is None
    with pytest.raises(RealEnvironmentUnavailable, match="BLOCKED_REAL_ENV"):
        unkeyed.seed_release(plan, "u")
    assert unkeyed.get_release(plan["releaseId"]) is None


def _seed_and_activate(canonical, release, approvers=(LEGAL, EDU)):
    """Seed, approve (approvals already on disk from an earlier run ride
    with the plan and are not recorded twice) and activate."""
    plan = build_seed_plan(release.out_dir)
    canonical.seed_release(plan, "u-seeder")
    rid = plan["releaseId"]
    manifest = release.release_manifest
    present = {a["kind"] for a in canonical.get_release(rid)["approvals"]}
    for kind, who in (("legal_rights", approvers[0]), ("educational_data", approvers[1])):
        if kind not in present:
            canonical.record_approval(
                rid, _approve(release.out_dir, manifest, kind, who).to_dict(), "u-ops"
            )
    canonical.activate(rid, "u-ops")
    return rid


def _second_version(request, store, tmp_path, previous_id):
    v2_request = replace(
        fixture_request("aivo_educore_sft", version="1.0.1"), previous_release_id=previous_id
    )
    return release_family(v2_request, store, tmp_path / "releases", keyring=KEYRING)


def test_rollback_to_the_prior_release(released, tmp_path):
    request, store, release = released
    canonical = LocalCanonicalStore(tmp_path / "canonical", KEYRING, allow_clock_override=True)
    v1 = _seed_and_activate(canonical, release)
    v2 = _second_version(request, store, tmp_path, v1)
    v2_id = _seed_and_activate(canonical, v2)
    assert canonical.get_release(v1)["status"] == "superseded"
    assert canonical.get_release(v2_id)["status"] == "active"
    with pytest.raises(SeedRefused, match="not-active"):
        canonical.rollback(v1, "u-ops", "x")
    result = canonical.rollback(v2_id, "u-ops", "regression found in validation")
    assert result == {"rolledBack": True, "from": v2_id, "to": v1}
    assert canonical.get_release(v1)["status"] == "active"
    assert canonical.get_release(v2_id)["status"] == "rolled_back"
    # The prior release's seeded facts are untouched by the round trip.
    assert canonical.get_release(v1)["releaseManifestDigest"] == digest_of(release.release_manifest)


# ── Rollback target binding (review round 2) ────────────────────────


def test_a_rollback_target_is_bound_to_the_same_family_and_dataset(released, tmp_path):
    """The reviewer's probe on the local ledger: a reference-graph release
    naming an SFT release as its predecessor is refused at release time, at
    seed time (even when its receipt was RE-SIGNED with the key, so receipt
    binding holds), and — defence in depth — at rollback when the ledger
    was edited by hand; a rollback never leaves two active releases in one
    dataset, and a predecessor that was never seeded is unknown."""
    request, store, release = released
    canonical = LocalCanonicalStore(tmp_path / "canonical", KEYRING, allow_clock_override=True)
    v1 = _seed_and_activate(canonical, release)
    v2 = _second_version(request, store, tmp_path, v1)
    v2_id = _seed_and_activate(canonical, v2)
    assert canonical.get_release(v1)["status"] == "superseded"

    # 1. Release time: the request itself is incompatible (type level).
    ref_request = fixture_request("curriculum_reference_graph")
    with pytest.raises(IncompatibleRelease) as exc:
        release_family(
            replace(ref_request, previous_release_id=v1), store, tmp_path / "x", keyring=KEYRING
        )
    assert any(
        i.startswith("previousReleaseId:not-the-same-family-and-dataset") for i in exc.value.issues
    )
    with pytest.raises(IncompatibleRelease, match="previousReleaseId:names-itself"):
        release_family(
            replace(ref_request, previous_release_id=ref_request.release_id),
            store,
            tmp_path / "x",
            keyring=KEYRING,
        )

    # 2. Seed time: a plan whose SIGNED manifest names the SFT release.
    ref = release_family(ref_request, store, tmp_path / "releases", keyring=KEYRING)
    honest = build_seed_plan(ref.out_dir)
    forged = resigned_plan(honest, previousReleaseId=v1)
    assert receipt_binding_issues(forged) == []
    with pytest.raises(SeedRefused) as exc:
        canonical.seed_release(forged, "u-seeder")
    assert any(
        i.startswith("previousReleaseId:not-the-same-family-and-dataset") for i in exc.value.issues
    )
    assert canonical.get_release(honest["releaseId"]) is None
    ghost = resigned_plan(
        honest, previousReleaseId=f"{ref_request.family_id}/{ref_request.dataset_name}/0.9.0"
    )
    with pytest.raises(SeedRefused, match="previousReleaseId:unknown"):
        canonical.seed_release(ghost, "u-seeder")
    assert canonical.get_release(honest["releaseId"]) is None
    ref_id = _seed_and_activate(canonical, ref)
    assert canonical.get_release(ref_id)["status"] == "active"

    # 3. Rollback, defence in depth: the ledger edited by hand.
    ledger = json.loads(canonical.path.read_text())
    ledger["releases"][ref_id]["previousReleaseId"] = v1
    canonical.path.write_text(json.dumps(ledger))
    with pytest.raises(SeedRefused) as exc:
        canonical.rollback(ref_id, "u-ops", "regression")
    assert any(
        i.startswith("previous-release-not-the-same-family-and-dataset") for i in exc.value.issues
    )
    # A ledger with two active SFT releases (corrupted by hand) cannot be
    # rolled back into a third: the invariant is checked, not assumed.
    ledger = json.loads(canonical.path.read_text())
    ledger["releases"][v1]["status"] = "active"
    canonical.path.write_text(json.dumps(ledger))
    with pytest.raises(SeedRefused) as exc:
        canonical.rollback(v2_id, "u-ops", "regression")
    assert f"another-release-active-in-dataset:{v1}" in exc.value.issues
    ledger["releases"][v1]["status"] = "superseded"
    canonical.path.write_text(json.dumps(ledger))
    # …and once the SFT v2 left service (the reviewer's second step).
    canonical.propagate_deletion(
        [{"releaseId": v2_id, "recordCount": 1, "recordHashesDigest": digest_of(["z"])}],
        "learner deletion request #fx",
        "u-privacy",
    )
    assert canonical.get_release(v2_id)["status"] == "deleted"
    with pytest.raises(SeedRefused, match="previous-release-not-the-same-family-and-dataset"):
        canonical.rollback(ref_id, "u-ops", "regression")
    assert canonical.get_release(ref_id)["status"] == "active"
    assert canonical.get_release(v1)["status"] == "superseded"
    active = [
        (r["family"], r["datasetName"])
        for r in canonical.list_releases()
        if r["status"] == "active"
    ]
    assert active == [("curriculum_reference_graph", ref_request.dataset_name)]
    # The genuine predecessor binds; the foreign one does not.
    assert (
        previous_release_binding_issues(canonical.get_release(v2_id), canonical.get_release(v1), v1)
        == []
    )
    assert previous_release_binding_issues(
        canonical.get_release(ref_id), canonical.get_release(v1), v1
    ) == [f"previousReleaseId:not-the-same-family-and-dataset:{v1}"]


def test_the_release_clock_is_recorded_and_an_override_needs_the_dev_posture(released, tmp_path):
    """A fixture release runs under a FIXED clock, so its signed manifest and
    receipt say clockSource=override and its known limitations say so; a
    ledger without the dev posture refuses to seed or activate it; the
    clock source is bound to the receipt; a "wall-clock" claim that is not
    the system clock is refused at release time; a genuine wall-clock
    release is recorded as such and needs no posture."""
    request, store, release = released
    assert release.release_manifest["clockSource"] == "override"
    assert release.release_receipt["clockSource"] == "override"
    limitations = json.loads((release.out_dir / "known-limitations.json").read_text())
    ids = {i["id"] for i in limitations["items"]}
    assert {"release-clock-override", "approval-signing-shared-key"} <= ids
    plan = build_seed_plan(release.out_dir)
    assert plan["clockSource"] == "override"
    strict = LocalCanonicalStore(tmp_path / "strict", KEYRING)
    assert strict.allow_clock_override is False and strict.describe()["allowClockOverride"] is False
    with pytest.raises(SeedRefused, match="clock-source:override-refused-without-dev-posture"):
        strict.seed_release(plan, "u-seeder")
    assert strict.get_release(plan["releaseId"]) is None
    # Seeded under the posture, the same ledger opened WITHOUT it activates nothing.
    lenient = LocalCanonicalStore(tmp_path / "shared", KEYRING, allow_clock_override=True)
    rid = plan["releaseId"]
    lenient.seed_release(plan, "u-seeder")
    for kind, who in (("legal_rights", LEGAL), ("educational_data", EDU)):
        lenient.record_approval(
            rid, _approve(release.out_dir, release.release_manifest, kind, who).to_dict(), "u"
        )
    reopened = LocalCanonicalStore(tmp_path / "shared", KEYRING)
    with pytest.raises(SeedRefused, match="clock-source-override-refused-without-dev-posture"):
        reopened.activate(rid, "u-ops")
    assert reopened.get_release(rid)["status"] == "released"
    assert lenient.activate(rid, "u-ops")["activated"] is True
    # The clock source is BOUND: a plan claiming wall-clock over an override
    # manifest is unbound, and an unknown source is refused.
    unbound = _copy(plan)
    unbound["clockSource"] = "wall-clock"
    issues = receipt_binding_issues(unbound)
    assert {"clockSource:not-bound-by-receipt", "clockSource:not-bound-by-manifest"} <= set(issues)
    with pytest.raises(SeedRefused, match="clock-source-unknown:system"):
        lenient.seed_release(resigned_plan(plan, clockSource="system"), "u-seeder")
    # A "wall-clock" claim that is not the system clock is an unmarked override.
    with pytest.raises(IncompatibleRelease) as exc:
        release_family(
            replace(
                request,
                dataset_version="1.0.9",
                now="2020-01-01T00:00:00Z",
                clock_source="wall-clock",
            ),
            store,
            tmp_path / "w",
            keyring=KEYRING,
        )
    assert any(i.startswith("clock-override-unmarked") for i in exc.value.issues)
    # A genuine wall-clock release is recorded as such and seeds without any posture.
    honest = release_family(
        replace(request, dataset_version="2.0.0", now=None, clock_source="wall-clock"),
        store,
        tmp_path / "w2",
        keyring=KEYRING,
    )
    assert honest.release_manifest["clockSource"] == "wall-clock"
    released_at = datetime.fromisoformat(
        honest.release_manifest["releasedAt"].replace("Z", "+00:00")
    )
    assert abs((released_at - datetime.now(UTC)).total_seconds()) < 300
    assert "release-clock-override" not in {
        i["id"]
        for i in json.loads((honest.out_dir / "known-limitations.json").read_text())["items"]
    }
    assert strict.seed_release(build_seed_plan(honest.out_dir), "u-seeder")["seeded"] is True


# ── Revocation / tombstone and deletion propagation ─────────────────


def test_source_revocation_tombstones_releases_and_flags_consumers(released, tmp_path):
    _, _, release = released
    canonical = LocalCanonicalStore(tmp_path / "canonical", KEYRING, allow_clock_override=True)
    rid = _seed_and_activate(canonical, release)
    canonical.bind_consumer(rid, "training_campaign", "campaign:aivo-educore-fx", "u-ops")
    result = canonical.tombstone_source(
        "fx-rel-oer-lessons-a", "2026-01", "rights holder withdrew permission", "u-legal"
    )
    assert result["affectedReleases"] == [rid]
    assert result["affectedConsumers"][0]["consumerRef"] == "campaign:aivo-educore-fx"
    row = canonical.get_release(rid)
    assert row["containsRevokedSource"] is True and row["status"] == "revoked"
    assert row["consumers"][0]["containsRevokedSource"] is True
    with pytest.raises(SeedRefused, match="contains-revoked-source"):
        canonical.activate(rid, "u-ops")
    # An unrelated edition/source touches nothing …
    assert (
        canonical.tombstone_source("fx-rel-oer-lessons-a", "2025-12", "x", "u")["affectedReleases"]
        == []
    )
    with pytest.raises(SeedRefused, match="reason-required"):
        canonical.tombstone_source("fx-rel-oer-lessons-b", "2026-01", " ", "u")
    # … while "*" reaches every edition (a rights-holder withdrawal).
    other = LocalCanonicalStore(tmp_path / "canonical-b", KEYRING, allow_clock_override=True)
    rid_b = _seed_and_activate(other, release)
    assert (
        other.tombstone_source("fx-rel-oer-lessons-b", "2025-12", "x", "u")["affectedReleases"]
        == []
    )
    result = other.tombstone_source("fx-rel-oer-lessons-b", "*", "withdrawn for all editions", "u")
    assert result["affectedReleases"] == [rid_b]
    assert other.get_release(rid_b)["status"] == "revoked"


def test_deletion_propagates_to_the_releases_holding_the_records(released, tmp_path):
    _, _, release = released
    canonical = LocalCanonicalStore(tmp_path / "canonical", KEYRING, allow_clock_override=True)
    rid = _seed_and_activate(canonical, release)
    index = json.loads((release.out_dir / "record-index.json").read_text())["records"]
    hashes = sorted(v["contentSha256"] for v in list(index.values())[:2])
    affected = [
        {"releaseId": rid, "recordCount": len(hashes), "recordHashesDigest": digest_of(hashes)}
    ]
    canonical.propagate_deletion(affected, "learner deletion request #fx", "u-privacy")
    row = canonical.get_release(rid)
    assert row["containsDeletedRecords"] is True and row["deletedRecordCount"] == 2
    assert row["status"] == "deleted"
    assert row["deletions"][0]["recordHashesDigest"] == digest_of(hashes)
    assert "content" not in json.dumps(row["deletions"])
    # A deleted release never goes back into service.
    with pytest.raises(SeedRefused) as exc:
        canonical.activate(rid, "u-ops")
    assert any(i.startswith("contains-deleted-records:2") for i in exc.value.issues)
    assert "status-not-activatable:deleted" in exc.value.issues


def test_deleted_records_block_activation_and_rollback(released, tmp_path):
    """Deletion propagation keeps a release out of service on EVERY path:
    a released-but-not-yet-active release cannot be activated afterwards,
    and a superseded release whose records were deleted is never a
    rollback target — a re-release without the records is the only way."""
    request, store, release = released
    canonical = LocalCanonicalStore(tmp_path / "canonical", KEYRING, allow_clock_override=True)
    plan = build_seed_plan(release.out_dir)
    canonical.seed_release(plan, "u-seeder")
    rid = plan["releaseId"]
    manifest = release.release_manifest
    for kind, who in (("legal_rights", LEGAL), ("educational_data", EDU)):
        canonical.record_approval(
            rid, _approve(release.out_dir, manifest, kind, who).to_dict(), "u"
        )
    canonical.propagate_deletion(
        [{"releaseId": rid, "recordCount": 1, "recordHashesDigest": digest_of(["x"])}],
        "learner deletion request #fx",
        "u-privacy",
    )
    row = canonical.get_release(rid)
    assert row["status"] == "released" and row["containsDeletedRecords"] is True
    with pytest.raises(SeedRefused, match="contains-deleted-records:1"):
        canonical.activate(rid, "u-ops")
    assert canonical.get_release(rid)["status"] == "released"

    # Rollback onto a superseded release whose records were deleted.
    other = LocalCanonicalStore(tmp_path / "canonical-b", KEYRING, allow_clock_override=True)
    v1 = _seed_and_activate(other, release)
    v2 = _second_version(request, store, tmp_path, v1)
    v2_id = _seed_and_activate(other, v2)
    assert other.get_release(v1)["status"] == "superseded"
    other.propagate_deletion(
        [{"releaseId": v1, "recordCount": 2, "recordHashesDigest": digest_of(["y"])}],
        "learner deletion request #fx-2",
        "u-privacy",
    )
    assert other.get_release(v1)["status"] == "superseded"
    with pytest.raises(SeedRefused, match="previous-release-contains-deleted-records"):
        other.rollback(v2_id, "u-ops", "regression")
    assert other.get_release(v2_id)["status"] == "active"
    assert other.get_release(v1)["status"] == "superseded"
    # …and onto a superseded release whose source was revoked.
    third = LocalCanonicalStore(tmp_path / "canonical-c", KEYRING, allow_clock_override=True)
    w1 = _seed_and_activate(third, release)
    w2 = _second_version(request, store, tmp_path / "w", w1)
    w2_id = _seed_and_activate(third, w2)
    third.tombstone_source("fx-rel-oer-lessons-a", "2026-01", "withdrawn", "u-legal")
    assert third.get_release(w2_id)["status"] == "revoked"  # both cite the card
    with pytest.raises(SeedRefused, match="not-active"):
        third.rollback(w2_id, "u-ops", "x")


def test_a_training_campaign_cannot_consume_a_reference_or_evaluation_release(tmp_path):
    store = LocalReleaseObjectStore(tmp_path / "store")
    canonical = LocalCanonicalStore(tmp_path / "canonical", KEYRING, allow_clock_override=True)
    request = fixture_request("curriculum_reference_graph")
    release = release_family(request, store, tmp_path / "releases", keyring=KEYRING)
    rid = _seed_and_activate(canonical, release)
    with pytest.raises(SeedRefused, match="consumer-kind-incompatible"):
        canonical.bind_consumer(rid, "training_campaign", "campaign:x", "u")
    canonical.bind_consumer(rid, "retrieval_index", "index:x", "u")


# ── Corrupt shard refusal and disaster restore ──────────────────────


def test_a_planted_bit_flip_is_refused_by_verify_and_restore(released, tmp_path):
    _, store, release = released
    manifest, receipt = release.release_manifest, release.release_receipt
    key = manifest["shards"][0]["storageKey"]
    path = store.root / Path(*key.split("/"))
    raw = bytearray(path.read_bytes())
    raw[len(raw) // 2] ^= 0x40
    path.write_bytes(bytes(raw))
    issues = verify_release(store, manifest, receipt, KEYRING)
    assert any(i.startswith(key) and "corrupt" in i for i in issues)
    with pytest.raises(ShardCorrupt):
        store.get(principal_for_family(release.family, "rw"), key)
    with pytest.raises(RestoreRefused) as exc:
        restore_release(store, receipt, tmp_path / "restored", KEYRING)
    assert any("corrupt" in i for i in exc.value.issues)
    assert not (tmp_path / "restored" / "release-manifest.json").exists()


def test_disaster_restore_rebuilds_the_release_from_the_receipt_alone(released, tmp_path):
    _, store, release = released
    receipt = json.loads((release.out_dir / "release-receipt.json").read_text())
    original = (release.out_dir / "release-manifest.json").read_bytes()
    result = restore_release(store, receipt, tmp_path / "restored", KEYRING)
    assert result.verified_shards == len(release.release_manifest["shards"])
    assert result.verified_indexes == 1
    assert result.verified_artifacts == len(ARTIFACT_NAMES)
    assert json.loads((tmp_path / "restored" / "release-manifest.json").read_text()) == json.loads(
        original
    )
    for name, ref in release.release_manifest["artifacts"].items():
        restored = json.loads((tmp_path / "restored" / name).read_text())
        assert digest_of(restored) == ref["digest"]
        assert restored == json.loads((release.out_dir / name).read_text())
    restore_receipt = json.loads((tmp_path / "restored" / "restore-receipt.json").read_text())
    assert restore_receipt["outcome"] == "restored" and restore_receipt["signature"]
    assert restore_receipt["artifactDigests"] == {
        n: r["digest"] for n, r in release.release_manifest["artifacts"].items()
    }
    assert verify_release(store, release.release_manifest, receipt, KEYRING) == []
    # A forged receipt restores nothing; an unsigned one restores nothing.
    forged = {**receipt, "releaser": "attacker"}
    with pytest.raises(RestoreRefused, match="receipt-signature"):
        restore_release(store, forged, tmp_path / "r2", KEYRING)
    with pytest.raises(RestoreRefused, match="receipt-unsigned"):
        restore_release(store, {**receipt, "signature": None}, tmp_path / "r3", KEYRING)
    # A receipt for a manifest that was replaced in the store is refused.
    missing = {
        **receipt,
        "releaseManifestKey": receipt["releaseManifestKey"].replace(
            "release-manifest.json", "other.json"
        ),
    }
    with pytest.raises(RestoreRefused):
        restore_release(store, missing, tmp_path / "r4", KEYRING)


# ── Real environment ─────────────────────────────────────────────────


def test_the_model_serving_canonical_store_is_blocked_real_env_without_credentials(monkeypatch):
    for name in ("AIVO_MODEL_SERVING_URL", "AIVO_MODEL_SERVING_SERVICE_TOKEN"):
        monkeypatch.delenv(name, raising=False)
    with pytest.raises(RealEnvironmentUnavailable, match="BLOCKED_REAL_ENV"):
        open_canonical_store("model-serving")
    with pytest.raises(RealEnvironmentUnavailable):
        ModelServingCanonicalStore("", "", "u")
    with pytest.raises(RealEnvironmentUnavailable, match="https"):
        ModelServingCanonicalStore("http://model-serving.internal", "t", "u")._call("GET", "/x")
    with pytest.raises(ValueError, match="unknown canonical store"):
        open_canonical_store("redis://x")
