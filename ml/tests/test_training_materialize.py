"""C05 — verified input materialization.

A SYNTHETIC ``aivo_educore_sft`` release (the CC-28 release testkit) is
released into a local store, approved by two distinct approvers and then
materialized through the C05 path. Every acceptance case plants ONE
defect: a one-byte shard change (refused before any parse — the parser is
a tripwire), metadata from release A with bytes from release B, an
undeclared row, a private-origin row, a split change, a revoked source, a
partial download with retry, an unreachable store, a broken seal, the
repository package that cannot claim live seeding, and the committed
0.2.2 package whose signature this host cannot verify. Valid released
inputs succeed and the descriptor / report carry no row text and no
credential-shaped string.

The helpers at the top (``released_sft``, ``FakeArtifactStore``,
``materialized_fixture``) are reused by the envelope / CLI tests.
"""

from __future__ import annotations

import json
import os
import shutil
import sys
from dataclasses import dataclass, field
from pathlib import Path

import pytest

ML_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_ROOT / "tests" / "fixtures" / "release"))

from release_testkit import KEYRING, NOW, fixture_request  # noqa: E402

from aivo_ml.acquisition.receipts import find_credential_material  # noqa: E402
from aivo_ml.corpus.release_families import (  # noqa: E402
    LocalReleaseObjectStore,
    ReleaseApproval,
    digest_of,
    release_family,
)
from aivo_ml.receipts import SigningKeyring  # noqa: E402
from aivo_ml.training import materialize as mat  # noqa: E402
from aivo_ml.training.materialize import (  # noqa: E402
    DESCRIPTOR_FILENAME,
    MATERIALIZATION_KIND,
    PRIVATE_ORIGIN_CLASSES,
    TRANSFORM_ID,
    ArtifactStoreSource,
    MaterializationRequest,
    MaterializationResult,
    MaterializedInputs,
    RepositoryPackageSource,
    load_materialized,
    materialize,
    reverify_sealed,
)

LEGAL, EDU = "u-legal-approver", "u-education-approver"
COMMITTED_RELEASE = ML_ROOT / "distill" / "releases" / "aivo-educore-sft-distill-0.2.2"


@pytest.fixture(autouse=True)
def _key(monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "test-release-families-key")


# ── shared helpers (reused by the envelope / CLI tests) ───────────────


def approve(release_dir: Path, manifest: dict, keyring: SigningKeyring = KEYRING) -> None:
    (release_dir / "approvals").mkdir(parents=True, exist_ok=True)
    for kind, who in (("legal_rights", LEGAL), ("educational_data", EDU)):
        approval = ReleaseApproval(
            release_id=manifest["releaseId"],
            kind=kind,
            approver=who,
            decided_at=NOW,
            rationale="Reviewed the release manifest, gate report and bill of data.",
            release_manifest_digest_seen=digest_of(manifest),
            reports_digest_seen=manifest["reportsDigest"],
        )
        approval.sign(keyring)
        (release_dir / "approvals" / f"{kind}.json").write_text(
            json.dumps(approval.to_dict(), indent=2, sort_keys=True)
        )


@dataclass
class ReleasedSft:
    release: object
    store: LocalReleaseObjectStore
    manifest: dict
    receipt: dict
    release_dir: Path

    @property
    def release_id(self) -> str:
        return self.manifest["releaseId"]

    @property
    def train_key(self) -> str:
        return next(s["storageKey"] for s in self.receipt["shards"] if s["split"] == "train")

    @property
    def validation_key(self) -> str:
        return next(s["storageKey"] for s in self.receipt["shards"] if s["split"] == "validation")


def released_sft(
    root: Path, version: str = "1.0.0", keyring: SigningKeyring = KEYRING, records=None
) -> ReleasedSft:
    """A released + approved synthetic SFT dataset in a local store."""
    request = fixture_request("aivo_educore_sft", version=version)
    if records is not None:
        request.records = records
    store = LocalReleaseObjectStore(root / f"store-{version}")
    release = release_family(request, store, root / f"releases-{version}", keyring=keyring)
    approve(release.out_dir, release.release_manifest, keyring)
    return ReleasedSft(
        release=release,
        store=store,
        manifest=release.release_manifest,
        receipt=release.release_receipt,
        release_dir=release.out_dir,
    )


class Unreachable(Exception):
    """Named like the transport's unreachable error (classified by name)."""


