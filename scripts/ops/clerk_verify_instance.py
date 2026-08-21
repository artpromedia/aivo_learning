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

METHOD CAPABILITIES (design contract spec/03 + spec/07). Beyond the key
checks, the verifier interrogates the instance's Frontend API environment
document (GET https://<host>/v1/environment — public configuration, no
secret) and certifies each auth method the apps could surface:

  email_code · phone_code · password · passkey · google · apple · microsoft

A method is "ok" only when the instance actually offers it (attribute enabled
+ usable as a first factor; social connection enabled + authenticatable).
The verdicts cross-check the surfacing flags: CLERK_SMS_ENABLED=true against
an instance with NO phone_code factor is the exact stranding failure spec/07
documents (staging's historical posture) and FAILS the run — a method must
never render against an instance that cannot serve it. The same rule covers
CLERK_SOCIAL_ENABLED and each provider connection.

--capabilities-out=PATH writes the machine-readable manifest consumed by the
web/mobile capability contract (CLERK_METHOD_CAPABILITIES →
apps/web/src/lib/auth/capabilities.ts): {schema:1, generatedAt, frontendApi,
methods:{...verdicts}}. A failed optional method is recorded "failed" so the
start screens withdraw it (uncertified means absent) even when the env flag
was left on.

Also verified here: custom-domain reachability (the environment + JWKS fetch
IS the domain probe for clerk[.staging].aivolearning.com), web-CSP
compatibility (the Frontend API host must be admitted by the middleware CSP's
allowlist — mirrored from apps/web/src/lib/auth/clerk-csp.ts), callback/
redirect configuration (display config URLs must be https and, when
AIVO_EXPECT_WEB_ORIGIN is set, on the expected origin), and SMS country
policy (reported when the API exposes it; otherwise named as
dashboard-managed so the operator checklist owns it — never silently
skipped). Names and statuses only are printed, never key material.

Inputs (env): AIVO_SECRET_NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
AIVO_SECRET_CLERK_SECRET_KEY, AIVO_SECRET_CLERK_JWT_KEY.
Optional (env): CLERK_SMS_ENABLED, CLERK_SOCIAL_ENABLED (surfacing flags to
cross-check), AIVO_EXPECT_WEB_ORIGIN (callback origin assertion).
Optional (argv): --capabilities-out=PATH, --skip-capabilities.
Exit 0 = consistent; 1 = a named mismatch; 2 = could not complete the check.
"""
from __future__ import annotations

import base64
import binascii
import datetime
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
    # Explicit UA: Cloudflare in front of api.clerk.com answers 403 to
    # urllib's default "Python-urllib/x" from datacenter IPs (bastion, CI
    # runners) BEFORE auth is evaluated — which this script would then
    # misreport as a revoked key (observed 2026-08-21, staging reseed).
    req = urllib.request.Request(
        url,
        headers={
            "accept": "application/json",
            "user-agent": "aivo-clerk-verify/1 (+https://aivolearning.com)",
        },
    )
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


# ---------------------------------------------------------------------------
# Method capabilities (spec/03 + spec/07)
# ---------------------------------------------------------------------------

METHOD_IDS = (
    "email_code",
    "phone_code",
    "password",
    "passkey",
    "google",
    "apple",
    "microsoft",
    "enterprise_sso",
)

# Mirror of the middleware CSP's Clerk allowlist —
# apps/web/src/lib/auth/clerk-csp.ts (static hosts + the dev wildcard + the
# derived-host rule). Update BOTH when a custom domain is added.
CSP_STATIC_HOSTS = {"clerk.staging.aivolearning.com", "clerk.aivolearning.com"}
CSP_DEV_SUFFIX = ".clerk.accounts.dev"


def flag_on(name: str, default: bool = False) -> bool:
    raw = os.environ.get(name)
    if raw is None:
        return default
    return raw.strip().lower() == "true" if not default else raw.strip().lower() != "false"


def fetch_environment(host: str) -> dict | None:
    """The instance's public environment document (no secret involved)."""
    status, doc = get_json(f"https://{host}/v1/environment")
    if status != 200 or not isinstance(doc, dict):
        print(f"::warning title=Environment document unavailable::GET https://{host}/v1/environment returned {status}.")
        return None
    return doc


def attribute(env_doc: dict, name: str) -> dict:
    us = env_doc.get("user_settings")
    attrs = us.get("attributes") if isinstance(us, dict) else None
    value = attrs.get(name) if isinstance(attrs, dict) else None
    return value if isinstance(value, dict) else {}


def social_entry(env_doc: dict, strategy: str) -> dict:
    us = env_doc.get("user_settings")
    social = us.get("social") if isinstance(us, dict) else None
    value = social.get(strategy) if isinstance(social, dict) else None
    return value if isinstance(value, dict) else {}


def method_verdicts(env_doc: dict) -> dict[str, str]:
    """Per-method 'ok'/'failed' from the environment document. Tolerant of
    payload evolution: a shape we cannot read yields 'unknown', which the
    capability contract treats as uncertified (fail closed)."""
    verdicts: dict[str, str] = {}

    def first_factor(attr: dict, verification_names: tuple[str, ...]) -> str:
        if not attr:
            return "unknown"
        enabled = bool(attr.get("enabled"))
        usable = bool(attr.get("used_for_first_factor"))
        verifications = attr.get("verifications")
        # Clerk's live environment documents name the phone verification
        # "phone_code" (verified against the production instance); older
        # payloads say "sms_code" — accept any of the given names.
        has_verification = (
            isinstance(verifications, list)
            and any(v in verifications for v in verification_names)
        ) or verifications is None
        return "ok" if (enabled and usable and has_verification) else "failed"

    verdicts["email_code"] = first_factor(attribute(env_doc, "email_address"), ("email_code",))
    verdicts["phone_code"] = first_factor(
        attribute(env_doc, "phone_number"), ("phone_code", "sms_code")
    )
    pw = attribute(env_doc, "password")
    verdicts["password"] = "ok" if pw.get("enabled") else ("failed" if pw else "unknown")
    pk_attr = attribute(env_doc, "passkey")
    if pk_attr:
        verdicts["passkey"] = "ok" if pk_attr.get("enabled") else "failed"
    else:
        us = env_doc.get("user_settings")
        pk_settings = us.get("passkey_settings") if isinstance(us, dict) else None
        verdicts["passkey"] = (
            "ok" if isinstance(pk_settings, dict) and pk_settings.get("allow_autofill") is not None else "unknown"
        )

    for provider in ("google", "apple", "microsoft"):
        entry = social_entry(env_doc, f"oauth_{provider}")
        if not entry:
            verdicts[provider] = "failed"  # connection absent = not certified
            continue
        enabled = bool(entry.get("enabled"))
        # Certified for SIGN-IN and SIGN-UP: the connection must authenticate
        # (not merely link) and must not be blocked for either direction.
        authenticatable = bool(entry.get("authenticatable", True))
        blocked = bool(entry.get("not_selectable")) or bool(entry.get("block_email_subaddresses_for_sign_up_only"))
        verdicts[provider] = "ok" if (enabled and authenticatable and not blocked) else "failed"

    # AIVO's own SSO discovery door — not a Clerk factor; always offered.
    verdicts["enterprise_sso"] = "ok"
    return verdicts


def check_csp_compatibility(host: str) -> None:
    """The web CSP must admit this instance's Frontend API host."""
    admitted = host in CSP_STATIC_HOSTS or host.endswith(CSP_DEV_SUFFIX)
    if admitted:
        print(f"CSP compatibility: {host} is admitted by the web CSP allowlist.")
        return
    # The middleware also DERIVES the host from the same publishable key, so a
    # syntactically valid novel host is admitted dynamically — say so, and
    # verify the same hostname grammar the deriver enforces.
    if re.fullmatch(r"[a-z0-9]([a-z0-9-]{0,62})?(\.[a-z0-9]([a-z0-9-]{0,62})?)+", host):
        print(
            f"CSP compatibility: {host} is not in the static allowlist; the middleware "
            "admits it via publishable-key derivation (clerk-csp.ts)."
        )
        return
    fail(
        "Frontend API host incompatible with the web CSP",
        f"{host} matches neither the static allowlist nor the derivable-host grammar — "
        "Clerk scripts/XHR would be blocked in the browser.",
    )


def check_callbacks(env_doc: dict) -> None:
    display = env_doc.get("display_config")
    display = display if isinstance(display, dict) else {}
    expected_origin = os.environ.get("AIVO_EXPECT_WEB_ORIGIN", "").strip().rstrip("/")
    checked = 0
    for key in ("sign_in_url", "sign_up_url", "home_url", "after_sign_in_url", "after_sign_up_url"):
        url = display.get(key)
        if not isinstance(url, str) or not url:
            continue
        checked += 1
        if not url.startswith("https://"):
            fail("Callback configuration is not https", f"display_config.{key} = a non-https URL.")
        if expected_origin and not url.startswith(expected_origin):
            print(
                f"::warning title=Callback origin differs::display_config.{key} does not start with "
                f"{expected_origin} — confirm the redirect configuration deliberately points elsewhere."
            )
    print(f"Callback configuration: {checked} display-config URL(s) checked, all https." if checked else "Callback configuration: display config exposes no URLs to check.")


def check_country_policy(env_doc: dict, sms_flag: bool) -> None:
    """SMS country allowlist — reported when the API exposes it; otherwise
    NAMED as dashboard-managed so the manual checklist owns it."""
    phone = attribute(env_doc, "phone_number")
    countries = None
    for key in ("allowed_country_codes", "sms_allowed_country_codes", "country_codes"):
        value = phone.get(key)
        if isinstance(value, list):
            countries = value
            break
    if countries is not None:
        names = ", ".join(str(c) for c in countries[:20]) or "(empty)"
        print(f"SMS country policy: allowlist = {names}")
        if sms_flag and not countries:
            fail(
                "SMS enabled with an empty country allowlist",
                "CLERK_SMS_ENABLED=true but the instance would deliver to no region — every "
                "phone sign-in would strand on 'unsupported region'.",
            )
    elif sms_flag:
        print(
            "::warning title=SMS country policy is dashboard-managed::The API does not expose the "
            "country allowlist; verify it manually per docs/auth/clerk-sms-operations.md §2 "
            "(launch posture: US + Canada)."
        )


def run_capability_checks(host: str, capabilities_out: str | None) -> None:
    env_doc = fetch_environment(host)
    sms_flag = flag_on("CLERK_SMS_ENABLED")
    social_flag = flag_on("CLERK_SOCIAL_ENABLED", default=True)

    if env_doc is None:
        # Reachability of /v1/environment failed while JWKS succeeded —
        # unusual; without the document nothing can be certified.
        verdicts = {m: "unknown" for m in METHOD_IDS}
        verdicts["enterprise_sso"] = "ok"
    else:
        verdicts = method_verdicts(env_doc)
        check_csp_compatibility(host)
        check_callbacks(env_doc)
        check_country_policy(env_doc, sms_flag)

    print("Method capabilities:")
    for method in METHOD_IDS:
        print(f"  {method}: {verdicts.get(method, 'unknown')}")

    # Required baseline: email code + password must exist — without them the
    # unified start has no recovery floor. Deploy-blocking.
    for required in ("email_code", "password"):
        if verdicts.get(required) == "failed":
            fail(
                f"Required method {required} is not configured on this instance",
                "The unified start's recovery baseline (spec/03) needs email codes and "
                "password sign-in. Enable them in Clerk Dashboard → User & authentication.",
            )

    # Surfacing-flag cross-checks: a flag that would RENDER a method the
    # instance cannot serve is the stranding failure this verifier exists to
    # prevent (spec/07 'No phone_code factor').
    if sms_flag and verdicts.get("phone_code") != "ok":
        fail(
            "CLERK_SMS_ENABLED=true but the instance has no usable phone_code factor",
            "Every phone sign-in would strand on an error about codes that were never sent. "
            "Either enable phone identification + SMS on the instance, or set the flag false. "
            "The capability manifest records phone_code=failed so surfaces withdraw the method.",
        )
    if social_flag:
        provider_verdicts = {p: verdicts.get(p) for p in ("google", "apple", "microsoft")}
        broken = [p for p, v in provider_verdicts.items() if v != "ok"]
        if len(broken) == 3:
            fail(
                "CLERK_SOCIAL_ENABLED but no provider connection is certified",
                "All three provider buttons would fail at redirect. Configure the connections "
                "(docs/auth/clerk-dashboard-configuration.md §5) or set CLERK_SOCIAL_ENABLED=false.",
            )
        for p in broken:
            print(
                f"::warning title=Provider {p} is not certified::The {p} connection is missing, "
                "disabled, or not authenticatable — the capability manifest records it 'failed' "
                "so no surface renders the button."
            )

    if capabilities_out:
        manifest = {
            "schema": 1,
            "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z"),
            "frontendApi": host,
            "methods": {m: verdicts.get(m, "unknown") for m in METHOD_IDS},
        }
        with open(capabilities_out, "w", encoding="utf-8") as handle:
            json.dump(manifest, handle, indent=2)
            handle.write("\n")
        print(f"Capability manifest written: {capabilities_out}")


def main() -> None:
    argv = sys.argv[1:]
    capabilities_out = None
    skip_capabilities = False
    for arg in argv:
        if arg.startswith("--capabilities-out="):
            capabilities_out = arg.split("=", 1)[1]
        elif arg == "--skip-capabilities":
            skip_capabilities = True
        else:
            fail("Unknown argument", f"{arg!r} — supported: --capabilities-out=PATH, --skip-capabilities.", 2)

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

    if not skip_capabilities:
        run_capability_checks(host, capabilities_out)
        print("OK — method capabilities verified against the live instance.")


if __name__ == "__main__":
    main()
