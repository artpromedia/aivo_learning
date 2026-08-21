# Adult authentication simplification — program plan

Decision (fixed): Clerk stays the adult credential and session authority;
identity-svc stays the sole authority for AIVO UUID, role, tenant, school,
learner relationships, permissions, consent, subscriptions, and dashboard
destination. Primary objective: an adult who authenticates with Clerk reaches
their authorized dashboard **without a second durable browser authentication
session**.

Baseline: `origin/main` = `1d4da3b36b1f791432e4dd1ba7c18f9bd494fe0e`
(2026-08-21; also the SHA production served at analysis time — note main was
force-rolled back to this SHA from a later mobile commit the same day).
Working branch: `claude/dashboard-oauth-login-issue-emjkk1`. Every "verified"
claim below was checked against that SHA in-repo, live probes noted inline.

Status vocabulary: **done** (in repo, tested) · **shipped here** (done on
this branch) · **operator** (needs live credentials/cluster) · **design** ·
**build**.

---

## WS1 — Current incident and environment certification

The 2026-08-21 production outage IS this workstream's fault class:
`docs/auth/clerk-exchange-outage-2026-08-21.md` (all methods stuck on the
exchange retry card; classification: Backend-API failure for every unlinked
adult, leading cause a dead production `CLERK_SECRET_KEY`).

| item | status | where |
|---|---|---|
| 1–2 Verify instances / key-set coherence | **operator, tooling done** | Actions → "Seed Clerk secrets to Vault" (per-environment, `mode: check`) → `clerk_verify_instance.py` proves publishable+secret+JWT+webhook keys describe ONE live instance, WAF-safe UA, prints no secrets. **Run for production NOW — it is the outage's confirming step.** |
| 3 Verify every surfaced method live | **done (tooling), operator (run)** | Same workflow emits the schema-1 capability manifest (`CLERK_METHOD_CAPABILITIES`); staging seeded 2026-08-21: email_code/password/google/enterprise_sso ok; phone_code/passkey/apple/microsoft failed → withdrawn. |
| 4 Hide unavailable/stale/uncertified methods | **done** | Capability manifest consumed by web readiness + `resolveAuthCapabilities`: optional methods withdraw softly, baseline (email code + password) survives; missing manifest in production refuses readiness. |
| 5 No raw secrets/identifiers | **done** | Verifier and workflows print lengths/FOUND-MISSING only; metrics/log payload ban (`clerk-observability.ts`). |
| 6 Blocking pre-deploy verification | **done + shipped here** | Already blocking in BOTH deploy workflows: `clerk-capability-gate` (live-instance method certification; deploy holds no Clerk credential by design) and `verify-identity-schema` (0228 against the target DB). The authenticated key check cannot run at deploy time against Vault's actual content, so this branch adds the truthful runtime closure: identity-svc **boot-time secret-key self-check** (advisory JWKS probe with the pod's own key; `clerk_secret_key_check_total`; first-occurrence page `ClerkSecretKeyRejected`) plus the deterministic `clerk_key_invalid` exchange fault and `ClerkBackendApiFailing` sustained alert. |
| 7 Production-safe reseed tooling | **shipped here** | `scripts/ops/reseed-clerk-key.ps1 -Environment production -Bastion <host>`: proves the key against the Backend API before writing, sk_live_ enforced, typed confirmation, no guessed production infrastructure defaults; Vault path `secret/aivo-prod/identity`, namespace `aivo-prod`. |

Immediate operator sequence (today's outage): workflow `mode: check` on
production → reseed the refused key (workflow `mode: seed`, or the script) →
verify a fresh sign-in and `clerk_exchange_failure_total{reason="clerk_api_error"}`
flat.

## WS2 — Retire legacy Clerk custom-flow APIs

Inventory (verified, complete): `@clerk/nextjs/legacy` is imported by exactly
7 components + 4 co-located test files, all in
`apps/web/src/components/auth/clerk/`, and only `useSignIn`/`useSignUp`:

- `UnifiedStart.tsx`, `EmailEntry.tsx`, `EmailVerify.tsx`,
  `PasswordScreen.tsx`, `PhoneEntry.tsx`, `PhoneVerify.tsx`, `MfaScreen.tsx`
  (+ `.test.tsx` for UnifiedStart, EmailVerify, PasswordScreen, PhoneEntry).

NOT legacy (keep): `CallbackScreen`/`ExchangeRunner` (`useClerk` from current
`@clerk/nextjs`) — they run the post-verification context exchange, which is
AIVO's own contract, not a Clerk flow.

Plan (**build**):
1. Introduce `NEXT_PUBLIC_CLERK_FLOW=custom|prebuilt` (default `custom`) — the
   rollback flag the brief requires; route-level switch in the `(auth)` pages.
2. `prebuilt` lane mounts Clerk's current components (SignIn/SignUp or Clerk
   Elements) with AIVO `appearance` + `localization` (fed from the existing
   next-intl messages), `routing="path"` under `/signin`, and
   `fallbackRedirectUrl="/signin/callback/complete"` so the exchange
   interstitial (screen X) is unchanged. MFA, passkeys, CAPTCHA, social
   callback, recovery, OTP lifecycle all move to Clerk's supported surface —
   none of it reimplemented.
