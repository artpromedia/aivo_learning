# Devin Report — D18 Staff Journeys (Phase 0, Adopted Choices & Phase A)

**Branch:** `integration/platform-redteam-2026-12-13` (no PR opened, no workflow started, no migration added).

## 1. Phase 0 & Adopted Owner-Choice Commits (all pushed with `Lane: devin`)

| Item | Commit SHA | Summary | Tests verified |
| --- | --- | --- | --- |
| Release Finding 60 | `368202439` | `apps/web/src/lib/a11y/accessibility-profile.ts` preserves canonical AAC prefs alongside access-support keys (`lowStimulation`, etc.) | `accessibility-profile.test.ts` 11/11 PASS |
| D18 T1 (MK-1) | `bfc92ef43` | Carries reserved `couponCode` from `CouponRedemptionCard` -> `LearnerPlanManager` -> `startLearnerCheckout` and resolves live reservation in `billing-svc` | web 14/14 PASS; `billing-svc` 6/6 PASS |
| D18 T2 (MK-2) | `6625d0990` | Masks `toEmail` & `subject` server-side and blocks `toEmail` search for non-super/support roles in `admin-svc/src/routes/settings.ts` | real-Postgres `platform-email-outbox-states.test.ts` 3/3 PASS |
| D18 T2 follow-up | `09899350c` | Redacts `lastError` for masked roles in `admin-svc/src/routes/settings.ts:137` | real-Postgres `platform-email-outbox-states.test.ts` 3/3 PASS; `admin-svc` build exit 0 |
| D18 T8 (MK-7) | `9a9193389` | Requires tenant-admin role to redeem `PROVISIONING` coupons (refusing `PARENT`/`TEACHER` 403) and validates `grants_tier`/`grants_plan` against catalogue | real-Postgres `coupon-hardening.test.ts` PASS |
| D18 T14 (MK-4) | `ad7bc6097` | Coupon create/bulk require `Idempotency-Key` + `config:update` step-up, await & report `auditDelivered`, apply `priceCampaignGate` to every `DISCOUNT` code | real-Postgres `billing-svc` 38/38 PASS; `billing-svc` build exit 0 |
| D18 T4 (SJ-5) | `370589533` | Adds `pilots` to `adaptPage` (`grid.ts`) and filters `Active`/`Expired` tabs + `q` in `billing-svc/src/routes/pilot-status.ts` | `grid.test.ts` 8/8 PASS; real-Postgres `pilot-status.test.ts` 2/2 PASS |
| D18 T9 (OPS-3) | `052b24990` | Sends `Authorization: Bearer INTERNAL_SERVICE_TOKEN` from `emitPlatformAuditAcked`, returns `AuditDelivery` from `emitPlatformAudit`, records operator `x-support-reason` on learner profile view | `audit-delivery.test.ts` + `profile/route.test.ts` 15/15 PASS |
| D18 T10 (OPS-5) | `c3465596d` | Legacy `POST /api/admin/staff/:id/deactivate` deletes live `sessions` rows in same transaction; BFF live-session check documented as Gate B (Proposal 11) | real-Postgres `platform-staff-lifecycle.test.ts` 5/5 PASS; `identity-svc` build exit 0 |
| D18 T11 (OPS-8) | `18884e195` | Extracts `actorUserId` in `status-page-svc/src/statuspage/rbac.ts` and emits it in `emitStatusAudit` instead of `null` | `t11-audit-actor.test.ts` PASS |
| D18 T12 (CS-11) | `c1b7db2ca` | Adds `tickets` + numeric `total` preservation to `adaptPage` (`grid.ts`) and exports `adaptSupportPage` / `readSupportPageSource` (`server.ts`); refreshed journey inventory | `grid.test.ts` + `t12-honest-counts.test.tsx` 12/12 PASS |
| D18 Choice 5 | `d816bb0cf` | Splits `Permission.ContentRead` / `content.read` from `content:manage` in `packages/security`, moves `MARKETING` to `ContentRead`, updates `admin-svc` content-cms GET routes | `platform-capabilities.test.ts` 19/19 PASS; `content-sufficiency-routes.test.ts` 4/4 PASS |
| D18 Choice 8 | `28241d9ed` | Adds `requireIncidentOperator()` (`PLATFORM_ADMIN` + `DEVOPS`) on `status-page-svc` incident declare/update/resolve/note routes, audited with `actorUserId` | `status-page-svc` 55/55 PASS; build exit 0 |
| D18 OPS-13 | `cbc73c648` | Binds verified `x-aivo-cf-access-email` to `PlatformSession` at `/api/auth/login` + MFA completion; refuses mismatch (`403 CF_ACCESS_EMAIL_MISMATCH`); audits both emails on match & mismatch | `cf-binding.test.ts` + `login-contract.test.ts` 31/31 PASS |

