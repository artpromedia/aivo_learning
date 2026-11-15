"""S3 + KMS transcript store: integrity, tenant scoping, DSAR, boot policy.

moto-backed (mock_aws) — cleanly skipped when moto isn't installed, same
pattern as mastery-svc's torch tests. Covers:

- put/get roundtrip with SSE-KMS + ChecksumSHA256 upload params asserted;
- SHA-256 verification on read (TranscriptIntegrityError on tamper);
- versioned delete / verified_delete (all versions + delete markers purged);
- dsar_export contents + learner scoping + no cross-tenant leakage;
- get_default_store boot enforcement: production/staging require the S3
  backend (no file fallback), dev keeps FileTranscriptStore;
- the internal DSAR routes (/internal/speech-buddy/transcripts/*).
"""
# ruff: noqa: E402 - importorskip/env bootstrap must precede the imports it gates
from __future__ import annotations

import base64
import hashlib
import json

import pytest

moto = pytest.importorskip("moto")  # S3 store tests require moto; skipped cleanly when absent.
boto3 = pytest.importorskip("boto3")

from fastapi.testclient import TestClient
from moto import mock_aws

from ai_svc.main import app
from ai_svc.speech_buddy import transcript_store as ts
from ai_svc.speech_buddy.encryption import decrypt_transcript, encrypt_transcript
from ai_svc.speech_buddy.events import hash_learner_id
from ai_svc.speech_buddy.s3_transcript_store import (
    S3TranscriptStore,
    TranscriptIntegrityError,
)

BUCKET = "aivo-test-speech-buddy-transcripts"
KMS_KEY_ID = "arn:aws:kms:us-east-1:123456789012:key/11111111-2222-3333-4444-555555555555"
INTERNAL_KEY = "aivo-internal-dev-key"  # routes' non-production default


def _clear_env_markers(monkeypatch):
    for var in ("AIVO_ENV", "ENV", "NODE_ENV"):
        monkeypatch.delenv(var, raising=False)


@pytest.fixture
def s3_store(monkeypatch):
    """A moto-backed S3TranscriptStore over a versioned bucket."""
    _clear_env_markers(monkeypatch)
    monkeypatch.setenv("AWS_DEFAULT_REGION", "us-east-1")
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "testing")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "testing")
    monkeypatch.setenv("SPEECH_BUDDY_TRANSCRIPT_BUCKET", BUCKET)
    monkeypatch.setenv("SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID", KMS_KEY_ID)
    with mock_aws():
        client = boto3.client("s3", region_name="us-east-1")
        client.create_bucket(Bucket=BUCKET)
        client.put_bucket_versioning(
            Bucket=BUCKET, VersioningConfiguration={"Status": "Enabled"}
        )
        yield S3TranscriptStore()


def _put(store, tenant_id, session_id, text, learner_id=None):
    enc = encrypt_transcript(tenant_id, text)
    uri = store.put(session_id=session_id, transcript=enc, learner_id=learner_id)
    return enc, uri


# ── put/get roundtrip + KMS/checksum upload params ───────────────────────────


def test_put_get_roundtrip_with_kms_and_checksum(s3_store):
    captured: dict = {}
    s3_store._s3.meta.events.register(
        "provide-client-params.s3.PutObject", lambda params, **kw: captured.update(params)
    )
    plaintext = "buddy: hi\nchild: hi back"
    _, uri = _put(s3_store, "tenant-A", "sess-1", plaintext, learner_id="child-7")
    assert uri == f"s3://{BUCKET}/tenants/tenant-A/speech-buddy/transcripts/sess-1.json"

    # KMS at rest + S3-verified upload checksum, both from the same digest.
    assert captured["ServerSideEncryption"] == "aws:kms"
    assert captured["SSEKMSKeyId"] == KMS_KEY_ID
    digest = hashlib.sha256(captured["Body"]).digest()
    assert captured["ChecksumSHA256"] == base64.b64encode(digest).decode("ascii")
    assert captured["Metadata"]["sha256"] == digest.hex()
    assert captured["Metadata"]["learner-id-hash"] == hash_learner_id("child-7")

    # The stored object is SSE-KMS'd and decrypts back to the plaintext.
    head = s3_store._s3.head_object(
        Bucket=BUCKET, Key="tenants/tenant-A/speech-buddy/transcripts/sess-1.json"
    )
    assert head["ServerSideEncryption"] == "aws:kms"
    assert head["SSEKMSKeyId"] == KMS_KEY_ID
    fetched = s3_store.get(tenant_id="tenant-A", session_id="sess-1")
    assert fetched is not None
    assert decrypt_transcript(fetched) == plaintext

    # Cross-tenant read must NOT succeed; unknown session is None.
    assert s3_store.get(tenant_id="tenant-B", session_id="sess-1") is None
    assert s3_store.get(tenant_id="tenant-A", session_id="nope") is None


