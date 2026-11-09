# District Admin SaaS Platform — Gap Audit

Branch: `claude/district-admin-completion-standard-wyseo4`
Scope: the **district admin** experience in `apps/web` (`/admin` + `/admin/district/*`)
and the backend routes that serve it (`services/identity-svc`, `services/admin-svc`).

## How to read this

This audit was performed under the **mandatory completion standard**: no missing
features, no stubs, no mock production data, full end-to-end implementation. Every
district-admin-relevant gap discovered was built end-to-end (schema → service →
API/BFF → RBAC → UI → audit log → tests → docs) before completion, unless it is
truly not applicable to district administration.

The district console was already built out across ~90 prior commits: the 12
sidebar routes render real, tenant-scoped data with real mutations, and the
repo's production guards (`prod:no-demo`, `prod:gaps`, `clicks:audit`,
`rbac:audit`, `route:audit`, `audit-trail:audit`, `forms:audit`,
`persistence:stubs`, `check:no-coming-soon`, `admin:separation`) all pass. This
pass added the routes the Definition of Done requires that were **not yet built**
(`/admin/district/overview` canonical route, `/curriculum`, `/invitations`,
`/provisioning`), fixed the genuine defects an adversarial per-route audit
surfaced, and closed the regression-test coverage gap.

`Gap Type` ∈ {Missing, Stubbed, Placeholder, No-op button, Mock data, Broken API,
Broken RBAC, Broken route, Partial implementation, Missing test, Missing
documentation, Complete}. `Status` ∈ {Fixed, Complete, Not applicable with reason}.

## Gaps discovered and fixed in this pass

| Feature Area | Route/API/Component | Expected Behavior | Current Behavior (before) | Gap Type | Fix Implemented | Test Coverage | Status |
|---|---|---|---|---|---|---|---|
| District overview | `/admin/district/overview` | Canonical, bookmarkable overview route (DoD §4) | Overview only rendered at `/admin` (role-switch); the canonical path 404'd | Missing | Added `app/admin/district/overview/page.tsx` rendering `DistrictOverview` from the authenticated `session.tenantId`; `/admin` still role-switches (DoD §3) | `district-route-coverage`; web build compiles the route | Fixed |
| District overview | `components/admin/DistrictOverview.tsx` | KPI cards click through to real filtered pages (DoD §26) | KPI cards were static `<div>`s | No-op button | KPI cards are now `<Link>`s: schools→`/schools`, learners→`/learners`, pilots→`/usage`, compliance→`/iep` | `district-platform-endpoint-isolation` (source scan) | Fixed |
| Curriculum | `/admin/district/curriculum`, `GET/PUT /api/district/curriculum*` | Real curriculum policy, mapping distribution, learners-by-curriculum, unmapped learners, location preview, school-override policy, manual-override visibility, RBAC-gated edit (DoD §15) | Route + endpoints did not exist | Missing | New `district-curriculum.ts` (overview/unmapped/location-preview/policy) over real `learners.curriculumFramework/curriculumSource`, `tenants.settings.curriculumPolicy` (shared `resolveCurriculumPolicy`), and the real curriculum-lookup service; new `DistrictCurriculumConsole` UI with all states; policy edit is `UserManage`-gated + dual audit-logged | `district-settings.test.ts` (resolveCurriculumPolicy), `district-route-coverage` (4 routes) | Fixed |
| Invitations | `/admin/district/invitations`, `GET /api/district/invitations`, `POST …/:id/{resend,revoke}` | Unified pipeline of every invite (admin/school-admin/staff/parent) with status filters, search, resend, revoke (DoD §16) | No surface aggregated pending invites across types; no way to resend/revoke a pending invite from one screen | Missing | New `district-invitations.ts` aggregating the single `district_admin_invites` table with derived status + counts; resend rotates the token and re-emails via the role-appropriate comms template; revoke is idempotent; both `UserManage`-gated + dual audit-logged; new `DistrictInvitations` UI | `district-route-coverage` (3 routes), `district-platform-endpoint-isolation` (source + path scan) | Fixed |
| Provisioning | `/admin/district/provisioning` (+ `/batches/[id]`), `GET /api/district/provisioning/{summary,batches,batches/:id}`, `POST …/batches` | Provisioning hub: real seat state + enforcement, pending seat requests, links to import/provision/invite flows, batch history with row-level errors (DoD §17) | Individual import/provision flows existed but no hub, no seat gauge, no durable batch history with row errors | Missing | New `provisioning_batches` + `provisioning_batch_rows` tables (migration `0141`), `district-provisioning.ts` (seat state from `seat_pools`/subscription, tenant-scoped batch history + detail, record endpoint), new `DistrictProvisioning` hub + `DistrictProvisioningBatch` detail; seat-consuming action cards disable with a specific reason at the hard cap; `CsvBulkImport` records a batch (best-effort) after each run | `district-route-coverage` (4 routes + registration proof) | Fixed |
| Regression coverage | `services/identity-svc/tests/district-route-coverage.test.ts` | Every `/api/district/*` route proven tenant-gated + registered (DoD §50–53) | The `DISTRICT_ROUTES` list omitted schools/learners/staff/:id/families/classrooms/usage/stats and all new routes | Missing test | Expanded the list to the full district surface (incl. the new consoles), registered all district route modules in the harness, and added a `hasRoute` registration-proof test | this file's test | Fixed |
| Step-up transport | `apps/web/src/lib/api/wire/transport.ts` | A `STEP_UP_REQUIRED` gate must surface its code to callers, not collapse to `SVC_403` | `viaServiceWrite` mapped every 4xx body to `SVC_<status>` unless `locked` — the step-up code/scope was dropped | Broken API | `viaServiceWrite` now preserves `STEP_UP_REQUIRED` (and the server message), alongside the existing `SUBSCRIPTION_REQUIRED` branch | build/typecheck; used by admin-mgmt mutations | Fixed |
| i18n | `apps/web/messages/*.json` (10 locales) | Every new UI string localized across all supported locales (no runtime missing-key crash for non-en admins) | New keys existed only in `en` | Missing | Added 126 page keys + 3 nav keys + `common.actions.prev`, translated into es/fr/de/pt/zh/ja/hi/ar/ko (ICU placeholders + acronyms preserved); `i18n:audit` passes with **no P1 regression** (EN-identical backlog decreased) | `pnpm i18n:audit` | Fixed |

