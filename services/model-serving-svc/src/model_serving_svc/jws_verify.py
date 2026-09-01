"""Pure-stdlib JWS signature verification (RS256 + ES256) for the workload-
identity gate (CC-05).

Why stdlib and not PyJWT/`cryptography`
---------------------------------------
The gate must be provable in every CI lane that runs model-serving-svc. In
the pinned toolchain `cryptography`'s Rust binding is not importable (its
`_cffi_backend` is absent), which takes PyJWT down with it. Signature
VERIFICATION for RSASSA-PKCS1-v1_5 and ECDSA operates on public data only
— there is no private key in this process, so there is no secret for a
timing side channel to leak — and the arithmetic is small enough to be
reviewed line by line. The implementation is validated in
`tests/test_workload_identity.py` against known-answer signatures produced
by OpenSSL (`openssl dgst -sha256 -sign`), so an arithmetic slip cannot
pass unnoticed. Signing is deliberately NOT implemented here: the gateway
never mints identity, it only verifies it.

Supported algorithms (RFC 7518):

  * ``RS256`` — RSASSA-PKCS1-v1_5 with SHA-256; modulus 2048..8192 bits,
    public exponent odd and < 2**64 (bounds an attacker-supplied JWKS from
    turning verification into a CPU sink).
  * ``ES256`` — ECDSA over P-256 with SHA-256; JWS raw ``r || s``
    signature (64 bytes), never DER.

Everything else — ``none``, ``HS*`` (key-confusion vector), ``PS*``,
``RS384/512``, ``ES384/512`` — is refused by :func:`verify_signature`.
"""

from __future__ import annotations

import base64
import binascii
import hashlib
import hmac
import re
from dataclasses import dataclass

SUPPORTED_ALGORITHMS: tuple[str, ...] = ("RS256", "ES256")

# RFC 4648 §5 alphabet, unpadded. A '=' or any other byte is malformed.
_B64URL_RE = re.compile(r"^[A-Za-z0-9_-]*$")

# DigestInfo prefix for SHA-256 (RFC 8017 §9.2 note 1).
_SHA256_DIGEST_INFO = bytes.fromhex("3031300d060960864801650304020105000420")

_RSA_MIN_BITS = 2048
_RSA_MAX_BITS = 8192
_RSA_MAX_EXPONENT = 1 << 64

# NIST P-256 / secp256r1 (FIPS 186-4 D.1.2.3).
_P = 0xFFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFF
_A = _P - 3
_B = 0x5AC635D8AA3A93E7B3EBBD55769886BC651D06B0CC53B0F63BCE3C3E27D2604B
_N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
_GX = 0x6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296
_GY = 0x4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5
_INFINITY = (0, 1, 0)

# Exported for the test kit's fixture signer (same curve, one source of truth).
P256_CURVE = {"p": _P, "a": _A, "b": _B, "n": _N, "gx": _GX, "gy": _GY}


class JwkError(ValueError):
    """A JWK / JWKS document is malformed or unsupported."""


def b64url_decode(segment: str) -> bytes:
    """Strict base64url (unpadded) decoding. Raises ``ValueError`` on any
    byte outside the alphabet or on explicit padding."""
    if not isinstance(segment, str) or not _B64URL_RE.match(segment):
        raise ValueError("not base64url")
    if len(segment) % 4 == 1:
        raise ValueError("invalid base64url length")
    padded = segment + "=" * (-len(segment) % 4)
    try:
        return base64.urlsafe_b64decode(padded.encode("ascii"))
    except (binascii.Error, ValueError) as exc:
        raise ValueError("invalid base64url") from exc


def b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def _int_from_b64url(value: object, field_name: str) -> int:
    if not isinstance(value, str) or not value:
        raise JwkError(f"jwk field {field_name} missing or not a string")
    try:
        raw = b64url_decode(value)
    except ValueError as exc:
        raise JwkError(f"jwk field {field_name} is not base64url") from exc
    if not raw:
        raise JwkError(f"jwk field {field_name} is empty")
    return int.from_bytes(raw, "big")


