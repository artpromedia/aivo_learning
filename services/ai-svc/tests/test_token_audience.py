"""Access-token audience (red team 2026-11-04, SEC-2).

identity-svc stamps one plane audience on access tokens. ai-svc is called by
the platform admin console, so it accepts ``aivo:ai-svc``, ``aivo:customer``
and ``aivo:platform``. A token for another audience is refused; a token
without ``aud`` is accepted in ``accept`` mode (the default) and refused in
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

from ai_svc import auth as auth_module
from ai_svc.token_audience import (
    ACCEPTED_AUDIENCES,
    SERVICE_AUDIENCE,
    audience_mode,
    check_audience,
)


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


def _bearer(private_pem: bytes, **claims) -> HTTPAuthorizationCredentials:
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
    return HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)


def test_service_audience_is_the_service_directory():
    assert SERVICE_AUDIENCE == "aivo:ai-svc"
    assert ACCEPTED_AUDIENCES == ("aivo:ai-svc", "aivo:customer", "aivo:platform")


def test_wrong_audience_is_refused(private_pem):
    with pytest.raises(HTTPException) as exc:
        auth_module.require_auth(_bearer(private_pem, aud=["aivo:web", "aivo:tutor-svc"]))
    assert exc.value.status_code == 401
    # A token minted for another service is refused.
    with pytest.raises(HTTPException):
        auth_module.require_auth(_bearer(private_pem, aud="aivo:billing-svc"))


def test_right_audience_passes_in_both_modes(private_pem, monkeypatch):
    for mode in ("accept", "enforce"):
        monkeypatch.setenv("AIVO_JWT_AUDIENCE_MODE", mode)
        for aud in ("aivo:customer", "aivo:platform", "aivo:ai-svc", ["aivo:x-svc", "aivo:customer"]):
            assert auth_module.require_auth(_bearer(private_pem, aud=aud)).sub == "user-123"


def test_missing_audience_accepted_in_accept_mode_refused_in_enforce(private_pem, monkeypatch):
    assert auth_module.require_auth(_bearer(private_pem)).sub == "user-123"
    monkeypatch.setenv("AIVO_JWT_AUDIENCE_MODE", "enforce")
    with pytest.raises(HTTPException) as exc:
        auth_module.require_auth(_bearer(private_pem))
    assert exc.value.status_code == 401


def test_audience_mode_fails_closed_on_unknown_values():
    assert audience_mode({}) == "accept"
    assert audience_mode({"AIVO_JWT_AUDIENCE_MODE": "accept"}) == "accept"
    assert audience_mode({"AIVO_JWT_AUDIENCE_MODE": "enforce"}) == "enforce"
    assert audience_mode({"AIVO_JWT_AUDIENCE_MODE": "enforced"}) == "enforce"


def test_malformed_audience_is_refused():
    with pytest.raises(jwt.InvalidAudienceError):
        check_audience({"aud": 7}, mode="accept")
    with pytest.raises(jwt.InvalidAudienceError):
        check_audience({"aud": None}, mode="accept")
