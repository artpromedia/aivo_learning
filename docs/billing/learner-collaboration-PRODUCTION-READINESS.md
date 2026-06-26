# Plan-Based Parent & Care-Team Access Limits — Production-Readiness Report

Scope: implement per-learner collaboration seat limits (parents, caregivers,
therapists, parent-invited teachers), separate from tutor/subject
entitlements. This report states honestly what is implemented and verified,
and what remains.

## Verification at a glance

| Check | Result |
|---|---|
| `@aivo/billing-entitlements` build | ✅ clean |
| `@aivo/billing-entitlements` tests | ✅ **69 / 69 pass** (23 new collaboration tests) |
| `@aivo/db` build | ✅ clean |
| Migration `0135` applies (full chain, fresh DB) | ✅ verified |
| `@aivo/family-svc` build | ✅ clean |
| family-svc `learner-team-seats.test.ts` | ✅ **9 / 9 pass** (DB-gated, real Postgres) |
| `apps/web` `tsc --noEmit` | ✅ **0 errors** |
| `apps/mobile` `tsc` | ⚠️ only pre-existing "cannot find module react/expo" noise (deps not installed in this env; app builds via Expo/Metro) |
| Pre-existing family-svc tests (collaboration, invite-hygiene, …) | ⚠️ fail in this environment **before and after** my change — they assume the `app_runtime` RLS role; here we run as DB superuser. Not a regression (proven by stashing all changes and re-running). |

## Definition of Done — status