@dataclass(frozen=True)
class JwkKey:
    """One verification key. ``kty`` is ``RSA`` (n, e) or ``EC`` P-256 (x, y)."""

    kid: str
    kty: str
    algorithm: str
    n: int = 0
    e: int = 0
    x: int = 0
    y: int = 0
    declared_alg: str | None = None

    @classmethod
    def from_jwk(cls, jwk: dict) -> JwkKey:
        if not isinstance(jwk, dict):
            raise JwkError("jwk must be an object")
        kid = jwk.get("kid")
        if not isinstance(kid, str) or not kid.strip():
            raise JwkError("jwk without a kid cannot be selected for rotation-safe lookup")
        declared_alg = jwk.get("alg")
        if declared_alg is not None and not isinstance(declared_alg, str):
            raise JwkError("jwk alg must be a string")
        kty = jwk.get("kty")
        if kty == "RSA":
            n = _int_from_b64url(jwk.get("n"), "n")
            e = _int_from_b64url(jwk.get("e"), "e")
            bits = n.bit_length()
            if bits < _RSA_MIN_BITS or bits > _RSA_MAX_BITS:
                raise JwkError(f"rsa modulus {bits} bits outside {_RSA_MIN_BITS}..{_RSA_MAX_BITS}")
            if e < 3 or e % 2 == 0 or e >= _RSA_MAX_EXPONENT:
                raise JwkError("rsa public exponent out of bounds")
            if declared_alg not in (None, "RS256"):
                raise JwkError(f"rsa jwk declares unsupported alg {declared_alg!r}")
            return cls(kid=kid, kty="RSA", algorithm="RS256", n=n, e=e, declared_alg=declared_alg)
        if kty == "EC":
            if jwk.get("crv") != "P-256":
                raise JwkError(f"ec curve {jwk.get('crv')!r} is not P-256")
            x_raw = jwk.get("x")
            y_raw = jwk.get("y")
            x = _int_from_b64url(x_raw, "x")
            y = _int_from_b64url(y_raw, "y")
            if len(b64url_decode(str(x_raw))) != 32 or len(b64url_decode(str(y_raw))) != 32:
                raise JwkError("ec coordinates must be exactly 32 bytes for P-256")
            if not _on_curve(x, y):
                raise JwkError("ec public point is not on P-256")
            if declared_alg not in (None, "ES256"):
                raise JwkError(f"ec jwk declares unsupported alg {declared_alg!r}")
            return cls(kid=kid, kty="EC", algorithm="ES256", x=x, y=y, declared_alg=declared_alg)
        raise JwkError(f"unsupported jwk kty {kty!r}")


def parse_jwks(document: object) -> dict[str, JwkKey]:
    """Parse a JWKS (RFC 7517 §5) into ``kid -> key``.

    Fail closed: a malformed key, a duplicate ``kid``, or a non-object
    document raises :class:`JwkError` and the WHOLE set is refused — a
    verifier must never run on a half-loaded key set. Keys marked for
    encryption (``use != sig``) are ignored.
    """
    if not isinstance(document, dict) or not isinstance(document.get("keys"), list):
        raise JwkError("jwks must be an object with a keys array")
    keys: dict[str, JwkKey] = {}
    for entry in document["keys"]:
        if not isinstance(entry, dict):
            raise JwkError("jwks entry is not an object")
        use = entry.get("use")
        if use not in (None, "sig"):
            continue
        key = JwkKey.from_jwk(entry)
        if key.kid in keys:
            raise JwkError(f"duplicate kid {key.kid!r} in jwks")
        keys[key.kid] = key
    return keys


# ── RSASSA-PKCS1-v1_5 / SHA-256 ───────────────────────────────────────────


def _rsa_pkcs1v15_sha256_verify(n: int, e: int, message: bytes, signature: bytes) -> bool:
    k = (n.bit_length() + 7) // 8
    if len(signature) != k:
        return False
    s = int.from_bytes(signature, "big")
    if s >= n:
        return False
    encoded = pow(s, e, n).to_bytes(k, "big")
    digest_info = _SHA256_DIGEST_INFO + hashlib.sha256(message).digest()
    if k < len(digest_info) + 11:
        return False
    expected = b"\x00\x01" + b"\xff" * (k - len(digest_info) - 3) + b"\x00" + digest_info
    return hmac.compare_digest(encoded, expected)


# ── ECDSA P-256 / SHA-256 (Jacobian coordinates, a = -3) ──────────────────


