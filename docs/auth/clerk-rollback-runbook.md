# Runbook — Clerk rollback (configuration-only, minutes)

**Domain:** ADR 0022 §Rollback.
**When:** any cutover-step abort trigger, a Clerk outage exceeding the
fail-closed tolerance, or an identity-contract violation found live.
**Guarantee:** rollback is configuration-only. Clerk mode never mutated
legacy credentials, sessions, SSO, SCIM, or learner PIN — so flipping the
switch back restores the exact pre-cutover system.

---

## 1. Decision matrix — how much to roll back

| Symptom | Scope | Action |
|---|---|---|
| One tenant broken (403 `clerk_required` storm, tenant admin escalation) | that tenant | §3 per-tenant revert only |
| Exchange failing platform-wide (`ClerkExchangeErrorRateHigh` paging, Clerk incident) | global server | §2 global flip to `legacy` |
| Web UI broken but exchange fine | web build | redeploy previous web image (Clerk UI gone, legacy pages back) — no server change |
| Mobile release broken | mobile | halt staged rollout; server untouched |
| Contract violation (wrong claims, learner exposure) | global, immediately | §2 + P0 incident, no re-cutover until root-caused |

A Clerk **outage** alone does not automatically mean rollback: Clerk-mode
adults fail closed (correct behavior), legacy/dual tenants are unaffected,
learner PIN is unaffected. Roll back globally when the outage outlasts your
tolerance for Clerk-mode adults being unable to sign in (recommended: > 30
min during school hours).

## 2. Global rollback — `AUTH_PROVIDER` back to `legacy`

**Break-glass (fastest, takes effect in ~1 rollout):**

```bash
# production
kubectl -n aivo-prod set env deployment/identity-svc AUTH_PROVIDER=legacy
kubectl -n aivo-prod rollout status deployment/identity-svc --timeout=180s
# staging equivalent: -n aivo-staging
```

**Then immediately make it declarative** (the next pipeline deploy would
otherwise re-apply the values file):

1. Edit `infra/helm/aivo-service/values-production.yaml` →
   `AUTH_PROVIDER: "legacy"` (leave every other CLERK_* value in place —
   they are inert in legacy mode).
2. Deploy identity-svc through the normal pipeline (or
   `helm upgrade identity-svc infra/helm/aivo-service -f infra/helm/aivo-service/values-production.yaml --set serviceName=identity-svc --reuse-values` from the deploy tooling).
3. Web: set GitHub `production` Environment variable
   `NEXT_PUBLIC_AUTH_PROVIDER=legacy` and trigger a web rebuild/deploy. Until
   that build lands, the Clerk UI may still render for users — it will fail
   the exchange with 503 `auth_provider_unavailable` and show the contract's
   exchange-failed state; the legacy links remain reachable. Server-side
   `AUTH_PROVIDER` (delivered to web pods only after the cutover wiring step)
   flips routing without a rebuild where present.
4. Mobile: no emergency action possible or needed — the app's
   `EXPO_PUBLIC_AUTH_PROVIDER` is baked, but every Clerk call fails closed
   and legacy login (still shipped in dual-era builds) keeps working. Ship a
   corrected build on the normal release train.

**Verification**
- Boot log: `clerk adult auth: disabled (AUTH_PROVIDER=legacy)`.
- `POST /api/auth/clerk/exchange` → 503 `auth_provider_unavailable`.
- Legacy login smoke green; `sum by (provider) (rate(auth_provider_usage_total[5m]))`
  shows the `legacy` series recovering.
- Learner PIN smoke (should never have changed — verify anyway).

## 3. Per-tenant revert

```sql
-- one tenant
UPDATE tenants SET auth_provider = 'legacy' WHERE id = '<tenant-uuid>';

-- a batch that was flipped together
UPDATE tenants SET auth_provider = 'legacy' WHERE id = ANY(:batch_ids);

-- verify
SELECT id, name, auth_provider FROM tenants WHERE id = '<tenant-uuid>';
```

Takes effect on the next exchange/login (policy is read per request; no
restart). The tenant's adults immediately regain legacy password login
(hashes were retained), and Clerk sign-in for them keeps working too if the
global mode is `dual` — reverting a tenant never locks anyone out.

## 4. What stays intact — the guarantees

| Thing | State after rollback |
|---|---|
| AIVO data (users, roles, tenants, learners, education/billing/audit records) | untouched — Clerk mode never wrote authorization data |
| Legacy password hashes (`users.password_hash`) | retained; password login works immediately |
| Legacy sessions & refresh tokens (`sessions`) | intact; anyone with a live legacy session never noticed |
| SAML/OIDC SSO, SCIM provisioning | untouched (they never moved — see enterprise transition doc) |
| Learner PIN (`learner_pin_credentials`, lockout, 2-h tokens) | byte-identical, guaranteed by contract |
| `identity_links` (provider `clerk`) | **retained on purpose** — harmless while disabled (nothing reads them in legacy mode), and they make re-cutover seamless: no user is orphaned by a dormant link |
| `clerk_migration_ledger` | retained — the migration remains done; re-cutover needs no re-migration |
| Clerk-side accounts | remain in Clerk, unused. Do NOT bulk-delete them during an incident — deletion fires `user.deleted` webhooks and buys nothing |

## 5. Clerk-mode cookie invalidation

Clerk-mode web sessions seal `provider: "clerk"` into the `aivo_session`
cookie, and every server read of such a cookie re-requires a live, verified
Clerk session. After rollback the marker no longer validates, so **Clerk-mode
cookies are self-invalidating**: affected adults are cleanly signed out and
land on the legacy sign-in. No cookie purge, no session-table surgery, no
cache flush is needed or possible — do not attempt to "fix" these cookies.
Legacy-provider cookies were never touched and keep working.

## 6. Re-cutover after rollback

1. Root-cause written up in the incident doc; the violated abort trigger gets
   a regression test or alert where feasible.
2. Re-enter the cutover runbook **at the step that failed**, not at step 12 —
   entry criteria re-verified from scratch.
3. Because links + ledger are retained, re-cutover is fast: flipping
   `AUTH_PROVIDER` back to `dual` restores Clerk sign-in for every previously
   linked adult with zero migration work (`resolution="linked"` on their
   first exchange).
4. Matrix rows ID-017…ID-023: if their status was advanced to `required`
   during cutover, leave it — rollback is an operational state, not a
   provisioning regression.
