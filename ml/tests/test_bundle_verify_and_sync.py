"""CC-35 — verify from bytes before upload and again after object-store /
cache sync; tampering, missing files, mutable tags, revoked sources/base and
digest drift block readiness; a corrupt cache entry is purged and the prior
bundle is restorable from the authoritative (local fake) store.

The store is ``aivo_runpod.storage.LocalDirArtifactStore`` — the same
immutable, content-addressed, principal-checked surface the real S3
transport implements; the real transport without credentials is
BLOCKED_REAL_ENV in the record (asserted below), never a pass.
"""

from __future__ import annotations

import json
import os
import shutil
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
for extra in (REPO_ROOT / "infra" / "runpod", Path(__file__).resolve().parent / "fixtures"):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

from aivo_runpod.storage import (  # noqa: E402
    LocalDirArtifactStore,
    S3ArtifactStore,
    StorageRefused,
)
from bundle_testkit import (  # noqa: E402
    KEYRING,
    OTHER_KEYRING,
    VERSIONS,
    attribution_dir,
    make_completed_run,
    passing_scorecard,
)

from aivo_ml.bundle import (  # noqa: E402
    BUNDLE_MANIFEST,
    BUNDLE_SIGNATURE,
    BundleInputs,
    BundleLocator,
    RevocationList,
    build_bundle,
    bundle_object_keys,
    cpu_runtime_posture,
    read_locator,
    readiness_verdict,
    sync_bundle_to_cache,
    upload_bundle,
    verify_bundle_dir,
    verify_cache_entry,
    write_locator,
)
from aivo_ml.bundle.verify import file_sha256_hex, manifest_body_digest  # noqa: E402

torch = pytest.importorskip("torch")


@pytest.fixture(scope="module")
def completed_run(tmp_path_factory):
    run_dir = tmp_path_factory.mktemp("run")
    receipt, config = make_completed_run(run_dir)
    return run_dir, receipt, config


@pytest.fixture()
def bundle(completed_run, tmp_path):
    """A completed engineering-proof bundle + its manifest."""
    run_dir, receipt, _ = completed_run
    result = build_bundle(
        BundleInputs(
            run_dir=run_dir,
            runtime_posture=cpu_runtime_posture(),
            versions=VERSIONS,
            attribution_dir=attribution_dir(tmp_path),
            scorecard=passing_scorecard(receipt, mode="toy-harness-proof", status="FAIL"),
        ),
        tmp_path / "bundle",
        keyring=KEYRING,
    )
    assert result.outcome == "completed", result.issues
    assert result.manifest is not None
    return tmp_path / "bundle", result.manifest


def _thaw(path: Path) -> None:
    for child in [*sorted(path.rglob("*"), reverse=True), path]:
        child.chmod(0o700 if child.is_dir() else 0o600)


# ── verification from bytes ───────────────────────────────────────────────


def test_clean_bundle_verifies_and_readiness_is_blocked_only_on_the_scan(bundle):
    root, manifest = bundle
    verification = verify_bundle_dir(
        root, keyring=KEYRING, expected_bundle_digest=manifest["bundleDigest"]
    )
    assert verification.issues == []
    assert verification.blocked == ["vulnerability-scan:BLOCKED_REAL_ENV"]
    assert verification.status == "BLOCKED_REAL_ENV"
    assert verification.checks["signature"] == "PASS"
    assert verification.checks["scorecard"] == "PASS"
    assert readiness_verdict(verification) == (
        "BLOCKED_REAL_ENV",
        ["vulnerability-scan:BLOCKED_REAL_ENV"],
    )
    assert readiness_verdict(verification, require_vulnerability_scan=False) == ("PASS", [])