def _on_curve(x: int, y: int) -> bool:
    if not (0 <= x < _P and 0 <= y < _P):
        return False
    return (y * y - (x * x * x + _A * x + _B)) % _P == 0


def _jdouble(point: tuple[int, int, int]) -> tuple[int, int, int]:
    x1, y1, z1 = point
    if y1 == 0 or z1 == 0:
        return _INFINITY
    ysq = y1 * y1 % _P
    s = 4 * x1 * ysq % _P
    zsq = z1 * z1 % _P
    m = 3 * (x1 - zsq) * (x1 + zsq) % _P  # 3(x1^2 - z1^4): valid because a = -3
    x3 = (m * m - 2 * s) % _P
    y3 = (m * (s - x3) - 8 * ysq * ysq) % _P
    z3 = 2 * y1 * z1 % _P
    return x3, y3, z3


def _jadd(p1: tuple[int, int, int], p2: tuple[int, int, int]) -> tuple[int, int, int]:
    x1, y1, z1 = p1
    x2, y2, z2 = p2
    if z1 == 0:
        return p2
    if z2 == 0:
        return p1
    z1sq = z1 * z1 % _P
    z2sq = z2 * z2 % _P
    u1 = x1 * z2sq % _P
    u2 = x2 * z1sq % _P
    s1 = y1 * z2sq * z2 % _P
    s2 = y2 * z1sq * z1 % _P
    if u1 == u2:
        if s1 != s2:
            return _INFINITY
        return _jdouble(p1)
    h = (u2 - u1) % _P
    r = (s2 - s1) % _P
    hsq = h * h % _P
    hcu = hsq * h % _P
    u1hsq = u1 * hsq % _P
    x3 = (r * r - hcu - 2 * u1hsq) % _P
    y3 = (r * (u1hsq - x3) - s1 * hcu) % _P
    z3 = h * z1 * z2 % _P
    return x3, y3, z3


def _jmul(scalar: int, point: tuple[int, int, int]) -> tuple[int, int, int]:
    result = _INFINITY
    for bit in bin(scalar)[2:]:
        result = _jdouble(result)
        if bit == "1":
            result = _jadd(result, point)
    return result


def p256_point_multiply(scalar: int, x: int, y: int) -> tuple[int, int] | None:
    """Affine ``scalar * (x, y)`` on P-256, ``None`` for the point at
    infinity. Exported for the test kit's fixture signer/keygen."""
    if scalar % _N == 0:
        return None
    jx, jy, jz = _jmul(scalar % _N, (x, y, 1))
    if jz == 0:
        return None
    zinv = pow(jz, _P - 2, _P)
    return (jx * zinv * zinv % _P, jy * zinv * zinv * zinv % _P)


def _ecdsa_p256_sha256_verify(qx: int, qy: int, message: bytes, signature: bytes) -> bool:
    if len(signature) != 64 or not _on_curve(qx, qy):
        return False
    r = int.from_bytes(signature[:32], "big")
    s = int.from_bytes(signature[32:], "big")
    if not (1 <= r < _N and 1 <= s < _N):
        return False
    e = int.from_bytes(hashlib.sha256(message).digest(), "big")
    w = pow(s, _N - 2, _N)
    u1 = e * w % _N
    u2 = r * w % _N
    point = _jadd(_jmul(u1, (_GX, _GY, 1)), _jmul(u2, (qx, qy, 1)))
    if point[2] == 0:
        return False
    zinv = pow(point[2], _P - 2, _P)
    x = point[0] * zinv * zinv % _P
    return x % _N == r


# ── Dispatch ──────────────────────────────────────────────────────────────


def verify_signature(key: JwkKey, alg: str, signing_input: bytes, signature: bytes) -> bool:
    """``True`` only when ``signature`` is a valid ``alg`` signature over
    ``signing_input`` under ``key``. The header's ``alg`` MUST match the
    key's own algorithm — a key is never re-interpreted under a different
    algorithm (the classic HS256/RS256 confusion)."""
    if alg not in SUPPORTED_ALGORITHMS or alg != key.algorithm:
        return False
    if key.declared_alg is not None and key.declared_alg != alg:
        return False
    if alg == "RS256":
        return _rsa_pkcs1v15_sha256_verify(key.n, key.e, signing_input, signature)
    return _ecdsa_p256_sha256_verify(key.x, key.y, signing_input, signature)
