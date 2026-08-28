"""Verified-internal-context + adversarial auth tests (Prompt 03, WS3)."""
from __future__ import annotations

import time

import pytest

from model_serving_svc.internal_context import (
    DEFAULT_AUDIENCE,
    ContextRejected,
    InternalContext,
    ReplayGuard,
    mint_assertion,
    require_internal_context,
    verify_assertion,
)

KEY_ENV = {
    "AIVO_SERVICE_ASSERTION_KEY_V1": "test-assertion-key",
    "AIVO_SERVICE_ASSERTION_ISSUER": "aivo-identity-broker",
    "AIVO_CACHE_SALT_SECRET": "server-side-cache-secret",
}


def _claims(**overrides):
    now = int(time.time())
    claims = {
        "requestId": "req-1",
        "tenantBoundary": "tenant-acme",
        "role": "learner",
        "authorizedLearnerScope": "learner-42",
        "modelTask": "tutor",
        "policyVersion": "policy-1",
        "iat": now,
        "exp": now + 120,
        "iss": "aivo-identity-broker",
        "aud": DEFAULT_AUDIENCE,
        "nonce": "nonce-unique-1",
    }
    claims.update(overrides)
    return claims


def _token(env=KEY_ENV, **overrides):
    return mint_assertion(_claims(**overrides), "1", env["AIVO_SERVICE_ASSERTION_KEY_V1"])


def test_valid_signed_assertion_is_accepted():
    ctx = verify_assertion(_token(), env=KEY_ENV, replay_guard=ReplayGuard())
    assert isinstance(ctx, InternalContext)
    assert ctx.tenant_boundary == "tenant-acme"
    assert ctx.auth_mode == "signed_assertion"


def test_forged_tenant_context_is_rejected():
    # Signed with a different key than the gateway trusts.
    forged = mint_assertion(_claims(tenantBoundary="tenant-evil"), "1", "attacker-key")
    with pytest.raises(ContextRejected, match="signature-mismatch"):
        verify_assertion(forged, env=KEY_ENV, replay_guard=ReplayGuard())


def test_replayed_assertion_is_rejected():
    guard = ReplayGuard()
    token = _token()
    verify_assertion(token, env=KEY_ENV, replay_guard=guard)
    with pytest.raises(ContextRejected, match="replay-detected"):
        verify_assertion(token, env=KEY_ENV, replay_guard=guard)


def test_expired_assertion_is_rejected():
    now = int(time.time())
    with pytest.raises(ContextRejected, match="assertion-expired"):
        verify_assertion(_token(iat=now - 600, exp=now - 300), env=KEY_ENV, replay_guard=ReplayGuard())


def test_overlong_ttl_is_rejected():
    now = int(time.time())
    with pytest.raises(ContextRejected, match="ttl-too-long"):
        verify_assertion(_token(iat=now, exp=now + 3600), env=KEY_ENV, replay_guard=ReplayGuard())


def test_audience_and_issuer_are_enforced():
    with pytest.raises(ContextRejected, match="audience-mismatch"):
        verify_assertion(_token(aud="some-other-svc"), env=KEY_ENV, replay_guard=ReplayGuard())
    with pytest.raises(ContextRejected, match="issuer-not-allowed"):
        verify_assertion(_token(iss="rogue-issuer"), env=KEY_ENV, replay_guard=ReplayGuard())


def test_missing_claims_are_rejected():
    now = int(time.time())
    claims = _claims()
    del claims["tenantBoundary"]
    token = mint_assertion(claims, "1", KEY_ENV["AIVO_SERVICE_ASSERTION_KEY_V1"])
    with pytest.raises(ContextRejected, match="missing-claims"):
        verify_assertion(token, env=KEY_ENV, replay_guard=ReplayGuard())
    assert now  # keep flake-free timing reference


def test_static_mode_refused_in_production():
    env = {"AIVO_MODEL_AUTH_MODE": "static", "AIVO_ENV": "production"}
    with pytest.raises(ContextRejected, match="static-token-refused-in-production"):
        require_internal_context(assertion=None, peer_identity=None, static_token="x", env=env)


def test_static_mode_allowed_in_development_returns_none():
    env = {"AIVO_MODEL_AUTH_MODE": "static", "AIVO_ENV": "development"}
    assert require_internal_context(assertion=None, peer_identity=None, static_token="x", env=env) is None


def test_mesh_mode_requires_allowed_peer_and_assertion():
    env = {
        **KEY_ENV,
        "AIVO_MODEL_AUTH_MODE": "mesh_identity",
        "AIVO_MODEL_ALLOWED_CALLERS": "ai-svc,learning-svc",
    }
    with pytest.raises(ContextRejected, match="peer-not-allowed"):
        require_internal_context(
            assertion=_token(), peer_identity="attacker-svc", static_token=None, env=env,
            replay_guard=ReplayGuard(),
        )
    ctx = require_internal_context(
        assertion=_token(), peer_identity="ai-svc", static_token=None, env=env,
        replay_guard=ReplayGuard(),
    )
    assert ctx is not None and ctx.auth_mode == "mesh_identity"


def test_cache_salt_is_unpredictable_and_tenant_scoped():
    ctx_a = verify_assertion(_token(tenantBoundary="tenant-a", nonce="n-a"), env=KEY_ENV, replay_guard=ReplayGuard())
    ctx_b = verify_assertion(_token(tenantBoundary="tenant-b", nonce="n-b"), env=KEY_ENV, replay_guard=ReplayGuard())
    salt_a = ctx_a.cache_salt(KEY_ENV)
    salt_b = ctx_b.cache_salt(KEY_ENV)
    assert salt_a != salt_b
    # The salt is NOT the tenant name/uuid and not a bare hash of it.
    import hashlib

    assert "tenant-a" not in salt_a
    assert salt_a != hashlib.sha256(b"tenant-a").hexdigest()


def test_cache_salt_requires_server_side_secret():
    ctx = verify_assertion(_token(), env=KEY_ENV, replay_guard=ReplayGuard())
    with pytest.raises(ContextRejected, match="cache-salt-secret-unconfigured"):
        ctx.cache_salt({})


def test_runtime_context_carries_no_raw_identity():
    ctx = verify_assertion(_token(), env=KEY_ENV, replay_guard=ReplayGuard())
    runtime = ctx.runtime_context(KEY_ENV)
    blob = str(runtime).lower()
    for leaked in ("tenant-acme", "learner-42", "aivo-identity-broker", "learner"):
        assert leaked not in blob or leaked == "learner"  # role name never forwarded
    assert set(runtime) == {"requestId", "cacheSalt", "modelTask", "policyVersion"}


def test_metric_labels_are_non_identifying():
    ctx = verify_assertion(_token(role="teacher"), env=KEY_ENV, replay_guard=ReplayGuard())
    labels = ctx.metric_labels()
    assert labels["role_class"] == "staff"
    assert "tenant-acme" not in str(labels)