def test_get_detects_checksum_mismatch(s3_store):
    _, _ = _put(s3_store, "tenant-A", "sess-1", "original words")
    key = "tenants/tenant-A/speech-buddy/transcripts/sess-1.json"
    # Tamper: overwrite the body while keeping a stale recorded digest.
    stale = s3_store._s3.head_object(Bucket=BUCKET, Key=key)["Metadata"]["sha256"]
    s3_store._s3.put_object(
        Bucket=BUCKET, Key=key, Body=b'{"tenant_id":"tenant-A"}', Metadata={"sha256": stale}
    )
    with pytest.raises(TranscriptIntegrityError, match=r"sess-1.json.*SHA-256"):
        s3_store.get(tenant_id="tenant-A", session_id="sess-1")
    with pytest.raises(TranscriptIntegrityError):
        s3_store.dsar_export(tenant_id="tenant-A")


def test_get_detects_missing_integrity_metadata(s3_store):
    key = "tenants/tenant-A/speech-buddy/transcripts/sess-1.json"
    s3_store._s3.put_object(Bucket=BUCKET, Key=key, Body=b'{"tenant_id":"tenant-A"}')
    with pytest.raises(TranscriptIntegrityError):
        s3_store.get(tenant_id="tenant-A", session_id="sess-1")


def test_ids_are_validated_against_key_injection(s3_store):
    enc = encrypt_transcript("tenant-A", "hi")
    with pytest.raises(ValueError, match="session_id"):
        s3_store.put(session_id="../../other.json", transcript=enc)
    with pytest.raises(ValueError, match="tenant_id"):
        s3_store.get(tenant_id="tenant-A/speech-buddy", session_id="sess-1")
    with pytest.raises(ValueError, match="session_prefix"):
        s3_store.dsar_export(tenant_id="tenant-A", session_prefix="a/b")


# ── deletion ──────────────────────────────────────────────────────────────────


def test_delete_is_versioned_and_verified_delete_purges_all_versions(s3_store):
    _put(s3_store, "tenant-A", "sess-1", "v1")
    _put(s3_store, "tenant-A", "sess-1", "v2")  # second version
    key = "tenants/tenant-A/speech-buddy/transcripts/sess-1.json"

    # Plain delete: delete marker only — versions survive.
    s3_store.delete(tenant_id="tenant-A", session_id="sess-1")
    assert s3_store.get(tenant_id="tenant-A", session_id="sess-1") is None
    versions = s3_store._s3.list_object_versions(Bucket=BUCKET, Prefix=key)
    assert len(versions.get("Versions", [])) == 2
    assert len(versions.get("DeleteMarkers", [])) == 1

    # Verified delete: every version + marker gone, key unretrievable.
    result = s3_store.verified_delete(tenant_id="tenant-A", session_id="sess-1")
    assert result["verified"] is True
    assert result["versionsDeleted"] == 3
    after = s3_store._s3.list_object_versions(Bucket=BUCKET, Prefix=key)
    assert after.get("Versions", []) == [] and after.get("DeleteMarkers", []) == []
    assert s3_store.get(tenant_id="tenant-A", session_id="sess-1") is None


def test_verified_delete_reports_existed_and_is_idempotent(s3_store):
    _put(s3_store, "tenant-A", "sess-1", "words")
    first = s3_store.verified_delete(tenant_id="tenant-A", session_id="sess-1")
    assert first["existed"] is True and first["verified"] is True
    again = s3_store.verified_delete(tenant_id="tenant-A", session_id="sess-1")
    assert again["existed"] is False and again["verified"] is True
    assert again["versionsDeleted"] == 0


