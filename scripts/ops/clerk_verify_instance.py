#!/usr/bin/env python3
"""
Prove that a set of Clerk credentials all describe ONE instance (ADR 0022).

WHY THIS EXISTS
identity-svc verifies Clerk session tokens NETWORKLESSLY in production —
CLERK_JWT_KEY is mandatory there (assertClerkBootConfig), so the secret key is
never exercised until AFTER a token has already verified, at the Backend API
call in account resolution. That ordering hides a whole class of seeding
mistakes behind a working sign-in:

  * a CLERK_SECRET_KEY from a DIFFERENT Clerk instance than the publishable
    key — every token verifies, then `users.getUser` 404s and the exchange
    answers 502 identity_temporarily_unavailable;
  * a revoked or mistyped secret key — same shape, Clerk answers 401;
  * a STALE CLERK_JWT_KEY after a dashboard key rotation — now verification
    itself fails and every adult is told their session expired.

Each one reaches the user as a generic auth screen with no cause on it. This
check finds all three from OUTSIDE the cluster, before the values are written,
by asking the two independent authorities to agree:

  Frontend API  https://<host>/.well-known/jwks.json      (host DERIVED from the
                                                           publishable key)
  Backend API   https://api.clerk.com/v1/jwks             (authenticated with
                                                           the secret key)

Same instance ⇒ byte-identical key material. The seeded PEM must then be one of
those keys. Nothing secret is printed: key ids are truncated, moduli are
compared as digests, and the secret key is only ever sent to Clerk.

Inputs (env): AIVO_SECRET_NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
AIVO_SECRET_CLERK_SECRET_KEY, AIVO_SECRET_CLERK_JWT_KEY.
Exit 0 = consistent; 1 = a named mismatch; 2 = could not complete the check.
"""
from __future__ import annotations

import base64
import binascii
import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request

TIMEOUT = 20


def fail(title: str, body: str, code: int = 1) -> "None":
    print(f"::error title={title}::{body}")
    sys.exit(code)


def b64url_to_int(value: str) -> int:
    padded = value + "=" * (-len(value) % 4)
    return int.from_bytes(base64.urlsafe_b64decode(padded), "big")


def frontend_host(publishable_key: str) -> str:
    """pk_(test|live)_<base64("frontend-api-host$")> — the same derivation the
    seeding workflow uses for CLERK_ISSUER, so this check and the seeded issuer
    can never disagree about which instance is meant."""
    payload = re.sub(r"^pk_(test|live)_", "", publishable_key.strip())
    payload += "=" * (-len(payload) % 4)
    try:
        host = base64.b64decode(payload).decode("ascii").rstrip("$")
    except (binascii.Error, UnicodeDecodeError, ValueError):
        fail("Unreadable publishable key", "It does not decode to a Frontend API host.", 2)
    if not re.fullmatch(r"[A-Za-z0-9.-]+", host):
        fail("Unreadable publishable key", "Decoded host is not a hostname.", 2)
    return host


def get_json(url: str, bearer: str | None = None) -> tuple[int, object]:
    req = urllib.request.Request(url, headers={"accept": "application/json"})
    if bearer:
        req.add_header("authorization", f"Bearer {bearer}")
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as res:
            return res.status, json.loads(res.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return e.code, None
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError) as e:
        return 0, str(e)


def rsa_keys(jwks: object) -> dict[str, int]:
    """{kid: modulus} for every RSA signing key in a JWKS document."""
    out: dict[str, int] = {}
    keys = jwks.get("keys") if isinstance(jwks, dict) else None
    for key in keys or []:
        if isinstance(key, dict) and key.get("kty") == "RSA" and key.get("n"):
            out[str(key.get("kid", ""))] = b64url_to_int(str(key["n"]))
    return out


