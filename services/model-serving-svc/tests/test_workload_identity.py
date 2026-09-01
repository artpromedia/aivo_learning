"""CC-05 — workload identity verifier (unit level, no HTTP, no DB).

Exercises `workload_identity.authorize` and `jws_verify` directly with a
per-session fixture issuer (tests/workload_identity_testkit.py) standing in
for the Kubernetes API server / CI OIDC issuer. The HTTP-level negative
suite over the real routes is tests/test_auth_negative_suite.py.
"""

from __future__ import annotations

import inspect
import json
import logging
import os
import re
import shutil
import subprocess
import time
import uuid
from pathlib import Path
from typing import Any

import pytest

from model_serving_svc import workload_identity as wi
from model_serving_svc.jws_verify import (
    JwkError,
    JwkKey,
    b64url_encode,
    parse_jwks,
    verify_signature,
)
from tests.workload_identity_testkit import (
    CI_ISSUER,
    K8S_ISSUER,
    ec_key,
    jwks,
    k8s_claims,
    mint,
    rsa_key,
    trust_document,
)

RSA_OLD = "rsa-2026-08"
RSA_NEW = "rsa-2026-09"
EC_KID = "ec-spire-1"
NS = "aivo-prod"
SUBJECTS = {
    "ai-svc": f"system:serviceaccount:{NS}:ai-svc",
    "release": f"system:serviceaccount:{NS}:release-controller",
    "ops": f"system:serviceaccount:{NS}:ops-alerts",
    "console": f"system:serviceaccount:{NS}:web-platform-admin",
    "runner": "system:serviceaccount:aivo-ml:training-campaign-runner",
    "canary-verifier": f"system:serviceaccount:{NS}:canary-verifier",
}
GRANTS = [
    (SUBJECTS["ai-svc"], ["invoke"]),
    (SUBJECTS["release"], ["binding.register", "promote", "rollback"]),
    (SUBJECTS["ops"], ["kill-switch"]),
    (SUBJECTS["console"], ["read", "program.govern"]),
    (SUBJECTS["runner"], ["campaign.run"]),
    # Deployment identity SEPARATELY granted invoke (the "unless" clause).
    (SUBJECTS["canary-verifier"], ["promote", "invoke"]),
]
MUTATION_SCOPES = ("binding.register", "promote", "rollback", "kill-switch", "program.govern")


def local_state(fetcher: Any = None) -> wi.IdentityState:
    """A verifier state whose replay store is EXPLICITLY process-local, so
    these unit tests stay hermetic even when DATABASE_URL is set for the
    registry-backed suites (tests/test_shared_state_db.py covers the
    registry store against real PostgreSQL)."""
    return wi.IdentityState(fetcher=fetcher, replay_store=wi.SharedReplayStore.process_local())


def write_json(path: Path, document: Any) -> None:
    """Write and bump mtime past the previous one so hot-reload always sees a change."""
    previous = path.stat().st_mtime if path.exists() else 0.0
    path.write_text(json.dumps(document), encoding="utf-8")
    stamp = max(time.time(), previous + 2.0)
    os.utime(path, (stamp, stamp))


class Realm:
    """A trust realm on disk + a fresh verifier state."""

    def __init__(self, root: Path):
        self.jwks_path = root / "jwks.json"
        self.trust_path = root / "trust.json"
        write_json(self.jwks_path, jwks(rsa_key(RSA_OLD), ec_key(EC_KID)))
        write_json(self.trust_path, trust_document(K8S_ISSUER, str(self.jwks_path), GRANTS))
        self.env = {
            "AIVO_ENV": "production",
            wi.AUTH_MODE_ENV: "identity",
            wi.TRUST_FILE_ENV: str(self.trust_path),
        }
        self.state = local_state()
        self.now = time.time()

    def token(self, who: str, audience: str | list[str], key=None, **overrides: Any) -> str:
        subject = SUBJECTS[who]
        _, _, namespace, name = subject.split(":", 3)
        claims = k8s_claims(namespace, name, audience, now=self.now, **overrides)
        return mint(key or rsa_key(RSA_OLD), claims)

    def authorize(
        self,
        token: str | None,
        *scopes: str,
        now: float | None = None,
        headers: dict[str, str] | None = None,
        env: dict[str, str] | None = None,
        open_read: bool = False,
    ) -> wi.WorkloadPrincipal:
        merged = dict(headers or {})
        if token is not None:
            merged["authorization"] = f"Bearer {token}"
        return wi.authorize(
            merged,
            scopes,
            env=env if env is not None else self.env,
            now=self.now if now is None else now,
            state=self.state,
            route="TEST",
            open_in_legacy_modes=open_read,
        )


@pytest.fixture
def realm(tmp_path: Path) -> Realm:
    return Realm(tmp_path)


def rejected(fn, *args, **kwargs) -> wi.AuthRejected:
    with pytest.raises(wi.AuthRejected) as excinfo:
        fn(*args, **kwargs)
    return excinfo.value


# ── Signature primitives: OpenSSL known answers ───────────────────────────


def _openssl_rsa_public(pem: Path) -> tuple[int, int]:
    text = subprocess.check_output(
        ["openssl", "pkey", "-pubin", "-in", str(pem), "-text", "-noout"], text=True
    )
    modulus = re.search(r"Modulus:\s*((?:\s*[0-9a-f]{2}:)+[0-9a-f]{2})", text).group(1)  # type: ignore[union-attr]
    exponent = re.search(r"Exponent:\s*(\d+)", text).group(1)  # type: ignore[union-attr]
    return int(re.sub(r"[\s:]", "", modulus), 16), int(exponent)


def _openssl_ec_public(pem: Path) -> tuple[bytes, bytes]:
    text = subprocess.check_output(
        ["openssl", "pkey", "-pubin", "-in", str(pem), "-text", "-noout"], text=True
    )
    pub = re.search(r"pub:\s*((?:\s*[0-9a-f]{2}:)+[0-9a-f]{2})", text).group(1)  # type: ignore[union-attr]
    raw = bytes.fromhex(re.sub(r"[\s:]", "", pub))
    assert raw[0] == 4 and len(raw) == 65  # uncompressed point
    return raw[1:33], raw[33:65]


def _der_ecdsa_to_raw(der: bytes) -> bytes:
    assert der[0] == 0x30
    index = 2
    assert der[index] == 0x02
    length = der[index + 1]
    r = int.from_bytes(der[index + 2 : index + 2 + length], "big")
    index += 2 + length
    assert der[index] == 0x02
    length = der[index + 1]
    s = int.from_bytes(der[index + 2 : index + 2 + length], "big")
    return r.to_bytes(32, "big") + s.to_bytes(32, "big")


