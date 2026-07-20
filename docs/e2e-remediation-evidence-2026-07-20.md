# E2E User-Journey Remediation — Evidence Report

> **Scope note.** This is an honest evidence record. It states exactly what was
> changed, what was verified firsthand and how, and what remains — including
> release gates that **cannot** be certified from this environment (no
> production-like staging cluster, no EAS/Expo account, no live provider
> sandboxes). Per the brief's own rule, pending commercial credentials and
> missing infrastructure are release blockers, **not** grounds to mark a
> capability "production-ready." This report therefore does **not** declare the
> platform production-ready.

- **Starting SHA (current `main` at task start):** `10d694de866eabcedaadc1ea40a520596170019c`
- **Remediation branch:** `claude/aivo-learning-e2e-remediation-6hwnyv`
- **Head SHA at report time:** `65a10fa77cb18f9c5835be6389cb93f3d11d587f`
- **Base:** branched from `origin/main` at the starting SHA.

---

## 1. Reproduction of the referenced findings (`10d694d`)

The findings register (`docs/e2e-platform-production-readiness-gap-report.md`)
records F-01…F-54 as "fixed and verified" as of the starting SHA. Rather than
trust that, the 8 highest-severity items were **independently re-verified against
the current source** (firsthand file:line inspection). All 8 hold:

| Finding | Area | Verdict | Evidence |
|---|---|---|---|
| F-01 | Unsigned session cookie | VERIFIED-FIXED | `cookie-crypto.ts:56-62` signs (jose JWS/HS256), `:78` `jwtVerify` rejects forgery; prod fails closed on missing secret `:38-42` |
| F-05 | DB seed gated from prod | VERIFIED-FIXED | `server/db/client.ts:22-27` `shouldSeedDemo()` false in prod/staging; `:97-100` gate |
| F-13 | Tenant-less → demo fallback | VERIFIED-FIXED | `server/core/http.ts:29-32` returns `null` in production (no `tenant-demo`) |
| F-45 | Caregiver invite IDOR | VERIFIED-FIXED | `family-svc/routes/reports-recs.ts:280-288` token-hash OR verified-email match, else 403; single-use token |
| F-21 | Bulk import phantom learners | VERIFIED-FIXED | `admin-svc/routes/learner-import.ts:242-254` promotes staging → `schoolLearners` (seat-capped) |
| F-32/33 | Billing webhook signature | VERIFIED-FIXED | `billing/gateways.ts:108-112` fails closed when secret unset in prod; `:69-90` real Stripe `t=,v1=` scheme |
| F-16 | Ungated impersonation action | VERIFIED-FIXED | `lib/auth/actions.ts` — the `"use server"` role-swap actions removed; audited API route only |
| F-50 | Public blog tenant filter | VERIFIED-FIXED | `blog/service.ts:69-75` scopes to `publicContentTenantId()` |

**Conclusion:** the documented findings hold at the starting SHA. The remediation
below targets the **residual gaps a fresh sweep surfaced** — real defects the
prior passes did not close.

---

## 2. Residual gaps found and remediated this pass

Each change is committed on the branch, typechecks clean, and ships with tests
that were executed (counts below).

### WS2 — Learner PIN: identity-svc is the sole production credential authority
Commit `b9c3cbf`. `apps/web/src/lib/auth/actions.ts` `signInLearner` fell
through to the in-process scrypt store on `not_set | unconfigured | unreachable`
from identity-svc — so production could mint a **web-local** learner session
without the canonical authority. Now:
- **Production fails closed:** `not_set` → generic bad-PIN (no enumeration
  signal, counts toward lockout); `unconfigured`/`unreachable` → service error
  (`unavailable`); **no local session is ever minted in production.**
- The in-process store is reached only in non-production (dev/PGlite + the
  migration bridge).
- Honest, localized copy for the locked/unavailable outcomes
  (`auth.profile.lockedTryLater` + `unavailable` added to **all 10 locales**).
- **Migration proof:** `scripts/backfill-learner-pins.ts` gains `--verify` (and a
  fail-loud `--commit`) that imports every legacy hash idempotently and exits
  non-zero unless **every** learner is confirmed in identity-svc — so a partial
  migration fails closed instead of silently shipping un-signinnable learners.

### WS3 — Enterprise integrations
- **Sync-status IDOR (commit `2b0590b`):** `GET /api/integrations/sync/:syncId/status`
  returned any tenant's sync log (counts + raw `errors[]`) by id with no
  ownership check — the lone integration read missing `assertConnectionAccess`.
  Now resolves the log's owning connection and 404s cross-tenant (no existence
  leak); PLATFORM_ADMIN stays cross-tenant by design.
- **Schoology OAuth + shared token refresh (commit `65a10fa`):** Schoology was
  advertised as an available oauth2 connector but had no `getOAuthConfig` entry,
  so its authorize route 400'd and **no credential could ever be persisted**
  (`syncSchoology` was unreachable in prod). Added the Schoology oauth2 config
  (env-overridable endpoints) + `SCHOOLOGY_CLIENT_ID/SECRET` boot validation.
  Separately, there was **no token-refresh path anywhere** — the callback stored
  a `refresh_token` nothing used. Added `refreshOAuthCredsIfNeeded` (shared by
  every oauth2 connector), invoked at the sync chokepoint before the pull, with
  rotated tokens re-encrypted and persisted.

### WS4 — Platform support case lifecycle (commit `531ad31`)
The "New case" control was **inert** (no handler/dialog); the console was
read-only; DB/API/UI enums diverged three ways; priority was a UI-only type; no
comments/resolution; the list route was not tenant-scoped.
- **DB (migration `0168_support_ticket_lifecycle`):** canonical enums
  (`status ∈ open|in_progress|escalated|resolved|closed`,
  `priority ∈ low|normal|high|urgent`), durable `priority` + `resolution`
  columns, and a `support_ticket_comments` table (comment | system event), with
  a down migration + journal entry.
