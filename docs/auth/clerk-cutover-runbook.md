# Runbook — Clerk cutover (12 staged steps)

**Domain:** ADR 0022 §Migration strategy.
**Alerts:** `infra/prometheus/clerk-auth-alerts.yaml` (must be applied before
step 3).
**Rollback:** every step's abort trigger lands in
`docs/auth/clerk-rollback-runbook.md` — read it BEFORE starting step 1.

**Committed state (read this first — fifth red-team round):** the manifests
in this repository already pin `AUTH_PROVIDER: "dual"` for **both staging
AND production** — identity-svc (`infra/helm/aivo-service/values-staging.yaml`
and `values-production.yaml`) and web
(`infra/k8s/web/overlays/{staging,production}/kustomization.yaml` patch
`AUTH_PROVIDER`/`NEXT_PUBLIC_AUTH_PROVIDER` to `dual`), with
`CLERK_PARENT_SIGNUP_ENABLED: "true"`; production keeps
`CLERK_MIGRATION_ENABLED: "false"`. A fresh rollout of the committed tree
therefore comes up in `dual`, and **boot fails closed if step 1's Vault
seeding is incomplete** — there is no committed "dark" (`legacy`) posture.
Steps 1–2 below describe the dark posture for completeness only: reaching
it requires an explicit, reviewed change setting the values/overlays back
to `legacy` (the same reviewed flip-back as
`docs/auth/clerk-rollback-runbook.md` §2). Do not assume production runs
`legacy` from this document — the committed value is `dual`.

Ground rules:

- One step per change window. Never combine steps "because things look fine".
- Every step names **entry criteria** (all must hold), **actions**,
  **verification**, and an **abort trigger** (any one aborts).
- The rollout switch has three layers, flipped independently and in this
  order of blast radius: server (`AUTH_PROVIDER` helm env), web build
  (`NEXT_PUBLIC_AUTH_PROVIDER` GitHub Environment variable → rebuild), mobile
  build (`EXPO_PUBLIC_AUTH_PROVIDER` EAS profile → store release). Per-tenant
  policy (`tenants.auth_provider`) gates *which adults* may use which door
  while the global switch is `dual`.
- Learner PIN is out of scope of every step. If any step changes learner
  behavior, that step is aborted by definition.

### The comparison dashboards (used from step 3 onward)

Grafana → Explore → Prometheus data source. There is no committed Clerk
dashboard yet — these queries ARE the dashboard; pin them as an ad-hoc
Grafana panel set for the cutover channel.

```promql
# Door comparison — who is signing in through what (5m rates)
sum by (provider) (rate(auth_provider_usage_total[5m]))

# Legacy usage by surface (public must trend to ~0 after step 8)
sum by (surface) (rate(legacy_auth_usage_total[5m]))

# Exchange outcomes
sum(rate(clerk_exchange_success_total[5m]))
sum by (reason) (rate(clerk_exchange_failure_total[5m]))

# Exchange failure ratio (the paging SLO — must stay < 5%)
sum(rate(clerk_exchange_failure_total{reason!~"token_expiring|rate_limited"}[10m]))
/
sum(rate(clerk_exchange_requests_total[10m]))

# Exchange latency p95 (seconds)
histogram_quantile(0.95, sum by (le) (rate(clerk_exchange_duration_seconds_bucket[5m])))

# Resolution mix (linked should dominate after migration; bootstrap = new parents)
sum by (resolution) (rate(clerk_exchange_success_total[30m]))

# Collisions + webhook health
sum by (kind) (increase(clerk_identity_collision_total[1h]))
sum by (reason) (rate(clerk_webhook_failure_total[15m]))
```

---

## Step 1 — Deploy dark

**Entry criteria**
- All Clerk code merged and released to the target cluster's release train.
- Clerk instances exist per `docs/auth/clerk-dashboard-configuration.md`
  (§2–§13 done for the target environment).
- Alerts applied: `kubectl apply -f infra/prometheus/clerk-auth-alerts.yaml`.

