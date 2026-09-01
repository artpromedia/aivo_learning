"""Fixture key generation + JWS signing for the workload-identity tests.

TEST ONLY. The gateway never signs anything (jws_verify.py verifies only);
this kit stands in for the Kubernetes API server / CI OIDC issuer / SPIRE
that mint real assertions in a cluster. Keys are generated per test session
(RSA-2048 via Miller-Rabin, P-256 via a random scalar) — no key material is
ever committed.

The RSA and EC arithmetic here is intentionally independent of the
verifier's internals (only the public curve constants and point
multiplication are shared) so a shared bug cannot make a wrong signature
verify. `tests/test_workload_identity.py` additionally checks the verifier
against OpenSSL-produced signatures.
"""

from __future__ import annotations

import hashlib
import json
import secrets
import time
import uuid
from dataclasses import dataclass
from typing import Any

from model_serving_svc.jws_verify import P256_CURVE, b64url_encode, p256_point_multiply

K8S_ISSUER = "https://kubernetes.default.svc.cluster.local"
CI_ISSUER = "https://token.actions.githubusercontent.com"

# RFC 8017 §9.2 note 1 — SHA-256 DigestInfo prefix (duplicated on purpose).
_SHA256_DIGEST_INFO = bytes.fromhex("3031300d060960864801650304020105000420")

_SMALL_PRIMES = (
    3,
    5,
    7,
    11,
    13,
    17,
    19,
    23,
    29,
    31,
    37,
    41,
    43,
    47,
    53,
    59,
    61,
    67,
    71,
    73,
    79,
    83,
    89,
    97,
)


def _is_probable_prime(candidate: int, rounds: int = 32) -> bool:
    if candidate < 4:
        return candidate in (2, 3)
    if candidate % 2 == 0:
        return False
    for prime in _SMALL_PRIMES:
        if candidate % prime == 0:
            return candidate == prime
    d, r = candidate - 1, 0
    while d % 2 == 0:
        d //= 2
        r += 1
    for _ in range(rounds):
        witness = secrets.randbelow(candidate - 3) + 2
        x = pow(witness, d, candidate)
        if x in (1, candidate - 1):
            continue
        for _ in range(r - 1):
            x = pow(x, 2, candidate)
            if x == candidate - 1:
                break
        else:
            return False
    return True


def _generate_prime(bits: int) -> int:
    while True:
        candidate = secrets.randbits(bits) | (0b11 << (bits - 2)) | 1
        if _is_probable_prime(candidate):
            return candidate


