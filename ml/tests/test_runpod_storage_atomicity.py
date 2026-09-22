"""C03 — the S3 transport never mistakes an error for absence, never
overwrites, and only commits what it can read back. A programmable
boto3-shaped fake stands in for the endpoint; nothing touches the network."""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
for extra in (REPO_ROOT / "infra" / "runpod", REPO_ROOT / "ml" / "src"):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

from aivo_runpod.cache_sync import ObjectStoreUnavailable  # noqa: E402
from aivo_runpod.storage import S3ArtifactStore, StorageRefused  # noqa: E402

from aivo_ml.acquisition.cache import sha256_file  # noqa: E402


class _ClientError(Exception):
    """botocore.exceptions.ClientError shape: ``.response`` with Error/Code."""

    def __init__(self, code: str, status: int) -> None:
        super().__init__(code)
        self.response = {"Error": {"Code": code}, "ResponseMetadata": {"HTTPStatusCode": status}}


# botocore's own class NAMES: the store classifies transport errors by name
ReadTimeoutError = type("ReadTimeoutError", (Exception,), {})
EndpointConnectionError = type("EndpointConnectionError", (Exception,), {})


class FakeS3:
    """In-memory bucket. ``conditional`` = the endpoint honours IfNoneMatch;
    ``head_errors`` programs HEAD failures per key; ``before_upload`` lets a
    test interleave a competing writer; ``report_length`` lies about the
    committed size (a truncated commit)."""

    def __init__(self, conditional: bool = False) -> None:
        self.conditional = conditional
        self.objects: dict[str, tuple[bytes, dict[str, str]]] = {}
        self.head_errors: dict[str, Exception] = {}
        self.before_upload: Any = None
        self.report_length: dict[str, int] = {}
        self.uploads: list[str] = []
        self._clock = 0

    def _tick(self) -> str:
        self._clock += 1
        return f"2026-09-22T00:00:{self._clock:02d}Z"

    def head_object(self, Bucket: str, Key: str) -> dict[str, Any]:
        if Key in self.head_errors:
            raise self.head_errors[Key]
        if Key not in self.objects:
            raise _ClientError("404", 404)
        body, meta = self.objects[Key]
        return {
            "ContentLength": self.report_length.get(Key, len(body)),
            "ETag": '"etag"',
            "Metadata": dict(meta),
        }

    def put_object(self, Bucket: str, Key: str, Body: Any, **kwargs: Any) -> dict[str, Any]:
        if kwargs.get("IfNoneMatch") == "*" and self.conditional and Key in self.objects:
            raise _ClientError("PreconditionFailed", 412)
        data = Body.read() if hasattr(Body, "read") else bytes(Body)
        meta = {k: str(v) for k, v in (kwargs.get("Metadata") or {}).items()}
        meta["_lastModified"] = self._tick()
        self.objects[Key] = (data, meta)
        return {}

    def list_objects_v2(self, Bucket: str, Prefix: str) -> dict[str, Any]:
        return {
            "Contents": [
                {"Key": key, "LastModified": meta["_lastModified"]}
                for key, (_, meta) in self.objects.items()
                if key.startswith(Prefix)
            ]
        }

    def upload_file(self, filename: str, bucket: str, key: str, ExtraArgs: Any = None) -> None:
        if self.before_upload is not None:
            hook, self.before_upload = self.before_upload, None
            hook()
        self.uploads.append(key)
        meta = {k: str(v) for k, v in ((ExtraArgs or {}).get("Metadata") or {}).items()}
        meta["_lastModified"] = self._tick()
        self.objects[key] = (Path(filename).read_bytes(), meta)

    def download_file(self, bucket: str, key: str, dest: str) -> None:
        if key not in self.objects:
            raise _ClientError("NoSuchKey", 404)
        Path(dest).write_bytes(self.objects[key][0])

    def delete_object(self, **_: Any) -> None:
        raise AssertionError("the store must never delete")