**Actions**
1. Seed the Vault fields **before** deploying the chart revision that
   references them (a missing field stalls the whole ExternalSecret sync).

   **One-click path (preferred):** add the Clerk keys as GitHub
   **environment** secrets on the target environment (`CLERK_SECRET_KEY`,
   `CLERK_JWT_KEY` — the full PEM, `CLERK_WEBHOOK_SIGNING_SECRET`,
   `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`; `VAULT_ADDR`/`VAULT_TOKEN` already
   exist there), then run **Actions → "Seed Clerk secrets to Vault"** with
   that environment selected. The workflow derives `CLERK_ISSUER` from the
   publishable key, validates every shape (a `sk_test_` key is refused for
   production and vice versa), writes via `scripts/ops/vault-seed-paths.sh`
   (never echoes a value), and is idempotent — fields already in Vault are
   left untouched. Run it once with mode `check` afterwards to see
   FOUND/MISSING per field.

   **Bastion path:** `scripts/ops/set-clerk-keys.sh <env>` prompts for and
   writes the three core fields (`CLERK_SECRET_KEY`,
   `CLERK_WEBHOOK_SIGNING_SECRET`, `CLERK_JWT_KEY`). It does **not** write
   `CLERK_ISSUER` or `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, which the exchange
   and the web sign-in need before any flip away from `legacy` — top those
   up with the workflow above (already-present fields are skipped) or the
   CLI below.

   **Manual CLI fallback:**

```bash
# staging — real values from the STAGING instance (sk_test_…)
vault kv patch secret/aivo-staging/identity \
  CLERK_SECRET_KEY=- CLERK_JWT_KEY=- CLERK_WEBHOOK_SIGNING_SECRET=- \
  CLERK_ISSUER=- NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=-

# production — real values from the PRODUCTION instance (sk_live_…)
vault kv patch secret/aivo-prod/identity \
  CLERK_SECRET_KEY=- CLERK_JWT_KEY=- CLERK_WEBHOOK_SIGNING_SECRET=- \
  CLERK_ISSUER=- NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=-
```

  (Paste each value at its stdin prompt. `CLERK_ISSUER` is
  `https://<Frontend API host>` of the instance; the values files
  deliberately leave it empty so the Vault value — via `aivo-common-env` —
  is authoritative. Seeding empty strings to unblock the sync is valid
  ONLY under the explicit `legacy` override described above —
  `AUTH_PROVIDER=legacy` requires nothing, but the COMMITTED `dual`
  values fail closed at boot on an empty Clerk config.)
2. Deploy the release normally (CI pipeline). NOTE (fifth red-team round):
   the COMMITTED values files carry `AUTH_PROVIDER: "dual"` + the Clerk
   env/secret wiring — deploying the committed tree lands in step 3/5's
   server-side state directly, and requires step 1's Vault seeding to be
   complete (boot fails closed otherwise). A true dark deploy requires an
   explicit, reviewed change setting the values/overlays to `legacy`
   first (see "Committed state" above).

**Verification (dark posture only — with the explicit `legacy` override)**
- `kubectl -n <ns> get externalsecret` — everything `SecretSynced`.
- identity-svc boot log: `clerk adult auth: disabled (AUTH_PROVIDER=legacy)`.
- `POST /api/auth/clerk/exchange` returns 503
  `auth_provider_unavailable` (dark = refused, not 404).
- Legacy sign-in, learner PIN, SSO all unchanged (smoke:
  `pnpm smoke:staging` / `smoke:production`).

**Abort trigger:** any ExternalSecret not synced, or any legacy-flow smoke
failure → fix forward or roll back the release; nothing user-visible changed.

## Step 2 — Health & migrations validation

**Entry criteria:** step 1 verified in the target environment.

**Actions**
1. Confirm DB migration 0228 applied:

```sql
SELECT column_name FROM information_schema.columns
WHERE table_name='identity_links' AND column_name IN ('issuer','status','migration_source');
SELECT to_regclass('user_contact_methods'), to_regclass('clerk_webhook_events'),
       to_regclass('clerk_migration_ledger');
SELECT column_name FROM information_schema.columns
WHERE table_name='tenants' AND column_name='auth_provider';
```
2. Confirm every tenant defaulted to legacy:

```sql
SELECT auth_provider, count(*) FROM tenants GROUP BY auth_provider;
-- expect: legacy | <all>
```
3. Send a dashboard webhook **test event** → confirm a `processed` row
   (endpoint verifies signatures even while dark).

**Verification:** all queries as expected; `clerk_webhook_received_total`
incremented once.
**Abort trigger:** missing schema objects → stop; escalate to the DB owner —
never continue with partial schema.

## Step 3 — Internal accounts (staging, `dual`)

**Entry criteria:** steps 1–2 green **in staging**; alert rules loaded;
cutover channel created with the PromQL panel set pinned.