def test_verified_delete_on_unversioned_bucket(monkeypatch):
    _clear_env_markers(monkeypatch)
    monkeypatch.setenv("AWS_DEFAULT_REGION", "us-east-1")
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "testing")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "testing")
    with mock_aws():
        boto3.client("s3", region_name="us-east-1").create_bucket(Bucket="plain-bucket")
        store = S3TranscriptStore(bucket="plain-bucket", kms_key_id=KMS_KEY_ID)
        _put(store, "tenant-A", "sess-1", "words")
        result = store.verified_delete(tenant_id="tenant-A", session_id="sess-1")
        assert result["verified"] is True and result["existed"] is True
        assert store.get(tenant_id="tenant-A", session_id="sess-1") is None


# ── DSAR export + tenant/learner scoping ─────────────────────────────────────


def test_dsar_export_contents_and_tenant_scoping(s3_store):
    enc_a1, _ = _put(s3_store, "tenant-A", "sess-1", "a one", learner_id="child-1")
    enc_a2, _ = _put(s3_store, "tenant-A", "sess-2", "a two", learner_id="child-2")
    _put(s3_store, "tenant-B", "sess-3", "b three", learner_id="child-3")

    items = s3_store.dsar_export(tenant_id="tenant-A")
    assert [i["session_id"] for i in items] == ["sess-1", "sess-2"]
    for item in items:
        # No cross-tenant leakage in listed keys, ciphertext envelope intact,
        # digest matches the stored bytes.
        assert item["key"].startswith("tenants/tenant-A/")
        assert item["transcript"]["tenant_id"] == "tenant-A"
        payload = json.dumps(item["transcript"], separators=(",", ":")).encode("utf-8")
        assert item["sha256"] == hashlib.sha256(payload).hexdigest()
    assert items[0]["transcript"]["ciphertext"] == enc_a1.ciphertext_b64
    assert items[1]["transcript"]["ciphertext"] == enc_a2.ciphertext_b64

    # Learner scope: only child-1's sessions; unattributed objects excluded.
    _put(s3_store, "tenant-A", "sess-4", "no learner metadata")
    by_learner = s3_store.dsar_export(tenant_id="tenant-A", learner_id="child-1")
    assert [i["session_id"] for i in by_learner] == ["sess-1"]
    # Session-prefix scope.
    by_prefix = s3_store.dsar_export(tenant_id="tenant-A", session_prefix="sess-2")
    assert [i["session_id"] for i in by_prefix] == ["sess-2"]
    # Other tenants stay isolated.
    assert [i["session_id"] for i in s3_store.dsar_export(tenant_id="tenant-B")] == ["sess-3"]
    assert s3_store.dsar_export(tenant_id="tenant-C") == []


def test_list_session_ids_scopes_by_tenant_and_learner(s3_store):
    _put(s3_store, "tenant-A", "sess-1", "one", learner_id="child-1")
    _put(s3_store, "tenant-A", "sess-1-state", "state", learner_id="child-1")
    _put(s3_store, "tenant-A", "sess-2", "two", learner_id="child-2")
    _put(s3_store, "tenant-B", "sess-9", "other tenant", learner_id="child-1")
    assert sorted(s3_store.list_session_ids(tenant_id="tenant-A", learner_id="child-1")) == [
        "sess-1",
        "sess-1-state",
    ]
    assert sorted(s3_store.list_session_ids(tenant_id="tenant-A")) == [
        "sess-1",
        "sess-1-state",
        "sess-2",
    ]


# ── boot policy: get_default_store per environment ───────────────────────────


def _fresh_default_store(monkeypatch):
    monkeypatch.setattr(ts, "_default_store", None)


@pytest.mark.parametrize("var,value", [("NODE_ENV", "production"), ("ENV", "production"),
                                       ("AIVO_ENV", "production"), ("NODE_ENV", "staging"),
                                       ("ENV", "staging"), ("AIVO_ENV", "staging")])
def test_production_and_staging_require_s3_backend(monkeypatch, var, value):
    _fresh_default_store(monkeypatch)
    _clear_env_markers(monkeypatch)
    monkeypatch.delenv("SPEECH_BUDDY_TRANSCRIPT_BUCKET", raising=False)
    monkeypatch.delenv("SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID", raising=False)
    monkeypatch.setenv(var, value)
    with pytest.raises(RuntimeError, match=r"S3 \+ KMS object store"):
        ts.get_default_store()


def test_production_with_transcript_dir_still_refuses_file_fallback(monkeypatch, tmp_path):
    _fresh_default_store(monkeypatch)
    _clear_env_markers(monkeypatch)
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.setenv("SPEECH_BUDDY_TRANSCRIPT_DIR", str(tmp_path))
    monkeypatch.delenv("SPEECH_BUDDY_TRANSCRIPT_BUCKET", raising=False)
    monkeypatch.delenv("SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID", raising=False)
    with pytest.raises(RuntimeError, match="SPEECH_BUDDY_TRANSCRIPT_DIR is ignored"):
        ts.get_default_store()