def pem_modulus(pem: str) -> int:
    """Modulus of an RSA public key PEM, via openssl (no third-party deps on
    the runner). Accepts the dashboard's SPKI 'BEGIN PUBLIC KEY' block."""
    proc = subprocess.run(
        ["openssl", "rsa", "-pubin", "-noout", "-modulus"],
        input=pem.strip().encode() + b"\n",
        capture_output=True,
    )
    if proc.returncode != 0:
        fail(
            "CLERK_JWT_KEY is not an RSA public key",
            "Copy the full PEM from Clerk Dashboard → API keys → JWT public key.",
            2,
        )
    match = re.search(r"Modulus=([0-9A-Fa-f]+)", proc.stdout.decode())
    if not match:
        fail("CLERK_JWT_KEY is not an RSA public key", "openssl reported no modulus.", 2)
    return int(match.group(1), 16)


def digest(modulus: int) -> str:
    """Short, non-reversible label for a public modulus — safe to print, and
    enough to see at a glance whether two key sets are the same."""
    raw = modulus.to_bytes((modulus.bit_length() + 7) // 8, "big")
    return hashlib.sha256(raw).hexdigest()[:12]


def main() -> None:
    pk = os.environ.get("AIVO_SECRET_NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "").strip()
    sk = os.environ.get("AIVO_SECRET_CLERK_SECRET_KEY", "").strip()
    pem = os.environ.get("AIVO_SECRET_CLERK_JWT_KEY", "")
    if not (pk and sk and pem.strip()):
        fail("Missing inputs", "publishable key, secret key and JWT key are all required.", 2)

    host = frontend_host(pk)
    print(f"Frontend API host (from the publishable key): {host}")

    status, doc = get_json(f"https://{host}/.well-known/jwks.json")
    if status != 200 or not isinstance(doc, dict):
        fail(
            "Frontend API unreachable",
            f"GET https://{host}/.well-known/jwks.json returned {status}. "
            "Is the publishable key from the intended instance, and its domain live?",
            2,
        )
    frontend = rsa_keys(doc)
    if not frontend:
        fail("Frontend API returned no RSA keys", f"{host} published an empty JWKS.", 2)

    status, doc = get_json("https://api.clerk.com/v1/jwks", bearer=sk)
    if status in (401, 403):
        fail(
            "CLERK_SECRET_KEY rejected by Clerk",
            f"api.clerk.com answered {status}. The key is revoked, mistyped, or from another "
            "Clerk account. Sign-in would still WORK and every exchange would fail 502.",
        )
    if status != 200 or not isinstance(doc, dict):
        fail(
            "Clerk Backend API unreachable",
            f"GET https://api.clerk.com/v1/jwks returned {status}.",
            2,
        )
    backend = rsa_keys(doc)
    if not backend:
        fail("Backend API returned no RSA keys", "api.clerk.com published an empty JWKS.", 2)

    fdig = sorted(digest(m) for m in frontend.values())
    bdig = sorted(digest(m) for m in backend.values())
    print(f"Frontend keys: {', '.join(f'{k[:10]}…' for k in frontend)} → {fdig}")
    print(f"Backend  keys: {', '.join(f'{k[:10]}…' for k in backend)} → {bdig}")
    if fdig != bdig:
        fail(
            "Secret key and publishable key are DIFFERENT Clerk instances",
            "The Backend API's signing keys do not match the ones the publishable key's "
            f"Frontend API ({host}) publishes. Session tokens would verify and every "
            "exchange would fail 502 identity_temporarily_unavailable. Re-copy both keys "
            "from the SAME instance.",
        )

    seeded = pem_modulus(pem)
    print(f"Seeded CLERK_JWT_KEY → {digest(seeded)}")
    if digest(seeded) not in fdig:
        fail(
            "CLERK_JWT_KEY is not a current key of this instance",
            "The seeded PEM is not in the instance's live JWKS — it is stale (rotated) or "
            "from another instance. identity-svc verifies networkless in production, so "
            "EVERY adult would be told their session expired. Re-copy it from "
            "Clerk Dashboard → API keys → JWT public key.",
        )

    print("OK — publishable key, secret key and JWT key all describe one live Clerk instance.")


if __name__ == "__main__":
    main()
