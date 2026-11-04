"""Access-token audience (red team 2026-11-04, SEC-2).

identity-svc stamps ``aud`` on access tokens; mastery-svc requires
``aivo:mastery-svc``. A token for another audience is refused; a token without
``aud`` is accepted in ``accept`` mode (the default) and refused in
``enforce`` mode.
"""

from __future__ import annotations

import datetime as dt

import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

from mastery_svc import auth as auth_module
from mastery_svc.token_audience import SERVICE_AUDIENCE, audience_mode

CUSTOMER_AUDIENCES = ["aivo:web", "aivo:mastery-svc", "aivo:tutor-svc"]


@pytest.fixture
def private_pem(monkeypatch):
    priv = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    monkeypatch.setattr(auth_module, "_cached_public_key", priv.public_key())
    monkeypatch.setattr(auth_module, "_cached_at", 9_999_999_999.0)
    monkeypatch.delenv("AIVO_JWT_AUDIENCE_MODE", raising=False)
    return priv.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )


def _auth(private_pem: bytes, **claims):
    now = dt.datetime.now(dt.UTC)
    payload = {
        "sub": "user-123",
        "role": "PARENT",
        "tenantId": "t1",
        "iat": int(now.timestamp()),
        "exp": int((now + dt.timedelta(minutes=15)).timestamp()),
        "iss": "aivo:identity-svc",
        **claims,
    }
    token = jwt.encode(payload, private_pem, algorithm="RS256")
    return auth_module.require_auth(
        HTTPAuthorizationCredentials(scheme="Bearer", credentials=token), x_service_token=None
    )


def test_service_audience_is_the_service_directory():
    assert SERVICE_AUDIENCE == "aivo:mastery-svc"


def test_wrong_audience_is_refused(private_pem):
    with pytest.raises(HTTPException) as exc:
        _auth(private_pem, aud=["aivo:web", "aivo:tutor-svc"])
    assert exc.value.status_code == 401


def test_right_audience_passes_in_both_modes(private_pem, monkeypatch):
    for mode in ("accept", "enforce"):
        monkeypatch.setenv("AIVO_JWT_AUDIENCE_MODE", mode)
        assert _auth(private_pem, aud=CUSTOMER_AUDIENCES).sub == "user-123"


def test_missing_audience_accepted_in_accept_mode_refused_in_enforce(private_pem, monkeypatch):
    assert _auth(private_pem).sub == "user-123"
    monkeypatch.setenv("AIVO_JWT_AUDIENCE_MODE", "enforce")
    with pytest.raises(HTTPException) as exc:
        _auth(private_pem)
    assert exc.value.status_code == 401


def test_audience_mode_fails_closed_on_unknown_values():
    assert audience_mode({}) == "accept"
    assert audience_mode({"AIVO_JWT_AUDIENCE_MODE": "enforce"}) == "enforce"
    assert audience_mode({"AIVO_JWT_AUDIENCE_MODE": "bogus"}) == "enforce"
