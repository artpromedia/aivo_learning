"""Snapshot publish: only signed-manifest bytes, verified before upload, reach snapshots/."""

import hashlib
import importlib.util
import io
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "ml/src"))
sys.path.insert(0, str(ROOT / "infra/runpod"))

from aivo_ml.acquisition.approvals import ApprovalRecord, apply_approval_governed  # noqa: E402
from aivo_ml.acquisition.cache import build_manifest, manifest_digest, verify_cache  # noqa: E402
from aivo_ml.acquisition.receipts import sign_document  # noqa: E402
from aivo_ml.receipts import SigningKeyring  # noqa: E402

spec = importlib.util.spec_from_file_location(
    "snapshot_publish", ROOT / "infra/runpod/scripts/snapshot_publish.py"
)
publisher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publisher)

REV = "b" * 40
SRC = f"model-cache/models/huggingface/tests/publish/{REV}/"
DST = f"snapshots/tests-publish/{REV}/"
BODIES = {"config.json": b"{}\n", "model.safetensors": b"w" * 4096}


class FakeS3:
    def __init__(self, objects: dict[str, bytes]):
        self.objects = dict(objects)
        self.uploads: list[str] = []

    def list_objects_v2(self, Bucket, Prefix, MaxKeys, ContinuationToken=None):
        keys = sorted(k for k in self.objects if k.startswith(Prefix))
        return {
            "Contents": [{"Key": k, "Size": len(self.objects[k])} for k in keys],
            "IsTruncated": False,
        }

    def get_object(self, Bucket, Key):
        return {"Body": io.BytesIO(self.objects[Key])}

    def download_file(self, Bucket, Key, Filename):
        Path(Filename).write_bytes(self.get_object(Bucket, Key)["Body"].read())

    def upload_file(self, Filename, Bucket, Key):
        self.uploads.append(Key)
        self.objects[Key] = Path(Filename).read_bytes()


@pytest.fixture
def keyring():
    return SigningKeyring(keys={2: "test-key-v2"}, active_version=2)


@pytest.fixture
def snapshot(tmp_path, keyring):
    document = {
        "snapshotId": "synthetic-publish-test",
        "modelRef": "hf:tests/publish",
        "candidateId": "tests-publish",
        "provider": "huggingface",
        "immutableRevision": REV,
        "capturedAt": "2026-10-29T00:00:00Z",
        "policyDigest": "sha256:" + "c" * 64,
        "weightsDigest": "sha256:" + hashlib.sha256(BODIES["model.safetensors"]).hexdigest(),
        "approvalState": "metadata_unverified",
        "fileManifest": [
            {"path": p, "byteSize": len(b), "sha256": hashlib.sha256(b).hexdigest()}
            for p, b in BODIES.items()
        ],
    }
    document["fileManifestDigest"] = manifest_digest(
        build_manifest(
            files=document["fileManifest"],
            provider=document["provider"],
            revision=REV,
            retrieved_at=document["capturedAt"],
            policy_digest=document["policyDigest"],
        )
    )
    document["signature"] = sign_document(document, "synthetic-producer", keyring)
    record = ApprovalRecord(
        snapshot_id=document["snapshotId"],
        weights_digest=document["weightsDigest"],
        from_state="metadata_unverified",
        to_state="security_reviewed",
        review_kind="security",
        reviewer="synthetic-reviewer",
        decided_at="2026-10-29T00:00:00Z",
        rationale="Synthetic publish test only",
    )
    record.sign(keyring)
    document = apply_approval_governed(document, record, keyring)
    path = tmp_path / "snapshot.json"
    path.write_text(json.dumps(document))
    return publisher.inventory.load_snapshot(path, keyring)


def _source(**overrides) -> dict[str, bytes]:
    objects = {SRC + p: b for p, b in BODIES.items()}
    objects[SRC + "sbom.json"] = b"{}"
    objects[SRC + "acquisition_manifest.json"] = b"{}"
    objects.update(overrides)
    return objects


def test_plan_writes_nothing(snapshot, tmp_path):
    s3 = FakeS3(_source())
    result = publisher.publish(s3, "bucket", snapshot, apply=False, replace=False, workdir=tmp_path)
    assert (result["toCopy"], result["copiedVerified"], s3.uploads) == (2, 0, [])
    assert result["destination"] == DST


