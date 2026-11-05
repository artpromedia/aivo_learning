"""Access-token audience (red team 2026-11-04, SEC-2).

identity-svc stamps one plane audience on access tokens. curriculum-svc is
not called by the platform admin console, so it accepts
``aivo:curriculum-svc`` and ``aivo:customer`` only: a platform-plane token,
or a token for another service, is refused; a token without ``aud`` is
accepted in ``accept`` mode (the default) and refused in ``enforce`` mode.
An explicit ``JWT_AUDIENCE`` keeps its strict meaning.
"""
from __future__ import annotations

import pytest

from curriculum_svc import jwt_verifier
from curriculum_svc.token_audience import ACCEPTED_AUDIENCES, SERVICE_AUDIENCE, audience_mode


@pytest.fixture(autouse=True)
def _clean_env(monkeypatch, jwt_public_key_env):
    monkeypatch.delenv("AIVO_JWT_AUDIENCE_MODE", raising=False)
    monkeypatch.delenv("JWT_AUDIENCE", raising=False)


def test_service_audience_is_the_service_directory():
    assert SERVICE_AUDIENCE == "aivo:curriculum-svc"
    assert ACCEPTED_AUDIENCES == ("aivo:curriculum-svc", "aivo:customer")


def test_wrong_audience_is_refused(sign_token):
    with pytest.raises(jwt_verifier.JWTVerificationError, match="audience"):
        jwt_verifier.verify(sign_token({"aud": ["aivo:web", "aivo:tutor-svc"]}))
    # A token minted for another service is refused.
    with pytest.raises(jwt_verifier.JWTVerificationError):
        jwt_verifier.verify(sign_token({"aud": "aivo:billing-svc"}))


def test_platform_plane_token_is_refused(sign_token, monkeypatch):
    for mode in ("accept", "enforce"):
        monkeypatch.setenv("AIVO_JWT_AUDIENCE_MODE", mode)
        with pytest.raises(jwt_verifier.JWTVerificationError, match="audience"):
            jwt_verifier.verify(sign_token({"aud": "aivo:platform"}))


def test_right_audience_passes_in_both_modes(sign_token, monkeypatch):
    for mode in ("accept", "enforce"):
        monkeypatch.setenv("AIVO_JWT_AUDIENCE_MODE", mode)
        for aud in ("aivo:customer", "aivo:curriculum-svc", ["aivo:x-svc", "aivo:customer"]):
            assert jwt_verifier.verify(sign_token({"aud": aud})).sub == "user-123"


def test_missing_audience_accepted_in_accept_mode_refused_in_enforce(sign_token, monkeypatch):
    assert jwt_verifier.verify(sign_token()).sub == "user-123"
    monkeypatch.setenv("AIVO_JWT_AUDIENCE_MODE", "enforce")
    with pytest.raises(jwt_verifier.JWTVerificationError, match="no audience"):
        jwt_verifier.verify(sign_token())


def test_explicit_jwt_audience_is_still_strict(sign_token, monkeypatch):
    monkeypatch.setenv("JWT_AUDIENCE", "curriculum-svc")
    assert jwt_verifier.verify(sign_token({"aud": "curriculum-svc"})).sub == "user-123"
    with pytest.raises(jwt_verifier.JWTVerificationError):
        jwt_verifier.verify(sign_token())


def test_audience_mode_fails_closed_on_unknown_values():
    assert audience_mode({}) == "accept"
    assert audience_mode({"AIVO_JWT_AUDIENCE_MODE": "enforce"}) == "enforce"
    assert audience_mode({"AIVO_JWT_AUDIENCE_MODE": "strict"}) == "enforce"