Unreachable.__name__ = "ObjectStoreUnavailable"


@dataclass
class FakeArtifactStore:
    """The ``aivo_runpod.storage.ArtifactObjectStore`` surface over a local
    release store root — a fake TRANSPORT (it proves the source behaviour,
    never a live seeding)."""

    root: Path
    fail_before: dict[str, int] = field(default_factory=dict)
    missing: set[str] = field(default_factory=set)
    bytes_override: dict[str, bytes] = field(default_factory=dict)
    unreachable: bool = False
    calls: list[str] = field(default_factory=list)

    def get(self, key: str, dest: Path) -> dict:
        self.calls.append(key)
        if self.unreachable:
            raise Unreachable(f"object-store-unreachable:{key}")
        remaining = self.fail_before.get(key, 0)
        if remaining > 0:
            self.fail_before[key] = remaining - 1
            raise Unreachable(f"transient:{key}")
        if key in self.missing:
            raise FileNotFoundError(key)
        dest = Path(dest)
        dest.parent.mkdir(parents=True, exist_ok=True)
        if key in self.bytes_override:
            dest.write_bytes(self.bytes_override[key])
            return {"outcome": "fetched", "key": key}
        source = self.root / key
        if not source.is_file():
            raise FileNotFoundError(key)
        shutil.copyfile(source, dest)
        return {"outcome": "fetched", "key": key}

    def exists(self, key: str) -> bool:
        return (self.root / key).is_file()

    def identity(self) -> str:
        return "fake-transport:aivo-model-training-rw"


def request_for(
    released: ReleasedSft,
    dest: Path,
    *,
    source=None,
    keyring: SigningKeyring | None = KEYRING,
    revocation_list: Path | None = None,
    release_manifest_digest: str | None = None,
    dataset_manifest_digest: str | None = None,
) -> MaterializationRequest:
    return MaterializationRequest(
        release_id=released.release_id,
        release_dir=released.release_dir,
        expected_release_manifest_digest=release_manifest_digest or digest_of(released.manifest),
        expected_dataset_manifest_digest=dataset_manifest_digest
        or released.manifest["datasetManifestDigest"],
        source=source or ArtifactStoreSource(FakeArtifactStore(released.store.root)),
        dest_dir=dest,
        keyring=keyring,
        revocation_list_path=revocation_list,
    )


def materialized_fixture(
    root: Path, keyring: SigningKeyring = KEYRING
) -> tuple[MaterializedInputs, ReleasedSft]:
    """A sealed materialization of the synthetic release, for tests that
    need REAL inputs (the envelope, the CLI admission)."""
    released = released_sft(root, keyring=keyring)
    result = materialize(request_for(released, root / "materialized", keyring=keyring))
    assert result.ok, result.issues
    assert result.inputs is not None
    return result.inputs, released


def _dest_is_clean(dest: Path) -> bool:
    return not dest.exists() or not any(dest.rglob("*"))


# ── valid released inputs ─────────────────────────────────────────────