@pytest.mark.parametrize(
    "mutate, expected",
    [
        (
            lambda r: (r / "model.pt").write_bytes((r / "model.pt").read_bytes() + b"\x00"),
            "bundle-file-tampered:model.pt",
        ),
        (
            lambda r: (r / "receipt.json").write_text(
                (r / "receipt.json").read_text().replace("completed", "running")
            ),
            "bundle-file-tampered:receipt.json",
        ),
        (lambda r: (r / "tokenizer.json").unlink(), "bundle-file-missing:tokenizer.json"),
        (
            lambda r: (r / "attribution" / "LICENSE").unlink(),
            "bundle-file-missing:attribution/LICENSE",
        ),
        (lambda r: (r / "planted.py").write_text("import os\n"), "unmanifested-file:planted.py"),
        (
            lambda r: (
                (r / "adapter").mkdir()
                or (r / "adapter" / "extra.safetensors").write_bytes(b"\x00" * 16)
            ),
            "unmanifested-file:adapter/extra.safetensors",
        ),
        (lambda r: os.symlink("model.pt", r / "linked.pt"), "special-file-in-bundle:linked.pt"),
        (
            lambda r: (r / "scorecard.json").write_text(
                json.dumps(
                    {**json.loads((r / "scorecard.json").read_text()), "qualification": "PASS"}
                )
            ),
            "bundle-file-tampered:scorecard.json",
        ),
    ],
)
def test_every_byte_level_tamper_is_a_fail(bundle, mutate, expected):
    root, manifest = bundle
    mutate(root)
    verification = verify_bundle_dir(
        root, keyring=KEYRING, expected_bundle_digest=manifest["bundleDigest"]
    )
    assert verification.status == "FAIL"
    assert expected in verification.issues, verification.issues
    assert readiness_verdict(verification)[0] == "FAIL"


def test_a_rewritten_manifest_that_reblesses_new_bytes_is_refused(bundle):
    """Self-consistent manifest + new bytes: the digest PIN and the signature
    both catch it; without either, the receipt binding still does."""
    root, manifest = bundle
    (root / "model.pt").write_bytes((root / "model.pt").read_bytes() + b"\x01")
    rewritten = json.loads((root / BUNDLE_MANIFEST).read_text())
    rewritten["files"]["model.pt"] = file_sha256_hex(root / "model.pt")
    rewritten["bundleDigest"] = manifest_body_digest(rewritten)
    (root / BUNDLE_MANIFEST).write_text(json.dumps(rewritten, indent=2, sort_keys=True) + "\n")
    verification = verify_bundle_dir(
        root, keyring=KEYRING, expected_bundle_digest=manifest["bundleDigest"]
    )
    assert verification.status == "FAIL"
    assert any(i.startswith("bundle-digest-drift") for i in verification.issues)
    assert any(i.startswith("bundle-signature-manifest-mismatch") for i in verification.issues)
    assert "weights-artifact-digest-mismatch:model.pt" in verification.issues
    # Even with the pin dropped AND the signature not required, the weights
    # no longer match the receipt's artifact digest → still FAIL.
    unpinned = verify_bundle_dir(root, keyring=KEYRING, require_signature=False)
    assert "weights-artifact-digest-mismatch:model.pt" in unpinned.issues


def test_mutable_references_are_refused(bundle):
    root, _ = bundle
    doc = json.loads((root / BUNDLE_MANIFEST).read_text())
    doc["baseSnapshot"] = {
        "snapshotId": "snap-x",
        "weightsDigest": "sha256:" + "1" * 64,
        "revision": "latest",
    }
    doc["runtime"]["kind"] = "vllm"
    doc["runtime"]["imageDigest"] = "registry.example/aivo-ali:latest"
    doc["modelVersion"] = "0.0.1-latest"
    doc["bundleDigest"] = manifest_body_digest(doc)
    (root / BUNDLE_MANIFEST).write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n")
    verification = verify_bundle_dir(root, keyring=KEYRING, require_signature=False)
    assert any(i.startswith("mutable-base-ref") for i in verification.issues)
    assert any(i.startswith("mutable-image-ref") for i in verification.issues)
    assert any(i.startswith("mutable-model-version") for i in verification.issues)
    assert any(i.startswith("receipt-model-version-mismatch") for i in verification.issues)