3. Preserved invariants (all live OUTSIDE the screens already, verified):
   returnTo/plan/invite in the signed `aivo_auth_state` cookie (server-side),
   canonical-host 308s in middleware, capability-manifest method hiding
   (surface the same flags to the prebuilt lane's `appearance`/props).
4. Acceptance: WS8 journey matrix green on the `prebuilt` lane in staging for
   two consecutive runs before flipping the default; the `custom` lane stays
   for one release as rollback, then the 7 components + `/legacy` imports are
   deleted.

## WS3 — One durable web session

Current state (verified): the bridge writes a durable `aivo_session` cookie
(`provider:"clerk"`, maxAge = token TTL + 300s). Mitigating fact: for
Clerk-backed cookies `getSession` already re-verifies a LIVE Clerk session on
every read — the cookie is not standalone proof — but it is still a second
durable browser credential, still sealed by `COOKIE_SECRET` (whose absence was
a whole incident class: `session_write_failed`).

Target (**design → build**), per the required model:

```
Clerk session (only durable browser credential)
  → BFF verifies the Clerk JWT networklessly per request
  → sid-keyed server-side cache: sid → {aivoAccessToken, exp}
      miss/expired → identity-svc exchange (unchanged contract/JWT format)
  → BFF calls downstream services with the short-lived AIVO token
  → role-authorized dashboard
```

- Cache: bounded TTL ≤ min(AIVO token exp, 15 min), keyed by the verified
  `sid` claim; encrypted-at-rest store or in-memory per-pod cache + re-exchange
  on miss (a re-exchange is cheap on the WS6 hot path: one indexed SELECT).
  Never roles/tenant in Clerk metadata (already the rule — resolution reads
  only the AIVO DB).
- Revocation/suspension: unchanged enforcement points — exchange refuses
  deactivated/suspended/legacy-pinned; webhook + reconciliation revoke links;
  cache TTL bounds the exposure exactly as today's 15-min token does.
- Rollout: flag `AUTH_WEB_SESSION_MODEL=cookie|clerk-only`; `clerk-only` stops
  writing `aivo_session` for Clerk-authenticated users (legacy-door users keep
  their cookie until their own cutover); soak in staging through the WS8
  matrix; the `session_write_failed` fault class disappears with the cookie.
- Explicitly out of scope for the flip: changing the AIVO JWT format or any
  downstream service contract.

## WS4 — Mobile session model

Current state (verified): identity-svc issues **no refresh token in Clerk
mode** — refresh = re-exchange with a current Clerk token (route comment +
`aivoTokenTtlSeconds`); the mobile app runs the same exchange through the
cookieless passthrough (`/api/auth/clerk/exchange` forwards verbatim, sets no
cookie — triage §6); native tokens carry no `azp` and are accepted by design.
This IS the required model 1–3 and 5.

Remaining (**build/verify**): item 4 — prove sign-out/revocation erases the
stored AIVO access token immediately on device (secure-storage wipe on Clerk
`signOut` and on a 401-after-refresh), and add the WS8 device journey that
asserts it.

## WS5 — Complete legacy user migration

Tooling exists (verified): `services/identity-svc/scripts/clerk-migrate.ts`
(`pnpm auth:migrate:clerk`), `clerk_migration_ledger`, resolver paths 1–6,
migration runbook §4/§6 collision loop, audit events. The brief's cohorts map
onto: path 1 (already linked), path 2/2b (ledger pre-link / external_id),
imported-password + unsupported-hash (CLI import classes), path 3 +
accept-invite (invited professional), REVIEW_409 (duplicate identifier,
existing-Clerk-awaiting-adoption via `IdentityReview`), paths 4–5 gated by
`CLERK_MIGRATION_ENABLED` (unique verified parent), never-auto-link for
privileged roles (verified: `IDENTIFIER_MATCH_ROLES = {PARENT}` + tests), and
path 6 bootstrap (genuinely new parent) with the known-identifier guard that
prevents shadow accounts.

Operator program (unchanged, now sequenced): production dry-run with cohort
counts → collision review complete (§6) → staging journey matrix green →
flip `CLERK_MIGRATION_ENABLED: "true"` in one commit
(values-production.yaml documents exactly this, cutover step 6). Idempotency/
race-safety are already pinned by tests (concurrent-exchange, double-accept,
bootstrap-race — all green against real Postgres, 592/592).

## WS6 — Hot-path resolution

**Done** (verified in code and now pinned by test):
1. Networkless JWT verification (`CLERK_JWT_KEY` preferred, mandatory
   prod-like). 2. Link resolution by (provider, issuer, subject) unique index.
3. **No Backend API call when an active link exists** — regression-pinned on
   this branch ("hot path: an ACTIVE identity link resolves without ever
   calling the Clerk Backend API"): this is the property that kept linked
   adults signing in through the outage. 4. Backend API only for bootstrap,
   linking, invitations, profile sync, recovery. 5. AIVO token TTL 15 min;
   Clerk-backed web sessions re-verify Clerk liveness per read; no
   authorization cached beyond that. 6. Revocation/suspension enforced at
   exchange + webhook reconciliation.

Remaining: none in-code; WS3's cache must preserve item 5's freshness bound.

## WS7 — Canonical host

**Done and live-verified today** (external probes, 2026-08-21):
`https://aivolearning.com/signin`, `https://www.aivolearning.com/signin`, and
`https://aivolearning.com/parent/home` all answer
`308 → https://app.aivolearning.com/...` BEFORE any Clerk attempt. Return
state is the signed, same-site `aivo_auth_state` cookie; `returnTo` is
same-site validated on both tiers.

Remaining (**operator, prepared**): phase-2 contraction
`CLERK_AUTHORIZED_PARTIES: "https://app.aivolearning.com"` one release after
the 308s soak (exact change + verification documented in
values-production.yaml).

## WS8 — E2E acceptance

Existing assets (verified): staging Clerk journey matrix
(`e2e/tests/staging/clerk-adult-journeys` — 19 journeys, currently PENDING in
deploy-staging until `STAGING_FIXTURE_AUTH_TOKEN` + `STAGING_CLERK_TEST_MODE`
are provisioned — that provisioning is a WS8 prerequisite, owner e2e-platform),
`exchange-contract-live.spec.ts`, mobile E2E rail, smoke-host-routing (apex
308s).

Mapping the brief's journeys: password/OTP migrated-parent, Google, new
parent, adoption review, duplicate review, staff no-auto-link, sign-out,
expiry/refresh, direct redirect, dashboard refresh, apex canonicalization →
covered by the existing matrix + smoke; **new drills to add**: revoked Clerk
key (now deterministically visible: X.fault card + `clerk_key_invalid` +
`ClerkSecretKeyRejected` — stageable with a scratch key), missing identity
schema (0228 rollback on a scratch DB → readiness refusal), unsupported
method hidden (capability manifest with a withdrawn method).

Acceptance bar (per the brief, adopted verbatim): deployed same-SHA evidence
only; each successful journey proves one Clerk session, the intended AIVO
UUID, AIVO-authoritative role/tenant, no duplicate user/tenant, short-lived
service authorization, the final dashboard URL, an authenticated refresh, and
sign-out terminating both authorities; **two consecutive full matrices, no
skipped required journey**. Unit suites (592/592 identity-svc, web exchange
suites) are gate inputs, never the completion claim.

---

## Sequencing

1. **Now (unblocks users):** WS1 operator sequence — check + reseed the
   production key; deploy this branch (deterministic fault, boot check,
   alerts, reseed tool ride together).
2. **Next release:** WS8 staging-matrix provisioning (fixture token + test
   mode) so every later flip has its acceptance rail; add the three new
   drills.
3. **Then, in order, each behind its flag and each gated on two consecutive
   green matrices:** WS2 prebuilt lane → WS3 clerk-only web session → WS5
   migration flag flip → WS7 phase-2 authorized-parties contraction → delete
   the custom-flow components and the legacy `/legacy` imports.
4. WS4's device journey lands with the WS8 mobile rail at any point after 2.

The order is deliberate: every architectural change (WS2/WS3) rides on the
acceptance rail (WS8) that the incident workstream (WS1) makes trustworthy —
a matrix run against an environment whose keys and capabilities are
certified, with deterministic fault surfaces when they are not.
