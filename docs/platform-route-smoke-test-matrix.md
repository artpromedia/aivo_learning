---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Platform Route Smoke-Test Matrix

_Last updated: 2026-07-02_

Canonical map of **requested route names → actual implemented routes**, per
persona, with the verification evidence behind each area. The historical
per-flow smoke matrix (with its remediation banner) is
[e2e-smoke-test-matrix.md](e2e-smoke-test-matrix.md); the full findings ledger
is [platform-clean-sweep.md](platform-clean-sweep.md) (final gate 21/21 PASS,
0 P0 / 0 P1) and
[e2e-platform-production-readiness-gap-report.md](e2e-platform-production-readiness-gap-report.md)
(54/54 + 28 adversarial findings fixed). This doc is the stable
route-addressing reference.

Route counts: **apps/web 161 pages** (App Router), **apps/platform-admin 26
consoles**, plus apps/help-center and apps/mobile (native screens mirror web
reads — see `docs/super-app-web-parity-matrix.md`).

## Parent app

| Requested | Actual route | Notes |
|---|---|---|
| `/parent/home` | `/parent/home` (alias `/parent`) | Setup/degraded states never crash the dashboard (`parent-home-degrade.test.ts`, 13 cases) |
| `/parent/learners` | `/parent/learners` | |
| `/parent/learners/[id]` | `/parent/learners/[learnerId]` | Layout enforces `resolveParentLearnerAccess` (fail-closed) |
| `…/overview` | `/parent/learners/[learnerId]` (index tab) | Tabs registered in `LearnerTabs.tsx` |
| `…/goals`, `…/iep` | `/parent/learners/[learnerId]/iep` | Goals (IEP) tab |
| `…/progress` | `/parent/learners/[learnerId]/progress` | |
| `…/gradebook` | `/parent/learners/[learnerId]/gradebook` | |
| `…/homework` | `/parent/learners/[learnerId]/homework` | |
| `…/brain`, `…/brain-clone` | `/parent/learners/[learnerId]/brain-profile` + `/brain-clone-watch` | |
| `…/team`, `…/team-access` | `/parent/learners/[learnerId]/team` | The reported broken Team tab — see [parent-learner-team-flow.md](parent-learner-team-flow.md) |
| `…/pin` | `/onboarding/create-pin` + PIN management in learner edit | |
| `/parent/sessions` | `/parent/sessions` | |
| `/parent/calendar` | `/parent/calendar` | |
| `/parent/messages` | `/parent/messages` | Real search/threading (fixed in prior pass) |
| `/parent/reports` | `/parent/reports` | |
| `/parent/resources` | `/parent/resources` (+ `/[slug]`) | |
| `/parent/team-access` | `/parent/team` | Top-level Team & access view (grants + invitations) |
| `/parent/privacy` | `/parent/privacy` (+ `/consent`, `/export`, `/delete`) | |
| `/parent/notifications` | `/parent/notifications` | |
| `/parent/settings` | `/parent/settings` | |
| `/parent/subscription`, `/parent/billing` | `/parent/billing/upgrade` (+ `/success`) | Plan manager + coupon/pilot-code redemption card |
| `/parent/onboarding` | `/onboarding/learner/new`, `/onboarding/assessment`, `/onboarding/brain-review`, `/onboarding/create-pin` | Onboarding is a shared flow namespace |
| `/parent/assessment` | `/assessment/[learnerId]` + `/onboarding/assessment` | |

## Learner app

| Requested | Actual route |
|---|---|
| `/learner/login`, `/learner/pin-login` | `/(auth)/signin/learner` + `/onboarding/pin-gate` |
| `/learner/home` | `/learner` |
| `/learner/onboarding`, `/learner/baseline` | `/onboarding/baseline` + `/onboarding/baseline-adaptive` |
| `/learner/session`, `/learner/tutor` | `/learner/stages` + `/learner/stage/[tutorId]` (+ `/learner/surfaces`) |
| `/learner/homework` | `/learner/homework` (+ `/[assignmentId]`) |
| `/learner/progress` | On learner home + stage surfaces (per-tutor progress) |
| `/learner/rewards` | `/learner/rewards` |
| `/learner/resources` | `/learner/calm`, `/learner/special-needs`, `/learner/quizzes`, `/quiz/[id]` |
| `/learner/settings` | `/learner/settings` |

## Teacher app

| Requested | Actual route |
|---|---|
| `/teacher/home` | `/teacher` |
| `/teacher/assessment` | `/assessment/[learnerId]` (relationship-scoped) |
| `/teacher/learners`(+detail tabs) | `/teacher/students` + `/(staff)/learners/[learnerId]/{iep,progress}` (+ iep/create, iep/ingestion) |
| `/teacher/classrooms`, `/teacher/caseloads` | `/teacher/students` (roster) + `/admin/school/classes` for class admin |
| `/teacher/sessions` | `/teacher/calendar` + `/teacher/assignments` |
| `/teacher/messages` | `/teacher/messages` |
| `/teacher/reports` | `/teacher/reports` (+ `/teacher/gradebook`) |
| `/teacher/resources` | `/teacher/syllabus` + `/teacher/quizzes` (+ `/[id]`) |
| `/teacher/invitations` | Invite flows on roster/`/accept-invite`; provisioning at `/teacher/learners/provision` |
| `/teacher/settings` | `/teacher/settings` |
| `/teacher/onboarding` | `/accept-invite` → role workspace (invitation-driven) |

## Caregiver app