@dataclass
class RsaTestKey:
    kid: str
    n: int
    e: int
    d: int
    alg: str = "RS256"

    def jwk(self) -> dict[str, Any]:
        n_bytes = self.n.to_bytes((self.n.bit_length() + 7) // 8, "big")
        e_bytes = self.e.to_bytes((self.e.bit_length() + 7) // 8, "big")
        return {
            "kty": "RSA",
            "kid": self.kid,
            "use": "sig",
            "alg": "RS256",
            "n": b64url_encode(n_bytes),
            "e": b64url_encode(e_bytes),
        }

    def sign(self, signing_input: bytes) -> bytes:
        k = (self.n.bit_length() + 7) // 8
        digest_info = _SHA256_DIGEST_INFO + hashlib.sha256(signing_input).digest()
        padded = b"\x00\x01" + b"\xff" * (k - len(digest_info) - 3) + b"\x00" + digest_info
        return pow(int.from_bytes(padded, "big"), self.d, self.n).to_bytes(k, "big")


@dataclass
class EcTestKey:
    kid: str
    d: int
    x: int
    y: int
    alg: str = "ES256"

    def jwk(self) -> dict[str, Any]:
        return {
            "kty": "EC",
            "kid": self.kid,
            "use": "sig",
            "alg": "ES256",
            "crv": "P-256",
            "x": b64url_encode(self.x.to_bytes(32, "big")),
            "y": b64url_encode(self.y.to_bytes(32, "big")),
        }

    def sign(self, signing_input: bytes) -> bytes:
        order = P256_CURVE["n"]
        e = int.from_bytes(hashlib.sha256(signing_input).digest(), "big")
        while True:
            k = secrets.randbelow(order - 1) + 1
            point = p256_point_multiply(k, P256_CURVE["gx"], P256_CURVE["gy"])
            assert point is not None
            r = point[0] % order
            if r == 0:
                continue
            s = pow(k, order - 2, order) * (e + r * self.d) % order
            if s == 0:
                continue
            return r.to_bytes(32, "big") + s.to_bytes(32, "big")


_KEY_CACHE: dict[str, RsaTestKey | EcTestKey] = {}


def rsa_key(kid: str, bits: int = 2048) -> RsaTestKey:
    """Session-cached RSA key (generation costs ~1 s each)."""
    cached = _KEY_CACHE.get(kid)
    if isinstance(cached, RsaTestKey):
        return cached
    while True:
        p = _generate_prime(bits // 2)
        q = _generate_prime(bits // 2)
        n = p * q
        if p != q and n.bit_length() == bits:
            break
    e = 65537
    d = pow(e, -1, (p - 1) * (q - 1))
    key = RsaTestKey(kid=kid, n=n, e=e, d=d)
    _KEY_CACHE[kid] = key
    return key


def ec_key(kid: str) -> EcTestKey:
    cached = _KEY_CACHE.get(kid)
    if isinstance(cached, EcTestKey):
        return cached
    order = P256_CURVE["n"]
    d = secrets.randbelow(order - 1) + 1
    point = p256_point_multiply(d, P256_CURVE["gx"], P256_CURVE["gy"])
    assert point is not None
    key = EcTestKey(kid=kid, d=d, x=point[0], y=point[1])
    _KEY_CACHE[kid] = key
    return key


def jwks(*keys: RsaTestKey | EcTestKey) -> dict[str, Any]:
    return {"keys": [k.jwk() for k in keys]}


def _segment(obj: dict[str, Any]) -> str:
    return b64url_encode(json.dumps(obj, separators=(",", ":"), sort_keys=True).encode("utf-8"))


def mint(
    key: RsaTestKey | EcTestKey,
    claims: dict[str, Any],
    *,
    header_overrides: dict[str, Any] | None = None,
    signature_override: bytes | None = None,
) -> str:
    """A compact JWS over ``claims`` signed by ``key`` (alg/kid from the key
    unless overridden — overrides exist so tests can forge `alg: none`,
    HS256 confusion, wrong kids, etc.)."""
    header: dict[str, Any] = {"alg": key.alg, "kid": key.kid, "typ": "JWT"}
    if header_overrides:
        header.update(header_overrides)
        header = {k: v for k, v in header.items() if v is not None}
    signing_input = f"{_segment(header)}.{_segment(claims)}"
    if signature_override is not None:
        signature = signature_override
    elif header.get("alg") == "none":
        signature = b""
    else:
        signature = key.sign(signing_input.encode("ascii"))
    return f"{signing_input}.{b64url_encode(signature)}"


def k8s_claims(
    namespace: str,
    service_account: str,
    audience: str | list[str],
    *,
    issuer: str = K8S_ISSUER,
    now: float | None = None,
    ttl: int = 600,
    jti: str | None | bool = True,
    pod_name: str = "caller-7d9f8c-abcde",
    **overrides: Any,
) -> dict[str, Any]:
    """Claims shaped like a Kubernetes projected service-account token
    (bound token with the `kubernetes.io` block and, on >=1.30, a `jti`)."""
    issued = int(time.time() if now is None else now)
    claims: dict[str, Any] = {
        "aud": [audience] if isinstance(audience, str) else audience,
        "exp": issued + ttl,
        "iat": issued,
        "nbf": issued,
        "iss": issuer,
        "sub": f"system:serviceaccount:{namespace}:{service_account}",
        "kubernetes.io": {
            "namespace": namespace,
            "pod": {"name": pod_name, "uid": str(uuid.uuid4())},
            "serviceaccount": {"name": service_account, "uid": str(uuid.uuid4())},
        },
    }
    if jti is True:
        claims["jti"] = str(uuid.uuid4())
    elif isinstance(jti, str):
        claims["jti"] = jti
    claims.update(overrides)
    return claims


def trust_document(
    issuer: str,
    jwks_file: str,
    grants: list[tuple[str, list[str]]],
    *,
    algorithms: list[str] | None = None,
    revocations: dict[str, Any] | None = None,
    scope_policy: dict[str, Any] | None = None,
    extra_issuers: list[dict[str, Any]] | None = None,
    extra_grants: list[dict[str, Any]] | None = None,
    **top_level: Any,
) -> dict[str, Any]:
    issuer_entry: dict[str, Any] = {"issuer": issuer, "jwksFile": jwks_file}
    if algorithms is not None:
        issuer_entry["algorithms"] = algorithms
    document: dict[str, Any] = {
        "issuers": [issuer_entry, *(extra_issuers or [])],
        "grants": [
            {"issuer": issuer, "subject": subject, "scopes": scopes} for subject, scopes in grants
        ]
        + (extra_grants or []),
    }
    if revocations is not None:
        document["revocations"] = revocations
    if scope_policy is not None:
        document["scopePolicy"] = scope_policy
    document.update(top_level)
    return document