**Actions**
1. Flip staging server: `infra/helm/aivo-service/values-staging.yaml` →
   `AUTH_PROVIDER: "dual"` plus `CLERK_PARENT_SIGNUP_ENABLED: "true"` and
   `CLERK_MIGRATION_ENABLED: "true"` (staging only) — COMMITTED as of this
   revision; the normal main deploy applies it. Boot fails closed (and the
   `--atomic` rollout keeps the legacy release live) unless step 1's Vault
   seeding is complete — verify first with **Actions → "Seed Clerk secrets
   to Vault" → mode `check`**.
2. Flip staging web: `infra/k8s/web/overlays/staging/kustomization.yaml`
   patches `aivo-web-flags` to `AUTH_PROVIDER=dual` +
   `NEXT_PUBLIC_AUTH_PROVIDER=dual` — also COMMITTED as of this revision.
   The publishable key is NOT a repo value: it reaches the web pods at
   runtime through `aivo-common-env` (Vault `aivo-<env>/identity`, seeded
   in step 1). No web rebuild is needed — the mode and key are read
   server-side at request time.
3. Internal test adults (identity team) run the full matrix: email OTP,
   social ×3, parent bootstrap, invitation acceptance, MFA enrollment,
   recovery menu, exchange-failed retry (kill identity-svc pod mid-exchange).
   Note: an account created through the code flow has NO password in Clerk
   until the migration CLI sets one — `/signin/password` now says so and
   points to the code flow (screen P `noPassword` state); SMS stays hidden
   until `CLERK_SMS_ENABLED` flips per docs/auth/clerk-sms-operations.md.

**Verification**
- `sum by (resolution) (rate(clerk_exchange_success_total[30m]))` shows
  `bootstrap` + `linked`/`invitation` from the test runs; failure ratio ≈ 0.
- AIVO JWT contract spot-check (decode: `sub` = AIVO UUID, issuer unchanged).
- Learner PIN smoke on staging unchanged.

**Abort trigger:** any contract violation (wrong `sub`, role from metadata,
Clerk UI on learner routes) → set staging back to `legacy`, file P0 — do not
proceed to step 4 on a "we'll fix it in prod" basis.

## Step 4 — Staging soak + staging migration rehearsal

**Entry criteria:** step 3 matrix fully green.

**Actions**
1. Migrate the staging adults: dry-run → review → `pnpm auth:migrate:clerk --
   --apply` (staging DB/instance) per `docs/auth/clerk-migration-runbook.md`
   (fixture/seed accounts are excluded automatically).
2. Enable `CLERK_MIGRATION_ENABLED: "true"` in staging values; deploy.
3. Soak **≥ 5 business days** with the team using Clerk sign-in daily.

**Verification (exit criteria for staging)**
- Exchange failure ratio < 1 % over the soak window.
- Zero `ClerkWebhookSignatureFailures`; webhook `processed` ≥ 99 %.
- Migration ledger: 100 % of the rehearsal cohort in `linked` (or explained
  `collision`/`quarantined`).

**Abort trigger:** unexplained collisions or webhook failures → hold staging,
fix, restart the soak clock.

## Step 5 — Production `dual`, selected new parents

**Entry criteria:** staging soak complete; production steps 1–2 green;
support briefed with the UX-contract copy deck; rollback runbook rehearsed
once in staging (actually run it, then re-cut).

**Actions**
1. Production server: `values-production.yaml` already carries
   `AUTH_PROVIDER: "dual"` and `CLERK_PARENT_SIGNUP_ENABLED: "true"` —
   COMMITTED as of this revision (fifth red-team round; there is no flip
   left to make). Deploy identity-svc through the pipeline and confirm the
   committed values are what rolled out.
2. Production web: the production overlay already patches
   `AUTH_PROVIDER=dual` + `NEXT_PUBLIC_AUTH_PROVIDER=dual` — also
   COMMITTED. Confirm the production `pk_live_…` publishable key is in
   Vault (step 1). New-parent signup lands on the Clerk unified start;
   **existing** users are untouched (`CLERK_MIGRATION_ENABLED` is
   still false — resolution paths 4/5 dark, so legacy adults keep using
   passwords).
3. Keep Alertmanager silence on `LegacyAuthUsageAfterCutover` (it is not
   meaningful until step 8).

**Verification (48 h)**
- `sum(rate(clerk_bootstrap_parent_total[1h]))` > 0 and tracks the normal
  new-parent signup rate (compare with the week-before baseline of legacy
  registrations).
- Failure ratio < 5 % (paging alert quiet); p95 exchange < 1 s.
- Support ticket rate for signup does not exceed baseline +20 %.

**Abort trigger:** paging alert, support spike, or any 409 storm →
`docs/auth/clerk-rollback-runbook.md` §2 (production flip-back), which
returns new signups to the legacy form.