**Held per instruction:**
- **Choice 13 (`allow_promotion_codes: false` at `stripe.ts:635` and `:1104`):** held pending lead relay of Finance's confirmation that no Stripe dashboard promotion code is active.

## 2. Phase A Deliverables (no product code, no migrations)
All 12 Gate B proposals written to the owner's adopted D18 Answers (`DECISIONS.md` D18, `one-console-plan.md` §10, `super-seat-process.md`, no CRM):
1. `staff-journeys/proposal-d18-support-intake.md` (CS-1 to CS-3)
2. `staff-journeys/proposal-d18-support-reply-handoff.md` (CS-4, CS-6, CS-14, Choices 9 & 10)
3. `staff-journeys/proposal-d18-case-basics.md` (CS-10, CS-11, CS-13)
4. `staff-journeys/proposal-d18-crm-core.md` (SJ-1, SJ-2, SJ-9, SJ-10; no CRM)
5. `staff-journeys/proposal-d18-outbound-sales-email.md` (SJ-2, SJ-3, Choice 11)
6. `staff-journeys/proposal-d18-pilot-lifecycle.md` (SJ-6, SJ-7, SJ-12, SJ-13)
7. `staff-journeys/proposal-d18-lead-privacy.md` (SJ-14, Choice 12: 24-month purge + 30-day erasure, counsel hold before purge runs)
8. `staff-journeys/proposal-d18-activity-log.md` (OPS-1 to OPS-3, CS-17: 6-store read model vs single store, producer inventory, team filter, `audit-svc` platform-staff scope)
9. `staff-journeys/proposal-d18-coupons-money.md` (MK-3, MK-4, MK-15, OPS-11, Choices 4 & 6: maker-checker + USD 500 second-person threshold)
10. `staff-journeys/proposal-d18-attribution-analytics.md` (MK-8 to MK-10)
11. `staff-journeys/proposal-d18-security-devops-identity.md` (OPS-4, OPS-5, OPS-7, OPS-9, OPS-13, OPS-14, Choices 2, 3, 8: Okta removal & WebAuthn step-up, confirmed **0 `/api/staff/v1/**` routes work with password session today**, T10 BFF live-session check, super seat script & break-glass alert)
12. `staff-journeys/proposal-d18-account-lookup-support-view.md` (CS-5, CS-7 to CS-9)
- Companion docs: `staff-journeys/lookup-reads.md` (SD-8 pickers) and `staff-journeys/fixture-plan.md` (9 roles & journey records).

## 3. Verification Counts
- `node scripts/run-all-audits.mjs`: **67 / 67 PASS** (0 failed)
- `node scripts/ci/db-certification.mjs check-manifest`: **PASS**
- `node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs`: **168 / 168 PASS**

## 4. Notes for the Lead
- **Choice 8 (`status-page-svc`):** backend incident writes for `DEVOPS` (audited with `actorUserId`) are live at `28241d9ed`; the lead can now add the `DEVOPS` console/BFF grant.
- **`/api/staff/v1/**` confirmation:** 0 routes work with the password session today (`workforce.ts:40-65` requires `verifiedWorkforceBearer` + `sessions.provider = 'workforce-sso'`).
- **Choice 13:** holding `allow_promotion_codes: false` at `stripe.ts:635` and `:1104` until Finance's answer is relayed.
- **Phase B:** holding all migrations, new routes, and contract changes until Gate B proposals are approved.
