"""Auth tests for /api/ai/transcribe.

Run with: pytest services/ai-svc/tests/test_transcribe_auth.py -v
"""

from __future__ import annotations

import base64
import datetime as dt

import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from ai_svc import auth as auth_module
from ai_svc.main import app

VALID_AUDIO_B64 = base64.b64encode(b"\x00" * 32).decode()
ENDPOINT = "/api/ai/transcribe"


@pytest.fixture
def rsa_keys():
    priv = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pub_pem = priv.public_key().public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    priv_pem = priv.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )
    return priv_pem, pub_pem, priv.public_key()


@pytest.fixture
def stub_public_key(rsa_keys, monkeypatch):
    _, _, pub_key_obj = rsa_keys
    monkeypatch.setattr(auth_module, "_cached_public_key", pub_key_obj)
    monkeypatch.setattr(auth_module, "_cached_at", 9_999_999_999.0)
    yield pub_key_obj


def _sign(priv_pem: bytes, claims: dict) -> str:
    now = dt.datetime.now(dt.UTC)
    payload = {
        "sub": "user-123",
        "email": "kid@example.com",
        "role": "LEARNER",
        "iat": int(now.timestamp()),
        "exp": int((now + dt.timedelta(minutes=15)).timestamp()),
        "iss": "aivo:identity-svc",
        **claims,
    }
    return jwt.encode(payload, priv_pem, algorithm="RS256")


def test_transcribe_rejects_missing_token():
    client = TestClient(app)
    res = client.post(ENDPOINT, json={"audio_base64": VALID_AUDIO_B64, "mime_type": "audio/webm"})
    assert res.status_code == 401
    assert "WWW-Authenticate" in res.headers


def test_transcribe_rejects_malformed_token(stub_public_key):
    client = TestClient(app)
    res = client.post(
        ENDPOINT,
        headers={"Authorization": "Bearer not.a.real.jwt"},
        json={"audio_base64": VALID_AUDIO_B64, "mime_type": "audio/webm"},
    )
    assert res.status_code == 401


def test_transcribe_rejects_expired_token(rsa_keys, stub_public_key):
    priv_pem, _, _ = rsa_keys
    now = dt.datetime.now(dt.UTC)
    expired = jwt.encode(
        {
            "sub": "user-123",
            "iat": int((now - dt.timedelta(hours=2)).timestamp()),
            "exp": int((now - dt.timedelta(hours=1)).timestamp()),
            "iss": "aivo:identity-svc",
        },
        priv_pem,
        algorithm="RS256",
    )
    client = TestClient(app)
    res = client.post(
        ENDPOINT,
        headers={"Authorization": f"Bearer {expired}"},
        json={"audio_base64": VALID_AUDIO_B64, "mime_type": "audio/webm"},
    )
    assert res.status_code == 401
    assert "expired" in res.json()["error"]["message"].lower()


def test_transcribe_rejects_wrong_issuer(rsa_keys, stub_public_key):
    priv_pem, _, _ = rsa_keys
    token = _sign(priv_pem, {"iss": "evil:other-issuer"})
    client = TestClient(app)
    res = client.post(
        ENDPOINT,
        headers={"Authorization": f"Bearer {token}"},
        json={"audio_base64": VALID_AUDIO_B64, "mime_type": "audio/webm"},
    )
    assert res.status_code == 401


