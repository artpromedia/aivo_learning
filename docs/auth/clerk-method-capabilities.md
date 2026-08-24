# Clerk method capabilities — "uncertified means absent"

The capability chain (design contract spec/03) that decides whether an auth
method renders on any start screen, web or native:

```
product policy            Clerk instance                region        runtime
(AUTH_PROVIDER,      →    certification            →   (SMS      →   (health /
 CLERK_SMS_ENABLED,       (the verifier's method        country       abuse pause /
 CLERK_SOCIAL_ENABLED)    manifest)                     allowlist)    rate limit)
```

Only a method that is green at EVERY gate renders. There is no disabled or
greyed-out method state anywhere: a method that is not certified for this
environment is absent, and a method that fails at runtime is withdrawn with
honest copy about the CHANNEL (never about AIVO's ability to verify).

## The failure this exists to prevent

A surface with `CLERK_SMS_ENABLED=true` pointed at a Clerk instance whose
phone identification is off. Every user who picks phone is stranded on
"we're having trouble checking codes" for a code that was never sent — the
truth was knowable at build time (spec/07; staging's historical posture).

## The pieces

| Piece | Where | What it does |
|---|---|---|
| Verifier | `scripts/ops/clerk_verify_instance.py` | On top of the key/JWKS consistency checks: certifies email/phone/password/passkey/Google/Apple/Microsoft against the live instance's `/v1/environment`, checks custom-domain reachability, web-CSP compatibility, callback configuration and SMS country policy, and cross-checks the committed surfacing flags. `--capabilities-out` writes the manifest. Fails the run when a flag would surface an unserved method. |
| Seed workflow | `.github/workflows/seed-clerk-vault.yml` | Runs the verifier self-tests + live checks before any Vault write; uploads the manifest artifact and seeds it to Vault as `CLERK_METHOD_CAPABILITIES` (identity doc → `aivo-common-env` → identity-svc AND web pods). |
| Pre-deploy gate | `scripts/ci/clerk-capability-gate.mjs` (wired into `deploy-staging.yml` / `deploy-production.yml`) | Zero-secret re-check at deploy time: probes the gate host's public environment document (the committed custom domain, or the `STAGING_CLERK_FRONTEND_API` / `PRODUCTION_CLERK_FRONTEND_API` repo-variable override while the domain is unprovisioned) and blocks a deploy whose committed flags would surface an unserved method. **Fail-closed in production** (red-team 2026-08): an unresolvable host is an error there, never `PENDING` — a promotion cannot ride on certification that did not execute; staging keeps the loud-`PENDING` posture. **Instance coherence (production)**: the deploy downloads the seed workflow's capability-manifest artifact and the gate requires its `frontendApi` (derived from the seeded publishable key) to equal the certified host — a mismatch blocks the promotion; a MISSING manifest warns loudly (Vault is ClusterIP-only today, so the seed workflow cannot run from a GitHub runner — flip the warning to fail-closed once Vault gets a runner-reachable endpoint), still with zero secrets in the pipeline. Break-glass: `AIVO_CLERK_GATE=skip` (fed from `STAGING_AIVO_CLERK_GATE` / `PRODUCTION_AIVO_CLERK_GATE_*` so a staging skip can never flip production) — warning-only in staging; in production it additionally requires `PRODUCTION_AIVO_CLERK_GATE_SKIP_TICKET` and an unexpired `PRODUCTION_AIVO_CLERK_GATE_SKIP_EXPIRY` (real UTC calendar date). |
| Web contract | `apps/web/src/lib/auth/capabilities.ts` (consumed via `serverAuthCapabilities()` by `/signin`, `/signin/phone`, `/signin/recovery`) | The typed nine-state model. Closed world when a manifest is present: an uncertified method is withdrawn; a stale (> `CLERK_CAPABILITIES_MAX_AGE_HOURS`, default 168h) or malformed manifest withdraws every OPTIONAL method (`stale_certification`). Email code + password are the recovery baseline and are never withdrawn. |
| Native mirror | `apps/mobile/src/authCapabilities.ts` | Same semantics from `EXPO_PUBLIC_*` env; pinned to identical verdicts by the shared vectors in `apps/web/src/lib/auth/__tests__/capability-parity-vectors.json`. |

## Manifest format

```json
{
  "schema": 1,
  "generatedAt": "2026-08-20T18:00:00Z",
  "frontendApi": "clerk.staging.aivolearning.com",
  "methods": {
    "email_code": "ok", "phone_code": "failed", "password": "ok",
    "passkey": "ok", "google": "ok", "apple": "ok", "microsoft": "ok",
    "enterprise_sso": "ok"
  }
}
```

Verdicts: `ok` (certified for sign-in AND sign-up) · `failed` (absent,
disabled, or not authenticatable — the method is withdrawn) · `unavailable`
(runtime outage — withdrawn, and the start screen shows the provider-outage
banner when all of social is down) · `unknown` (unreadable shape — treated as
uncertified).

## Operational rules

- **A failed optional method must stop that method from being surfaced.** The
  manifest is the mechanism; the verifier and the deploy gate are the
  enforcement. Never hand-edit a manifest to turn a method on.
- **No manifest ≠ certified.** Dev environments run flags-only (documented
  posture). Prod-like environments get the manifest from the seed workflow;
  re-run it (mode=check re-verifies without writing) after any Clerk
  dashboard change — flag flips without a re-probe age into
  `stale_certification` and the optional methods go dark on the next deploy
  of a fresh manifest, not silently.
- **Recovery floor.** Email code + password render regardless of manifest
  state, so an optional-method failure can never remove every door
  (spec/15: a provider outage leaves at least two working methods).