def test_apply_copies_only_manifest_files_into_governed_prefix(snapshot, tmp_path):
    s3 = FakeS3(_source())
    work = tmp_path / "work"
    work.mkdir()
    result = publisher.publish(s3, "bucket", snapshot, apply=True, replace=False, workdir=work)
    assert s3.uploads == [*sorted(DST + p for p in BODIES), DST + "acquisition_manifest.json"]
    assert all(s3.objects[DST + p] == b for p, b in BODIES.items())
    assert s3.objects[DST + "acquisition_manifest.json"] != b"{}"  # rebuilt, never copied
    assert (result["copiedVerified"], result["sidecarManifest"]) == (2, "copy")
    assert not list(work.iterdir())


def test_published_prefix_passes_the_serving_startup_cache_verifier(snapshot, tmp_path):
    s3 = FakeS3(_source())
    publisher.publish(s3, "bucket", snapshot, apply=True, replace=False, workdir=tmp_path)
    mounted = tmp_path / "mounted"
    mounted.mkdir()
    for key, body in s3.objects.items():
        if key.startswith(DST):
            (mounted / key[len(DST) :]).write_bytes(body)
    document = json.loads((tmp_path / "snapshot.json").read_text())
    assert verify_cache(mounted, expected_manifest_digest=document["fileManifestDigest"]) == []


def test_sidecar_is_idempotent_and_a_differing_one_refuses(snapshot, tmp_path):
    s3 = FakeS3(_source())
    publisher.publish(s3, "bucket", snapshot, apply=True, replace=False, workdir=tmp_path)
    s3.uploads.clear()
    again = publisher.publish(s3, "bucket", snapshot, apply=True, replace=False, workdir=tmp_path)
    assert (again["sidecarManifest"], s3.uploads) == ("present", [])

    s3.objects[DST + "acquisition_manifest.json"] = b"{}"
    with pytest.raises(publisher.PublishRefused, match=r"differs.*acquisition_manifest\.json"):
        publisher.publish(s3, "bucket", snapshot, apply=True, replace=False, workdir=tmp_path)
    publisher.publish(s3, "bucket", snapshot, apply=True, replace=True, workdir=tmp_path)
    assert s3.objects[DST + "acquisition_manifest.json"] == snapshot["sidecarManifest"]


def test_document_that_cannot_reproduce_its_manifest_refuses(snapshot, tmp_path):
    s3 = FakeS3(_source())
    with pytest.raises(publisher.PublishRefused, match="cannot-reproduce-sidecar-manifest"):
        publisher.publish(
            s3,
            "bucket",
            {**snapshot, "sidecarManifest": None},
            apply=True,
            replace=False,
            workdir=tmp_path,
        )
    assert s3.uploads == []


def test_corrupt_source_is_never_uploaded(snapshot, tmp_path):
    corrupt = bytes(len(BODIES["model.safetensors"]))
    s3 = FakeS3(_source(**{SRC + "model.safetensors": corrupt}))
    with pytest.raises(publisher.PublishRefused, match="source-does-not-match-signed-manifest"):
        publisher.publish(s3, "bucket", snapshot, apply=True, replace=False, workdir=tmp_path)
    assert DST + "model.safetensors" not in s3.objects


def test_incomplete_source_refuses_before_any_write(snapshot, tmp_path):
    objects = _source()
    del objects[SRC + "config.json"]
    s3 = FakeS3(objects)
    with pytest.raises(publisher.PublishRefused, match="source-incomplete:missing=1"):
        publisher.publish(s3, "bucket", snapshot, apply=True, replace=False, workdir=tmp_path)
    assert s3.uploads == []


def test_present_destination_is_skipped_and_differing_one_refuses(snapshot, tmp_path):
    s3 = FakeS3(_source(**{DST + "config.json": BODIES["config.json"]}))
    result = publisher.publish(s3, "bucket", snapshot, apply=True, replace=False, workdir=tmp_path)
    assert (result["alreadyPresent"], s3.uploads) == (
        1,
        [DST + "model.safetensors", DST + "acquisition_manifest.json"],
    )

    s3 = FakeS3(_source(**{DST + "config.json": b"different-size"}))
    with pytest.raises(publisher.PublishRefused, match="destination-differs"):
        publisher.publish(s3, "bucket", snapshot, apply=True, replace=False, workdir=tmp_path)
    publisher.publish(s3, "bucket", snapshot, apply=True, replace=True, workdir=tmp_path)
    assert s3.objects[DST + "config.json"] == BODIES["config.json"]