def test_transcribe_passes_auth_with_valid_token(rsa_keys, stub_public_key, monkeypatch):
    """Valid token (with a tenant claim) should pass auth and reach the owned gateway. We
    stub the owned gateway call so the test doesn't hit the network — we only care
    that the route ran past auth and into the body of `transcribe`."""
    import ai_svc.routes.transcribe as transcribe_mod

    async def fake_atranscription(**_kwargs):
        from types import SimpleNamespace

        return SimpleNamespace(
            output=SimpleNamespace(text="hello world"), model="aivo-asr", duration_ms=1
        )

    monkeypatch.setattr("ai_svc.services.owned_media.invoke_owned_media", fake_atranscription)

    # Auth-focused fixture: explicit purpose/turn approval, separate from JWT auth.
    async def approved_capture(**context):
        assert context["session_id"] == "synthetic-session"
        assert context["turn_id"] == "synthetic-turn"
        assert context["generation"] == "synthetic-generation"
        assert context["authorization"].startswith("Bearer ")
        return {"allowed": True, "responseLanguage": "en-US"}

    monkeypatch.setattr(transcribe_mod, "require_capture_upload", approved_capture)

    priv_pem, _, _ = rsa_keys
    token = _sign(priv_pem, {"tenantId": "tenant-transcribe-test"})
    client = TestClient(app)
    res = client.post(
        ENDPOINT,
        headers={"Authorization": f"Bearer {token}"},
        json={
            "session_id": "synthetic-session",
            "turn_id": "synthetic-turn",
            "capture_generation": "synthetic-generation",
            "locale": "en-US",
            "audio_base64": VALID_AUDIO_B64,
            "mime_type": "audio/webm",
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["transcript"] == "hello world"

    checks = []

    async def approved_legacy_capture(**context):
        assert context["allow_legacy"] is True
        assert context["session_id"] is context["turn_id"] is context["generation"] is None
        assert context["authorization"].startswith("Bearer ")
        checks.append(context)
        return {"version": "speech-capture/legacy-v1", "allowed": True}

    monkeypatch.setattr(transcribe_mod, "require_capture_upload", approved_legacy_capture)
    legacy = client.post(
        ENDPOINT,
        headers={"Authorization": f"Bearer {token}"},
        json={"audio_base64": VALID_AUDIO_B64, "mime_type": "audio/webm", "locale": "en-US"},
    )
    assert legacy.status_code == 200, legacy.text
    assert legacy.json()["transcript"] == "hello world"
    assert len(checks) == 2  # Current consent checked before upload and after completion.


def test_transcribe_refuses_a_valid_token_without_a_tenant(rsa_keys, stub_public_key, monkeypatch):
    """CC-07 follow-up: a verified principal with NO tenant scope cannot be
    charged, so the audio never leaves the process (typed 403 envelope)."""

    calls: list[dict] = []

    async def fake_atranscription(**kwargs):
        calls.append(kwargs)
        raise AssertionError("provider must not be reached without a tenant")

    monkeypatch.setattr("ai_svc.services.owned_media.invoke_owned_media", fake_atranscription)

    priv_pem, _, _ = rsa_keys
    token = _sign(priv_pem, {})  # no tenantId claim
    client = TestClient(app)
    res = client.post(
        ENDPOINT,
        headers={"Authorization": f"Bearer {token}"},
        json={"audio_base64": VALID_AUDIO_B64, "mime_type": "audio/webm"},
    )
    assert res.status_code == 403, res.text
    err = res.json()["error"]
    assert err["code"] == "tenant-scope-violation"
    assert err["details"]["reason"] == "tenant-budget-required"
    assert calls == []


def test_transcribe_accepts_internal_service_with_tenant_header(monkeypatch):
    """Service-to-service path (speech-eval-svc): X-Internal-Auth +
    X-Internal-Service + X-Tenant-Id, the same credential the other internal
    ai-svc routes use. The asserted tenant is the one charged."""
    import ai_svc.routes.transcribe as transcribe_mod

    seen: list[dict] = []

    async def fake_atranscription(**kwargs):
        seen.append(kwargs)

        from types import SimpleNamespace

        return SimpleNamespace(
            output=SimpleNamespace(text="service hello"), model="aivo-asr", duration_ms=1
        )

    monkeypatch.setattr("ai_svc.services.owned_media.invoke_owned_media", fake_atranscription)

    # Auth-focused fixture: explicit purpose/turn approval, separate from JWT auth.
    async def approved_capture(**context):
        assert context["session_id"] == "synthetic-session"
        assert context["turn_id"] == "synthetic-turn"
        assert context["generation"] == "synthetic-generation"
        assert context["authorization"].startswith("Bearer ")
        return {"allowed": True, "responseLanguage": "en-US"}

    monkeypatch.setattr(transcribe_mod, "require_capture_upload", approved_capture)

    monkeypatch.delenv("INTERNAL_AI_TOKEN", raising=False)
    monkeypatch.setenv("NODE_ENV", "test")
    client = TestClient(app)
    res = client.post(
        ENDPOINT,
        headers={
            "X-Internal-Auth": "dev-tutor-svc-internal",
            "X-Internal-Service": "speech-eval-svc",
            "X-Tenant-Id": "tenant-speech-eval",
            "X-Aivo-Learner-Authorization": "Bearer synthetic-learner-credential",
        },
        json={
            "session_id": "synthetic-session",
            "turn_id": "synthetic-turn",
            "capture_generation": "synthetic-generation",
            "locale": "en-US",
            "audio_base64": VALID_AUDIO_B64,
            "mime_type": "audio/webm",
        },
    )
    assert res.status_code == 200, res.text
    assert res.json()["transcript"] == "service hello"
    assert seen and seen[0]["locale"] == "en"


def test_transcribe_internal_service_without_tenant_is_refused(monkeypatch):

    async def fake_atranscription(**_kwargs):
        raise AssertionError("provider must not be reached without a tenant")

    monkeypatch.setattr("ai_svc.services.owned_media.invoke_owned_media", fake_atranscription)
    monkeypatch.delenv("INTERNAL_AI_TOKEN", raising=False)
    monkeypatch.setenv("NODE_ENV", "test")
    client = TestClient(app)
    res = client.post(
        ENDPOINT,
        headers={"X-Internal-Auth": "dev-tutor-svc-internal", "X-Internal-Service": "x"},
        json={"audio_base64": VALID_AUDIO_B64, "mime_type": "audio/webm"},
    )
    assert res.status_code == 400, res.text
    assert res.json()["error"]["details"]["reason"] == "tenant-budget-required"


def test_transcribe_wrong_internal_token_never_falls_through_to_bearer(monkeypatch):
    """A presented-but-wrong service credential is a 401 — it must not degrade
    into the (absent) bearer path."""
    monkeypatch.delenv("INTERNAL_AI_TOKEN", raising=False)
    monkeypatch.setenv("NODE_ENV", "test")
    client = TestClient(app)
    res = client.post(
        ENDPOINT,
        headers={"X-Internal-Auth": "not-the-token", "X-Tenant-Id": "tenant-x"},
        json={"audio_base64": VALID_AUDIO_B64, "mime_type": "audio/webm"},
    )
    assert res.status_code == 401