def test_verifier_matches_openssl_known_answers(tmp_path: Path) -> None:
    """Interop proof: signatures produced by OpenSSL verify; tampering does not."""
    if shutil.which("openssl") is None:
        pytest.skip(
            "openssl binary not available — the OpenSSL interop known-answer test cannot run here"
        )

    def run(*argv: str) -> None:
        subprocess.check_call(list(argv), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    rsa_pem, rsa_pub = tmp_path / "rsa.pem", tmp_path / "rsa.pub"
    ec_pem, ec_pub = tmp_path / "ec.pem", tmp_path / "ec.pub"
    message = tmp_path / "signing-input.txt"
    message.write_bytes(b"eyJhbGciOiJSUzI1NiIsImtpZCI6ImsxIn0.eyJzdWIiOiJ4In0")
    run(
        "openssl",
        "genpkey",
        "-algorithm",
        "RSA",
        "-pkeyopt",
        "rsa_keygen_bits:2048",
        "-out",
        str(rsa_pem),
    )
    run("openssl", "pkey", "-in", str(rsa_pem), "-pubout", "-out", str(rsa_pub))
    run("openssl", "ecparam", "-name", "prime256v1", "-genkey", "-noout", "-out", str(ec_pem))
    run("openssl", "pkey", "-in", str(ec_pem), "-pubout", "-out", str(ec_pub))
    run(
        "openssl",
        "dgst",
        "-sha256",
        "-sign",
        str(rsa_pem),
        "-out",
        str(tmp_path / "rsa.sig"),
        str(message),
    )
    run(
        "openssl",
        "dgst",
        "-sha256",
        "-sign",
        str(ec_pem),
        "-out",
        str(tmp_path / "ec.der"),
        str(message),
    )

    n, e = _openssl_rsa_public(rsa_pub)
    rsa_jwk = JwkKey.from_jwk(
        {
            "kty": "RSA",
            "kid": "openssl-rsa",
            "n": b64url_encode(n.to_bytes((n.bit_length() + 7) // 8, "big")),
            "e": b64url_encode(e.to_bytes((e.bit_length() + 7) // 8, "big")),
        }
    )
    rsa_sig = (tmp_path / "rsa.sig").read_bytes()
    assert verify_signature(rsa_jwk, "RS256", message.read_bytes(), rsa_sig)
    assert not verify_signature(rsa_jwk, "RS256", message.read_bytes() + b"x", rsa_sig)
    flipped = bytearray(rsa_sig)
    flipped[7] ^= 0x01
    assert not verify_signature(rsa_jwk, "RS256", message.read_bytes(), bytes(flipped))

    x, y = _openssl_ec_public(ec_pub)
    ec_jwk = JwkKey.from_jwk(
        {
            "kty": "EC",
            "crv": "P-256",
            "kid": "openssl-ec",
            "x": b64url_encode(x),
            "y": b64url_encode(y),
        }
    )
    ec_sig = _der_ecdsa_to_raw((tmp_path / "ec.der").read_bytes())
    assert verify_signature(ec_jwk, "ES256", message.read_bytes(), ec_sig)
    flipped = bytearray(ec_sig)
    flipped[40] ^= 0x01
    assert not verify_signature(ec_jwk, "ES256", message.read_bytes(), bytes(flipped))
    # Algorithm confusion: a key is never re-interpreted under another alg.
    assert not verify_signature(rsa_jwk, "ES256", message.read_bytes(), rsa_sig)
    assert not verify_signature(ec_jwk, "RS256", message.read_bytes(), ec_sig)


def test_testkit_signatures_verify_and_tampering_fails() -> None:
    message = b"header.payload"
    for key in (rsa_key(RSA_OLD), ec_key(EC_KID)):
        public = JwkKey.from_jwk(key.jwk())
        signature = key.sign(message)
        assert verify_signature(public, key.alg, message, signature)
        assert not verify_signature(public, key.alg, message + b"!", signature)
        bad = bytearray(signature)
        bad[-1] ^= 0x80
        assert not verify_signature(public, key.alg, message, bytes(bad))
        assert not verify_signature(public, "none", message, signature)
        assert not verify_signature(public, "HS256", message, signature)


def test_jwks_parsing_is_fail_closed() -> None:
    good = rsa_key(RSA_OLD).jwk()
    keys = parse_jwks({"keys": [good, ec_key(EC_KID).jwk(), {**good, "kid": "enc", "use": "enc"}]})
    assert set(keys) == {RSA_OLD, EC_KID}  # use=enc ignored
    with pytest.raises(JwkError, match="duplicate kid"):
        parse_jwks({"keys": [good, good]})
    with pytest.raises(JwkError, match="without a kid"):
        parse_jwks({"keys": [{k: v for k, v in good.items() if k != "kid"}]})
    with pytest.raises(JwkError, match="unsupported jwk kty"):
        parse_jwks({"keys": [{"kty": "oct", "kid": "h", "k": "AAAA"}]})
    with pytest.raises(JwkError, match="outside 2048"):
        parse_jwks(
            {
                "keys": [
                    {"kty": "RSA", "kid": "small", "n": b64url_encode(b"\x01" * 128), "e": "AQAB"}
                ]
            }
        )
    with pytest.raises(JwkError, match="not on P-256"):
        parse_jwks(
            {
                "keys": [
                    {
                        "kty": "EC",
                        "crv": "P-256",
                        "kid": "bad",
                        "x": b64url_encode(b"\x01" * 32),
                        "y": b64url_encode(b"\x02" * 32),
                    }
                ]
            }
        )
    with pytest.raises(JwkError, match="keys array"):
        parse_jwks({"nope": []})


# ── Positive path + separation of duties ──────────────────────────────────


def test_valid_k8s_projected_token_is_accepted_for_invoke(realm: Realm) -> None:
    principal = realm.authorize(realm.token("ai-svc", "model-serving:invoke"), "invoke")
    assert principal.auth_mode == "identity"
    assert principal.subject == SUBJECTS["ai-svc"]
    assert principal.issuer == K8S_ISSUER
    assert principal.scope == "invoke" and principal.scopes == frozenset({"invoke"})
    assert principal.kid == RSA_OLD


def test_es256_token_is_accepted(realm: Realm) -> None:
    principal = realm.authorize(
        realm.token("ai-svc", "model-serving:invoke", key=ec_key(EC_KID)), "invoke"
    )
    assert principal.kid == EC_KID


@pytest.mark.parametrize("scope", MUTATION_SCOPES)
def test_privilege_escalation_invoke_identity_cannot_mutate(realm: Realm, scope: str) -> None:
    """The inference identity presents its (valid) invoke token to a mutation route."""
    exc = rejected(realm.authorize, realm.token("ai-svc", "model-serving:invoke"), scope)
    assert (exc.status, exc.reason) == (403, "scope-not-granted")


@pytest.mark.parametrize("scope", MUTATION_SCOPES)
def test_privilege_escalation_invoke_identity_cannot_mint_its_way_up(
    realm: Realm, scope: str
) -> None:
    """Even a token whose AUDIENCE names the mutation scope is refused when the
    subject is not granted it — audience alone never authorizes."""
    exc = rejected(realm.authorize, realm.token("ai-svc", wi.SCOPES[scope].audience), scope)
    assert (exc.status, exc.reason) == (403, "scope-not-granted")


def test_deployment_identity_cannot_invoke_unless_separately_granted(realm: Realm) -> None:
    exc = rejected(realm.authorize, realm.token("release", "model-serving:promote"), "invoke")
    assert (exc.status, exc.reason) == (403, "scope-not-granted")
    exc = rejected(realm.authorize, realm.token("release", "model-serving:invoke"), "invoke")
    assert (exc.status, exc.reason) == (403, "scope-not-granted")
    # canary-verifier IS separately granted invoke: accepted with an invoke-audience token.
    principal = realm.authorize(realm.token("canary-verifier", "model-serving:invoke"), "invoke")
    assert principal.scope == "invoke"
    # ...but its promote-audience token still cannot invoke (one audience, one operation).
    exc = rejected(
        realm.authorize, realm.token("canary-verifier", "model-serving:promote"), "invoke"
    )
    assert exc.reason == "scope-not-granted"


def test_wrong_audience_is_refused_even_for_a_granted_subject(realm: Realm) -> None:
    # release IS granted rollback, but this token's audience is promote.
    exc = rejected(realm.authorize, realm.token("release", "model-serving:promote"), "rollback")
    assert (exc.status, exc.reason) == (403, "scope-not-granted")


def test_confused_deputy_token_for_another_service_is_refused(realm: Realm) -> None:
    exc = rejected(realm.authorize, realm.token("ai-svc", "ai-svc"), "invoke")
    assert (exc.status, exc.reason) == (401, "audience-foreign")
    # A multi-audience token that ALSO names another service could be relayed
    # by that service: refused outright, not merely tolerated.
    exc = rejected(
        realm.authorize, realm.token("ai-svc", ["model-serving:invoke", "brain-svc"]), "invoke"
    )
    assert exc.reason == "audience-foreign"
    exc = rejected(
        realm.authorize, realm.token("ai-svc", "https://kubernetes.default.svc"), "invoke"
    )
    assert exc.reason == "audience-foreign"


def test_unknown_subject_is_refused(realm: Realm) -> None:
    claims = k8s_claims(NS, "intruder", "model-serving:invoke", now=realm.now)
    exc = rejected(realm.authorize, mint(rsa_key(RSA_OLD), claims), "invoke")
    assert (exc.status, exc.reason) == (403, "subject-not-granted")


def test_unknown_issuer_is_refused(realm: Realm) -> None:
    exc = rejected(
        realm.authorize, realm.token("ai-svc", "model-serving:invoke", iss=CI_ISSUER), "invoke"
    )
    assert (exc.status, exc.reason) == (401, "issuer-not-trusted")


def test_k8s_claim_block_must_agree_with_subject(realm: Realm) -> None:
    claims = k8s_claims(NS, "ai-svc", "model-serving:invoke", now=realm.now)
    claims["kubernetes.io"]["serviceaccount"]["name"] = "release-controller"
    exc = rejected(realm.authorize, mint(rsa_key(RSA_OLD), claims), "invoke")
    assert exc.reason == "k8s-claims-inconsistent"


# ── Time window ───────────────────────────────────────────────────────────


def test_expired_token_is_refused_beyond_clock_skew(realm: Realm) -> None:
    token = realm.token("ai-svc", "model-serving:invoke", ttl=600)
    assert (
        realm.authorize(token, "invoke", now=realm.now + 600 + 30).scope == "invoke"
    )  # inside skew
    exc = rejected(realm.authorize, token, "invoke", now=realm.now + 600 + 61)
    assert (exc.status, exc.reason) == (401, "token-expired")


def test_not_yet_valid_token_is_refused(realm: Realm) -> None:
    token = realm.token("ai-svc", "model-serving:invoke", nbf=int(realm.now) + 300)
    exc = rejected(realm.authorize, token, "invoke")
    assert exc.reason == "token-not-yet-valid"
    assert realm.authorize(token, "invoke", now=realm.now + 300).scope == "invoke"


def test_token_issued_in_the_future_is_refused(realm: Realm) -> None:
    token = realm.token(
        "ai-svc", "model-serving:invoke", iat=int(realm.now) + 3600, nbf=int(realm.now)
    )
    assert rejected(realm.authorize, token, "invoke").reason == "token-issued-in-future"


def test_overlong_ttl_is_refused(realm: Realm) -> None:
    token = realm.token("ai-svc", "model-serving:invoke", ttl=3601)
    assert rejected(realm.authorize, token, "invoke").reason == "token-ttl-too-long"


@pytest.mark.parametrize("missing", ["exp", "iat", "sub", "aud"])
def test_missing_required_claims_are_refused(realm: Realm, missing: str) -> None:
    claims = k8s_claims(NS, "ai-svc", "model-serving:invoke", now=realm.now)
    del claims[missing]
    del claims["kubernetes.io"]  # keep the consistency check out of the way for `sub`
    exc = rejected(realm.authorize, mint(rsa_key(RSA_OLD), claims), "invoke")
    assert exc.status == 401 and exc.reason == f"{missing}-required"


# ── Replay ────────────────────────────────────────────────────────────────


def test_replay_same_jti_twice_is_refused_for_single_use_scopes(realm: Realm) -> None:
    token = realm.token("release", "model-serving:promote")
    assert realm.authorize(token, "promote").scope == "promote"
    exc = rejected(realm.authorize, token, "promote")
    assert (exc.status, exc.reason) == (401, "replay-detected")
    # A fresh token (new jti) from the same subject is fine.
    assert (
        realm.authorize(realm.token("release", "model-serving:promote"), "promote").scope
        == "promote"
    )


def test_single_use_scope_requires_a_jti(realm: Realm) -> None:
    exc = rejected(
        realm.authorize, realm.token("release", "model-serving:rollback", jti=None), "rollback"
    )
    assert exc.reason == "jti-required"


def test_reusable_scope_token_is_accepted_repeatedly_within_its_lifetime(realm: Realm) -> None:
    """A projected invoke token is presented on every call until the kubelet
    rotates it — by design NOT single-use; exposure is bounded by its ttl."""
    token = realm.token("ai-svc", "model-serving:invoke", ttl=600)
    for _ in range(3):
        assert realm.authorize(token, "invoke").scope == "invoke"
    assert rejected(realm.authorize, token, "invoke", now=realm.now + 700).reason == "token-expired"


def test_scope_policy_can_make_invoke_single_use(realm: Realm) -> None:
    doc = trust_document(
        K8S_ISSUER, str(realm.jwks_path), GRANTS, scope_policy={"invoke": {"singleUse": True}}
    )
    write_json(realm.trust_path, doc)
    token = realm.token("ai-svc", "model-serving:invoke")
    assert realm.authorize(token, "invoke").scope == "invoke"
    assert rejected(realm.authorize, token, "invoke").reason == "replay-detected"


def test_single_use_token_cannot_be_replayed_inside_the_clock_skew_grace(realm: Realm) -> None:
    """The verifier accepts a token until exp + clockSkewSeconds. The consumed
    jti must therefore stay recorded until that SAME instant — otherwise a
    replay inside the grace would be accepted (the hole the review found)."""
    skew = wi.DEFAULT_CLOCK_SKEW_SECONDS
    token = realm.token("release", "model-serving:promote", ttl=600)
    exp = realm.now + 600
    assert realm.authorize(token, "promote", now=realm.now + 10).scope == "promote"
    # Inside the grace: still a valid token, so the ONLY acceptable answer is replay.
    exc = rejected(realm.authorize, token, "promote", now=exp + skew / 2)
    assert (exc.status, exc.reason) == (401, "replay-detected")
    exc = rejected(realm.authorize, token, "promote", now=exp + skew - 1)
    assert exc.reason == "replay-detected"
    # Past the grace the token is dead in its own right.
    exc = rejected(realm.authorize, token, "promote", now=exp + skew + 1)
    assert exc.reason == "token-expired"
    # A token FIRST presented inside the grace is consumed there too.
    late = realm.token("release", "model-serving:rollback", ttl=600)
    assert realm.authorize(late, "rollback", now=exp + skew - 5).scope == "rollback"
    assert (
        rejected(realm.authorize, late, "rollback", now=exp + skew - 2).reason == "replay-detected"
    )


def test_replay_cache_is_bounded_and_fails_closed() -> None:
    cache = wi.ReplayCache(max_entries=2)
    now = 1000.0
    deadline = now + 60  # exp + skew: the last instant the token can be accepted
    assert cache.check_and_record("a", deadline, now) is None
    assert cache.check_and_record("b", deadline, now) is None
    assert cache.check_and_record("c", deadline, now) == "replay-cache-full"
    assert cache.check_and_record("a", deadline, now) == "replay-detected"
    # Up to and including the last acceptable instant the entry still bites.
    assert cache.check_and_record("a", deadline, deadline - 1) == "replay-detected"
    # Only once the deadline has passed (the token is refused as expired by
    # then) is the entry pruned and the slot freed.
    assert cache.check_and_record("c", deadline + 60, deadline) is None


def test_process_local_replay_store_is_disclosed(
    realm: Realm, caplog: pytest.LogCaptureFixture
) -> None:
    """Without a registry the store is process memory — every accepted
    single-use decision says so (the production boot gate refuses this
    posture; tests/test_shared_state_db.py proves the registry store)."""
    assert realm.state.replay.kind == "process-local"
    with caplog.at_level(logging.INFO, logger="model-serving-svc.auth"):
        principal = realm.authorize(
            realm.token("release", "model-serving:promote"),
            "promote",
            headers={"x-request-id": "req-store-1"},
        )
    assert principal.replay_store == "process-local"
    assert principal.audit()["replayStore"] == "process-local"
    decisions = [
        json.loads(r.getMessage())
        for r in caplog.records
        if r.name == "model-serving-svc.auth" and r.getMessage().startswith("{")
    ]
    line = next(d for d in decisions if d.get("requestId") == "req-store-1")
    assert line["replayStore"] == "process-local"
    # Reusable scopes never touch the store and say nothing about it.
    invoke = realm.authorize(realm.token("ai-svc", "model-serving:invoke"), "invoke")
    assert invoke.replay_store is None


# ── Forgery ───────────────────────────────────────────────────────────────


def test_unsigned_alg_none_token_is_refused(realm: Realm) -> None:
    claims = k8s_claims(NS, "ai-svc", "model-serving:invoke", now=realm.now)
    token = mint(rsa_key(RSA_OLD), claims, header_overrides={"alg": "none"})
    exc = rejected(realm.authorize, token, "invoke")
    assert (exc.status, exc.reason) == (401, "algorithm-not-allowed")
    for alg in ("NONE", "None", "HS256", "PS256", "RS512", "ES384"):
        token = mint(rsa_key(RSA_OLD), claims, header_overrides={"alg": alg})
        assert rejected(realm.authorize, token, "invoke").reason == "algorithm-not-allowed"


def test_hs256_key_confusion_with_the_public_key_is_refused(realm: Realm) -> None:
    """Classic attack: sign with HMAC using the RSA public key as the secret."""
    import hashlib
    import hmac

    claims = k8s_claims(NS, "ai-svc", "model-serving:invoke", now=realm.now)
    public = json.dumps(rsa_key(RSA_OLD).jwk(), sort_keys=True).encode()
    header = {"alg": "HS256", "kid": RSA_OLD, "typ": "JWT"}
    signing_input = f"{b64url_encode(json.dumps(header, separators=(',', ':'), sort_keys=True).encode())}.{b64url_encode(json.dumps(claims, separators=(',', ':'), sort_keys=True).encode())}"
    mac = hmac.new(public, signing_input.encode(), hashlib.sha256).digest()
    exc = rejected(realm.authorize, f"{signing_input}.{b64url_encode(mac)}", "invoke")
    assert exc.reason == "algorithm-not-allowed"


def test_tampered_payload_and_signature_are_refused(realm: Realm) -> None:
    token = realm.token("ai-svc", "model-serving:invoke")
    header, payload, signature = token.split(".")
    claims = json.loads(wi.b64url_decode(payload))
    claims["sub"] = SUBJECTS["release"]
    claims["kubernetes.io"]["serviceaccount"]["name"] = "release-controller"
    forged_payload = b64url_encode(
        json.dumps(claims, separators=(",", ":"), sort_keys=True).encode()
    )
    exc = rejected(realm.authorize, f"{header}.{forged_payload}.{signature}", "invoke")
    assert (exc.status, exc.reason) == (401, "signature-invalid")
    flipped = bytearray(wi.b64url_decode(signature))
    flipped[3] ^= 0x10
    exc = rejected(realm.authorize, f"{header}.{payload}.{b64url_encode(bytes(flipped))}", "invoke")
    assert exc.reason == "signature-invalid"
    # Signed by a key the issuer never published.
    rogue = mint(
        rsa_key("rogue-key"), k8s_claims(NS, "ai-svc", "model-serving:invoke", now=realm.now)
    )
    assert rejected(realm.authorize, rogue, "invoke").reason == "unknown-kid"
    # Right kid, wrong private key (kid spoof).
    spoof = mint(
        rsa_key("rogue-key"),
        k8s_claims(NS, "ai-svc", "model-serving:invoke", now=realm.now),
        header_overrides={"kid": RSA_OLD},
    )
    assert rejected(realm.authorize, spoof, "invoke").reason == "signature-invalid"


@pytest.mark.parametrize(
    "token",
    ["", "abc", "a.b", "a.b.c.d", "!!!.###.$$$", "eyJhbGciOiJSUzI1NiJ9..sig", "x" * 9000],
)
def test_malformed_tokens_are_refused(realm: Realm, token: str) -> None:
    exc = rejected(realm.authorize, token, "invoke")
    assert exc.status == 401 and exc.reason in {
        "malformed-token",
        "token-too-large",
        "malformed-authorization",
    }


def test_critical_header_extension_and_wrong_typ_are_refused(realm: Realm) -> None:
    claims = k8s_claims(NS, "ai-svc", "model-serving:invoke", now=realm.now)
    token = mint(rsa_key(RSA_OLD), claims, header_overrides={"crit": ["b64"], "b64": False})
    assert rejected(realm.authorize, token, "invoke").reason == "critical-extension-unsupported"
    token = mint(rsa_key(RSA_OLD), claims, header_overrides={"typ": "at+jwt"})
    assert rejected(realm.authorize, token, "invoke").reason == "token-type-not-allowed"
    token = mint(rsa_key(RSA_OLD), claims, header_overrides={"kid": None})
    assert rejected(realm.authorize, token, "invoke").reason == "kid-required"


# ── Rotation without downtime ─────────────────────────────────────────────


def test_key_rotation_overlap_then_retirement(realm: Realm) -> None:
    old_token = realm.token("ai-svc", "model-serving:invoke", key=rsa_key(RSA_OLD))
    new_token = realm.token("ai-svc", "model-serving:invoke", key=rsa_key(RSA_NEW))
    assert realm.authorize(old_token, "invoke").kid == RSA_OLD
    # The new key is not published yet: refused, not guessed.
    assert rejected(realm.authorize, new_token, "invoke").reason == "unknown-kid"

    # Phase 1 — publish the new key alongside the old one (overlap): BOTH valid.
    write_json(realm.jwks_path, jwks(rsa_key(RSA_OLD), rsa_key(RSA_NEW), ec_key(EC_KID)))
    assert realm.authorize(new_token, "invoke").kid == RSA_NEW
    assert realm.authorize(old_token, "invoke").kid == RSA_OLD

    # Phase 2 — retire the old key: old tokens refused, new ones keep working,
    # and the verified-claims cache does not resurrect the old key.
    write_json(realm.jwks_path, jwks(rsa_key(RSA_NEW), ec_key(EC_KID)))
    assert rejected(realm.authorize, old_token, "invoke").reason == "unknown-kid"
    assert realm.authorize(new_token, "invoke").kid == RSA_NEW


def test_unknown_kid_refresh_is_rate_limited(realm: Realm) -> None:
    calls: list[str] = []

    def fetcher(cfg: wi.IssuerConfig) -> Any:
        calls.append(cfg.issuer)
        return json.loads(realm.jwks_path.read_text())

    state = local_state(fetcher=fetcher)
    realm.state = state
    rogue = mint(
        rsa_key("rogue-key"), k8s_claims(NS, "ai-svc", "model-serving:invoke", now=realm.now)
    )
    for _ in range(5):
        rejected(realm.authorize, rogue, "invoke")
    # The initial load is the one attempt in this window: a kid spray cannot
    # trigger a fetch per request.
    assert len(calls) == 1
    realm.now += wi.DEFAULT_JWKS_MIN_REFRESH_SECONDS + 1
    rejected(realm.authorize, rogue, "invoke")
    assert len(calls) == 2  # exactly one refresh once the window elapsed


def test_jwks_fetch_failure_keeps_last_good_keys(realm: Realm) -> None:
    state = local_state(fetcher=lambda cfg: json.loads(realm.jwks_path.read_text()))
    realm.state = state
    token = realm.token("ai-svc", "model-serving:invoke")
    assert realm.authorize(token, "invoke").scope == "invoke"

    def broken(cfg: wi.IssuerConfig) -> Any:
        raise OSError("jwks endpoint down")

    state._fetcher = broken
    realm.now += wi.DEFAULT_JWKS_REFRESH_SECONDS + 1  # periodic refresh is due and fails
    assert realm.authorize(token, "invoke").scope == "invoke"  # last-good keys still serve


def test_periodic_refresh_with_the_issuer_down_is_rate_limited(realm: Realm) -> None:
    """Once the periodic refresh is due and the issuer is unreachable, EVERY
    request must not become a fetch attempt (each one is a blocking https
    call for a jwksUrl issuer): one attempt per min-refresh window, whatever
    the outcome, and last-good keys keep serving throughout."""
    calls: list[float] = []

    def fetcher(cfg: wi.IssuerConfig) -> Any:
        calls.append(realm.now)
        if len(calls) > 1:
            raise OSError("jwks endpoint down")
        return json.loads(realm.jwks_path.read_text())

    realm.state = local_state(fetcher=fetcher)
    token = realm.token("ai-svc", "model-serving:invoke", ttl=3600)
    assert realm.authorize(token, "invoke").scope == "invoke"
    assert len(calls) == 1
    realm.now += wi.DEFAULT_JWKS_REFRESH_SECONDS + 1  # periodic refresh due, issuer down
    for i in range(10):
        assert realm.authorize(token, "invoke", now=realm.now + i * 0.5).scope == "invoke"
    assert len(calls) == 2, "10 requests in 5 s must produce exactly ONE failed attempt"
    # Fresh tokens (cache misses) are bounded by the same window.
    for _ in range(5):
        assert realm.authorize(realm.token("ai-svc", "model-serving:invoke"), "invoke").scope
    assert len(calls) == 2
    realm.now += wi.DEFAULT_JWKS_MIN_REFRESH_SECONDS
    assert realm.authorize(token, "invoke").scope == "invoke"
    assert len(calls) == 3  # exactly one more attempt once the window elapsed


def test_initial_jwks_load_failure_is_rate_limited_and_fails_closed(realm: Realm) -> None:
    """No keys were ever loaded and the issuer is down: every request is
    refused (unknown-kid — never open), and only one fetch per window."""
    calls: list[int] = []

    def fetcher(cfg: wi.IssuerConfig) -> Any:
        calls.append(1)
        raise OSError("jwks endpoint down")

    realm.state = local_state(fetcher=fetcher)
    token = realm.token("ai-svc", "model-serving:invoke")
    for i in range(10):
        exc = rejected(realm.authorize, token, "invoke", now=realm.now + i * 0.5)
        assert (exc.status, exc.reason) == (401, "unknown-kid")
    assert len(calls) == 1
    realm.now += wi.DEFAULT_JWKS_MIN_REFRESH_SECONDS + 1
    rejected(realm.authorize, token, "invoke")
    assert len(calls) == 2


def test_scope_dependency_runs_in_the_threadpool() -> None:
    """A blocking JWKS fetch or a registry round-trip inside the dependency
    must never stall the event loop: the dependency is a plain function, which
    Starlette executes in its threadpool."""
    for dependency in (wi.require_invoke, wi.require_read, wi.require_kill_switch):
        assert not inspect.iscoroutinefunction(dependency)


# ── Revocation ────────────────────────────────────────────────────────────


def test_revocation_of_jti_subject_and_kid(realm: Realm) -> None:
    jti = str(uuid.uuid4())
    token = realm.token("ai-svc", "model-serving:invoke", jti=jti)
    assert realm.authorize(token, "invoke").scope == "invoke"

    write_json(
        realm.trust_path,
        trust_document(K8S_ISSUER, str(realm.jwks_path), GRANTS, revocations={"jti": [jti]}),
    )
    assert rejected(realm.authorize, token, "invoke").reason == "token-revoked"

    write_json(
        realm.trust_path,
        trust_document(
            K8S_ISSUER,
            str(realm.jwks_path),
            GRANTS,
            revocations={"subjects": [{"issuer": K8S_ISSUER, "subject": SUBJECTS["ai-svc"]}]},
        ),
    )
    exc = rejected(realm.authorize, realm.token("ai-svc", "model-serving:invoke"), "invoke")
    assert (exc.status, exc.reason) == (403, "subject-revoked")
    assert (
        realm.authorize(realm.token("canary-verifier", "model-serving:invoke"), "invoke").scope
        == "invoke"
    )

    write_json(
        realm.trust_path,
        trust_document(
            K8S_ISSUER,
            str(realm.jwks_path),
            GRANTS,
            revocations={"kids": [{"issuer": K8S_ISSUER, "kid": RSA_OLD}]},
        ),
    )
    assert (
        rejected(realm.authorize, realm.token("ai-svc", "model-serving:invoke"), "invoke").reason
        == "key-revoked"
    )
    assert (
        realm.authorize(
            realm.token("ai-svc", "model-serving:invoke", key=ec_key(EC_KID)), "invoke"
        ).kid
        == EC_KID
    )


def test_grant_removal_takes_effect_without_restart(realm: Realm) -> None:
    token = realm.token("ops", "model-serving:kill-switch")
    assert realm.authorize(token, "kill-switch").scope == "kill-switch"
    write_json(
        realm.trust_path,
        trust_document(
            K8S_ISSUER, str(realm.jwks_path), [g for g in GRANTS if g[0] != SUBJECTS["ops"]]
        ),
    )
    exc = rejected(realm.authorize, realm.token("ops", "model-serving:kill-switch"), "kill-switch")
    assert exc.reason == "subject-not-granted"


# ── Unsigned headers are never trusted ────────────────────────────────────


def test_unsigned_identity_headers_are_ignored(realm: Realm) -> None:
    spoof = {
        "x-service-identity": SUBJECTS["release"],
        "x-forwarded-client-cert": f"By=spiffe://aivo/model-serving;URI=spiffe://aivo/{SUBJECTS['release']}",
        "x-forwarded-for": "10.0.0.1",
        "x-forwarded-user": "admin",
    }
    exc = rejected(realm.authorize, None, "promote", headers=spoof)
    assert (exc.status, exc.reason) == (401, "missing-credentials")
    # With a valid invoke token the spoofed headers still do not elevate.
    exc = rejected(
        realm.authorize, realm.token("ai-svc", "model-serving:invoke"), "promote", headers=spoof
    )
    assert exc.reason == "scope-not-granted"
    principal = realm.authorize(
        realm.token("ai-svc", "model-serving:invoke"), "invoke", headers=spoof
    )
    assert principal.subject == SUBJECTS["ai-svc"]


# ── Modes: static / dual / identity ───────────────────────────────────────


def test_static_mode_is_refused_in_production_per_request(realm: Realm) -> None:
    env = {"AIVO_ENV": "production", wi.AUTH_MODE_ENV: "static", "INTERNAL_SERVICE_TOKEN": "s3cret"}
    exc = rejected(realm.authorize, None, "invoke", headers={"x-service-token": "s3cret"}, env=env)
    assert (exc.status, exc.reason) == (503, "static-mode-refused-in-production")


def test_static_token_is_refused_in_identity_mode(realm: Realm) -> None:
    env = {**realm.env, "INTERNAL_SERVICE_TOKEN": "s3cret"}
    exc = rejected(realm.authorize, None, "invoke", headers={"x-service-token": "s3cret"}, env=env)
    assert (exc.status, exc.reason) == (401, "missing-credentials")


def test_static_mode_outside_production_accepts_the_shared_token(realm: Realm) -> None:
    env = {
        "AIVO_ENV": "development",
        wi.AUTH_MODE_ENV: "static",
        "INTERNAL_SERVICE_TOKEN": "dev-token",
    }
    principal = realm.authorize(None, "invoke", headers={"x-service-token": "dev-token"}, env=env)
    assert principal.auth_mode == "static" and principal.scope == "invoke"
    assert (
        rejected(
            realm.authorize, None, "invoke", headers={"x-service-token": "wrong"}, env=env
        ).status
        == 401
    )
    # The runner protocol keeps its own narrow credential.
    env["AIVO_TRAINING_RUNNER_TOKEN"] = "runner-token"
    assert (
        realm.authorize(
            None, "campaign.run", headers={"x-runner-token": "runner-token"}, env=env
        ).auth_mode
        == "static-runner"
    )
    assert (
        rejected(
            realm.authorize, None, "campaign.run", headers={"x-service-token": "dev-token"}, env=env
        ).status
        == 401
    )
    assert (
        rejected(
            realm.authorize,
            None,
            "program.govern",
            headers={"x-runner-token": "runner-token"},
            env=env,
        ).status
        == 401
    )
    # A workload assertion is NOT consulted in static mode (one mode, one credential).
    assert (
        rejected(
            realm.authorize, realm.token("ai-svc", "model-serving:invoke"), "invoke", env=env
        ).reason
        == "missing-credentials"
    )


def test_static_mode_unset_credential_fails_closed(realm: Realm) -> None:
    env = {"AIVO_ENV": "development", wi.AUTH_MODE_ENV: "static"}
    exc = rejected(
        realm.authorize, None, "invoke", headers={"x-service-token": "anything"}, env=env
    )
    assert (exc.status, exc.reason) == (503, "static-credential-unconfigured")


def test_dual_mode_accepts_both_during_the_window_and_only_identity_after(realm: Realm) -> None:
    sunset = realm.now + 7 * 86400
    env = {
        **realm.env,
        wi.AUTH_MODE_ENV: "dual",
        wi.SUNSET_ENV: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(sunset)),
        "INTERNAL_SERVICE_TOKEN": "s3cret",
    }
    static = realm.authorize(None, "invoke", headers={"x-service-token": "s3cret"}, env=env)
    assert static.auth_mode == "static"
    identity = realm.authorize(realm.token("ai-svc", "model-serving:invoke"), "invoke", env=env)
    assert identity.auth_mode == "identity"
    # An INVALID bearer token is rejected, never downgraded to the static path.
    exc = rejected(
        realm.authorize, "junk.token.here", "invoke", headers={"x-service-token": "s3cret"}, env=env
    )
    assert exc.reason == "malformed-token"
    # After the sunset the static token is dead; identity keeps working.
    after = sunset + 1
    exc = rejected(
        realm.authorize, None, "invoke", headers={"x-service-token": "s3cret"}, env=env, now=after
    )
    assert (exc.status, exc.reason) == (401, "static-token-sunset")
    late_token = mint(rsa_key(RSA_OLD), k8s_claims(NS, "ai-svc", "model-serving:invoke", now=after))
    assert realm.authorize(late_token, "invoke", env=env, now=after).auth_mode == "identity"


def test_dual_mode_in_production_requires_a_sunset(realm: Realm) -> None:
    env = {**realm.env, wi.AUTH_MODE_ENV: "dual", "INTERNAL_SERVICE_TOKEN": "s3cret"}
    exc = rejected(realm.authorize, None, "invoke", headers={"x-service-token": "s3cret"}, env=env)
    assert (exc.status, exc.reason) == (503, "dual-mode-sunset-unconfigured")
    # Identity still works in the same misconfigured window (fail closed only for static).
    assert (
        realm.authorize(realm.token("ai-svc", "model-serving:invoke"), "invoke", env=env).auth_mode
        == "identity"
    )
    # Outside production, dual without a sunset is a legitimate local setup.
    dev = {**env, "AIVO_ENV": "development"}
    assert (
        realm.authorize(None, "invoke", headers={"x-service-token": "s3cret"}, env=dev).auth_mode
        == "static"
    )


def test_unknown_mode_fails_closed(realm: Realm) -> None:
    env = {**realm.env, wi.AUTH_MODE_ENV: "mesh"}
    exc = rejected(
        realm.authorize, realm.token("ai-svc", "model-serving:invoke"), "invoke", env=env
    )
    assert (exc.status, exc.reason) == (503, "unknown-auth-mode")


def test_identity_mode_without_trust_is_closed_not_open(realm: Realm) -> None:
    env = {"AIVO_ENV": "production", wi.AUTH_MODE_ENV: "identity"}
    exc = rejected(
        realm.authorize, realm.token("ai-svc", "model-serving:invoke"), "invoke", env=env
    )
    assert (exc.status, exc.reason) == (503, "trust-unconfigured")
    realm.trust_path.write_text("{not json", encoding="utf-8")
    exc = rejected(
        realm.authorize, realm.token("ai-svc", "model-serving:invoke"), "invoke", now=realm.now + 1
    )
    assert (exc.status, exc.reason) == (503, "trust-document-invalid")


def test_dual_mode_anonymous_reads_end_with_the_static_window(realm: Realm) -> None:
    """Open reads are a legacy courtesy of the static era: in dual mode they
    stop when the static window closes (and never start in production
    without a sunset). A `read` assertion keeps working."""
    sunset = realm.now + 3600
    env = {
        **realm.env,
        wi.AUTH_MODE_ENV: "dual",
        wi.SUNSET_ENV: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(sunset)),
    }
    assert realm.authorize(None, "read", env=env, open_read=True).auth_mode == "anonymous-legacy"
    exc = rejected(realm.authorize, None, "read", env=env, open_read=True, now=sunset + 1)
    assert (exc.status, exc.reason) == (401, "static-token-sunset")
    late = mint(
        rsa_key(RSA_OLD), k8s_claims(NS, "web-platform-admin", "model-serving:read", now=sunset + 1)
    )
    assert realm.authorize(late, "read", env=env, open_read=True, now=sunset + 1).scope == "read"
    # Production dual without a sunset: closed for anonymous reads too.
    no_sunset = {k: v for k, v in env.items() if k != wi.SUNSET_ENV}
    exc = rejected(realm.authorize, None, "read", env=no_sunset, open_read=True)
    assert (exc.status, exc.reason) == (503, "dual-mode-sunset-unconfigured")
    # Outside production a sunset-less dual window is a legitimate local setup.
    dev = {**no_sunset, "AIVO_ENV": "development"}
    assert realm.authorize(None, "read", env=dev, open_read=True).auth_mode == "anonymous-legacy"


def test_trust_document_problems_are_not_disclosed_to_the_caller(
    realm: Realm, caplog: pytest.LogCaptureFixture
) -> None:
    """An unauthenticated caller gets the reason code only; the operator
    detail (paths, parse errors) goes to the gateway log."""
    realm.trust_path.write_text("{not json", encoding="utf-8")
    with caplog.at_level(logging.ERROR, logger="model-serving-svc.auth"):
        exc = rejected(
            realm.authorize,
            realm.token("ai-svc", "model-serving:invoke"),
            "invoke",
            now=realm.now + 1,
        )
    assert (exc.status, exc.reason) == (503, "trust-document-invalid")
    detail = json.dumps(exc.detail())
    assert str(realm.trust_path) not in detail and "JSON" not in detail
    logged = "\n".join(r.getMessage() for r in caplog.records)
    assert "auth_trust_reload_failed" in logged and "not valid JSON" in logged


def test_read_routes_open_in_legacy_modes_but_scoped_in_identity_mode(realm: Realm) -> None:
    dev = {"AIVO_ENV": "development", wi.AUTH_MODE_ENV: "static"}
    anonymous = realm.authorize(None, "read", env=dev, open_read=True)
    assert anonymous.auth_mode == "anonymous-legacy" and anonymous.scopes == frozenset({"read"})
    exc = rejected(realm.authorize, None, "read", open_read=True)  # identity mode
    assert (exc.status, exc.reason) == (401, "missing-credentials")
    assert (
        realm.authorize(realm.token("console", "model-serving:read"), "read", open_read=True).scope
        == "read"
    )
    exc = rejected(
        realm.authorize, realm.token("ai-svc", "model-serving:invoke"), "read", open_read=True
    )
    assert exc.reason == "scope-not-granted"


def test_missing_and_malformed_authorization(realm: Realm) -> None:
    exc = rejected(realm.authorize, None, "invoke")
    assert (exc.status, exc.reason) == (401, "missing-credentials")
    for value in ("Basic abc", "Bearer", "Bearer  ", "token abc"):
        exc = rejected(realm.authorize, None, "invoke", headers={"authorization": value})
        assert (exc.status, exc.reason) == (401, "malformed-authorization")


# ── Trust document validation ─────────────────────────────────────────────


def test_trust_document_validation_is_fail_closed(tmp_path: Path) -> None:
    good = trust_document(K8S_ISSUER, str(tmp_path / "jwks.json"), GRANTS)
    parsed = wi.parse_trust_document(good)
    assert parsed.grants[(K8S_ISSUER, SUBJECTS["ai-svc"])] == frozenset({"invoke"})
    assert parsed.digest.startswith("sha256:")

    def problems(document: Any) -> str:
        with pytest.raises(wi.TrustConfigError) as excinfo:
            wi.parse_trust_document(document)
        return "; ".join(excinfo.value.problems)

    assert "unknown scope" in problems(
        trust_document(K8S_ISSUER, "/j", [(SUBJECTS["ai-svc"], ["admin"])])
    )
    assert "unconfigured issuer" in problems(
        {**good, "grants": [{"issuer": CI_ISSUER, "subject": "x", "scopes": ["invoke"]}]}
    )
    assert "duplicate grant" in problems(
        trust_document(
            K8S_ISSUER, "/j", [(SUBJECTS["ai-svc"], ["invoke"]), (SUBJECTS["ai-svc"], ["read"])]
        )
    )
    assert "https:// URL" in problems(
        {"issuers": [{"issuer": CI_ISSUER, "jwksUrl": "http://x/jwks"}], "grants": good["grants"]}
    )
    assert "exactly one of jwksFile / jwksUrl" in problems(
        {"issuers": [{"issuer": K8S_ISSUER}], "grants": good["grants"]}
    )
    assert "non-empty array" in problems({"issuers": [], "grants": []})
    assert "unsupported" in problems(trust_document(K8S_ISSUER, "/j", GRANTS, algorithms=["HS256"]))
    assert "clockSkewSeconds" in problems({**good, "clockSkewSeconds": 900})
    assert "must be a JSON object" in problems([])
    assert "singleUse must be a boolean" in problems(
        {**good, "scopePolicy": {"invoke": {"singleUse": "yes"}}}
    )
    assert "maxTokenTtlSeconds" in problems(
        {**good, "issuers": [{**good["issuers"][0], "maxTokenTtlSeconds": 10**6}]}
    )


def test_parse_sunset_requires_an_aware_timestamp() -> None:
    assert wi.parse_sunset(None) is None
    assert wi.parse_sunset("") is None
    assert wi.parse_sunset("2026-10-01T00:00:00") is None  # naive → ambiguous → no sunset
    assert wi.parse_sunset("garbage") is None
    parsed = wi.parse_sunset("2026-10-01T00:00:00Z")
    assert parsed is not None and parsed.tzinfo is not None
    assert wi.parse_sunset("2026-10-01T02:00:00+02:00") == parsed


# ── Audit: actor, scope, reason, request id — never bearer material ───────


def test_audit_log_records_decisions_without_bearer_material(
    realm: Realm, caplog: pytest.LogCaptureFixture
) -> None:
    static_env = {
        **realm.env,
        wi.AUTH_MODE_ENV: "dual",
        wi.SUNSET_ENV: "2999-01-01T00:00:00Z",
        "INTERNAL_SERVICE_TOKEN": "super-secret-static",
    }
    invoke_token = realm.token("ai-svc", "model-serving:invoke")
    promote_token = realm.token("release", "model-serving:promote")
    with caplog.at_level(logging.DEBUG):
        realm.authorize(invoke_token, "invoke", headers={"x-request-id": "req-accept-1"})
        rejected(
            realm.authorize, invoke_token, "promote", headers={"x-request-id": "req-escalate-2"}
        )
        realm.authorize(promote_token, "promote", headers={"x-request-id": "req-promote-3"})
        rejected(
            realm.authorize, promote_token, "promote", headers={"x-request-id": "req-replay-4"}
        )
        realm.authorize(
            None,
            "invoke",
            headers={"x-service-token": "super-secret-static", "x-request-id": "req-static-5"},
            env=static_env,
        )
        rejected(
            realm.authorize,
            "eyJ.bogus.token",
            "invoke",
            headers={"x-request-id": "req-bogus-6"},
            env=static_env,
        )
    records = [
        json.loads(r.getMessage())
        for r in caplog.records
        if r.name == "model-serving-svc.auth" and r.getMessage().startswith("{")
    ]
    decisions = [r for r in records if r["event"] == "auth_decision"]
    by_request = {r["requestId"]: r for r in decisions}
    assert by_request["req-accept-1"] == {
        **by_request["req-accept-1"],
        "outcome": "accepted",
        "subject": SUBJECTS["ai-svc"],
        "scope": "invoke",
        "authMode": "identity",
        "issuer": K8S_ISSUER,
    }
    assert (
        by_request["req-escalate-2"]["outcome"] == "rejected"
        and by_request["req-escalate-2"]["reason"] == "scope-not-granted"
    )
    assert (
        by_request["req-promote-3"]["scope"] == "promote"
        and by_request["req-promote-3"]["jtiDigest"]
    )
    assert by_request["req-replay-4"]["reason"] == "replay-detected"
    assert (
        by_request["req-static-5"]["authMode"] == "static"
        and by_request["req-static-5"]["reason"] == "static-credential-during-dual-window"
    )
    assert by_request["req-bogus-6"]["reason"] == "malformed-token"
    everything = "\n".join(r.getMessage() for r in caplog.records)
    for secret in (
        invoke_token,
        promote_token,
        "super-secret-static",
        invoke_token.split(".")[2],
        promote_token.split(".")[2],
    ):
        assert secret not in everything
    for record in decisions:
        assert "token" not in {k.lower() for k in record}
        jti = json.loads(wi.b64url_decode(promote_token.split(".")[1]))["jti"]
        assert jti not in json.dumps(record)  # only a truncated digest is logged


def test_principal_audit_view_carries_no_secrets(realm: Realm) -> None:
    token = realm.token("release", "model-serving:rollback")
    principal = realm.authorize(token, "rollback")
    view = principal.audit()
    assert view["subject"] == SUBJECTS["release"] and view["scope"] == "rollback"
    assert token not in json.dumps(view)
    assert len(view["jtiDigest"]) == 16


# ── Operator preflight ────────────────────────────────────────────────────


def test_trust_check_reports_keys_and_posture(realm: Realm, tmp_path: Path) -> None:
    dev_env = {**realm.env, "AIVO_ENV": "development"}
    report = wi.trust_check(dev_env, local_state())
    assert report["ok"] is True
    assert report["issuers"][0]["kids"] == sorted([RSA_OLD, EC_KID])
    assert report["trust"]["grants"][0]["scopes"]
    assert (
        "invoke" in report["trust"]["singleUseScopes"]
        or "promote" in report["trust"]["singleUseScopes"]
    )
    # The shared-state posture is always reported; process-local is a
    # finding outside production and a BLOCKER in production.
    assert report["sharedState"]["status"] == "process-local"
    assert any("PROCESS-LOCAL" in p for p in report["problems"])
    report = wi.trust_check(realm.env, local_state())  # production
    assert report["ok"] is False and any("PROD-AUTH-SHARED-STATE" in p for p in report["problems"])
    # No keys loadable → not ok, with the reason visible.
    write_json(realm.trust_path, trust_document(K8S_ISSUER, str(tmp_path / "absent.json"), GRANTS))
    report = wi.trust_check(dev_env, local_state())
    assert report["ok"] is False and "no verification keys" in report["issuers"][0]["problem"]
    # Static in production → not ok.
    report = wi.trust_check(
        {
            "AIVO_ENV": "production",
            wi.AUTH_MODE_ENV: "static",
            wi.TRUST_FILE_ENV: str(realm.trust_path),
        },
        local_state(),
    )
    assert report["ok"] is False and any("static mode" in p for p in report["problems"])


def test_cli_scopes_and_trust_check(
    realm: Realm, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    assert wi.main(["--scopes"]) == 0
    printed = json.loads(capsys.readouterr().out)
    assert set(printed) == set(wi.SCOPES)
    for key, value in realm.env.items():
        monkeypatch.setenv(key, value)
    # No registry for this process (a DB-backed run may already hold a cached engine).
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr("model_serving_svc.db.get_engine", lambda: None)
    # Production + process-local shared state is a blocker: exit 1, reason printed.
    assert wi.main(["--trust-check"]) == 1
    printed = json.loads(capsys.readouterr().out)
    assert printed["ok"] is False and printed["sharedState"]["status"] == "process-local"
    monkeypatch.setenv("AIVO_ENV", "development")
    assert wi.main(["--trust-check"]) == 0
    assert json.loads(capsys.readouterr().out)["ok"] is True
    assert wi.main([]) == 2