def test_shadow_cannot_be_claimed_by_editing_the_manifest(bundle):
    root, _ = bundle
    doc = json.loads((root / BUNDLE_MANIFEST).read_text())
    doc["registrableStages"] = ["offline", "shadow"]
    doc["bundleDigest"] = manifest_body_digest(doc)
    (root / BUNDLE_MANIFEST).write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n")
    verification = verify_bundle_dir(root, keyring=KEYRING, require_signature=False)
    assert any(
        i.startswith("shadow-claimed-without-passing-qualification") for i in verification.issues
    )


def test_revocations_of_artifact_bundle_source_and_base_fail_closed(bundle):
    root, manifest = bundle
    receipt = json.loads((root / "receipt.json").read_text())
    cases = {
        "revokedArtifactDigests": (
            [manifest["artifactDigest"]],
            f"revoked:artifact:{manifest['artifactDigest']}",
        ),
        "revokedBundleDigests": (
            [manifest["bundleDigest"]],
            f"revoked:bundle:{manifest['bundleDigest']}",
        ),
        "revokedSources": (
            [receipt["inputs"]["corpus_manifest_digest"]],
            f"revoked:source:{receipt['inputs']['corpus_manifest_digest']}",
        ),
    }
    for key, (values, expected) in cases.items():
        verification = verify_bundle_dir(
            root, keyring=KEYRING, revocations=RevocationList.from_dict({key: values})
        )
        assert verification.status == "FAIL"
        assert expected in verification.issues
    # Unrelated revocations do not touch a clean bundle.
    clean = verify_bundle_dir(
        root,
        keyring=KEYRING,
        revocations=RevocationList.from_dict({"revokedArtifactDigests": ["sha256:" + "0" * 64]}),
    )
    assert clean.issues == []


def test_signature_from_another_key_or_missing_key_is_classified_honestly(bundle):
    root, _ = bundle
    wrong = verify_bundle_dir(root, keyring=OTHER_KEYRING)
    assert wrong.status == "FAIL"
    assert "bundle-signature:signature-mismatch" in wrong.issues
    assert "receipt:signature-mismatch" in wrong.issues
    none = verify_bundle_dir(root, keyring=None)
    assert none.status == "BLOCKED_REAL_ENV"
    assert none.issues == []
    assert "bundle-signature:signature-unverifiable: no keyring configured" in none.blocked
    assert "receipt:verification-key-unavailable" in none.blocked
    (root / BUNDLE_SIGNATURE).unlink()
    unsigned = verify_bundle_dir(root, keyring=KEYRING)
    assert unsigned.status == "FAIL" and any(
        i.startswith("bundle-unsigned") for i in unsigned.issues
    )


# ── object store round trip + cache sync ──────────────────────────────────


def test_upload_sync_and_post_sync_verification_round_trip(bundle, tmp_path):
    root, manifest = bundle
    store_root = tmp_path / "store"
    upload = upload_bundle(LocalDirArtifactStore(store_root), root)
    assert upload["status"] == "PASS", upload
    keys = {o["key"] for o in upload["objects"]}
    assert all(
        k.startswith(f"export-bundles/{manifest['modelId']}/{manifest['modelVersion']}/")
        for k in keys
    )
    assert any(k.endswith("/bundle.json") for k in keys) and any(
        k.endswith("/bundle.sig") for k in keys
    )
    # Content addressing: every key embeds the sha256 of ITS bytes.
    for rel, key, path in bundle_object_keys(root):
        assert file_sha256_hex(path) in key and key.endswith(rel)
    # Re-upload is idempotent (write-once, identical bytes).
    again = upload_bundle(LocalDirArtifactStore(store_root), root)
    assert again["status"] == "PASS"
    assert {o["outcome"] for o in again["objects"]} == {"already-present-identical"}
    locator = BundleLocator.from_dict(upload["locator"])
    write_locator(tmp_path / "bundle.locator.json", locator)
    assert read_locator(tmp_path / "bundle.locator.json") == locator

    cache = tmp_path / "cache" / "entry"
    receipt = sync_bundle_to_cache(
        LocalDirArtifactStore(store_root, principal="aivo-model-inference-ro"),
        locator,
        cache,
        keyring=KEYRING,
    )
    assert receipt["outcome"] == "blocked_real_env", receipt  # only the scan is missing
    assert receipt["issues"] == ["vulnerability-scan:BLOCKED_REAL_ENV"]
    post = receipt["postSyncVerification"]
    assert post["status"] == "BLOCKED_REAL_ENV" and post["issues"] == []
    assert post["bundleDigest"] == manifest["bundleDigest"]
    # The cache entry is frozen read-only and re-verifies with the pin.
    assert (cache / "model.pt").stat().st_mode & 0o222 == 0  # frozen read-only
    entry = verify_cache_entry(cache, manifest["bundleDigest"], keyring=KEYRING)
    assert entry.issues == []