def test_unexpected_destination_objects_refuse(snapshot, tmp_path):
    s3 = FakeS3(_source(**{DST + "stray.bin": b"x"}))
    with pytest.raises(publisher.PublishRefused, match="destination-has-unexpected-objects"):
        publisher.publish(s3, "bucket", snapshot, apply=False, replace=False, workdir=tmp_path)


def test_cli_refuses_without_keyring_or_credentials(monkeypatch, capsys):
    for name in ("AIVO_TRAINING_RECEIPT_KEY_V2", "AIVO_TRAINING_RECEIPT_KEY_V4"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setattr(publisher.inventory, "keyring_from_env", lambda: None)
    code = publisher.main(
        [
            "--snapshot",
            str(ROOT / "ml/approvals/qwen3.8-27b/00-snapshot.json"),
            "--bucket",
            "zwm555gmyp",
            "--endpoint-host",
            "s3api-us-ks-2.runpod.io",
        ]
    )
    report = json.loads(capsys.readouterr().out)
    assert code == 2
    assert report["issue"] == "keyring-required-to-trust-signed-manifest"


def test_committed_snapshots_resolve_to_governed_template_keys():
    """The publish destination is exactly the prefix the deployment templates pin."""
    for candidate in ("qwen3.5-35b-a3b-fp8", "qwen3.8-27b"):
        document = json.loads((ROOT / f"ml/approvals/{candidate}/00-snapshot.json").read_text())
        prefix = f"snapshots/{candidate}/{document['immutableRevision']}/"
        templates = list((ROOT / "infra/runpod/deployments/dual-model").glob("*.json"))
        pinned = {json.loads(t.read_text()).get("snapshotObjectKey", "") for t in templates}
        assert any(key.startswith(prefix) for key in pinned), candidate
        assert publisher.source_prefix({"modelRef": document["modelRef"], "prefix": prefix}) == (
            f"model-cache/models/huggingface/{document['modelRef'].removeprefix('hf:')}/"
            f"{document['immutableRevision']}/"
        )
        assert publisher.inventory.reproduce_sidecar_manifest(document) is not None, candidate


@pytest.mark.parametrize(
    ("response", "suffix"),
    [
        (None, ""),
        ({}, ""),
        ({"Error": None}, ""),
        ({"Error": "not-a-mapping"}, ""),
        ({"Error": {"Code": "unsafe secret-value"}}, ""),
        ({"Error": {"Code": "SignatureDoesNotMatch"}}, ":SignatureDoesNotMatch"),
    ],
)
def test_provider_issue_handles_streaming_and_malformed_errors(response, suffix):
    class ProviderFailure(Exception):
        pass

    error = ProviderFailure("secret-provider-message")
    error.response = response
    assert publisher.provider_issue(error) == "ProviderFailure" + suffix


def test_streaming_failure_preserves_report_without_uploading_partial_bytes(
    snapshot, keyring, monkeypatch, tmp_path, capsys
):
    class StreamingFailure(Exception):
        response = None

    class BrokenStore(FakeS3):
        def download_file(self, Bucket, Key, Filename):
            Path(Filename).write_bytes(b"partial")
            raise StreamingFailure("secret-provider-message")

    store = BrokenStore(_source())
    monkeypatch.setattr(publisher.inventory, "keyring_from_env", lambda: keyring)
    monkeypatch.setattr(publisher.inventory, "load_snapshot", lambda *args: snapshot)
    monkeypatch.setattr(publisher, "client", lambda host: store)
    out = tmp_path / "report.json"
    code = publisher.main(
        [
            "--snapshot",
            "synthetic.json",
            "--bucket",
            "zwm555gmyp",
            "--endpoint-host",
            "s3api-us-ks-2.runpod.io",
            "--apply",
            "--out",
            str(out),
        ]
    )
    report = json.loads(capsys.readouterr().out)
    assert code == 2
    assert report["status"] == "UNAVAILABLE"
    assert report["issue"] == "StreamingFailure"
    assert json.loads(out.read_text()) == report
    assert "secret-provider-message" not in out.read_text()
    assert store.uploads == []
