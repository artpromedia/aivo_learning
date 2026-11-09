"""CC-32 — the signed ``aivo-kt`` bundle, ladder binding, rollback and
deletion / retraining lineage.

Write refuses an unsigned receipt, a scorecard for another artifact, a
selection naming another model and a missing keyring; load re-checks
every file hash, the bundle digest, the signature, the receipt and every
cross-binding; the binding goes only through the EXISTING ladder
(``offline`` / ``shadow``; a traffic stage is refused); rollback only to
a prior verified bundle whose skill-graph version the owner still
serves; a release that later gained a deletion / revocation flag makes
retraining mandatory.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "kt"))

from kt_testkit import KEYRING, NOW, package_fixture_artifact, train_fixture_kt

from aivo_ml.acquisition.receipts import SigningRequired
from aivo_ml.kt.artifact import (
    BUNDLE_FILES,
    BUNDLE_MANIFEST,
    SCORECARD_FILE,
    ArtifactIntegrityError,
    ArtifactRefused,
    build_binding,
    load_kt_artifact,
    retraining_required,
    rollback_plan,
)
from aivo_ml.kt.evaluate import ModelSelection
from aivo_ml.promotion import PromotionRefused
from aivo_ml.receipts import SigningKeyring


@pytest.fixture(scope="module")
def world(tmp_path_factory):
    root = tmp_path_factory.mktemp("kt-artifact")
    w = train_fixture_kt(root, kinds=("baseline_logistic",), epochs=2)
    w["artifact"] = package_fixture_artifact(w, "baseline_logistic", root / "bundle")
    v2 = train_fixture_kt(
        root / "v2",
        kinds=("baseline_logistic",),
        epochs=2,
        seed=7,
        model_version="0.2.0-fixture",
        fx=w["fx"],
    )
    w["artifact_v2"] = package_fixture_artifact(
        v2, "baseline_logistic", root / "bundle-v2", supersedes=w["artifact"].artifact_digest
    )
    return w


def test_bundle_is_signed_complete_and_loads_only_when_every_binding_holds(world):
    art = world["artifact"]
    assert art.model_id == "aivo-kt" and art.model_kind == "baseline_logistic"
    assert art.manifest["signature"]["signer"] == "aivo_ml.kt.artifact"
    assert set(art.manifest["files"]) == set(BUNDLE_FILES)
    assert art.artifact_digest == world["runs"]["baseline_logistic"]["receipt"]["artifactDigest"]
    assert art.training_release_id == world["dataset"].release_id
    assert art.skill_graph_version == world["dataset"].skill_graph_version
    assert art.manifest["dataOrigin"] == "synthetic"
    assert art.manifest["writtenAt"] == NOW
    loaded = load_kt_artifact(art.root, KEYRING)
    assert loaded.bundle_digest == art.bundle_digest
    assert (
        loaded.lineage()["trainingReleaseManifestDigest"]
        == world["dataset"].release_manifest_digest
    )
    assert loaded.load_model().kind == "baseline_logistic"
    with pytest.raises(ArtifactIntegrityError, match="no keyring"):
        load_kt_artifact(art.root, None)
    with pytest.raises(ArtifactIntegrityError, match="signature invalid"):
        load_kt_artifact(art.root, SigningKeyring(keys={1: "another-key"}, active_version=1))


@pytest.mark.parametrize("what", ["weights", "scorecard", "manifest", "missing"])
def test_a_tampered_bundle_is_never_loaded(world, tmp_path, what):
    import shutil

    copy = tmp_path / "copy"
    shutil.copytree(world["artifact"].root, copy)
    if what == "weights":
        blob = bytearray((copy / "model.bin").read_bytes())
        blob[0] ^= 0x01
        (copy / "model.bin").write_bytes(bytes(blob))
        needle = "tampered: model.bin"
    elif what == "scorecard":
        doc = json.loads((copy / SCORECARD_FILE).read_text())
        doc["results"] = [{**r, "status": "passed"} for r in doc["results"]]
        doc["notes"] = "tampered: every category passed"
        (copy / SCORECARD_FILE).write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n")
        needle = "tampered: scorecard.json"
    elif what == "manifest":
        doc = json.loads((copy / BUNDLE_MANIFEST).read_text())
        doc["modelVersion"] = "9.9.9"
        (copy / BUNDLE_MANIFEST).write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n")
        needle = "signature invalid"
    else:
        (copy / "lineage.json").unlink()
        needle = "missing: lineage.json"
    with pytest.raises(ArtifactIntegrityError, match=needle):
        load_kt_artifact(copy, KEYRING)


def test_write_refuses_broken_bindings_and_needs_a_key(world, tmp_path):
    with pytest.raises(SigningRequired):
        package_fixture_artifact(world, "baseline_logistic", tmp_path / "nokey", keyring=None)
    with pytest.raises(ArtifactRefused) as exc:
        package_fixture_artifact(
            world,
            "baseline_logistic",
            tmp_path / "wrong-selection",
            selection=ModelSelection("attention", "PASS", [], {}).to_dict(),
        )
    assert any(i.startswith("selection-does-not-name-this-model") for i in exc.value.issues)
    run = world["runs"]["baseline_logistic"]
    unsigned = {k: v for k, v in run["receipt"].items() if k != "signature"}
    planted = {**world, "runs": {"baseline_logistic": {**run, "receipt": unsigned}}}
    with pytest.raises(ArtifactRefused) as exc:
        package_fixture_artifact(planted, "baseline_logistic", tmp_path / "unsigned")
    assert "receipt-unsigned" in exc.value.issues
    other_scorecard = run["scorecard"]
    other = {**other_scorecard.to_dict(), "artifactDigest": "sha256:" + "0" * 64}

    class _Sc:
        def to_dict(self):
            return other

    planted = {**world, "runs": {"baseline_logistic": {**run, "scorecard": _Sc()}}}
    with pytest.raises(ArtifactRefused) as exc:
        package_fixture_artifact(planted, "baseline_logistic", tmp_path / "other-scorecard")
    assert "scorecard-artifact-digest-differs-from-weights" in exc.value.issues


def test_binding_goes_through_the_existing_ladder_and_never_reaches_a_traffic_stage(world):
    art = world["artifact"]
    offline = build_binding(art, "offline", activated_at=NOW)
    assert offline["stage"] == "offline" and offline["servedBy"] == "deterministic"
    assert offline["modelId"] == "aivo-kt" and offline["artifactDigest"] == art.artifact_digest
    assert offline["bundleDigest"] == art.bundle_digest
    assert offline["skillGraphVersion"] == art.skill_graph_version
    assert offline["trainingReleaseId"] == art.training_release_id
    for stage in ("canary", "production", "staging"):
        with pytest.raises(ArtifactRefused) as exc:
            build_binding(art, stage, activated_at=NOW)
        assert f"stage-not-registrable:{stage}" in exc.value.issues
    with pytest.raises(PromotionRefused):
        build_binding(art, "shadow", activated_at=NOW)  # no offline-gate evidence


def test_rollback_only_to_a_prior_verified_bundle_the_owner_can_still_serve(world):
    current, previous = world["artifact_v2"], world["artifact"]
    assert current.lineage()["supersedesArtifactDigest"] == previous.artifact_digest
    plan = rollback_plan(current, previous, served_skill_graph_version=previous.skill_graph_version)
    assert plan["from"]["bundleDigest"] == current.bundle_digest
    assert plan["to"]["bundleDigest"] == previous.bundle_digest
    assert plan["servedBy"] == "deterministic"
    assert any("withdraw every shadow estimate" in s for s in plan["steps"])
    with pytest.raises(ArtifactRefused) as exc:
        rollback_plan(current, current)
    assert "previous-is-current" in exc.value.issues
    with pytest.raises(ArtifactRefused) as exc:
        rollback_plan(current, previous, served_skill_graph_version="sha256:" + "cd" * 32)
    assert any(i.startswith("previous-skill-graph-version-stale") for i in exc.value.issues)


def test_deletion_or_revocation_on_the_training_release_forces_retraining(world):
    art = world["artifact"]
    intact = {
        "releaseId": art.training_release_id,
        "releaseManifestDigest": art.training_release_manifest_digest,
        "containsDeletedRecords": False,
        "containsRevokedSource": False,
        "status": "active",
    }
    assert retraining_required(art, intact) == []
    assert retraining_required(art, {**intact, "containsDeletedRecords": True}) == [
        "training-release-flag:containsDeletedRecords"
    ]
    assert retraining_required(art, {**intact, "containsErasedSubject": True}) == [
        "training-release-flag:containsErasedSubject"
    ]
    assert "training-release-status:revoked" in retraining_required(
        art, {**intact, "status": "revoked"}
    )
    assert any(
        "rebuilt" in i
        for i in retraining_required(art, {**intact, "releaseManifestDigest": "sha256:" + "9" * 64})
    )
    assert any(
        i.startswith("release-status-for-another-release")
        for i in retraining_required(art, {**intact, "releaseId": "other/1.0.0"})
    )