def test_object_store_refuses_a_key_whose_digest_is_not_the_bytes(bundle, tmp_path):
    root, manifest = bundle
    store = LocalDirArtifactStore(tmp_path / "store")
    with pytest.raises(StorageRefused, match="key-digest-mismatch"):
        store.put(
            f"export-bundles/{manifest['modelId']}/{manifest['modelVersion']}/{'0' * 64}/model.pt",
            root / "model.pt",
        )


def test_tampered_store_copy_never_becomes_a_cache_entry(bundle, tmp_path):
    root, _ = bundle
    store_root = tmp_path / "store"
    upload = upload_bundle(LocalDirArtifactStore(store_root), root)
    locator = BundleLocator.from_dict(upload["locator"])
    # Corrupt the stored weights object in place (the store's own frozen copy).
    key = next(k for _, k in locator.objects if k.endswith("/model.pt"))
    obj = store_root / key
    obj.chmod(0o600)
    obj.write_bytes(obj.read_bytes() + b"\xff")
    cache = tmp_path / "cache" / "entry"
    receipt = sync_bundle_to_cache(
        LocalDirArtifactStore(store_root, principal="aivo-model-inference-ro"),
        locator,
        cache,
        keyring=KEYRING,
    )
    assert receipt["outcome"] == "failed"
    assert any(
        "downloaded-object-digest-mismatch" in i or "bundle-file-tampered" in i
        for i in receipt["issues"]
    )
    assert not cache.exists()  # a partial entry never exists to be served


def test_model_cache_corruption_blocks_readiness_and_prior_bundle_restores(bundle, tmp_path):
    root, manifest = bundle
    store_root = tmp_path / "store"
    locator = BundleLocator.from_dict(
        upload_bundle(LocalDirArtifactStore(store_root), root)["locator"]
    )
    cache = tmp_path / "cache" / "entry"
    ro_store = LocalDirArtifactStore(store_root, principal="aivo-model-inference-ro")
    assert (
        sync_bundle_to_cache(ro_store, locator, cache, keyring=KEYRING)["outcome"]
        == "blocked_real_env"
    )
    # Corrupt the CACHE copy (a bit flip on the volume).
    _thaw(cache)
    weights = cache / "model.safetensors"
    raw = bytearray(weights.read_bytes())
    raw[-1] ^= 0x01
    weights.write_bytes(bytes(raw))
    corrupted = verify_cache_entry(cache, manifest["bundleDigest"], keyring=KEYRING)
    assert corrupted.status == "FAIL"
    assert "bundle-file-tampered:model.safetensors" in corrupted.issues
    assert readiness_verdict(corrupted)[0] == "FAIL"
    # Restore path: the authoritative store re-materialises the entry; the
    # corrupt entry is purged first and the restored copy re-verifies.
    restored = sync_bundle_to_cache(ro_store, locator, cache, keyring=KEYRING)
    assert restored["outcome"] == "blocked_real_env" and restored["issues"] == [
        "vulnerability-scan:BLOCKED_REAL_ENV"
    ]
    assert verify_cache_entry(cache, manifest["bundleDigest"], keyring=KEYRING).issues == []