## Step 6 — Low-risk cohort migration (production parents)

**Entry criteria:** step 5 stable for ≥ 1 week.

**Actions**
1. Run the first production migration waves, paced with `--limit`
   (`docs/auth/clerk-migration-runbook.md` §4):
   dry-run → review → `--apply --limit=500` → verify → widen. Linking is
   platform-wide and harmless in itself — a dormant link changes nothing for
   an adult still using the legacy door; **exposure** is controlled by the
   tenant policy flips below, not by who is migrated.
2. Pick 1–3 B2C family tenants with active, low-support-history parents as
   the exposure cohort; confirm their adults are linked:

```sql
SELECT count(*) AS unlinked FROM users u
WHERE u.tenant_id = '<tenant-uuid>' AND u.role <> 'LEARNER'
  AND NOT EXISTS (SELECT 1 FROM identity_links il
                  WHERE il.user_id = u.id AND il.provider = 'clerk'
                    AND il.status = 'active');
-- must be 0 (or each row explained: collision under triage, deactivated)
```
3. Set `CLERK_MIGRATION_ENABLED: "true"` in production values; deploy.
   (Verified-email/phone resolution now works for migrated adults who arrive
   through Clerk before their link exists.)

**Verification**
- Wave run ledger 100 % terminal; `linked` ≥ 99 % of planned.
- A migrated parent's password sign-in through Clerk succeeds
  (`resolution="linked"` or `"ledger"` in the success metric).
- `clerk_identity_collision_total` stays under alert threshold.

**Abort trigger:** collision alert during apply → stop the CLI (safe at any
point), triage per migration runbook §6.

## Step 7 — Compare doors (metrics gate)

**Entry criteria:** step 6 cohort live ≥ 1 week.

**Actions:** no changes. Formal review against the queries at the top of this
runbook, recorded in the cutover log:

| Gate | Query | Threshold |
|---|---|---|
| Failure ratio | failure/requests 10m ratio above | < 1 % sustained, < 5 % worst hour |
| Latency | `histogram_quantile(0.95, sum by (le) (rate(clerk_exchange_duration_seconds_bucket[5m])))` | p95 < 1 s |
| Door mix | `sum by (provider) (rate(auth_provider_usage_total[1d]))` | `clerk` share ≈ cohort share (no silent fallback to legacy) |
| Collisions | `sum(increase(clerk_identity_collision_total[1d]))` | < 10/day |
| Webhooks | `sum by (reason) (increase(clerk_webhook_failure_total[1d]))` | signature_invalid = 0 |
| Revocation | `sum by (outcome) (increase(clerk_revocation_total[1d]))` | `failed` = 0 (reconcile cron converging) |
| Unlock on reactivation | `sum by (outcome) (increase(clerk_unlock_total[1d]))` | `retry` not growing day over day (the same cron lands deferred unlocks) |

**Abort trigger:** any gate red → hold at current exposure; fix; re-run the
gate a week later. Expansion without a green gate is forbidden.

## Step 8 — Expand to all B2C adults

**Entry criteria:** step 7 gate green.

**Actions**
1. Finish migrating remaining adults: unpaced
   `pnpm auth:migrate:clerk -- --apply --include-deactivated=quarantine`
   passes until the plan report shows zero `migrate` actions left; reconcile
   loop nightly.
2. Flip migrated family tenants in batches:

```sql
UPDATE tenants SET auth_provider = 'clerk'
WHERE tenant_type = 'family'
  AND id IN (SELECT DISTINCT t.id FROM tenants t
             JOIN users u ON u.tenant_id = t.id
             JOIN clerk_migration_ledger l ON l.user_id = u.id
             WHERE l.status = 'linked')
  AND id = ANY(:batch_ids);
```
   (Clerk-mode tenants now refuse legacy password login with 403
   `clerk_required`; platform staff exempt.)
3. **Expire the Alertmanager silence** on `LegacyAuthUsageAfterCutover` —
   from here, public legacy logins are a signal, not noise.

**Verification**
- `sum(rate(legacy_auth_usage_total{surface="public"}[6h]))` trends to ~0
  over the batch rollout.
- `CrossTenantAuthzFailuresSpike` quiet (403 storms = a tenant flipped before
  its adults were linked — revert that tenant, finish its migration, re-flip).

**Abort trigger:** sustained 403 `clerk_required` complaints → per-tenant
revert SQL (rollback runbook §3) for the affected tenants only.

## Step 9 — Mobile