def test_valid_released_inputs_materialize_and_seal(tmp_path):
    released = released_sft(tmp_path)
    dest = tmp_path / "materialized"
    result = materialize(request_for(released, dest))
    assert result.outcome == "materialized" and result.issues == [], result.issues
    inputs = result.inputs
    assert inputs is not None
    descriptor = inputs.descriptor
    assert descriptor["kind"] == MATERIALIZATION_KIND
    assert descriptor["releaseId"] == released.release_id
    assert descriptor["releaseManifestDigest"] == digest_of(released.manifest)
    assert (
        descriptor["releaseManifestBytesSha256"] == released.receipt["releaseManifestBytesSha256"]
    )
    assert descriptor["datasetManifestDigest"] == released.manifest["datasetManifestDigest"]
    assert descriptor["materializationSource"] == "artifact-store"
    assert descriptor["liveSeeding"] == "verified-from-store"
    assert descriptor["transformId"] == TRANSFORM_ID
    assert descriptor["rowCounts"] == released.manifest["splits"]["counts"]
    assert {s["storageKey"] for s in descriptor["shards"]} == {
        s["storageKey"] for s in released.receipt["shards"]
    }
    assert descriptor["contentDigest"] == inputs.digest
    # the sealed files: read-only, every one listed, re-verification clean
    assert (dest / DESCRIPTOR_FILENAME).is_file()
    for entry in descriptor["files"]:
        path = dest / entry["path"]
        assert path.is_file() and not (path.stat().st_mode & 0o222), entry["path"]
    assert reverify_sealed(dest / DESCRIPTOR_FILENAME) == []
    # examples come from the release rows, held-out groups from its split
    assert len(inputs.train_examples) == descriptor["rowCounts"]["train"]
    assert len(inputs.validation_examples) == descriptor["rowCounts"]["validation"]
    validation_sources = {e.source_document_id for e in inputs.validation_examples}
    assert inputs.heldout.source_document_ids == frozenset(validation_sources)
    assert inputs.heldout.template_families == {
        e.template_family for e in inputs.validation_examples
    }
    assert not any(e.source_document_id in validation_sources for e in inputs.train_examples)
    # the per-row hash list binds the exact text without carrying it
    hashes = [json.loads(line) for line in (dest / "row-hashes.jsonl").read_text().splitlines()]
    assert len(hashes) == sum(descriptor["rowCounts"].values())
    first = next(h for h in hashes if h["split"] == "train")
    example = next(
        e
        for e in inputs.train_examples
        if mat._sha256_bytes(e.prompt.encode()) == first["inputSha256"]
    )
    assert mat._sha256_bytes(example.response.encode()) == first["outputSha256"]
    assert first["sourceId"] in {"fx.oer.a", "fx.oer.b"}
    # a second materialization into the same dir reuses the sealed inputs
    again = materialize(request_for(released, dest))
    assert again.outcome == "materialized" and again.reused is True
    assert again.inputs is not None and again.inputs.digest == inputs.digest
    # ... and another release's request is refused, never overwritten
    other = released_sft(tmp_path / "other", version="1.0.1")
    refused = materialize(request_for(other, dest))
    assert refused.outcome == "failed"
    assert "materialize-dir-sealed-for-other-inputs" in refused.issues
    assert reverify_sealed(dest / DESCRIPTOR_FILENAME) == []


def test_descriptor_and_report_carry_no_row_text_or_credentials(tmp_path):
    inputs, released = materialized_fixture(tmp_path)
    result = MaterializationResult(
        outcome="materialized", inputs=inputs, release_id=released.release_id
    )
    texts = [e.prompt for e in inputs.train_examples] + [
        e.response for e in inputs.validation_examples
    ]
    for document in (inputs.descriptor, result.to_dict(), inputs.summary()):
        serialized = json.dumps(document)
        for text in texts:
            assert text not in serialized
        assert find_credential_material(document) == []
        assert str(tmp_path) not in serialized  # no host path
    # a report echoing a credential-shaped error is scrubbed structurally
    leaky = MaterializationResult(
        outcome="failed", issues=["store-refused:k:Authorization: Bearer hf_" + "x" * 40]
    )
    assert "hf_" not in json.dumps(leaky.to_dict())
    assert "[redacted-credential-material]" in json.dumps(leaky.to_dict())


# ── one-byte / wrong-bytes refusals, BEFORE any parse ─────────────────