- **admin-svc:** POST (priority/assignee), PATCH (status/priority/assignee/
  resolution — resolving requires a resolution note), GET `:id` (ticket +
  ordered timeline), POST `:id/comments`. Every mutation is hash-chained into
  `admin_audit_log` and mirrored as a timeline event. **Tenant isolation:** a
  tenant-bound SUPPORT agent cannot list/read/patch/comment another tenant's
  case (404) or file across tenants (403); PLATFORM_ADMIN is cross-tenant.
- **platform-admin UI:** "New case" opens a real create dialog wired to the
  admin-svc POST; rows open a detail drawer with status/priority/assignee/
  resolution transitions + a threaded comment timeline; every mutation
  `router.refresh()`es so persistence is visible. Adapter passes the canonical
  enums through (no lossy collapse).

---

## 3. Verification performed (exact commands + results)

A **local PostgreSQL 16** was provisioned in-container to run the DB-backed
suites and the migration for real.

| Suite | Command | Result |
|---|---|---|
| WS2 web auth + backfill | `pnpm --filter @aivo/web exec vitest run src/lib/auth/sign-in-learner-remote.test.ts src/lib/auth/sign-in-learner.test.ts scripts/backfill-learner-pins.test.ts` | **22 passed** |
| WS2 full auth dir | `… vitest run src/lib/auth` | **49 passed** |
| WS3 sync-status + oauth-refresh | `pnpm --filter @aivo/integration-svc exec vitest run src/__tests__/sync-status-authz.test.ts src/__tests__/oauth-refresh.test.ts` | **11 passed** |
| WS3 regression | `… vitest run __tests__/connectors-routes.test.ts src/__tests__/oauth-security.test.ts src/__tests__/enterprise-flag-gating.test.ts` | **14 passed** |
| WS4 support lifecycle (real PG16) | `DATABASE_URL=… node --test --import tsx tests/support.test.ts` | **5 passed** |
| Migration 0168 up | `DATABASE_URL=… node packages/db/dist/migrate.js` | applied; `priority`,`resolution`,`support_ticket_comments` present |
| Migration 0168 down→up cycle | applied `down/0168…down.sql` then re-applied up | columns/table dropped then recreated cleanly |
| Typecheck | `tsc --noEmit` in apps/web, apps/platform-admin, services/integration-svc, services/admin-svc | **clean (all four)** |

New/updated test files: `sign-in-learner-remote.test.ts` (+4 prod fail-closed),
`backfill-learner-pins.test.ts` (+3 coverage-proof), `sync-status-authz.test.ts`
(5), `oauth-refresh.test.ts` (6), `admin-svc/tests/support.test.ts` (5).

---

## 4. Not certified from this environment (release blockers, stated honestly)

The brief's Definition of Done requires exact-SHA green checks that depend on
infrastructure this session does not have. These are **not** claimed as done:

- **WS6/WS7 — real-browser & device journeys / release evidence.** The standard
  `e2e/` Playwright suite is **API-only** (mints signed session cookies via
  `e2e/utils/session.ts`; no `page.goto`/UI login). Converting it to real
  browser journeys that log in through the UI, plus running Maestro flows
  against **installed** iOS/Android EAS artifacts, plus deploying the exact SHA
  to production-like staging and running all journeys against it, requires: a
  running full-stack deployment, an Expo/EAS account + physical devices, and a
  staging cluster. None is available here. The `E2E_ADMIN_FULL_STACK` and
  `E2E_REALINFRA` conditional skips remain until that infra fails the job for
  real (removing them now would only red CI without providing the stack).
- **WS3 (deeper) — provider extraction → canonical importer.** The canonical
  durable importer (`services/sis-import-job.ts` + `pipeline/load.ts`) exists and
  is idempotent, but only `POST /api/sis/import-export` (Clever/ClassLink from a
  pre-normalized body) feeds it; the live connector-sync path still writes only
  `integration_roster_mappings`. Routing every provider extractor
  (Google/Canvas/Schoology/PowerSchool) through the importer into identity-svc/
  tenant-svc, plus Google assignment/grade and Canvas assignment sync, is a
  larger reconciliation build that needs live provider sandboxes to verify.
- **WS5 — accessibility input in the lesson runtime.** The `@aivo/aac-bridge`
  controllers (switch-scan, partner-assisted, head-pointer, eye-gaze) are real
  and unit-tested, but are **not wired into the web lesson `ChoiceGrid` /
  mobile `lessonShell`** (both render plain buttons). Wiring them requires a
  renderable test environment (apps/web vitest is `node`, not jsdom) to satisfy
  the brief's "add web/mobile accessibility tests" bar; shipping the wiring
  without that verification would violate the integrity standard held here.
- **WS1 — machine-readable journey inventory + CI gate.** Partially served by
  existing gates (`prod:gaps`, `prod:surface-contract`, `check-admin-no-mock`,
  `check-platform-admin-no-fixtures`). A full persona×route×control×API×store×
  audit inventory generator was scoped but not shipped this pass.

---

## 5. Commit ledger (this branch)

```
65a10fa feat(integrations): wire Schoology OAuth2 + add shared OAuth token refresh (WS3)
531ad31 feat(support): complete platform-admin support case lifecycle end to end (WS4)
2b0590b fix(integrations): enforce tenant/connection ownership on sync-status reads (WS3)
b9c3cbf fix(auth): fail closed on learner PIN in production — identity-svc is the sole credential authority (WS2)
```
Base: `10d694de866eabcedaadc1ea40a520596170019c`.
