"""Snapshot inventory: a signed ladder plus downloaded bytes, or not VERIFIED."""

import copy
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
from aivo_ml.acquisition.receipts import sign_document  # noqa: E402
from aivo_ml.receipts import SigningKeyring  # noqa: E402

spec = importlib.util.spec_from_file_location(
    "snapshot_inventory", ROOT / "infra/runpod/scripts/snapshot_inventory.py"
)
inventory = importlib.util.module_from_spec(spec)
spec.loader.exec_module(inventory)

SNAPSHOT = ROOT / "ml/approvals/qwen3.8-27b/00-snapshot.json"


class FakeS3:
    """Objects keyed by full key; sizes drive listing, bodies drive hashing."""

    def __init__(self, objects: dict[str, bytes], *, fail_list=False, fail_get=False):
        self.objects = objects
        self.fail_list = fail_list
        self.fail_get = fail_get
        self.downloaded: list[str] = []

    def list_objects_v2(self, Bucket, Prefix, MaxKeys, ContinuationToken=None):
        if self.fail_list:
            raise ConnectionError("provider-unavailable")
        keys = sorted(k for k in self.objects if k.startswith(Prefix))
        return {
            "Contents": [{"Key": k, "Size": len(self.objects[k])} for k in keys],
            "IsTruncated": False,
        }

    def get_object(self, Bucket, Key):
        if self.fail_get:
            raise ConnectionError("provider-unavailable")
        self.downloaded.append(Key)
        return {"Body": io.BytesIO(self.objects[Key])}

    def download_file(self, Bucket, Key, Filename):
        Path(Filename).write_bytes(self.get_object(Bucket, Key)["Body"].read())


@pytest.mark.parametrize("fail", [False, True])
def test_hash_uses_managed_download_and_cleans_temporary_file(fail):
    class ManagedStore:
        destination: Path | None = None

        def download_file(self, bucket, key, filename):
            assert (bucket, key) == ("bucket", "object")
            self.destination = Path(filename)
            self.destination.write_bytes(b"partial" if fail else b"verified")
            if fail:
                raise ConnectionError("interrupted-download")

    store = ManagedStore()
    if fail:
        with pytest.raises(ConnectionError, match="interrupted-download"):
            inventory.sha256_object(store, "bucket", "object")
    else:
        assert (
            inventory.sha256_object(store, "bucket", "object")
            == hashlib.sha256(b"verified").hexdigest()
        )
    assert store.destination is not None
    assert not store.destination.exists()
    assert not store.destination.parent.exists()