def test_prior_bundle_restoration_after_a_newer_bundle_is_revoked(completed_run, tmp_path):
    """Two bundles of the same artifact (different createdAt → different
    bundle digests): the newer one is revoked; the PRIOR locator restores
    the prior bundle into the serving cache and it verifies with its pin."""
    run_dir, _, _ = completed_run
    store_root = tmp_path / "store"
    locators: list[BundleLocator] = []
    for index, created in enumerate(("2026-09-01T00:00:00Z", "2026-09-02T00:00:00Z")):
        result = build_bundle(
            BundleInputs(run_dir=run_dir, runtime_posture=cpu_runtime_posture(), versions=VERSIONS),
            tmp_path / f"bundle-{index}",
            keyring=KEYRING,
            now=created,
        )
        assert result.outcome == "completed", result.issues
        upload = upload_bundle(LocalDirArtifactStore(store_root), tmp_path / f"bundle-{index}")
        assert upload["status"] == "PASS"
        locators.append(BundleLocator.from_dict(upload["locator"]))
    prior, newer = locators
    assert prior.bundle_digest != newer.bundle_digest
    revocations = RevocationList.from_dict({"revokedBundleDigests": [newer.bundle_digest]})
    ro_store = LocalDirArtifactStore(store_root, principal="aivo-model-inference-ro")
    cache = tmp_path / "cache" / "aivo-educore"
    refused = sync_bundle_to_cache(ro_store, newer, cache, keyring=KEYRING, revocations=revocations)
    assert refused["outcome"] == "failed"
    assert f"revoked:bundle:{newer.bundle_digest}" in refused["issues"]
    assert not cache.exists()
    restored = sync_bundle_to_cache(
        ro_store, prior, cache, keyring=KEYRING, revocations=revocations
    )
    assert restored["outcome"] == "blocked_real_env" and restored["issues"] == [
        "vulnerability-scan:BLOCKED_REAL_ENV"
    ]
    assert (
        verify_cache_entry(
            cache, prior.bundle_digest, keyring=KEYRING, revocations=revocations
        ).issues
        == []
    )


def test_real_object_store_without_credentials_is_blocked_never_a_pass(
    bundle, tmp_path, monkeypatch
):
    root, _ = bundle
    for name in (
        "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY",
        "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY",
        "AIVO_MODEL_OBJECT_STORE_ACCESS_KEY",
        "AIVO_MODEL_OBJECT_STORE_SECRET_KEY",
    ):
        monkeypatch.delenv(name, raising=False)
    record = upload_bundle(S3ArtifactStore(bucket="aivo-model-artifacts"), root)
    assert record["status"] == "BLOCKED_REAL_ENV"
    assert all(o["status"] == "BLOCKED_REAL_ENV" for o in record["objects"])
    assert "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY" in record["operatorCommand"]
    locator = BundleLocator(
        "aivo-educore",
        "0.0.1-cc35-test",
        "sha256:" + "a" * 64,
        (
            (
                "bundle.json",
                "export-bundles/aivo-educore/0.0.1-cc35-test/" + "a" * 64 + "/bundle.json",
            ),
        ),
        "s3",
    )
    receipt = sync_bundle_to_cache(
        S3ArtifactStore(bucket="aivo-model-artifacts", principal="aivo-model-inference-ro"),
        locator,
        tmp_path / "cache" / "x",
        keyring=KEYRING,
    )
    assert receipt["outcome"] == "blocked_real_env"
    assert not (tmp_path / "cache" / "x").exists()


def test_a_copied_bundle_is_the_same_bundle(bundle, tmp_path):
    """A byte-identical copy verifies with the same pinned digest — what a
    cache sync must produce; anything else is drift."""
    root, manifest = bundle
    copy = tmp_path / "copy"
    shutil.copytree(root, copy)
    assert (
        verify_bundle_dir(
            copy, keyring=KEYRING, expected_bundle_digest=manifest["bundleDigest"]
        ).issues
        == []
    )