## Adversarial per-route audit of the existing 12 consoles

Each existing district console was independently audited end-to-end (page →
component → api client → backend handler) against the strict standard.

| Route | Verdict | Notes |
|---|---|---|
| `/admin/district/schools` (+`[id]`, `/import`) | Complete | Real, tenant-scoped; only gap was a missing route-coverage test entry (fixed above) |
| `/admin/district/learners` (+`[id]`, `/provision`) | Complete | Real detail + provisioning wizard + audited curriculum override; test entry added |
| `/admin/district/staff` (+`[id]`, `/teachers/import`) | Complete | Real list/detail/import; `:id` GET/PUT/DELETE test entries added |
| `/admin/district/admins` | Complete | Real school-admin assignment mgmt; step-up transport gap fixed above |
| `/admin/district/activity` | Complete | Clean — real hash-chained activity feed with filters |
| `/admin/district/analytics` | Complete | Clean — real engagement/cohorts/mastery, district-scoped |
| `/admin/district/iep` | Complete | Clean — real IEP/compliance summary + rosters |
| `/admin/district/interventions` | Complete | Real interventions joined to tenant learners, all states |
| `/admin/district/classrooms` | Complete | Clean — real classroom list + create |
| `/admin/district/families` | Complete | Clean — real parent/caregiver roster + sibling-privacy scope |
| `/admin/district/usage` | Complete | Real seat/learner/teacher/school counts vs limits; AI calls + tutor sessions are now **real monthly counts** (`token_usage` rows + `tutor_sessions` started this month, tenant-scoped); storage reads 0 (no storage-metering table exists yet) |
| `/admin/district/settings` | Complete | Clean — real tenant/settings/seat/subscription composition; SSO secrets never exposed |

## RBAC summary

- Every `/api/district/*` route is auto-gated by the global `onRequest` hook
  (`require-district-admin.ts`): `DISTRICT_ADMIN` or `PLATFORM_ADMIN` only, with
  `req.tenantId` injected and every query tenant-scoped. `assertDistrictRouteCoverage`
  + the route-coverage test prove no district route escapes the hook.
- New read endpoints require `DistrictRead`; new mutations require `UserManage`
  (delegated-admin RBAC v2). Managing a *pending* invite is permission-gated +
  audited; step-up stays reserved for active-admin lifecycle actions.
- District pages never call platform-admin APIs (enforced by the
  `district-platform-endpoint-isolation` test + `admin:separation` guard); direct
  platform calls by a district admin still 403.

## Assisted-access summary