def _store(
    snapshot: dict, *, drop=None, resize=None, corrupt=None, extra=None, sidecar=True
) -> FakeS3:
    """Bound inventory-unit-test objects to KiB, never allocate production shards."""
    objects = {}
    for rel, entry in snapshot["manifest"].items():
        entry["byteSize"] = min(entry["byteSize"], 2048)
        if rel == drop:
            continue
        body = (rel + "\n").encode() * max(1, entry["byteSize"] // (len(rel) + 1))
        body = body[: entry["byteSize"]].ljust(entry["byteSize"], b"x")
        if rel == resize:
            body = body + b"!"
        objects[snapshot["prefix"] + rel] = body
    for rel, entry in snapshot["manifest"].items():
        key = snapshot["prefix"] + rel
        if key in objects and rel != resize:
            entry["sha256"] = hashlib.sha256(objects[key]).hexdigest()
    if corrupt:
        objects[snapshot["prefix"] + corrupt] = bytes(len(objects[snapshot["prefix"] + corrupt]))
    for rel, body in (extra or {}).items():
        objects[snapshot["prefix"] + rel] = body
    if sidecar and snapshot.get("sidecarManifest") is not None:
        objects.setdefault(
            snapshot["prefix"] + inventory.MANIFEST_FILENAME, snapshot["sidecarManifest"]
        )
    return FakeS3(objects)


@pytest.fixture
def keyring():
    return SigningKeyring(keys={2: "test-key-v2"}, active_version=2)


def test_unsigned_or_tampered_snapshot_document_is_refused(tmp_path, keyring):
    document = json.loads(SNAPSHOT.read_text())
    unsigned = {k: v for k, v in document.items() if k != "signature"}
    (tmp_path / "unsigned.json").write_text(json.dumps(unsigned))
    with pytest.raises(inventory.InventoryRefused, match="snapshot-document-rejected"):
        inventory.load_snapshot(tmp_path / "unsigned.json", keyring)
    tampered = copy.deepcopy(document)
    tampered["weightsDigest"] = "sha256:" + "0" * 64
    (tmp_path / "tampered.json").write_text(json.dumps(tampered))
    with pytest.raises(inventory.InventoryRefused, match="snapshot-document-rejected"):
        inventory.load_snapshot(tmp_path / "tampered.json", keyring)


def test_committed_document_under_wrong_key_is_unverified_not_verified(keyring):
    with pytest.raises(inventory.InventoryRefused, match="snapshot-document-rejected"):
        inventory.load_snapshot(SNAPSHOT, keyring)


def test_no_keyring_is_provisional_never_verified():
    snapshot = inventory.load_snapshot(SNAPSHOT, None)
    assert snapshot["approvalVerified"] is False
    assert snapshot["approvalState"] is None
    report = inventory.inventory(_store(snapshot), "bucket", snapshot, 10**9, True)
    assert report["status"] == "PRESENT_NOT_FULLY_VERIFIED"


def test_verified_requires_signed_ladder_and_every_byte():
    snapshot = inventory.load_snapshot(SNAPSHOT, None)
    snapshot["approvalVerified"] = (
        True  # stands in for a keyring that verifies the committed ladder
    )
    store = _store(snapshot)
    partial = inventory.inventory(store, "bucket", snapshot, 1024, False)
    assert partial["status"] == "PRESENT_NOT_FULLY_VERIFIED"
    assert partial["sizeMatchedOnly"] > 0
    assert len(store.downloaded) == partial["hashVerified"] + 1  # + the sidecar manifest
    full = inventory.inventory(_store(snapshot), "bucket", snapshot, 1024, True)
    assert full["status"] == "VERIFIED_FROM_DOWNLOADED_BYTES"
    assert full["sizeMatchedOnly"] == 0 and full["issues"] == []


@pytest.mark.parametrize(
    "perturb,expected",
    [
        ({"drop": "README.md"}, "missing:README.md"),
        ({"resize": "README.md"}, "size-mismatch:README.md"),
        ({"corrupt": "README.md"}, "sha256-mismatch:README.md"),
        ({"extra": {"rogue.bin": b"x"}}, "unexpected-objects:1"),
        ({"sidecar": False}, "missing-sidecar:acquisition_manifest.json"),
        ({"extra": {"acquisition_manifest.json": b"{}"}}, "sidecar-mismatch"),
    ],
)
def test_any_mismatch_is_a_mismatch_never_a_pass(perturb, expected):
    snapshot = inventory.load_snapshot(SNAPSHOT, None)
    snapshot["approvalVerified"] = True
    report = inventory.inventory(_store(snapshot, **perturb), "bucket", snapshot, 10**9, True)
    assert report["status"] == "MISMATCH"
    assert any(i.startswith(expected) for i in report["issues"]), report["issues"]


def test_sealed_manifest_beside_the_entry_is_reported_not_flagged():
    snapshot = inventory.load_snapshot(SNAPSHOT, None)
    snapshot["approvalVerified"] = True
    store = _store(snapshot, extra={"model.sealed.json": b"{}"})
    report = inventory.inventory(store, "bucket", snapshot, 10**9, True)
    assert report["status"] == "VERIFIED_FROM_DOWNLOADED_BYTES"
    assert report["sealedManifests"] == ["model.sealed.json"]


@pytest.mark.parametrize("failure", ["fail_list", "fail_get"])
def test_provider_failure_is_unavailable_not_a_pass(monkeypatch, capsys, failure):
    snapshot = inventory.load_snapshot(SNAPSHOT, None)
    store = _store(snapshot)
    setattr(store, failure, True)
    monkeypatch.setattr(inventory, "load_snapshot", lambda path, keyring=None: snapshot)
    monkeypatch.setattr(inventory, "client", lambda host: store)
    monkeypatch.setenv("AIVO_MODEL_OBJECT_STORE_ACCESS_KEY", "k")
    monkeypatch.setenv("AIVO_MODEL_OBJECT_STORE_SECRET_KEY", "s")
    code = inventory.main(
        [
            "--snapshot",
            str(SNAPSHOT),
            "--bucket",
            "zwm555gmyp",
            "--endpoint-host",
            "s3api-us-ks-2.runpod.io",
            "--hash-all",
        ]
    )
    out = json.loads(capsys.readouterr().out)
    assert code == 2 and out["status"] == "UNAVAILABLE"
    assert out["servingAuthorized"] is False and out["podStarted"] is False


def test_provider_client_error_reports_only_safe_error_code(monkeypatch, capsys):
    class ClientError(Exception):
        def __init__(self):
            super().__init__("sensitive provider detail")
            self.response = {
                "Error": {"Code": "AccessDenied", "Message": "sensitive provider detail"},
            }

    class ErrorStore:
        def list_objects_v2(self, **kwargs):
            raise ClientError()

    snapshot = inventory.load_snapshot(SNAPSHOT, None)
    monkeypatch.setattr(inventory, "load_snapshot", lambda path, keyring=None: snapshot)
    monkeypatch.setattr(inventory, "client", lambda host: ErrorStore())
    monkeypatch.setenv("AIVO_MODEL_OBJECT_STORE_ACCESS_KEY", "k")
    monkeypatch.setenv("AIVO_MODEL_OBJECT_STORE_SECRET_KEY", "s")
    code = inventory.main(
        [
            "--snapshot",
            str(SNAPSHOT),
            "--bucket",
            "zwm555gmyp",
            "--endpoint-host",
            "s3api-us-ks-2.runpod.io",
        ]
    )
    report = json.loads(capsys.readouterr().out)
    assert code == 2 and report["status"] == "UNAVAILABLE"
    assert report["issue"] == "ClientError:AccessDenied"
    assert "sensitive provider detail" not in json.dumps(report)


def test_missing_credentials_refuse_before_any_request(monkeypatch, capsys):
    for name in ("AIVO_MODEL_OBJECT_STORE_ACCESS_KEY", "AIVO_MODEL_OBJECT_STORE_SECRET_KEY"):
        monkeypatch.delenv(name, raising=False)
    code = inventory.main(
        [
            "--snapshot",
            str(SNAPSHOT),
            "--bucket",
            "zwm555gmyp",
            "--endpoint-host",
            "s3api-us-ks-2.runpod.io",
        ]
    )
    out = json.loads(capsys.readouterr().out)
    assert code == 2 and out["status"] == "REFUSED"
    assert "credentials" in out["issue"]


def test_exit_codes_follow_the_strongest_claim(monkeypatch, capsys):
    snapshot = inventory.load_snapshot(SNAPSHOT, None)
    store = _store(snapshot)
    monkeypatch.setattr(inventory, "client", lambda host: store)
    monkeypatch.setenv("AIVO_MODEL_OBJECT_STORE_ACCESS_KEY", "k")
    monkeypatch.setenv("AIVO_MODEL_OBJECT_STORE_SECRET_KEY", "s")
    monkeypatch.setattr(inventory, "load_snapshot", lambda path, keyring=None: snapshot)
    argv = [
        "--snapshot",
        str(SNAPSHOT),
        "--bucket",
        "zwm555gmyp",
        "--endpoint-host",
        "s3api-us-ks-2.runpod.io",
        "--hash-all",
    ]
    assert inventory.main(argv) == 3  # ladder unverified without a keyring
    assert json.loads(capsys.readouterr().out)["status"] == "PRESENT_NOT_FULLY_VERIFIED"
    snapshot["approvalVerified"] = True
    store2 = _store(snapshot)
    monkeypatch.setattr(inventory, "client", lambda host: store2)
    assert inventory.main(argv) == 0
    assert json.loads(capsys.readouterr().out)["status"] == "VERIFIED"


@pytest.fixture
def signed_snapshot(tmp_path, keyring):
    bodies = {"README.md": b"synthetic snapshot\n", "model.safetensors": b"x" * 2048}
    document = {
        "snapshotId": "synthetic-inventory-test",
        "modelRef": "hf:tests/inventory",
        "candidateId": "tests-inventory",
        "immutableRevision": "a" * 40,
        "weightsDigest": "sha256:" + hashlib.sha256(bodies["model.safetensors"]).hexdigest(),
        "approvalState": "metadata_unverified",
        "fileManifest": [
            {"path": path, "byteSize": len(body), "sha256": hashlib.sha256(body).hexdigest()}
            for path, body in bodies.items()
        ],
    }
    document["signature"] = sign_document(document, "synthetic-producer", keyring)
    record = ApprovalRecord(
        snapshot_id=document["snapshotId"],
        weights_digest=document["weightsDigest"],
        from_state="metadata_unverified",
        to_state="security_reviewed",
        review_kind="security",
        reviewer="synthetic-reviewer",
        decided_at="2026-10-29T00:00:00Z",
        rationale="Synthetic inventory test only",
    )
    record.sign(keyring)
    document = apply_approval_governed(document, record, keyring)
    path = tmp_path / "snapshot.json"
    path.write_text(json.dumps(document))
    prefix = f"snapshots/tests-inventory/{'a' * 40}/"
    return path, FakeS3({prefix + name: body for name, body in bodies.items()})


@pytest.mark.parametrize(
    "trusted,hash_all,expected_code,expected_status",
    [
        (True, True, 0, "VERIFIED"),
        (True, False, 3, "PRESENT_NOT_FULLY_VERIFIED"),
        (False, True, 3, "PRESENT_NOT_FULLY_VERIFIED"),
    ],
)
def test_cli_verifies_real_signatures_and_bytes(
    monkeypatch, capsys, signed_snapshot, trusted, hash_all, expected_code, expected_status
):
    path, store = signed_snapshot
    if trusted:
        monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V2", "test-key-v2")
    monkeypatch.setattr(inventory, "client", lambda host: store)
    out = path.with_name("report.json")
    args = [
        "--snapshot",
        str(path),
        "--bucket",
        "zwm555gmyp",
        "--endpoint-host",
        "s3api-us-ks-2.runpod.io",
        "--hash-limit-bytes",
        "1024",
        "--out",
        str(out),
    ]
    if hash_all:
        args.append("--hash-all")
    assert inventory.main(args) == expected_code
    report = json.loads(capsys.readouterr().out)
    assert json.loads(out.read_text()) == report
    assert report["status"] == expected_status
    assert report["servingAuthorized"] is False
    snapshot = report["snapshots"][0]
    assert snapshot["approvalVerified"] is trusted
    assert snapshot["approvalState"] == ("security_reviewed" if trusted else None)
    assert snapshot["hashVerified"] == (2 if hash_all else 1)


@pytest.mark.parametrize("tamper", ["document", "approval", "unsigned", "wrong-key"])
def test_invalid_signatures_refuse_before_provider_access(
    monkeypatch, capsys, signed_snapshot, tamper
):
    path, _ = signed_snapshot
    document = json.loads(path.read_text())
    if tamper == "document":
        document["fileManifest"][0]["sha256"] = "0" * 64
    elif tamper == "approval":
        document["approvals"][0]["rationale"] = "tampered"
    elif tamper == "unsigned":
        del document["signature"]
    path.write_text(json.dumps(document))
    monkeypatch.setenv(
        "AIVO_TRAINING_RECEIPT_KEY_V2",
        "wrong-test-key" if tamper == "wrong-key" else "test-key-v2",
    )
    calls = []
    monkeypatch.setattr(inventory, "client", calls.append)
    assert (
        inventory.main(
            [
                "--snapshot",
                str(path),
                "--bucket",
                "zwm555gmyp",
                "--endpoint-host",
                "s3api-us-ks-2.runpod.io",
                "--hash-all",
            ]
        )
        == 2
    )
    report = json.loads(capsys.readouterr().out)
    assert report["status"] == "REFUSED"
    assert "snapshot-document-rejected" in report["issue"]
    assert calls == []