def test_one_byte_shard_modification_fails_before_parsing(tmp_path, monkeypatch):
    released = released_sft(tmp_path)
    original = (released.store.root / released.train_key).read_bytes()
    flipped = bytearray(original)
    flipped[len(flipped) // 2] ^= 0x01
    store = FakeArtifactStore(
        released.store.root, bytes_override={released.train_key: bytes(flipped)}
    )

    def never_parse(path):  # pragma: no cover - must never run
        raise AssertionError(f"a shard was parsed before its bytes verified: {path.name}")

    monkeypatch.setattr(mat, "_parse_shard", never_parse)
    dest = tmp_path / "materialized"
    result = materialize(request_for(released, dest, source=ArtifactStoreSource(store)))
    assert result.outcome == "failed"
    assert f"shard-digest-mismatch:{released.train_key}" in result.issues
    assert result.inputs is None and not (dest / DESCRIPTOR_FILENAME).exists()
    assert _dest_is_clean(dest)  # never partial


def test_metadata_from_release_a_with_bytes_from_release_b_fails(tmp_path):
    a = released_sft(tmp_path / "a", version="1.0.0")
    b = released_sft(tmp_path / "b", version="1.0.1")
    b_train = (b.store.root / b.train_key).read_bytes()
    store = FakeArtifactStore(a.store.root, bytes_override={a.train_key: b_train})
    result = materialize(request_for(a, tmp_path / "m1", source=ArtifactStoreSource(store)))
    assert result.outcome == "failed"
    assert any(i.startswith(f"shard-digest-mismatch:{a.train_key}") for i in result.issues)
    # release A's receipt + approvals over release B's manifest: refused at the package
    mixed = tmp_path / "mixed"
    shutil.copytree(a.release_dir, mixed)
    shutil.copyfile(b.release_dir / "release-manifest.json", mixed / "release-manifest.json")
    mixed_release = ReleasedSft(a.release, a.store, a.manifest, a.receipt, mixed)
    result = materialize(request_for(mixed_release, tmp_path / "m2"))
    assert result.outcome == "failed"
    assert "release-manifest-bytes-sha256-mismatch" in result.issues
    assert any(i.startswith("release-manifest-digest-mismatch") for i in result.issues)
    assert not any(i.startswith("missing-object") for i in result.issues)  # nothing fetched


# ── rows: undeclared, private origin, split changes ──────────────────


def test_undeclared_rows_are_refused_even_past_the_byte_gate(tmp_path, monkeypatch):
    """Defence in depth: with the byte gate deliberately bypassed, the row
    gate still refuses a row the split report / record index never declared
    and a row whose content hash moved."""
    released = released_sft(tmp_path)
    lines = (released.store.root / released.train_key).read_text().splitlines()
    extra = json.loads(lines[0])
    extra["recordId"] = "sft_example-9999"
    modified = json.loads(lines[1])
    modified["content"]["response"] = modified["content"]["response"] + " (edited)"
    tampered = (
        "\n".join([lines[0], json.dumps(modified, sort_keys=True), *lines[2:], json.dumps(extra)])
        + "\n"
    )
    store = FakeArtifactStore(
        released.store.root, bytes_override={released.train_key: tampered.encode("utf-8")}
    )
    monkeypatch.setattr(mat, "_verified_bytes", lambda *a, **k: [])
    result = materialize(request_for(released, tmp_path / "m", source=ArtifactStoreSource(store)))
    assert result.outcome == "failed"
    assert any(
        i.startswith(f"shard-record-count-mismatch:{released.train_key}") for i in result.issues
    )
    assert "row-not-in-splits:sft_example-9999" in result.issues
    assert "row-not-in-record-index:sft_example-9999" in result.issues
    assert f"row-content-hash-mismatch:{modified['recordId']}" in result.issues
    assert result.inputs is None


@pytest.mark.parametrize("origin", sorted(PRIVATE_ORIGIN_CLASSES))
def test_private_origin_rows_are_refused(tmp_path, origin):
    request = fixture_request("aivo_educore_sft")
    request.records[2]["dataOrigin"] = origin.replace("_", "-")  # normalised on the way in
    released = released_sft(tmp_path, records=request.records)
    result = materialize(request_for(released, tmp_path / "m"))
    assert result.outcome == "failed"
    rid = request.records[2]["recordId"]
    assert f"row-private-origin:{rid}:dataOrigin={origin}" in result.issues
    assert result.inputs is None


def test_provenance_origin_and_per_entity_surrogates_are_refused(tmp_path):
    request = fixture_request("aivo_educore_sft")
    request.records[0]["provenance"] = {"originClass": "classroom_upload"}
    request.records[1]["learnerSurrogate"] = "ls-001"
    released = released_sft(tmp_path, records=request.records)
    result = materialize(request_for(released, tmp_path / "m"))
    assert result.outcome == "failed"
    rid0, rid1 = request.records[0]["recordId"], request.records[1]["recordId"]
    assert f"row-private-origin:{rid0}:provenance.originClass=classroom_upload" in result.issues
    assert f"row-per-entity-surrogate:{rid1}:learnerSurrogate" in result.issues


def test_a_split_change_is_refused(tmp_path):
    released = released_sft(tmp_path)
    report_path = released.release_dir / "bundle" / "splitReport.json"
    report = json.loads(report_path.read_text())
    rid = next(iter(report["assignments"]))
    report["assignments"][rid] = "validation" if report["assignments"][rid] == "train" else "train"
    report_path.write_text(json.dumps(report, indent=2, sort_keys=True))
    (released.release_dir / "splits.json").write_text(json.dumps(report, indent=2, sort_keys=True))
    result = materialize(request_for(released, tmp_path / "m"))
    assert result.outcome == "failed"
    assert "split-report-digest-mismatch:splitReport.json" in result.issues
    assert not any(i.startswith("missing-object") for i in result.issues)


def test_approvals_are_verified_for_scope_and_signature(tmp_path):
    released = released_sft(tmp_path)
    edu = released.release_dir / "approvals" / "educational_data.json"
    edu.unlink()
    result = materialize(request_for(released, tmp_path / "m1"))
    assert result.outcome == "failed"
    assert "approval:approval-missing:educational_data" in result.issues
    # an approval for another manifest, re-signed by its approver, is out of scope
    other = released_sft(tmp_path / "other", version="1.0.1")
    shutil.copyfile(other.release_dir / "approvals" / "educational_data.json", edu)
    result = materialize(request_for(released, tmp_path / "m2"))
    assert result.outcome == "failed"
    assert "approval:educational_data:release-manifest-digest-seen-mismatch" in result.issues
    assert "approval-release-id-mismatch:educational_data" in result.issues


# ── revocation ────────────────────────────────────────────────────────


def test_revoked_sources_and_digests_refuse(tmp_path):
    released = released_sft(tmp_path)
    revocation = tmp_path / "revocations.json"
    revocation.write_text(json.dumps({"revokedSources": ["fx.oer.a"]}))
    result = materialize(request_for(released, tmp_path / "m1", revocation_list=revocation))
    assert result.outcome == "failed"
    assert "source-revoked-by-list:fx.oer.a" in result.issues
    revocation.write_text(
        json.dumps({"revokedArtifactDigests": [released.manifest["datasetManifestDigest"]]})
    )
    result = materialize(request_for(released, tmp_path / "m2", revocation_list=revocation))
    assert result.outcome == "failed"
    assert f"release-revoked-by-list:{released.manifest['datasetManifestDigest']}" in result.issues
    revocation.write_text(json.dumps({"revokedSources": ["somebody-else"]}))
    assert materialize(request_for(released, tmp_path / "m3", revocation_list=revocation)).ok


# ── partial download, retry, unreachable ─────────────────────────────


def test_partial_download_is_retried_and_persistent_absence_is_reported(tmp_path):
    released = released_sft(tmp_path)
    flaky = FakeArtifactStore(released.store.root, fail_before={released.train_key: 2})
    result = materialize(request_for(released, tmp_path / "m1", source=ArtifactStoreSource(flaky)))
    assert result.outcome == "materialized", result.issues
    assert result.retries == [{"key": released.train_key, "attempts": 3, "status": "fetched"}]
    assert result.inputs is not None
    assert result.inputs.descriptor["retries"] == result.retries
    assert flaky.calls.count(released.train_key) == 3

    absent = FakeArtifactStore(released.store.root, missing={released.validation_key})
    dest = tmp_path / "m2"
    result = materialize(request_for(released, dest, source=ArtifactStoreSource(absent)))
    assert result.outcome == "failed"
    assert result.missing_objects == [released.validation_key]
    assert f"missing-object:{released.validation_key}" in result.issues
    assert absent.calls.count(released.validation_key) == 3  # retried, then reported
    assert result.to_dict()["missingObjects"] == [released.validation_key]
    assert result.inputs is None and _dest_is_clean(dest)


def test_an_unreachable_store_is_blocked_real_env_never_a_pass(tmp_path):
    released = released_sft(tmp_path)
    down = FakeArtifactStore(released.store.root, unreachable=True)
    dest = tmp_path / "m"
    result = materialize(request_for(released, dest, source=ArtifactStoreSource(down)))
    assert result.outcome == "blocked_real_env"
    assert any(i.startswith(f"store-unreachable:{released.train_key}") for i in result.issues)
    assert result.inputs is None and _dest_is_clean(dest)


# ── the seal ──────────────────────────────────────────────────────────


def test_seal_detects_modified_extra_and_missing_files(tmp_path):
    inputs, _ = materialized_fixture(tmp_path)
    descriptor_path = inputs.descriptor_path
    train = inputs.dest_dir / "adapter-examples" / "train.jsonl"
    os.chmod(train, 0o644)
    data = bytearray(train.read_bytes())
    data[0] ^= 0x01
    train.write_bytes(bytes(data))
    issues = reverify_sealed(descriptor_path)
    assert "materialized-input-modified:adapter-examples/train.jsonl" in issues
    assert "materialized-input-writable:adapter-examples/train.jsonl" in issues
    rebuilt, load_issues = load_materialized(descriptor_path)
    assert rebuilt is None and load_issues == issues
    data[0] ^= 0x01
    train.write_bytes(bytes(data))
    os.chmod(train, 0o444)
    assert reverify_sealed(descriptor_path) == []
    (inputs.dest_dir / "adapter-examples" / "extra.jsonl").write_text("{}\n")
    assert reverify_sealed(descriptor_path) == [
        "materialized-input-extra:adapter-examples/extra.jsonl"
    ]
    (inputs.dest_dir / "adapter-examples" / "extra.jsonl").unlink()
    (inputs.dest_dir / "row-hashes.jsonl").unlink()
    assert reverify_sealed(descriptor_path) == ["materialized-input-missing:row-hashes.jsonl"]
    # the descriptor itself is digest-bound
    doc = json.loads(descriptor_path.read_text())
    doc["rowCounts"]["train"] += 1
    os.chmod(descriptor_path, 0o644)
    descriptor_path.write_text(json.dumps(doc))
    assert "materialization-descriptor-modified" in reverify_sealed(descriptor_path)


# ── the repository package ────────────────────────────────────────────


def test_repository_package_source_is_explicit_and_never_claims_live_seeding(tmp_path):
    released = released_sft(tmp_path)
    dest = tmp_path / "m1"
    result = materialize(
        request_for(released, dest, source=RepositoryPackageSource(released.release_dir))
    )
    # the package carries manifests and approvals but no shards: an honest,
    # scoped missing-object report and no sealed descriptor
    assert result.outcome == "failed"
    assert sorted(result.missing_objects) == sorted([released.train_key, released.validation_key])
    assert result.inputs is None and _dest_is_clean(dest)
    assert result.to_dict()["source"] == {
        "kind": "repository-package",
        "identity": f"repository-package:{released.release_dir.name}",
    }
    # with the shards present beside the package, bytes still verify — and
    # the descriptor says so honestly
    shards = released.release_dir / "shards"
    shards.mkdir()
    for key in (released.train_key, released.validation_key):
        shutil.copyfile(released.store.root / key, shards / key.rsplit("/", 1)[-1])
    result = materialize(
        request_for(released, tmp_path / "m2", source=RepositoryPackageSource(released.release_dir))
    )
    assert result.outcome == "materialized", result.issues
    assert result.inputs is not None
    assert result.inputs.descriptor["materializationSource"] == "repository-package"
    assert result.inputs.descriptor["liveSeeding"] == "not-verified"


def test_the_committed_release_package_reports_honestly_here(tmp_path):
    """The committed 0.2.2 package: its receipt and approvals are signed
    under the program's key (V2), which this host does not hold, so the
    package cannot be trusted here — blocked, never a pass; under a WRONG
    key it is a contradiction; and its shards are not in Git."""
    receipt = json.loads((COMMITTED_RELEASE / "release-receipt.json").read_text())
    manifest = json.loads((COMMITTED_RELEASE / "release-manifest.json").read_text())
    committed = ReleasedSft(None, None, manifest, receipt, COMMITTED_RELEASE)  # type: ignore[arg-type]
    result = materialize(
        request_for(
            committed,
            tmp_path / "m1",
            source=RepositoryPackageSource(COMMITTED_RELEASE),
            keyring=None,
        )
    )
    assert result.outcome == "blocked_real_env"
    assert "release-receipt-signature-unverifiable:no-keyring" in result.issues
    assert not any(i.startswith("missing-object") for i in result.issues)
    wrong = SigningKeyring(keys={2: "not-the-program-key"}, active_version=2)
    result = materialize(
        request_for(
            committed,
            tmp_path / "m2",
            source=RepositoryPackageSource(COMMITTED_RELEASE),
            keyring=wrong,
        )
    )
    assert result.outcome == "failed"
    assert "release-receipt-signature:signature-mismatch" in result.issues
    assert not any(p.suffix == ".jsonl" for p in COMMITTED_RELEASE.rglob("*"))
    assert manifest["splits"]["groupFields"][:3] == [
        "sourceDocumentId",
        "templateFamily",
        "skillFamily",
    ]