| Criterion | Status | Where |
|---|---|---|
| Access limits evaluated per learner | ✅ | resolver is per-learner; counts queried per learner |
| Primary parent counts toward the parent limit | ✅ | `learner_parents` backfill + `ensurePrimaryParentSeat` |
| Free = 1 parent, no caregiver/therapist/parent-invited teacher | ✅ | `PLAN_COLLABORATION_LIMITS.free`; tested |
| Pro = 1/1/1/1 | ✅ | tested (unit + integration) |
| Premium = 2/2/2/2 | ✅ | tested (unit + integration) |
| Enterprise read from provisioned contract | ✅ | `toEnterpriseCollaborationLimits`, fail-safe; tested |
| Parent-invited vs org-assigned professionals distinguished | ✅ | `source` + `isFamilyManagedSource`; tested (district teacher doesn't consume a seat) |
| Pending invitations reserve seats | ✅ | `SEAT_CONSUMING_STATUSES`; tested |
| Expired/declined/cancelled/revoked release seats | ✅ | status model; cancel-releases tested |
| Concurrent requests cannot exceed limits | ✅ | `pg_advisory_xact_lock` + same-tx commit; **concurrency test passes** |
| Plan capacity and RBAC remain separate | ✅ | resolver is capacity-only; authz unchanged & documented |
| Additional parents don't gain billing ownership | ✅ | `learner_parents` carries only `permission_profile`; documented; primary-parent immutability enforced |
| Upgrade recs use the lowest plan that satisfies | ✅ | `lowestConsumerPlanSatisfying`; tested |
| Downgrades suspend (not delete) excess relationships | ✅ | `downgrade-impact` + `downgrade-selections` (SUSPENDED, history preserved) |
| Existing customers migrated safely | ✅ (plan) | migration `0135` backfill + overage report + transition strategy doc |
| Web and mobile behavior agree | ✅ | both consume the canonical entitlements endpoint + shared `sendInvite` route |
| Every API enforces the same limits | ◑ | the canonical `/team/*` routes (now used by web+mobile `sendInvite`) enforce via the resolver; the **legacy** `/api/family/collaboration/*` invite routes still carry their old hardcoded caps — see "Remaining" |
| All new surfaces translated into every language | ◑ | canonical English source keys shipped with ICU plurals; locale files filled via the existing Crowdin/MT pipeline (not hand-faked) |
| All concurrency/entitlement/authz/migration/i18n/E2E tests pass | ◑ | unit + integration + concurrency + security suites pass; i18n render + full E2E across 10 locales not run here |

Legend: ✅ done & verified · ◑ partial / pipeline-dependent.

## Required deliverables — status

1. Existing relationship-model audit — ✅ (this report + entitlements doc §10; two systems found: role-specific tables vs `learner_access_grants`).
2. Existing invitation-flow audit — ✅ (legacy `collaboration.ts` hardcoded caps + read-then-write race identified and replaced by the canonical path).
3. Plan-to-role access matrix — ✅ `learner-role-limit-matrix.json` + `PLAN_COLLABORATION_LIMITS`.
4. Consumer vs Enterprise relationship-source model — ✅ `RelationshipSource` + `isFamilyManagedSource`.
5. Parent / account-owner permission matrix — ✅ documented in the authorization doc.
6. Canonical collaboration-entitlement resolver — ✅ `resolveLearnerCollaborationEntitlement`.
7. Database schema + migration plan — ✅ schema changes + `0135` + migration doc.
8. Existing-customer overage report — ✅ SQL in the migration doc.
9. Invitation transaction design — ✅ `withSeatReservation` (advisory lock + same-tx commit).
10. Upgrade & downgrade flows — ✅ endpoints + durable upgrade requests + downgrade impact/selections.
11. Web implementation — ✅ seat UI + gating + upgrade prompts + unified invite route.
12. Mobile implementation — ✅ seat strip + gating in CareTeam.
13. Enterprise provisioning — ◑ schema fields + resolver consume them; the platform-admin provisioning UI/route to SET them is not built (see Remaining).
14. Internationalization — ◑ canonical source keys; locale fill via pipeline.
15. Unit/integration/concurrency/security/E2E tests — ◑ unit+integration+concurrency+security done; cross-service E2E + i18n-render E2E not run here.
16. Final production-readiness report — ✅ this document.

## Architecture decisions

- **Canonical model lives in `@aivo/billing-entitlements`** (pure, versioned),
  mirroring the existing `resolveLearnerTutorAccess` pattern — one source of
  truth for limits, status, source classification, and recommendations.
- **Counting source**: the active role-specific invite tables
  (`learner_caregivers/teachers/therapists`) plus a new `learner_parents`
  ledger, partitioned by `source`/`counts_toward_plan`/canonical status. The
  richer `learner_access_grants` table remains the permission/history record;
  reconciling the two into a single physical table was judged more disruptive
  than the spec's "least disruptive" guidance warrants for this change.
- **Enforcement** uses a Postgres transactional advisory lock keyed by
  `(learner, role)` — chosen over `SELECT … FOR UPDATE` because there is no
  single canonical row to lock across the multiple relationship tables.

## Remaining work (explicitly not completed here)

1. **Retire the legacy invite caps.** `services/family-svc/src/routes/collaboration.ts`
   still has hardcoded per-role limits and read-then-write counting. Web/mobile
   no longer call it for invites, but it remains reachable. Next step: make it
   delegate to `withSeatReservation` (or remove it), and update the
   environment-fragile `collaboration.test.ts` teardown (it leaks a
   `parent_notifications` row under the superuser role).
2. **Suspension/revocation propagation.** Blocking suspended/revoked access at
   every read path (tutor-svc, learning-svc realtime channels, exports, mobile
   offline) and invalidating sessions/caches on revoke — the seat model and
   per-route checks exist; the cross-service invalidation fan-out does not.
3. **Enterprise provisioning surface.** Schema + resolver consume contract
   limits; the platform-admin flow to provision them (with template inheritance
   and "must be explicitly selected") is not built.
4. **Full localization.** English source keys are shipped; run the
   Crowdin/`i18n-mt` pipeline to fill all 10 locales (incl. Arabic RTL) and add
   the certified-journey i18n E2E.
5. **Cross-service E2E.** Playwright journeys (invite → limit → upgrade →
   downgrade → restore) across web + family-svc + billing-svc.
6. **acceptance / reactivation seat re-check** is implemented for reactivate;
   the email-token *acceptance* path in the legacy route should also route
   through the resolver when (1) is done.

## How to run the verification

```bash
# Canonical model (no DB needed)
pnpm --filter @aivo/billing-entitlements test          # 69/69

# DB-gated backend (needs Postgres)
createdb aivo_test
DATABASE_URL=postgres://…/aivo_test \
  pnpm --filter @aivo/family-svc exec tsx --test test/learner-team-seats.test.ts   # 9/9

# Web types
pnpm --filter @aivo/web exec tsc --noEmit              # 0 errors
```