| Requested | Actual route |
|---|---|
| `/caregiver/home` | `/caregiver` |
| `/caregiver/learners` (+ detail) | `/caregiver/learners`; learner detail via `/caregiver/progress`, `/caregiver/goals` (grant-scoped) |
| `…/home-practice` | `/caregiver/assignments` |
| `…/sessions` | `/caregiver/sessions` |
| `/caregiver/messages` | `/caregiver/messages` |
| `/caregiver/resources` | `/caregiver/resources` (+ `/[slug]`) |
| `/caregiver/invitations` | `/caregiver/access` + `/accept-invite` |
| `/caregiver/privacy`/`notifications`/`settings` | `/caregiver/notifications`, `/caregiver/settings` |
| `/caregiver/reports`, `/caregiver/calendar` | `/caregiver/reports` (real PDFs), `/caregiver/calendar` |
| `/caregiver/assessment`, `/caregiver/onboarding` | `/assessment/[learnerId]` (grant-scoped); onboarding via invite acceptance |

## Therapist / specialist app

| Requested | Actual route |
|---|---|
| `/therapist/home` | `/therapist` |
| `/therapist/learners` (+ detail tabs) | `/therapist/clients` + `/therapist/caseload`; IEP/progress via `/(staff)/learners/[learnerId]/{iep,progress}` |
| `…/support-plan` | `/therapist/goals` |
| `…/sessions` | `/therapist/sessions` |
| `/therapist/notes` | `/therapist/notes` |
| `/therapist/messages` | `/therapist/messages` |
| `/therapist/reports` | `/therapist/reports` |
| `/therapist/invitations` | `/therapist/access` + `/accept-invite` |
| `/therapist/settings` | `/therapist/settings` |
| `/therapist/assessment`, `/therapist/onboarding` | `/assessment/[learnerId]`; invitation-driven onboarding |

## School / district / NGO / nonprofit / foundation admin

`/admin/district/*` serves district AND sponsor-org (nonprofit/foundation)
admins — sponsor-org roles are admitted by the same guards (fixed on this
branch: FOUNDATION/NONPROFIT_ADMIN belong to the ENTERPRISE role family).

| Area | Actual routes |
|---|---|
| Overview / analytics / usage | `/admin/district/{overview,analytics,usage}` |
| Schools | `/admin/district/schools` (+ `/[id]`, `/import`, Add-school dialog) |
| Learners | `/admin/district/learners` (+ `/[id]`, `/provision`) |
| Teachers/staff/admins | `/admin/district/{staff,staff/[id],admins,teachers/import}` |
| Classrooms | `/admin/district/classrooms`; school-level `/admin/school/classes` (+ `/[id]`) |
| Families | `/admin/district/families` |
| IEP / compliance / interventions | `/admin/district/{iep,interventions}`, `/admin/school/sped` |
| Curriculum | `/admin/district/curriculum` |
| Activity / invitations / provisioning | `/admin/district/{activity,invitations,provisioning}` (+ `/batches/[id]`) |
| Settings / reports / notifications | `/admin/district/settings`, `/admin/school/{reports,notifications,staff,import,learners/provision}`, `/admin/settings` |

## Platform admin (apps/platform-admin, `/platform/*`)

Overview, `system-health`, `jobs`, `tenants`, `provision`, `pilots`,
`learners`, `billing`, `subscriptions`, **`coupons`** (added this pass),
`seats`, `collaboration-limits`, `security`, `ai-governance`, `compliance`,
`audit`, `feature-flags`, `impersonation`, `support`, `content`,
`curriculum-mappings`, `emails`, `access`, `settings`, `denied`,
`impersonation`. Requested names map: Organizations/Districts/Schools →
`tenants` (+ `provision`); Nonprofits/Foundations → `tenants` + `pilots`
(sponsor-org types); Pilots → `pilots`; Coupons → `coupons`; Subscriptions/
Licenses → `subscriptions` + `billing` + `seats`; Learner tenants → `learners`;
Users/Invitations → `access`; Emails → `emails`; Audit logs → `audit`; System
health → `system-health`.

## Verification evidence per area

| Area | Evidence |
|---|---|
| Error handling everywhere | Shared retryable `ErrorState` (~106 call sites) + route/global error boundaries; setup-states degrade to real empty states (`degradeSetupToEmpty`), never 5XX cards for expected-empty data |
| Path hygiene | `api-path-hygiene.test.ts` — no undefined/null/duplicated segments across persona clients |
| RBAC / tenant isolation | e2e `auth-rbac.spec.ts`, `admin-rbac.spec.ts`, `team-seats.spec.ts` (cross-learner isolation); service-level RBAC suites (assessment-store 9, family-svc IDOR, teacher scope-sync) |
| Parent care team | family-svc `learner-team-seats`, `collaboration`, `full-chain-invite-flows`, `caregiver-invite-idor`, `invite-rate-limit` + e2e `team-seats.spec.ts` |
| Learner surfaces | e2e `learner-surfaces.spec.ts`, `brain.spec.ts`, `progress-bkt.spec.ts`, `iep-ingestion.spec.ts`, `devices.spec.ts` |
| Coupons/pilots | `coupon-hardening.test.ts` (9), `coupons.test.ts`, `pilot-provisioning/status`, `pilot-create`, expiry enforcement in `learner-assignments.test.ts` |
| Whole-repo gates | `node scripts/run-all-audits.mjs` — 23/23 PASS (i18n 0-missing ×10 locales, strict mobile parity 0 findings, no-coming-soon, admin anti-mock, schema-drift 410/410) |
| Suites | apps/web 942 tests / 128 files; billing-svc 88; family-svc 115; mobile 42; platform-admin 57 — all green on this branch |
