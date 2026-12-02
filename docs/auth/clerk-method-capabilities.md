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
| Pre-deploy gate | `scripts/ci/clerk-capability-gate.mjs` (wired into `deploy-staging.yml` / `deploy-production.yml`) | Zero-secret re-check at deploy time: probes the gate host's public environment document (the committed custom domain, or the `STAGING_CLERK_FRONTEND_API` / `PRODUCTION_CLERK_FRONTEND_API` repo-variable override while the domain is unprovisioned) and blocks a deploy whose committed flags would surface an unserved method. **Fail-closed in production** (red-team 2026-08): an unresolvable host is an error there, never `PENDING` — a promotion cannot ride on certification that did not execute; staging keeps the loud-`PENDING` posture. **Instance coherence (production)**: the deploy downloads the seed workflow's capability-manifest artifact and the gate requires its `frontendApi` (derived from the seeded publishable key) to equal the certified host — a never-executed seeding or a repo variable naming the wrong instance blocks the promotion (the seed workflow tunnels to the ClusterIP Vault over the environment's kubeconfig; `mode=check` mints the manifest), still with zero secrets in the pipeline. Break-glass: `AIVO_CLERK_GATE=skip` (fed from `STAGING_AIVO_CLERK_GATE` / `PRODUCTION_AIVO_CLERK_GATE_*` so a staging skip can never flip production) — warning-only in staging; in production it additionally requires `PRODUCTION_AIVO_CLERK_GATE_SKIP_TICKET` and an unexpired `PRODUCTION_AIVO_CLERK_GATE_SKIP_EXPIRY` (real UTC calendar date). |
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

## Renewal, propagation and the deployed preflight

**Incident (Deploy — Staging run 38675319380, candidate `6c6d94cb`).** The
pre-deploy provider gate was green, yet the staging web pod resolved
`phone_code`, `passkey`, `google`, `apple` and `microsoft` as
`stale_certification` (`certifiedAt=null`). J3 found no social buttons and J12
timed out on the phone control. The only successful `seed-clerk-vault.yml`
runs on record were production (last 2026-09-04); nothing renewed the staging
manifest, so the 168-hour limit eventually withdrew every optional method.
The exact subcause on the pod (expired vs malformed vs clock skew vs
propagation) is now reported by `GET /api/auth/capabilities`.

**Owner and interval.** Platform/auth on-call owns renewal.
`seed-clerk-vault.yml` runs `mode=refresh-capabilities` against staging every
3 days (cron `17 6 */3 * *`, max gap 72h, well inside 168h). Production
renewal is dispatch-only (`environment=production, mode=refresh-capabilities`)
until a production schedule is approved.

**What `refresh-capabilities` does.** It uses the same keys and verifier as
`seed` (`clerk_verify_instance.py` cross-checks instance coherence and every
method). Before anything is published it checks that the manifest was
produced by this run (`generatedAt` within 15 minutes), names the instance the
keys belong to (`frontendApi` equals the publishable key's host), and
certifies every method in `e2e/fixtures/auth-method-inventory.expected.json`
as `ok`. It then writes **only** `CLERK_METHOD_CAPABILITIES`; credentials are
never rewritten or rotated. It proves convergence for staging: External
Secrets refreshes `aivo-common-env` (5 minutes), Stakater Reloader restarts
`web-learner` on the same image digest (annotation in
`infra/k8s/web/base/web-learner.yaml`), and
`scripts/ci/deployed-capability-preflight.mjs --expect-digest` must see the
published SHA-256 digest on every sampled replica within 20 minutes.

If the verifier passes but the SSH bridge reports `WRITE-FAILED` with
`PERMISSION-DENIED`, have the staging Vault operator check that the staging
`VAULT_TOKEN` is valid and can `patch` `secret/data/aivo-staging/identity`.
Once access is restored, dispatch `seed-clerk-vault.yml` with
`environment=staging` and `mode=refresh-capabilities`. Wait for the convergence
check to pass before retrying the failed staging deploy jobs.

**Deployed preflight.** `GET /api/auth/capabilities` returns the states
`/signin` renders (same `serverAuthCapabilities()` over the same env), a
nonsecret manifest diagnosis (`status`: `absent | malformed |
invalid_timestamp | future_dated | expired | wrong_instance | valid`,
`generatedAt`, `ageHours`, `maxAgeHours`, `hoursUntilExpiry`, `frontendApi`,
`digest`), the pod name and the build SHA. `deploy-staging.yml` runs the
preflight before the browser lanes, records the result in
`capability-preflight.staging.json`, and fails the journey job by gate name
(`manifest_expired`, `replica_divergence`, `method_not_available: google=…`, …)
without hiding the other lanes' evidence. Readiness (`/api/health`) remains
unaffected: an expired manifest withdraws optional methods only, and email
code and password stay usable.

**Never** extend `CLERK_CAPABILITIES_MAX_AGE_HOURS`, delete the manifest,
force states to `available`, shrink the inventory, or waive the preflight to
turn a run green.

**Rollback.** The Vault identity document is versioned (KV v2):
`vault kv rollback -version=<previous> aivo-<env>/identity` restores the prior
manifest, and External Secrets and Reloader propagate it the same way. To roll
back the code, revert this change. Removing the Reloader annotation leaves pods
on the env they started with.