**Entry criteria:** step 8 stable ≥ 1 week; mobile release train ready.

**Actions**
1. EAS production profile: set `EXPO_PUBLIC_AUTH_PROVIDER=dual` and
   `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=<pk_live_…>` (EAS env var), build,
   submit through store review, staged rollout (10 % → 50 % → 100 %).
2. Old app versions keep working: legacy mobile login stays served while any
   supported app version predates the flip (dual mode is exactly for this).

**Verification**
- Exchange traffic with mobile user agents succeeds; single-flight refresh
  works (no `token_expiring` storms after app-resume).
- `MobileAuthRefreshFailuresElevated` remains inert/pending-wiring — watch
  `clerk_exchange_failure_total` by reason as the proxy.
- Learner PIN on mobile byte-identical.

**Abort trigger:** store-version crash/complaint spike → halt the staged
rollout at the current percentage (server stays dual; old flow keeps
working). Mobile abort never requires a server flip.

## Step 10 — Invited roles (teachers, caregivers, therapists)

**Entry criteria:** step 9 at 100 % for ≥ 1 week.

**Actions**
1. Non-privileged invited adults (teachers, therapists, caregivers) are
   already covered by the step 8 full passes — verify with the per-tenant
   unlinked-adults query (step 6) for each non-enterprise tenant, then flip
   those tenants' policy.
2. New invitations now resolve through the Clerk invitation-acceptance path
   (`/invite/:token` → any Clerk method → `accept-invite`); confirm invite
   emails route to the Clerk start screen with `invite` context preserved.

**Verification:** `clerk_invitation_acceptance_total{outcome="accepted"}`
tracks invitation volume; `mismatch` stays < 2 % (mismatch = signed in with
the wrong account — expected occasionally, the UX has a state for it).
**Abort trigger:** `outcome="invalid"` spike (token handling regression) →
hold invitations on legacy flow (they still work) and fix.

## Step 11 — Enterprise tenants, individually

**Entry criteria:** steps 8–10 green; the tenant's admin has signed off on a
migration window; SSO tenants reviewed against
`docs/auth/clerk-enterprise-sso-transition.md` (SSO/SCIM tenants mostly stay
legacy/SSO — this step covers enterprise tenants using password auth).

**Actions — per tenant, one at a time**
1. Verify the tenant's adults are 100 % linked (step 6 query); reconcile any
   remainder via the nightly `--apply` pass or `--user=` single-user
   reconciles.
2. Dual-window (1 week): tenant stays `dual` —

```sql
UPDATE tenants SET auth_provider = 'dual' WHERE id = '<tenant-uuid>';
```
3. Flip:

```sql
UPDATE tenants SET auth_provider = 'clerk' WHERE id = '<tenant-uuid>';
```

**Verification (per tenant):** tenant's adults appear under
`resolution="linked"`; zero `tenant_legacy_only` failures
(`clerk_exchange_failure_total{reason="tenant_legacy_only"}` — that reason
means the *global* mode and tenant policy disagree); no 403 storm.
**Abort trigger:** tenant admin escalation or 403 storm → revert THAT tenant
(`SET auth_provider = 'legacy'`), leave everything else live.

## Step 12 — Retire legacy (after the rollback window)

**Entry criteria:** every tenant on `clerk` (or explicitly documented as
legacy-forever, e.g. SSO-only districts); **90 days** elapsed since step 11
completed; `sum(rate(legacy_auth_usage_total{surface="public"}[30d]))` = 0.

**Actions**
1. Global mode: `AUTH_PROVIDER: "clerk"` in `values-production.yaml`
   (+ staging), web builds `NEXT_PUBLIC_AUTH_PROVIDER=clerk`, mobile
   `EXPO_PUBLIC_AUTH_PROVIDER=clerk` on the next release. Legacy public
   signup/forgot/reset pages now 301 to `/signin`.
2. Update matrix rows ID-017/018/019/021/022 status to reflect the new
   posture (required) via `scripts/ops/validate-credential.mjs`.
3. Credential retirement (deleting legacy password hashes, TOTP/WebAuthn
   rows) is **NOT part of this runbook** — it requires its own ADR + DPIA
   review. Nothing is deleted here.

**Verification:** full platform smoke; admin/district/SSO/learner flows
unchanged; `legacy_auth_usage_total{surface="admin"|"district"|"sso"}` —
whatever remains is the documented exempt set (break-glass + SSO).
**Abort trigger:** anything — this step is trivially reversible
(`AUTH_PROVIDER` back to `dual`), see rollback runbook §2.