def test_staging_with_transcript_dir_still_refuses_file_fallback(monkeypatch, tmp_path):
    _fresh_default_store(monkeypatch)
    _clear_env_markers(monkeypatch)
    monkeypatch.setenv("ENV", "staging")
    monkeypatch.setenv("SPEECH_BUDDY_TRANSCRIPT_DIR", str(tmp_path))
    monkeypatch.delenv("SPEECH_BUDDY_TRANSCRIPT_BUCKET", raising=False)
    monkeypatch.delenv("SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID", raising=False)
    with pytest.raises(RuntimeError, match="staging"):
        ts.get_default_store()


def test_production_missing_kms_key_refuses(monkeypatch):
    _fresh_default_store(monkeypatch)
    _clear_env_markers(monkeypatch)
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.setenv("SPEECH_BUDDY_TRANSCRIPT_BUCKET", BUCKET)
    monkeypatch.delenv("SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID", raising=False)
    with pytest.raises(RuntimeError, match="SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID"):
        ts.get_default_store()


def test_production_with_bucket_and_kms_selects_s3_store(monkeypatch):
    _fresh_default_store(monkeypatch)
    _clear_env_markers(monkeypatch)
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.setenv("AWS_DEFAULT_REGION", "us-east-1")
    monkeypatch.setenv("SPEECH_BUDDY_TRANSCRIPT_BUCKET", BUCKET)
    monkeypatch.setenv("SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID", KMS_KEY_ID)
    store = ts.get_default_store()
    assert isinstance(store, S3TranscriptStore)
    assert store.bucket == BUCKET and store.kms_key_id == KMS_KEY_ID


def test_dev_default_is_still_the_file_store(monkeypatch, tmp_path):
    _fresh_default_store(monkeypatch)
    _clear_env_markers(monkeypatch)
    monkeypatch.delenv("SPEECH_BUDDY_TRANSCRIPT_BUCKET", raising=False)
    monkeypatch.delenv("SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID", raising=False)
    store = ts.get_default_store()
    assert isinstance(store, ts.FileTranscriptStore)
    # ...and the file store still round-trips in dev.
    dev_store = ts.FileTranscriptStore(root=tmp_path)
    enc = encrypt_transcript("tenant-A", "dev words")
    dev_store.put(session_id="sess-1", transcript=enc, learner_id="child-1")
    fetched = dev_store.get(tenant_id="tenant-A", session_id="sess-1")
    assert fetched is not None and decrypt_transcript(fetched) == "dev words"
    assert [i["session_id"] for i in dev_store.dsar_export(
        tenant_id="tenant-A", learner_id="child-1"
    )] == ["sess-1"]
    assert dev_store.verified_delete(tenant_id="tenant-A", session_id="sess-1")["verified"]


@pytest.mark.parametrize("env_value", ["production", "staging"])
def test_file_and_memory_stores_cannot_be_constructed_in_prod_like_envs(monkeypatch, env_value):
    _clear_env_markers(monkeypatch)
    monkeypatch.setenv("NODE_ENV", env_value)
    with pytest.raises(RuntimeError, match="FileTranscriptStore is not permitted"):
        ts.FileTranscriptStore()
    with pytest.raises(RuntimeError, match="InMemoryTranscriptStore is not permitted"):
        ts.InMemoryTranscriptStore()


# ── internal DSAR routes ──────────────────────────────────────────────────────


@pytest.fixture
def dsar_client(s3_store, monkeypatch):
    monkeypatch.delenv("INTERNAL_SERVICE_KEY", raising=False)
    previous = ts._default_store
    ts.set_default_store(s3_store)
    try:
        yield TestClient(app)
    finally:
        ts._default_store = previous