@pytest.fixture()
def creds(monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY", "test-access")
    monkeypatch.setenv("AIVO_TRAINING_OBJECT_STORE_SECRET_KEY", "test-secret")


def _store(monkeypatch, fake: FakeS3, conditional: bool = False) -> S3ArtifactStore:
    store = S3ArtifactStore("aivo-model-artifacts", conditional_writes=conditional)
    monkeypatch.setattr(S3ArtifactStore, "_client", lambda self: fake)
    return store


def _evidence(tmp_path: Path, content: bytes = b"signed receipt bytes") -> tuple[Path, str]:
    source = tmp_path / "receipt.json"
    source.write_bytes(content)
    digest = sha256_file(source)
    return source, f"receipts/training/{digest}.json"


# ── absence vs. error ─────────────────────────────────────────────────


def test_only_a_genuine_404_is_absence(creds, monkeypatch, tmp_path):
    fake = FakeS3()
    store = _store(monkeypatch, fake)
    assert store.exists("receipts/training/" + "a" * 64 + ".json") is False
    fake.head_errors["k403"] = _ClientError("AccessDenied", 403)
    with pytest.raises(StorageRefused, match="provider-refused:head:k403:AccessDenied"):
        store.exists("k403")
    fake.head_errors["k401"] = _ClientError("InvalidAccessKeyId", 401)
    with pytest.raises(StorageRefused, match="provider-refused:head"):
        store.exists("k401")
    fake.head_errors["ktimeout"] = ReadTimeoutError("read timed out")
    with pytest.raises(ObjectStoreUnavailable, match="object-store-unreachable:ReadTimeoutError"):
        store.exists("ktimeout")
    fake.head_errors["kconn"] = EndpointConnectionError("no route")
    with pytest.raises(ObjectStoreUnavailable):
        store.exists("kconn")
    fake.head_errors["kweird"] = RuntimeError("something else entirely")
    with pytest.raises(StorageRefused, match="provider-error:head:kweird:RuntimeError"):
        store.exists("kweird")


@pytest.mark.parametrize(
    "error, expected",
    [
        (_ClientError("AccessDenied", 403), StorageRefused),
        (ReadTimeoutError("timeout"), ObjectStoreUnavailable),
        (_ClientError("InternalError", 500), StorageRefused),
    ],
)
def test_a_failed_head_never_triggers_an_upload(creds, monkeypatch, tmp_path, error, expected):
    fake = FakeS3()
    store = _store(monkeypatch, fake)
    source, key = _evidence(tmp_path)
    fake.objects[key] = (b"the evidence that already exists", {"sha256": "x"})
    fake.head_errors[key] = error
    with pytest.raises(expected):
        store.put(key, source)
    assert fake.uploads == [] and fake.objects[key][0] == b"the evidence that already exists"
    assert not any(k.startswith(key + ".reservation.") for k in fake.objects)


# ── conditional creates ───────────────────────────────────────────────


def test_conditional_put_is_a_no_op_for_identical_bytes_and_refuses_different_bytes(
    creds, monkeypatch, tmp_path
):
    fake = FakeS3(conditional=True)
    store = _store(monkeypatch, fake, conditional=True)
    source, key = _evidence(tmp_path)
    first = store.put(key, source)
    assert first["outcome"] == "stored" and first["writeProtocol"] == "conditional-put"
    assert first["committedVerified"] is True
    again = store.put(key, source)
    assert again["outcome"] == "already-present-identical"
    # a different object claiming the same key (a forged receipt) is refused
    fake.objects[key] = (b"forged", {"sha256": "forged"})
    with pytest.raises(StorageRefused, match="write-once-violation"):
        store.put(key, source)
    assert fake.objects[key][0] == b"forged", "and the existing object is never replaced"


# ── catalog reservation (RunPod S3 API has no conditional writes) ─────


def test_concurrent_conflicting_writers_cannot_replace_evidence(creds, monkeypatch, tmp_path):
    fake = FakeS3(conditional=False)
    store_a = _store(monkeypatch, fake)
    store_b = S3ArtifactStore("aivo-model-artifacts")
    source_a, key = _evidence(tmp_path, b"receipt A")
    # writer B holds DIFFERENT bytes for the same key: the key embeds A's
    # digest, so B's put is refused by the layout before any transport call
    source_b = tmp_path / "b.json"
    source_b.write_bytes(b"receipt B (forged)")
    with pytest.raises(StorageRefused, match="key-digest-mismatch"):
        store_b.put(key, source_b)
    # two writers with the SAME bytes race: B reserves after A, before A
    # uploads; A (the earlier reservation) wins, B refuses write-conflict
    outcomes: dict[str, Any] = {}

    def competing_writer() -> None:
        try:
            outcomes["b"] = store_b.put(key, source_a)
        except StorageRefused as exc:
            outcomes["b"] = str(exc)

    fake.before_upload = competing_writer
    outcomes["a"] = store_a.put(key, source_a)
    assert (
        outcomes["a"]["outcome"] == "stored"
        and outcomes["a"]["writeProtocol"] == "catalog-reservation"
    )
    assert isinstance(outcomes["b"], str) and outcomes["b"].startswith(f"write-conflict:{key}")
    assert fake.uploads == [key], "exactly one upload happened"
    assert fake.objects[key][0] == b"receipt A"
    reservations = sorted(k for k in fake.objects if k.startswith(key + ".reservation."))
    assert len(reservations) == 2, "reservations are kept, never deleted"
    # the later writer, retrying, finds the identical object: idempotent
    assert store_b.put(key, source_a)["outcome"] == "already-present-identical"


def test_a_later_reservation_loses_even_when_it_lists_first(creds, monkeypatch, tmp_path):
    fake = FakeS3()
    store = _store(monkeypatch, fake)
    source, key = _evidence(tmp_path)
    # an EARLIER reservation by another writer already exists
    fake.put_object(Bucket="b", Key=f"{key}.reservation.{'0' * 32}.json", Body=b"{}")
    with pytest.raises(StorageRefused, match="write-conflict"):
        store.put(key, source)
    assert fake.uploads == []


# ── commit verification ───────────────────────────────────────────────


def test_a_commit_that_reads_back_differently_fails_the_put(creds, monkeypatch, tmp_path):
    fake = FakeS3()
    store = _store(monkeypatch, fake)
    source, key = _evidence(tmp_path)
    fake.report_length[key] = 3  # the provider committed a truncated object
    with pytest.raises(StorageRefused, match=r"committed-object-mismatch.*content-length"):
        store.put(key, source)


def test_a_commit_whose_head_is_refused_or_missing_fails_the_put(creds, monkeypatch, tmp_path):
    fake = FakeS3()
    store = _store(monkeypatch, fake)
    source, key = _evidence(tmp_path)

    original_upload = fake.upload_file

    def upload_then_deny(*args: Any, **kwargs: Any) -> None:
        original_upload(*args, **kwargs)
        fake.head_errors[key] = _ClientError("AccessDenied", 403)

    fake.upload_file = upload_then_deny
    with pytest.raises(StorageRefused, match="provider-refused:head"):
        store.put(key, source)

    fake2 = FakeS3()
    store2 = _store(monkeypatch, fake2)

    def upload_then_vanish(*args: Any, **kwargs: Any) -> None:
        fake2.uploads.append(key)  # the upload "succeeded" but nothing is there

    fake2.upload_file = upload_then_vanish
    with pytest.raises(StorageRefused, match="committed-object-missing"):
        store2.put(key, source)


def test_get_verifies_the_digest_and_the_store_never_deletes(creds, monkeypatch, tmp_path):
    fake = FakeS3()
    store = _store(monkeypatch, fake)
    source, key = _evidence(tmp_path)
    store.put(key, source)
    got = store.get(key, tmp_path / "out" / "r.json")
    assert got["sha256"] == sha256_file(source)
    fake.objects[key] = (b"tampered in place", fake.objects[key][1])
    with pytest.raises(StorageRefused, match="downloaded-object-digest-mismatch"):
        store.get(key, tmp_path / "out2" / "r.json")
    assert not (tmp_path / "out2" / "r.json").exists()
