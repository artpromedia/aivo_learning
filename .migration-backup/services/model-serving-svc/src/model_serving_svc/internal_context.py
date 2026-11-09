"""Verified internal context — production authentication for the gateway
(Prompt 03; implements the migration designed in Prompt 01's
PRODUCTION_AUTH_MIGRATION.md).

Every invocation must carry a VERIFIED internal context. A static shared
service token remains acceptable for LOCAL DEVELOPMENT only; in production
the gateway requires one of the approved modes:

    mtls                — mutual TLS with workload identity (the mesh
                          terminates and asserts the peer identity)
    mesh_identity       — service-mesh identity header signed by the mesh
    signed_assertion    — short-lived signed service JWT/PASETO with
                          audience, issuer, expiry and replay control

The assertion carries exactly the fields the charter names:

    requestId · tenantBoundary · role · authorizedLearnerScope · modelTask
    policyVersion · expiry · issuer · audience · nonce

Rules made structural here:

  * **Fail closed in production.** `AIVO_MODEL_AUTH_MODE=static` (or unset)
    is refused when the process is running in production — the mode is a
    deliberate operator choice, never a silent default.
  * **Replay control.** Every nonce is single-use within its validity
    window; a replayed assertion is rejected (`replay-detected`).
  * **No raw identity forwarded downstream.** `runtime_context()` derives
    only non-identifying values for the runtime: a tenant-scoped cache
    salt (HMAC of the tenant boundary under a SERVER-SIDE secret — never
    the tenant name/UUID/learner id itself) and coarse policy/task labels.
  * **No identifiers as metric labels.** `metric_labels()` returns only
    low-cardinality, non-identifying values.

Stdlib-only (hmac/hashlib/base64/json) so the gate has no new dependency.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import time
from dataclasses import dataclass, field
from typing import Any

AUTH_MODES: tuple[str, ...] = ("static", "mtls", "mesh_identity", "signed_assertion")

#: Modes acceptable for PRODUCTION traffic. `static` is deliberately absent.
PRODUCTION_AUTH_MODES: tuple[str, ...] = ("mtls", "mesh_identity", "signed_assertion")

#: Required claims in a service assertion.
REQUIRED_CLAIMS: tuple[str, ...] = (
    "requestId",
    "tenantBoundary",
    "role",
    "authorizedLearnerScope",
    "modelTask",
    "policyVersion",
    "exp",
    "iss",
    "aud",
    "nonce",
)

#: Maximum acceptable assertion lifetime. A long-lived "short-lived" token
#: is a bearer secret with extra steps.
MAX_ASSERTION_TTL_SECONDS = 300

DEFAULT_AUDIENCE = "model-serving-svc"

_B64_PAD_RE = re.compile(r"=+$")


class ContextRejected(Exception):
    """Fail-closed rejection; carries the machine-readable reasons."""

    def __init__(self, reasons: list[str]):
        super().__init__("internal context rejected: " + "; ".join(reasons))
        self.reasons = reasons


def auth_mode(env: dict[str, str] | None = None) -> str:
    source = env if env is not None else os.environ
    return (source.get("AIVO_MODEL_AUTH_MODE", "") or "static").strip().lower()


def is_production(env: dict[str, str] | None = None) -> bool:
    from model_serving_svc.config_validator import is_production as _is_production

    return _is_production(dict(env) if env is not None else None)


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


def _b64url_encode(raw: bytes) -> str:
    return _B64_PAD_RE.sub("", base64.urlsafe_b64encode(raw).decode("ascii"))


def _signing_keys(env: dict[str, str] | None = None) -> dict[str, str]:
    """`AIVO_SERVICE_ASSERTION_KEY_V<N>` → key. Empty = unverifiable."""
    source = dict(env) if env is not None else dict(os.environ)
    keys: dict[str, str] = {}
    for name, value in source.items():
        match = re.match(r"^AIVO_SERVICE_ASSERTION_KEY_V(\d+)$", name)
        if match and value:
            keys[match.group(1)] = value
    return keys


def mint_assertion(
    claims: dict[str, Any],
    key_version: str,
    key: str,
) -> str:
    """Mint a compact signed assertion (header.payload.signature).

    Provided so tests and the local development broker can produce real
    assertions; production assertions come from the platform identity
    broker using the same construction.
    """
    header = {"alg": "HS256", "typ": "AIVO-SVC", "kid": key_version}
    header_b64 = _b64url_encode(json.dumps(header, sort_keys=True, separators=(",", ":")).encode())
    payload_b64 = _b64url_encode(json.dumps(claims, sort_keys=True, separators=(",", ":")).encode())
    signing_input = f"{header_b64}.{payload_b64}".encode()
    mac = hmac.new(key.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header_b64}.{payload_b64}.{_b64url_encode(mac)}"


@dataclass
class ReplayGuard:
    """Single-use nonce tracking within the assertion validity window.

    In-process by design for this stage: each gateway replica enforces its
    own window, and the platform's shared cache backs it in production
    (the interface is the same call). A nonce is remembered until its
    assertion would have expired anyway, so the set stays bounded.
    """

    _seen: dict[str, float] = field(default_factory=dict)

    def check_and_record(self, nonce: str, expires_at: float, now: float) -> bool:
        """True when the nonce is fresh; False when it is a replay."""
        for key, deadline in list(self._seen.items()):
            if deadline <= now:
                del self._seen[key]
        if nonce in self._seen:
            return False
        self._seen[nonce] = expires_at
        return True


#: Process-wide guard; tests construct their own for isolation.
_REPLAY_GUARD = ReplayGuard()


@dataclass(frozen=True)
class InternalContext:
    """The verified call context. Never forwarded raw to a runtime."""

    request_id: str
    tenant_boundary: str
    role: str
    authorized_learner_scope: str
    model_task: str
    policy_version: str
    expiry: int
    issuer: str
    audience: str
    nonce: str
    auth_mode: str

    def cache_salt(self, env: dict[str, str] | None = None) -> str:
        """Unpredictable, tenant-scoped cache salt.

        HMAC of the tenant boundary under a SERVER-SIDE secret — the tenant
        name, tenant UUID, learner id or email is NEVER used directly, so a
        caller who knows a tenant identifier still cannot construct or
        collide another tenant's cache namespace.
        """
        source = dict(env) if env is not None else dict(os.environ)
        secret = source.get("AIVO_CACHE_SALT_SECRET", "").strip()
        if not secret:
            raise ContextRejected(
                [
                    "cache-salt-secret-unconfigured: AIVO_CACHE_SALT_SECRET is required "
                    "to derive tenant-scoped cache namespaces"
                ]
            )
        mac = hmac.new(
            secret.encode("utf-8"),
            f"aivo-cache-salt/v1/{self.tenant_boundary}".encode(),
            hashlib.sha256,
        )
        return mac.hexdigest()

    def runtime_context(self, env: dict[str, str] | None = None) -> dict[str, str]:
        """What the RUNTIME is allowed to see. No raw identity claims:
        no tenant id, no learner scope, no role, no issuer."""
        return {
            "requestId": self.request_id,
            "cacheSalt": self.cache_salt(env),
            "modelTask": self.model_task,
            "policyVersion": self.policy_version,
        }

    def metric_labels(self) -> dict[str, str]:
        """Low-cardinality, non-identifying labels only. Raw tenant,
        learner, email and school identifiers are never metric labels."""
        return {
            "model_task": self.model_task,
            "policy_version": self.policy_version,
            "role_class": "staff" if self.role in ("teacher", "admin", "counselor") else "learner",
            "auth_mode": self.auth_mode,
        }


def verify_assertion(
    token: str,
    env: dict[str, str] | None = None,
    now: float | None = None,
    replay_guard: ReplayGuard | None = None,
    expected_audience: str = DEFAULT_AUDIENCE,
) -> InternalContext:
    """Verify a signed service assertion. Raises :class:`ContextRejected`."""
    source = dict(env) if env is not None else dict(os.environ)
    current = time.time() if now is None else now
    guard = replay_guard if replay_guard is not None else _REPLAY_GUARD
    reasons: list[str] = []

    parts = token.split(".")
    if len(parts) != 3:
        raise ContextRejected(["malformed-assertion: expected header.payload.signature"])
    header_b64, payload_b64, signature_b64 = parts
    try:
        header = json.loads(_b64url_decode(header_b64))
        claims = json.loads(_b64url_decode(payload_b64))
    except (ValueError, json.JSONDecodeError):
        raise ContextRejected(["malformed-assertion: undecodable header or payload"]) from None
    if not isinstance(claims, dict) or not isinstance(header, dict):
        raise ContextRejected(["malformed-assertion: header and payload must be objects"])

    keys = _signing_keys(source)
    if not keys:
        raise ContextRejected(
            ["assertion-unverifiable: no AIVO_SERVICE_ASSERTION_KEY_V<N> configured"]
        )
    key_version = str(header.get("kid", ""))
    key = keys.get(key_version)
    if key is None:
        raise ContextRejected([f"unknown-key-version:{key_version!r}"])
    expected_mac = hmac.new(
        key.encode("utf-8"), f"{header_b64}.{payload_b64}".encode(), hashlib.sha256
    ).digest()
    if not hmac.compare_digest(_b64url_encode(expected_mac), signature_b64):
        raise ContextRejected(["signature-mismatch"])

    missing = [claim for claim in REQUIRED_CLAIMS if claim not in claims]
    if missing:
        raise ContextRejected([f"missing-claims:{','.join(sorted(missing))}"])

    expiry = claims.get("exp")
    if not isinstance(expiry, (int, float)):
        reasons.append("invalid:exp")
    elif expiry <= current:
        reasons.append("assertion-expired")
    else:
        issued = claims.get("iat")
        ttl = expiry - (issued if isinstance(issued, (int, float)) else current)
        if ttl > MAX_ASSERTION_TTL_SECONDS:
            reasons.append(f"assertion-ttl-too-long:{int(ttl)}s>{MAX_ASSERTION_TTL_SECONDS}s")
    if claims.get("aud") != expected_audience:
        reasons.append(f"audience-mismatch:{claims.get('aud')!r}")
    expected_issuer = source.get("AIVO_SERVICE_ASSERTION_ISSUER", "").strip()
    if expected_issuer and claims.get("iss") != expected_issuer:
        reasons.append(f"issuer-not-allowed:{claims.get('iss')!r}")
    for claim in ("requestId", "tenantBoundary", "role", "modelTask", "policyVersion", "nonce"):
        value = claims.get(claim)
        if not isinstance(value, str) or not value.strip():
            reasons.append(f"invalid:{claim}")
    if reasons:
        raise ContextRejected(reasons)

    assert isinstance(expiry, (int, float))  # guarded above
    if not guard.check_and_record(str(claims["nonce"]), float(expiry), current):
        raise ContextRejected(["replay-detected: this assertion nonce was already used"])

    return InternalContext(
        request_id=str(claims["requestId"]),
        tenant_boundary=str(claims["tenantBoundary"]),
        role=str(claims["role"]),
        authorized_learner_scope=str(claims["authorizedLearnerScope"]),
        model_task=str(claims["modelTask"]),
        policy_version=str(claims["policyVersion"]),
        expiry=int(expiry),
        issuer=str(claims["iss"]),
        audience=str(claims["aud"]),
        nonce=str(claims["nonce"]),
        auth_mode="signed_assertion",
    )


def verify_peer_identity_header(
    peer_identity: str | None,
    env: dict[str, str] | None = None,
) -> str:
    """mTLS / mesh mode: the mesh terminates TLS and asserts the peer.

    The gateway trusts this header ONLY when the operator has declared the
    corresponding auth mode AND the peer is on the allowed-caller list —
    otherwise any client that can reach the port could set it.
    """
    source = dict(env) if env is not None else dict(os.environ)
    if not peer_identity or not peer_identity.strip():
        raise ContextRejected(["missing-peer-identity: mesh/mTLS mode requires a verified peer"])
    allowed = {
        entry.strip()
        for entry in source.get("AIVO_MODEL_ALLOWED_CALLERS", "").split(",")
        if entry.strip()
    }
    if not allowed:
        raise ContextRejected(
            [
                "allowed-callers-unconfigured: AIVO_MODEL_ALLOWED_CALLERS is required "
                "for mtls/mesh_identity mode"
            ]
        )
    if peer_identity.strip() not in allowed:
        raise ContextRejected([f"peer-not-allowed:{peer_identity.strip()!r}"])
    return peer_identity.strip()


def require_internal_context(
    *,
    assertion: str | None,
    peer_identity: str | None,
    static_token: str | None,
    env: dict[str, str] | None = None,
    now: float | None = None,
    replay_guard: ReplayGuard | None = None,
) -> InternalContext | None:
    """The gateway's single entry point for production authentication.

    Returns a verified :class:`InternalContext` in an assertion/mesh mode.
    Returns ``None`` in ``static`` mode (development), where the caller
    falls back to the legacy shared-token check — and that mode is REFUSED
    in production.
    """
    source = dict(env) if env is not None else dict(os.environ)
    mode = auth_mode(source)
    if mode not in AUTH_MODES:
        raise ContextRejected([f"unknown-auth-mode:{mode!r}"])

    if mode == "static":
        if is_production(source):
            raise ContextRejected(
                [
                    "static-token-refused-in-production: set AIVO_MODEL_AUTH_MODE to "
                    "mtls, mesh_identity or signed_assertion (see "
                    "docs/aivo-model-program/PRODUCTION_AUTH_MIGRATION.md)"
                ]
            )
        return None  # development: legacy shared-token path

    if mode == "signed_assertion":
        if not assertion:
            raise ContextRejected(["missing-assertion: signed_assertion mode requires one"])
        return verify_assertion(assertion, source, now, replay_guard)

    # mtls / mesh_identity: the peer is verified by the mesh, and the
    # assertion still carries the CALL context (tenant, scope, task).
    verify_peer_identity_header(peer_identity, source)
    if not assertion:
        raise ContextRejected(
            [
                "missing-assertion: the verified peer establishes WHO calls; the "
                "assertion still carries the tenant/scope/task context"
            ]
        )
    context = verify_assertion(assertion, source, now, replay_guard)
    return InternalContext(**{**context.__dict__, "auth_mode": mode})