def test_export_endpoint_returns_manifest(dsar_client, s3_store):
    _put(s3_store, "tenant-A", "sess-1", "hello", learner_id="child-1")
    _put(s3_store, "tenant-A", "sess-2", "other learner", learner_id="child-2")
    _put(s3_store, "tenant-B", "sess-3", "other tenant", learner_id="child-1")

    res = dsar_client.post(
        "/internal/speech-buddy/transcripts/export",
        json={"tenantId": "tenant-A", "learnerId": "child-1"},
        headers={"x-internal-key": INTERNAL_KEY},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["counts"] == {"speech_transcripts": 1}
    (entry,) = body["bundle"]["transcripts"]
    assert entry["sessionId"] == "sess-1"
    assert entry["key"].startswith("tenants/tenant-A/")
    assert entry["sha256"]
    assert entry["transcript"]["tenant_id"] == "tenant-A"

    # subjectId (governance fan-out body) is an alias for learnerId.
    res2 = dsar_client.post(
        "/internal/speech-buddy/transcripts/export",
        json={"tenantId": "tenant-A", "subjectId": "child-1"},
        headers={"x-internal-key": INTERNAL_KEY},
    )
    assert res2.json()["counts"] == {"speech_transcripts": 1}


def test_export_endpoint_requires_internal_key(dsar_client):
    res = dsar_client.post(
        "/internal/speech-buddy/transcripts/export", json={"tenantId": "tenant-A"}
    )
    assert res.status_code == 401
    res = dsar_client.post(
        "/internal/speech-buddy/transcripts/export",
        json={"tenantId": "tenant-A"},
        headers={"x-internal-key": "wrong"},
    )
    assert res.status_code == 401


def test_delete_endpoint_by_session_ids_covers_state_snapshots(dsar_client, s3_store):
    _put(s3_store, "tenant-A", "sess-1", "words", learner_id="child-1")
    _put(s3_store, "tenant-A", "sess-1-state", "state snapshot", learner_id="child-1")
    res = dsar_client.post(
        "/internal/speech-buddy/transcripts/delete",
        json={"tenantId": "tenant-A", "sessionIds": ["sess-1"]},
        headers={"x-internal-key": INTERNAL_KEY},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["allVerified"] is True
    assert body["counts"] == {"speech_transcripts": 2}  # transcript + -state
    assert s3_store.get(tenant_id="tenant-A", session_id="sess-1") is None
    assert s3_store.get(tenant_id="tenant-A", session_id="sess-1-state") is None


def test_delete_endpoint_by_learner(dsar_client, s3_store):
    _put(s3_store, "tenant-A", "sess-1", "one", learner_id="child-1")
    _put(s3_store, "tenant-A", "sess-2", "two", learner_id="child-2")
    res = dsar_client.post(
        "/internal/speech-buddy/transcripts/delete",
        json={"tenantId": "tenant-A", "learnerId": "child-1"},
        headers={"x-internal-key": INTERNAL_KEY},
    )
    assert res.status_code == 200
    assert res.json()["counts"] == {"speech_transcripts": 1}
    assert s3_store.get(tenant_id="tenant-A", session_id="sess-1") is None
    # The other learner's transcript is untouched.
    assert s3_store.get(tenant_id="tenant-A", session_id="sess-2") is not None


def test_delete_endpoint_requires_scope(dsar_client):
    res = dsar_client.post(
        "/internal/speech-buddy/transcripts/delete",
        json={"tenantId": "tenant-A"},
        headers={"x-internal-key": INTERNAL_KEY},
    )
    assert res.status_code == 400


def test_verify_sha256_compares_encoded_bytes_in_constant_time(monkeypatch):
    """Round-one follow-up: the digest compare runs on encoded bytes.

    hmac.compare_digest on two str values raises TypeError when either holds
    a non-ASCII character, so a corrupted or tampered ``sha256`` metadata
    value crashed the read instead of failing integrity verification.
    """
    import hashlib
    import hmac as hmac_mod

    from ai_svc.speech_buddy import s3_transcript_store as mod

    body = b'{"tenant_id":"tenant-A"}'
    good = hashlib.sha256(body).hexdigest()
    seen: list[tuple[type, type]] = []
    real = hmac_mod.compare_digest

    def spy(a, b):
        seen.append((type(a), type(b)))
        return real(a, b)

    monkeypatch.setattr(mod.hmac, "compare_digest", spy)
    assert S3TranscriptStore._verify_sha256("k", body, good) == good
    assert seen == [(bytes, bytes)], "the compare is constant-time over bytes"

    for recorded in ("é" * 64, good[:-1] + "é", "\udcff" + good[1:], good.upper(), "", None):
        with pytest.raises(TranscriptIntegrityError, match="SHA-256"):
            S3TranscriptStore._verify_sha256("k", body, recorded)