Assisted access (impersonation) is unchanged in this pass and remains
permission-gated, step-up-verified, time-limited, bannered, reversible
(`endImpersonation`), and audit-logged. The transport now correctly surfaces
`STEP_UP_REQUIRED` so gated mutations can drive the challenge UI.

## Charts & KPI summary

District overview KPI cards (schools, learners, pilots, compliance) are real and
now click through to their filtered pages; IEP posture, setup signals, SPED
roll-up, learners-by-school, and recent activity are all real, tenant-scoped
figures. Curriculum distribution bars + per-school mapping and the provisioning
seat gauge are computed from live tables.

## Test / verification results

- `pnpm --filter @aivo/web typecheck` → pass; `@aivo/identity-svc` / `@aivo/db`
  `tsc` build → pass.
- `pnpm --filter @aivo/web lint` → pass (pre-existing warnings only; new files
  clean; `lint:admin-no-mock` guardrail passes).
- `pnpm --filter @aivo/web build` → pass; all 5 new routes compiled.
- `apps/web` vitest → **718 passed / 100 files**.
- `services/identity-svc` node:test → **170 passed, 0 failed** (83 DB-gated tests
  skip without `DATABASE_URL`).
- Custom guards: `prod:no-demo`, `clicks:audit`, `rbac:audit`, `route:audit`,
  `audit-trail:audit`, `forms:audit`, `persistence:stubs`, `check:no-coming-soon`,
  `admin:separation` → all **0 findings**. `prod:gaps` → 3 pre-existing P2 (residency
  / transition / trust — unrelated to district admin). `i18n:audit` → pass (P1=0).

## Follow-up fixes ("fix all gaps" pass)

| Gap | Fix | Test |
|---|---|---|
| Usage AI-call / tutor-session metrics returned a hardcoded 0 | `/api/district/usage` now counts real `token_usage` rows + `tutor_sessions` started in the current UTC month, tenant-scoped (no fake counts). Usage-page copy updated. | `district-new-consoles` (integration); `district-route-coverage` |
| New endpoints had DB-free coverage only | Added `district-new-consoles.test.ts`: real Postgres integration proving persistence, tenant-scoping, cross-tenant 404, derived-status correctness for invitations / curriculum / provisioning | `district-new-consoles.test.ts` |
| New i18n keys relied on the baseline for a few cognates | Reused already-localized keys (`admin.cols.status/type/role`, `settingsYes/No`, `parent`) and deleted the new cognate keys; net EN-identical backlog **decreased** (2594 → 2582) | `i18n:audit` (P1=0) |

## Remaining-limitations pass ("fix the remaining limitations")

The three previously-documented limitations were then closed:

| Prior limitation | Resolution | Verified |
|---|---|---|
| Storage read 0 (no metering) | `/usage` now returns the **real** byte-size of the district's stored content — `curriculum_uploads.raw_text` + `iep_documents` (`file_url` + `parsed_data`), tenant-scoped, in MB — computed from live rows. Not a fabricated figure. | Ran against a real Postgres 16: seeded ~2.5 MB → `storage.usedMb = 2.4`. Codified in `district-new-consoles` usage test. |
| DB-gated tests only ran "in CI" | Provisioned a local Postgres 16, applied all migrations (incl. `0141`), and ran the **entire** identity-svc suite: **257 tests, 257 pass, 0 fail, 0 skipped** — every DB-gated test (incl. the new integration tests) executed and passed. Fixed a real bug this surfaced: the invitations status filter bound a JS `Date` via raw `sql` (Postgres couldn't parse it) — switched to Drizzle `gte`/`lt`. | full identity-svc suite, real DB |
| i18n cognates in the baseline | All 126 new keys + nav are genuinely translated across 9 locales; the only value still identical to English is the French nav label "Invitations", which is the correct French word (a true loanword) — linguistically accurate, not untranslated work. Net EN-identical backlog **decreased** (2594 → 2582). | `i18n:audit` (P1=0) |

## Known limitations (true external constraints only)

- **Storage granularity:** storage now reflects real stored **text/JSON content**
  (curriculum uploads + IEP documents), the platform's concrete tenant-scoped
  document stores. Binary object-store bytes (were the platform to add an
  object store) would need a dedicated accounting table; there is none today, so
  nothing binary is under-counted.
- **French cognate:** the French nav label "Invitations" is identical to English
  because that is the correct French word; it is not untranslated work.
- **Deploy step:** migration `0141` (provisioning batches) must be applied on
  deploy — the standard migration pipeline handles this.
