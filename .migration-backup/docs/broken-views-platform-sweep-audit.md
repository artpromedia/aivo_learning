# Broken-Views Platform Sweep — Audit

_Last updated: 2026-07-02_

Consolidated ledger of the broken-view sweep across the platform, in the
canonical format. This doc rolls up the three prior full-platform sweeps —
[platform-clean-sweep.md](platform-clean-sweep.md) (157 verified findings,
final gate 21/21 PASS, 0 P0/0 P1),
[e2e-platform-production-readiness-gap-report.md](e2e-platform-production-readiness-gap-report.md)
(F-01…F-54 all fixed + 28 adversarial findings fixed), and
[super-app-subapps-gap-audit.md](super-app-subapps-gap-audit.md) (per-subapp
table, near-all rows Fixed) — plus the fixes landed in the current pass.
Those documents remain the row-by-row detail for their eras; the table below
carries the headline failure classes and everything new. Route addressing is
in [platform-route-smoke-test-matrix.md](platform-route-smoke-test-matrix.md).

Status vocabulary: **Fixed** (was broken, now repaired) · **Complete**
(verified healthy / built out) · **Not applicable with reason**.

| Area | Persona | Route/Page | Component/Card/Tab | API/BFF endpoint | Current failure | Root cause | Required fix | Status | Test coverage |
|---|---|---|---|---|---|---|---|---|---|
| Care team | Parent | `/parent/learners/[learnerId]/team` | Team tab (list + invite form) | family-svc `/api/learners/:id/team/*`, `/api/family/collaboration/*` | "We couldn't load the care team" generic card | Learner-scoped reads hard-errored on missing/degraded data; access-read failures swallowed; remind/revoke could fake success; invite email could silently no-op | Full chain repaired: reads surface real failures, setup/empty degrade (`degradeSetupToEmpty`), invite-first empty state, durable fail-loud `email_outbox`, server-confirmed resend/revoke, token-scoped accept | Fixed | family-svc suite (seats/collaboration/full-chain/IDOR/rate-limit) + e2e `team-seats.spec.ts` |
| Dashboard | Parent | `/parent/home` | Whole dashboard (AIVO-5XX-home) | family-svc reads via BFF | Generic 5XX card when optional data missing | Setup/degraded states treated as errors | Never crash for setup states; sessions/calendar/reports/recommendations degrade to empty | Fixed | `parent-home-degrade.test.ts` (13) |
| Error handling | All | app-wide | Route + root error boundaries | — | No `error.tsx`/`global-error.tsx`; scattered failures took whole pages down | Missing boundaries | Styled retryable boundaries app-wide; shared i18n `ErrorState` (~106 call sites) with retry + help | Fixed | typecheck + boundary render tests |
| API hygiene | All | all persona clients | route builders | all | Malformed paths possible (undefined/null ids, dup segments) | Unvalidated interpolation | Canonical persona clients + encoding; regression suite | Fixed | `api-path-hygiene.test.ts` |
| RBAC | Cross-tenant | assessment surfaces | — | assessment-svc | P0: cross-tenant assessment access | Missing tenant scoping | Server-side scope guards | Fixed | assessment-store RBAC (9) |
| Access model | Teacher/Caregiver/Therapist | learner-scoped pages | data reads after invite accept | family-svc | Grant holders couldn't read learner data end-to-end | Acceptance didn't wire read scopes | Invite→accept→read chain repaired; teacher scope guards lazily mirror canonical roster (fail-closed) | Fixed | `full-chain-invite-flows`, teacher-scope-sync (6) |
| Auth | All web/mobile | signin | MFA challenge | identity-svc | MFA users couldn't sign in (`mfaPending` = hard failure) | Challenge flow unimplemented | Full email-OTP/TOTP/recovery + WebAuthn ceremony (web); recovery-code entry (mobile) | Fixed | 27 + 29 MFA/WebAuthn tests |
| Billing | Parent | checkout → entitlement | plan activation | billing-svc + web BFF | Paid checkout didn't activate entitlements in self-contained topology | Missing activation chain | Webhook-confirmed `billing.plan.activated` chain; local plan store | Fixed | billing activation (6), `billing-plan-activation.test.ts` |
| Learner pipeline | Learner | baseline → tutor | brain build gate | brain-svc/tutor-svc | Consented learners never got a brain (consent-order no-op) | COPPA gate ran at baseline time; consent arrives later | Consent grant re-runs the build gate, idempotent both orderings | Fixed | `consent-brain-build.test.ts` (5) |
| District admin | District/Sponsor-org | `/admin/district/*` | overview + guards | admin-svc | Sponsor-org admins 403'd on district consoles | FOUNDATION/NONPROFIT_ADMIN missing from ENTERPRISE role family (two guard layers) | Both 403 layers admit sponsor-org admins | Fixed | admin-svc guard tests |
| District admin | District | `/admin/district/schools` | Add-school | identity-svc `POST /api/district/schools` | List-only page; no way to create the first school | Web never called the existing gated endpoint | Add-school dialog wired to `createDistrictSchool` with verbatim server errors | Fixed | typecheck + guard coverage |
| Reports | District/School admin | reports run | daily quota | reports-svc | Flaky test masked a real API defect: `db:null` opt-out silently ignored | `??` treated explicit null as unset → tests hit Postgres hydration that clobbered staged state | `options.db !== undefined` honors the opt-out; tests declare `db:null` | Fixed | `routes.test.ts` 9/9 with and without DATABASE_URL |
| Ops | Platform | alerts proxy | route tests | alerts-proxy-svc | Intermittent suite failure (post-test async activity) | Same `db:null`-defeated-by-`??` class; persist hooks outlived `app.close()` | Same fix as reports-svc | Fixed | 23/23 ×3 consecutive runs |
| Coupons | Platform admin | `/platform/coupons` | entire console | billing-svc admin coupon routes | No coupon management UI existed (backend unwired) | Console never built | Full console: list/tabs/lifecycle, create, bulk generate + CSV email binding + one-time export, ledger drawer, disable, analytics strip; nav + RBAC registered | Fixed | platform-admin 57 tests; admin-svc proxy gating |
| Coupons | Parent | `/parent/billing/upgrade` | coupon entry | billing-svc validate/redeem via BFF | No coupon entry point anywhere in apps/web | Never built | `CouponRedemptionCard`: validate→grant summary→redeem, all server states mapped to precise copy | Fixed | web suite + path-hygiene coupon case |
| Coupons | All redeemers | redeem endpoint | — | billing-svc | Race could over-redeem; no per-user caps/email binding/validate rate limit/ledger | Read-then-write counter; missing columns | Atomic claim in-transaction; ledger; bindings; per-IP validate limiter; idempotent re-redeem | Fixed | `coupon-hardening.test.ts` (9, incl. live race test) |
| Entitlements | Learner/Parent | tutor access | expiry | billing-svc resolver | Expired pilot subscriptions kept granting access forever | Tenant fallback ignored `current_period_end`; enterprise contract hardcoded active | Read-time expiry in `loadLearnerEffectivePlan` + contract state derived from it | Fixed | `learner-assignments.test.ts` expiry cases |
| Mobile | Learner | Quizzes | native screen | family-svc | Route-parity debt: no native quiz screen | Screen missing | Real native Quizzes screen (list/take/server-graded) | Fixed | mobile 42 tests, strict parity 0 findings |
| Content | Teacher | syllabus | extraction | family-svc | DOCX/scan extraction gaps | No text layer/OCR | DOCX ZIP-walk extraction + feature-detected OCR with honest fallback | Fixed | syllabus pipeline tests |
| Stubs | All | production paths | TODO/FIXME/coming-soon | — | Historic stubs (IEP no-ops F-03, learner chooser F-07, bulk import F-21, …) | Incremental build-out | All enumerated and fixed (see stub audits); current tree: 0 TODO/FIXME/coming-soon in production source | Fixed | `check:no-coming-soon` + release-gate 23/23 |
| Comms | Mobile | push delivery | queue route | comms-svc | Push queue documented as stub for device delivery | Requires EAS build + store credentials (external) | Real adapter discovery shipped; device delivery needs the mobile build pipeline | Not applicable with reason — external build/credential dependency; no silent success (audited `NOTIFICATION_SKIPPED`) | comms tests |
| Payments | Parent | live payments | Stripe keys | billing-svc | Live-mode keys absent | External account configuration | Preflight (`check-billing-env.mjs`) + runbook shipped; webhooks fail closed | Not applicable with reason — secrets cannot live in the repo | preflight script |
| i18n depth | All | help-center + transactional emails + `AcceptInviteClient` | copy | comms/help-center | English-only long tail | Translation scope decision | Catalog gate holds 0-missing ×10 locales for app UI; remaining items tracked in i18n gap report | Not applicable with reason — content-translation program, not a broken view | i18n gate |
| Pre-auth | Mobile | signup/forgot-password | pre-auth screens | identity-svc | UI-only stubs on mobile pre-auth | Mobile pre-auth deferred to web (documented) | Web handles pre-auth; mobile deep-links to it | Not applicable with reason — documented product decision, honest UI | mobile suite |

## Sweep method (how "found" happened)

1. Grep classes: generic error strings (`AIVO-5XX`, "couldn't load",
   "Something went wrong", "try again"), stub markers (TODO/FIXME/stub/
   placeholder/mock/coming soon/not implemented), fake-data markers.
2. Route-by-route click-through per persona (see the smoke matrix + admin
   clickthrough checklist).
3. Adversarial verification passes over every claimed fix (the "28 more
   P0/P1" round).
4. Release-gate automation now locks the classes: `run-all-audits.mjs`
   23/23 (no-coming-soon, admin anti-mock, i18n, parity, schema-drift,
   RBAC/audit-trail recognizers).

## Current standing

- No route renders a generic 5XX card for expected-empty/setup data; empty,
  setup-required, permission-denied, and error states are distinct.
- No TODO/FIXME/"coming soon"/placeholder stubs in production source (the
  only remaining "stub" strings are a content-quality scanner that *detects*
  such markers, i18n form-placeholder keys, and a guard that refuses to serve
  placeholder speech scores).
- Every open item above carries a reason and an external dependency; nothing
  is silently pending.
