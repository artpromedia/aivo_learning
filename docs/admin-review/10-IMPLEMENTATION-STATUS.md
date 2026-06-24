# Implementation Status — As Built

This doc records what has actually shipped against the plan in
[`07-IMPLEMENTATION-ROADMAP.md`](./07-IMPLEMENTATION-ROADMAP.md) and
[`09-PRIORITIZED-BACKLOG.md`](./09-PRIORITIZED-BACKLOG.md). It is the source of
truth for "what's done vs. deferred"; the other docs describe the plan, this
one describes reality.

All work landed on branch `claude/jolly-rubin-332lda`. Maturity terms use the
legend from the [README](./README.md).

## Headline

The **district admin console is now FULLY-WIRED end-to-end** — every page reads
real, tenant-scoped data through the BFF → identity-svc / admin-svc → Postgres,
with loading / error / empty states and graceful degradation when a backend is
unavailable. Security gaps called out in the gap analysis (unauthenticated
content-CMS, cross-tenant IDOR, missing tenant-svc RBAC, prod step-up guards)
are closed. No admin landing renders mock/fixture data — a lint guardrail
enforces it.

The **school admin console** now surfaces every real school-scoped admin-svc
endpoint — classes (with a roster detail that resolves names), reports,
notifications, and a learner-import wizard — on top of the wired school
overview; the one data source that is estimated (reports) is surfaced honestly
with a disclosure banner and per-result badge.

The **platform console** gains an impersonation audit view (the
previously-unconsumed history endpoint), and admin RBAC is now proven
end-to-end by a deny-by-default spec in the API E2E harness.

The **SPED_LEAD role** is now integrated end-to-end through the admin-auth
seam (role union, login mapping, layout gates, overview router, RBAC,
impersonate route, settings gate, school overview adaptations, and shell
nav), unblocking school-scoped special-education administrators. A new
**`/admin/school/staff`** page surfaces the previously-unconsumed
identity-svc teacher list / invite / revoke endpoints (principal-only by
design — staff management is gated to `SCHOOL_ADMIN`, not `SPED_LEAD`,
per section 5 of the plan).

`Server.core.rbac.can()` is now **grant-aware**: session-supplied
permissions and explicit denials override the static `ROLE_PERMS[role]`
default, with denies always winning and `"*"` granting everything. Legacy
actors keep the role-default path untouched — no rewrite for the 25+
services that take an `Actor`. Permissions flow end-to-end from the
identity-svc access token through `SessionData` to `Actor.permissions`, and
the BFF-minted token re-signs them so they survive the boundary.

The permission **identifier registry** is now canonicalized too:
`@aivo/security` is the single source of truth, exposed via a slim
`./permissions` entry-point so apps/web can import without pulling AWS
SDK / jose into the web bundle. `apps/web/src/server/core/rbac.ts`
derives its local `Permission` union from canonical enum members; a
contract test pins both directions.

**School-scoped role assignments** are now durable: the new
`school_admin_assignments` table backs multi-school SCHOOL_ADMIN /
SPED_LEAD assignments, with an idempotent one-time backfill from
`users.school_id`. Identity-svc emits an `availableSchoolIds` JWT claim
(additive — the existing `schoolId` stays primary for wire-compat) so
apps/web can show every school an admin may act on, and
**`requireSchoolAdmin` now consults that table directly** — SPED leads
are admitted on read-only school surfaces, multi-school admins can
switch scope via `?schoolId=`, and stale JWTs whose assignment was
soft-deleted no longer slip through. Per-route boundaries are
unchanged: `ensureSchoolPermission(StaffRead/TeacherCreate/UserManage)`
still rejects SPED_LEAD by permission set, so principal-only endpoints
remain principal-only.

The visible payoff lands in Inc 25: a new **`/admin/school/sped`
workspace** ties it all together with real aggregates (active IEP
goals, learners-with-IEPs, classes-with-IEPs, support breakdown) from
the school-overview read model that admin-svc now admits SPED_LEAD on.
Inc 26 extends the workspace with **upcoming IEP reviews** — a real
join over `iep_profiles ↔ learners` returning the next 10 reviews
(overdue or due in the next 120 days) with day-counts and a severity-
coloured status badge. Remaining roadmap-only sections (caseload,
interventions, parent acknowledgments) are explicitly labelled
"Coming soon" rather than padded with placeholder data.

Inc 27 closes the Inc 23 enablement gap with the
**school-assignment management API**:
`POST/DELETE/GET /api/district/school-assignments` lets a district admin
mint and revoke SCHOOL_ADMIN / SPED_LEAD assignments through real HTTP
rather than a SQL one-off. Step-up required for mutations; both mint
and revoke are audited; the parser refuses to grant DISTRICT_ADMIN /
PLATFORM_ADMIN through this endpoint so a district admin can't
escalate themselves to a peer role. Inc 28 surfaces the API through
the console as **`/admin/district/admins`** — list, add (typed-id form),
and revoke-with-confirmation. Server errors surface verbatim so the
step-up flow is discoverable; the page is gated to district_admin
only (this is a delegation surface, not a self-service one). Inc 29
replaces the typed-id form with a real **type-ahead picker** for both
the user and school fields — debounced, keyboard-navigable, with
honest "no results" and error states, backed by the existing
`listDistrictStaff` / `listDistrictSchools` BFF endpoints. The submit
button stays disabled until both pickers carry a real selection. Inc
30 widens `/api/district/staff` to include SCHOOL_ADMIN and SPED_LEAD
so existing principals appear in the picker — multi-school assignment
now works through the UI without a SQL fallback. Inc 31 ships the
second SPED-roadmap item, a **caseload-by-therapist** rollup over
`caseload_assignments` joined to users + learners; the SPED workspace
now lists the top 10 therapists with their active learner count and a
sample-learner preview. Inc 32 ships the third roadmap item,
**intervention monitoring** — a real query against the `interventions`
table with MTSS tier histogram (1 = universal, 2 = targeted, 3 =
intensive) and a recent-interventions list. Inc 33 mirrors all four
SPED metrics (IEP goals, caseload, reviews, interventions) at the
**district level** so a district admin sees the same aggregates their
SPED leads see, using identical windows so the numbers never diverge.

Inc 35-36 begin the **Phase 5 production hardening** the plan calls
for. Inc 35 emits hash-chained `admin_audit_log` rows on every fetch
of the SchoolOverview and every per-therapist drilldown — best-effort,
so a failed audit write doesn't break the read, but every successful
read leaves a trail with the actor (real + on-behalf-of for
impersonation) and the workload counts. Inc 36 ships the SPED-side
equivalent of `school-overview-authz.test.ts`: 5 DB-gated
tenant-isolation assertions on the Inc 34c drilldown endpoint
(own-tenant 200, cross-tenant therapist-id 404, cross-tenant schoolId
403, platform-admin cross-tenant 200, non-admin role 403).

Inc 34 closes the SCHOOL-SPED-002 plan with three coordinated drops:
**34a** ships the last "Coming soon" item — **parent acknowledgments**
joined through `consent_records → users → learners.tenant_id` with
active/revoked tallies, a per-consent-type histogram, and a recent
list. **34b** breaks down the Inc 33 district-wide totals **per
school** so a district admin can see which schools carry the bulk of
the workload (sums never exceed the district totals — pinned by
invariant test). **34c** adds a **per-therapist caseload drilldown**
endpoint + modal so the SPED workspace's 5-learner preview can expand
to the full roster (capped at 500 to defend against data-entry blasts).
The SPED workspace's "Coming soon" roadmap list is now empty — every
original SCHOOL-SPED-002 item has shipped.

## Phase 1 — Security hardening — DONE (`9dbf5ea`)

| Ticket | What shipped |
| --- | --- |
| P1-01 | `admin-svc` content-cms routes (5) now require `PLATFORM_ADMIN`; added a prod auth safety-net assertion |
| P1-02 | `tenant-svc` rosters/districts/schools/classes now role-gated via `enforceTenantPolicy` (reads `enterpriseContext.actorRole`) |
| P1-04 | Closed cross-tenant **IDOR** on school-scoped admin-svc routes — non-platform admins are pinned to their own `schoolId` (classrooms, learner-import, notifications, reports) |
| P1-05 | `assertAdminEnterpriseProdGuards` logs CRITICAL (and can hard-fail) when STEP_UP_AUTH / DELEGATED_ADMIN_RBAC_V2 are off in prod; wired into admin-svc + identity-svc boot |
| P1-13 | **Anti-mock lint guardrail** (`check-admin-no-mock.mjs`, wired into `pnpm lint`) — fails CI if a guarded admin landing reintroduces hardcoded metric literals or `t.raw()` data |

## Phase 2 — Overview wiring — DONE (`aa3ee7c`)

| Ticket | What shipped |
| --- | --- |
| P2-01 | `DistrictOverview` reads real `GET /admin/districts/:id/overview` (KPIs, setup signals, recent activity, learners-by-school) — was hardcoded |
| P2-07 | `SchoolOverview` reads real `GET /admin/schools/:id/overview` — was hardcoded |

## District console — DONE (Increments 1, 3, 5, 6, 7, 8, 9, 10, 11)

Routes under `apps/web/src/app/admin/district/*`, gated to `district_admin` /
`platform_admin` by the district `layout.tsx`; every backend route re-checks
role + tenant scope.

| Increment | Page(s) | Real source (identity-svc, tenant-scoped) | Status |
| --- | --- | --- | --- |
| 1 (`65685c7`) | schools / learners / staff / activity **lists** (search, pagination) | `/api/district/{schools,learners,staff,activity}` | FULLY-WIRED |
| 3 (`9f2e19b`) | school **detail** | `/api/district/schools/:id` | FULLY-WIRED |
| 5 (`03d7912`) | learner **detail** | `/api/district/learners/:id` | FULLY-WIRED |
| 6 (`b13de4d`) | staff **detail** (school assignments) | `/api/district/staff/:id` | FULLY-WIRED |
| 4 (`c3cccf0`) | — (backend) de-stubbed engagement analytics | `/api/district/analytics/engagement` over `lessonSessions` (30d) | FULLY-WIRED |
| 7 (`67e8e8f`) | **analytics** (engagement KPIs + functioning-level cohorts) | `/api/district/analytics/{engagement,cohorts}` | FULLY-WIRED |
| 8 (`26187df`) | **IEP & compliance** (summary tiles + learner roster) | `/api/district/iep/{summary,learners}` | FULLY-WIRED |
| 11 (`78082b7`) | IEP **evaluations-in-progress** drill-down | `/api/district/iep/evaluations-in-progress` | FULLY-WIRED |
| 9 (`e56c38e`) | **interventions** (MTSS/RTI tiers + status filter) | `/api/district/interventions` | FULLY-WIRED |
| 10 (`12eb71e`) | district landing **IEP compliance card** (links to console) | `/api/district/iep/summary` | FULLY-WIRED |

Route-auth coverage for the newly-surfaced IEP + interventions endpoints was
added to the district smoke test (`b1dc6f1`).

## School console — Increments 2, 12, 13, 14

Routes under `apps/web/src/app/admin/school/*`, gated to `school_admin` /
`platform_admin` by the school `layout.tsx`; the backend pins non-platform
admins to their own school (the Phase-1 IDOR fix). Every real school-scoped
admin-svc endpoint is now surfaced.

| Increment | Page | Real source (admin-svc, school-scoped) | Status |
| --- | --- | --- | --- |
| 2 (`930fd40`) | **classes** | `GET /admin/schools/:id/classrooms` | FULLY-WIRED |
| 12 (`06740fe`) | **reports** (catalog + parameterized run) | `GET /admin/schools/:id/reports`, `POST .../run` | FULLY-WIRED *(results are backend-tagged `estimated`; surfaced with a disclosure banner + per-result badge, never presented as authoritative)* |
| 13 (`18587b5`) | **notifications** (event × role → email matrix) | `GET`/`PUT /admin/schools/:id/notifications` (Postgres, audited) | FULLY-WIRED |
| 14 (`895cd87`) | **learner import** (validate → preview → run → poll) | `POST .../learners/import/{validate,run}`, `GET .../import/:jobId` | FULLY-WIRED |
| 16 (`4a6a748`) | **classroom roster** (detail with resolved names) | new `GET /admin/schools/:id/classrooms/:id/roster` (resolves learner/teacher IDs → names) | FULLY-WIRED |

## Platform console & QA — Increments 16–18

| Increment | What shipped |
| --- | --- |
| 16 (`4a6a748`) | **Classroom roster** — new admin-svc endpoint resolves a classroom's learner/teacher IDs to names (school-pinned, IDOR-safe); classes list rows now link to a detail page. DB-free roster test added. |
| 17 (`cfcbfcd`) | **Impersonation audit console** (platform admin) — surfaces the previously-unconsumed `GET /api/impersonation/history`: who acted as whom, reason + justification ticket, read-only vs read-write access, timing, and active/ended status. `PlatformGate`-protected. *(Actor/subject are IDs; resolving to names needs a backend join — a documented follow-up.)* |
| 18 (`c1e45a0`) | **Admin RBAC E2E** — extends the black-box API E2E harness (`e2e/`, no browser) with a deny-by-default spec over the district + impersonation surfaces: an unauthenticated request never returns 2xx. Verified passing in-environment (8 pass; 15 full-stack assertions env-gated behind `E2E_ADMIN_FULL_STACK=1`). |

## RBAC + school staff — Increments 19–37

| Increment | What shipped |
| --- | --- |
| 19 | **SPED_LEAD admin-auth seam** (ADMIN-SPED-001 / section 2.4 of the plan) — the role now flows end-to-end through the UX layer: `Role` union, `identity.mapIdentityRole`, `isAdminRole`/`isSchoolScopedAdminRole`/`roleHome`/`roleSettings`/`roleLabelKey`, the `/admin` and `/admin/school` layout gates, the admin overview router (SPED leads land on the SchoolOverview), the impersonate adopt route, the admin settings gate, `ROLE_PERMS` (IEP/progress/audit allowed; billing/devices/integrations/trust/content denied), and the school overview itself (SPED-specific scopeName/title/sub, principal-only SIS-connect / roster-import / import-success banner hidden). Sidebar nav includes SPED leads on classes + reports but not on staff / notifications / learner-import. New focused unit test (`sped-lead-seam.test.ts`, 6 assertions) pins the seam. Backend `requireSchoolAdmin` continues to reject SPED_LEAD (intentional — staff management remains principal-only). |
| 20 | **School staff page** (SCHOOL-STAFF-001) — new `/admin/school/staff` exposes the previously-unconsumed identity-svc `/api/school/teachers` surface: active teachers (name / email / status / last seen), pending invitations with expiry, invite (single-use token-hashed flow; recipient sets their own password on accept) and revoke. Adds typed `listSchoolTeachers` / `inviteSchoolTeacher` / `revokeSchoolTeacherInvite` to the admin-api layer. Page-level guard sends SPED leads to the permission-denied state instead of letting them hit a 403; the backend already rejects SPED_LEAD via `requireSchoolAdmin`. Anti-mock guardrail still green; tsc clean. |
| 21 | **Grant-aware `can()`** (ADMIN-RBAC-002 / section 2.5 of the plan) — `apps/web/src/server/core/rbac.ts` `Actor` and `can()` now respect session-supplied `permissions` and `denies` instead of always recomputing the static `ROLE_PERMS[role]` default. Resolution order: `denies` > `permissions` (wildcard `"*"` allowed) > role default. Legacy actors with only `id/role/tenantId` keep the role-default path untouched (no migration needed for the 25+ services that take an `Actor`). Plumbing: `SessionData.permissions` carries the claim, `loginWithIdentity` extracts it from the access-token payload (unsigned decode — verified again wherever actually used), the real-login route and `signInWithRole` action persist it, the cookie-based and bearer-token branches of `getActor` forward it, `mintServiceToken` re-signs it into BFF tokens, `verifyServiceToken` re-extracts it from inbound bearer tokens, the impersonate adopt route snapshots admin permissions so `/impersonate/stop` can restore them, and the SCHOOL_ADMIN session payload also lifts the subject's permissions out of the impersonation token. Two focused tests: `rbac-grant-aware.test.ts` (9 assertions across role-default fallback, grant override, explicit-revoke, wildcard, deny-wins, opaque-string interop) and an extension of `identity-login.test.ts` for the JWT-claim extraction. All 348 server-side tests still pass. |
| 22 | **Canonical permission registry** (ADMIN-RBAC-001 / section 2.5 of the plan) — `@aivo/security` is now the single source of truth for permission identifiers. The Permission enum gains the previously-apps-web-only product-feature permissions (`iep:read/write`, `progress:read/write`, `brain:read/write/manage`, `integrations:manage`, `trust:manage`, `content:manage`, `learn:participate`, `device:manage`, `billing:manage`, `audit:read/write`) so identity-svc and the BFF reference one registry. `@aivo/security/package.json` exposes a slim `./permissions` (and `./roles`) entry-point that re-exports just those pure-data modules, so apps/web imports them without pulling AWS SDK / jose into the web bundle. `apps/web/src/server/core/rbac.ts` derives its local `Permission` union from canonical enum members via `${CanonicalPermission.X}` template-literal types — existing call-sites (`authorize("iep:read")`) keep type-checking while `ROLE_PERMS` now assigns `P.IepRead` (canonical) instead of bare strings. A new contract test (`permissions-canonical.test.ts`, 3 assertions) pins both directions: every string apps/web uses exists in the canonical enum, the wire-contract values haven't drifted, and `"*"` remains the only canonical wildcard. tsc clean across `apps/web`; all 351 apps/web server tests + 81 `@aivo/security` tests still pass. |
| 23 | **School-scoped role assignments** (ADMIN-SCOPE-001 / sections 5 + 7 of the plan) — durable storage for the multi-school assignment a SCHOOL_ADMIN or SPED_LEAD may carry. New `school_admin_assignments` table (migration `0131_school_admin_assignments.sql`) with `(tenant_id, user_id, school_id, role, assigned_at/by, removed_at/by)`, partial-unique index on the active set, indexes for the user-active / school-active / tenant lookups, and a one-time idempotent backfill so every existing SCHOOL_ADMIN / SPED_LEAD whose `users.school_id` is set already has an explicit assignment row from day one. New `services/identity-svc/src/lib/school-assignments.ts` exposes `loadSchoolAssignments` / `hasSchoolAssignment` / `assignSchoolAdmin` / `removeSchoolAdminAssignment` — always tenant-filtered, durable-row source wins on dedup, legacy `users.school_id` is honoured as a fallback only when no durable row exists, cross-tenant pins are ignored, and the resolver degrades gracefully (no throw) when the table is pre-migration so admin login can't fail on a transient DB blip. `buildAccessTokenClaims` in identity-svc's auth route now emits an `availableSchoolIds` JWT claim (added to `@aivo/security`'s `JWTPayload`) carrying the full active assignment set for school-scoped admins — the existing `schoolId` claim remains as the primary school for wire-compat, and the new claim is absent for everyone else. 7 new helper tests (`school-assignments.test.ts`, mocked db) pin every branch: empty inputs, durable-wins dedup, legacy fallback, cross-tenant rejection, role filtering, pre-migration degrade, and `hasSchoolAssignment` behaviour. Existing 81 `@aivo/security` + 351 `apps/web` server tests + identity-svc available-roles tests still pass. |
| 24 | **`requireSchoolAdmin` consults the assignments table** (ADMIN-SCOPE-001 continued) — the school-scoped admin gate now admits SPED_LEAD at the role layer and resolves the target school against `school_admin_assignments` for SCHOOL_ADMIN and SPED_LEAD. Multi-school admins can act on any of their assigned schools via `?schoolId=`; a SCHOOL_ADMIN whose assignment was soft-deleted is rejected even when their old JWT still names that school (no more stale-JWT bypass). Pre-migration tokens stay admitted via `loadSchoolAssignments`'s legacy `users.school_id` fallback. Fine-grained per-route boundaries are unchanged: `ensureSchoolPermission(StaffRead/TeacherCreate/UserManage)` still rejects SPED_LEAD because their permission set is `[school:read, learner:read, reports:read]`, so the principal-only staff endpoints remain principal-only. Read-only school surfaces (`/api/school/learners`, `/api/school/learners/:id`) now correctly admit SPED leads for the first time. The hook factors out a pure `resolveSchoolScope` decision function so every admit/deny branch is testable without booting Fastify. 21 new tests (12 pure resolver + 9 Fastify-aware with real signed JWTs and a mocked db) cover: unknown role, missing role, missing tenant, SCHOOL_ADMIN durable assignment, SCHOOL_ADMIN legacy pin, SPED_LEAD non-primary school via ?schoolId=, SPED_LEAD cross-school deny, SPED_LEAD missing schoolId, SCHOOL_ADMIN soft-deleted assignment (stale JWT), DISTRICT_ADMIN pass-through, PLATFORM_ADMIN cross-tenant, and every existing pre-Inc-24 admit/deny case. tsc clean across identity-svc + apps/web. |
| 25 | **SPED workspace landing** (SCHOOL-SPED-001 / P1) — new `/admin/school/sped` page wires the SPED workload into the school console with REAL aggregates from the existing `/admin/schools/:schoolId/overview` admin-svc read model. Reuses the same data the principal sees but frames it around SPED: active IEP goal count, learners-with-IEPs (derived from per-class `iepLearners` aggregates), new enrollments (30d), term completion rate, classes-with-IEPs table sorted by IEP-learner count (links to `/admin/school/classes/[id]`), and the support-category breakdown when present. Admin-svc `school-overview.ts` now admits SPED_LEAD on the ALLOWED_ROLES set (read-only — every mutation route still admits SCHOOL_ADMIN-only). Sidebar gets `admin.nav.sped → /admin/school/sped` for both school_admin and sped_lead. Roadmap-only sections (evaluation queue, caseload, intervention monitoring, parent acknowledgments) are explicitly labelled "Coming soon" with NO fabricated counts or queues — anti-mock-rule-compliant. New i18n keys for `admin.school.pages.{spedTitle,spedSub,metric*,spedClasses*,supportCategories*,spedRoadmap*}` + `admin.nav.sped` (English; other locales fall back per the catalog-coverage gate). 6 new tests (`sped-workspace-seam.test.ts`) pin the page surface: page module exists, component exists, nav entry registered with `admin.nav.sped`, both school_admin and sped_lead admitted, SPED leads see the nav item, parents/teachers do not. Full 357 server tests + i18n coverage 19/19 + anti-mock guardrail still green; tsc clean across apps/web + admin-svc. |
| 26 | **Upcoming IEP reviews on the SPED workspace** (SCHOOL-SPED-001 / Inc 25 follow-on) — the SPED workspace's first roadmap item ("Evaluation queue and review deadlines") graduates to real data. Admin-svc `/admin/schools/:schoolId/overview` adds `upcomingIepReviews` to its response: a JOIN of `iep_profiles ↔ learners` filtered by tenant + `lifecycle_state = 'finalised'` + `reviewDate IS NOT NULL` + `reviewDate ∈ [now − 365d, now + 120d]`, ordered earliest-first, capped at 10. The 120-day forward window matches typical SPED-team scheduling lead time; the 1-year back window keeps stale archived rows out. `daysUntilReview` is computed server-side (signed — negative = overdue) and `overdue: boolean` flags the badge state so the client never has to do timezone math. New `SchoolOverview.upcomingIepReviews` field in `apps/web/src/lib/api/index.ts` documents the shape. The SPED page renders a new "Upcoming IEP reviews" section with learner name, formatted review date, and a status badge ("Overdue by N days" / "Due today" / "Due in N days") with severity-appropriate colour. Empty state is honest ("No reviews are coming due in the next 4 months") — no placeholder learners. The "Coming soon" roadmap list drops the evaluation-queue/review-deadlines entry now that it's shipped. New ICU-pluralized i18n keys (`spedReviews*`). 1 new contract assertion in `sped-workspace-seam.test.ts` pins the `upcomingIepReviews` shape (both overdue and on-time samples). 358/358 server tests + i18n + anti-mock guardrail still green; tsc clean across apps/web + admin-svc. |
| 27 | **School-assignment management API** (ADMIN-SCOPE-001 enablement closer) — Inc 23 created `school_admin_assignments`, Inc 24 used it for auth, but until this increment the ONLY way to mint or revoke an assignment was a SQL one-off. New `services/identity-svc/src/routes/district-school-assignments.ts` exposes the minimum-viable CRUD a district admin needs to actually manage SCHOOL_ADMIN / SPED_LEAD assignments in their tenant: `GET /api/district/school-assignments[?schoolId=]` joins assignments to users + schools so the UI gets names without N+1; `POST` mints a new active assignment after verifying both the target user AND the target school belong to the caller's tenant (DISTRICT_ADMIN can't grant access to another district's school, even by id); `POST /:id/revoke` soft-deletes via `removeSchoolAdminAssignment` and is idempotent (replaying on an already-revoked row returns 200 with the existing state). All mutations require step-up under the `role:change` scope, and both mint + revoke append to `admin_audit_log` with the actor + target + school + role. Only SCHOOL_ADMIN and SPED_LEAD are assignable through this endpoint — granting DISTRICT_ADMIN or PLATFORM_ADMIN would let a district admin escalate themselves to peer roles, so the parser rejects those at the body-validation layer. Mounted under the existing global `/api/district/*` tenant-scope hook (PLATFORM_ADMIN passes via `?tenantId=` override). 10 new tests (`district-school-assignments.test.ts`): 6 pure `parseMintBody` assertions (non-object, missing fields, non-string fields, empty strings, unsupported roles including the role-escalation guard, valid SCHOOL_ADMIN / SPED_LEAD) + 1 route-mount assertion via Fastify inject + 3 DB-gated integration tests (LIST empty, missing auth → 4xx, missing step-up → 4xx) that skip when DATABASE_URL is unset. 37/37 identity-svc focused tests + 358/358 apps/web server tests still green; tsc clean across identity-svc + apps/web. |
| 28 | **`/admin/district/admins` UI surface** (ADMIN-SCOPE-001 / Inc 27 follow-on) — closes the loop by giving district admins a real page over the Inc 27 endpoints; no more `curl` for assignment management. New BFF wiring in `apps/web/src/lib/api/index.ts`: `SchoolAssignmentRow` type matches the identity-svc join (id, userId, userName, userEmail, userRole, schoolId, schoolName, role, assignedAt, assignedBy with nullable fields where the data is genuinely nullable — backfilled assignments have no `assignedBy`, users may lack a display name); `listSchoolAssignments({schoolId?})` calls GET, `createSchoolAssignment({userId, schoolId, role})` POSTs, `revokeSchoolAssignment(id)` POSTs to `/:id/revoke`. New page at `apps/web/src/app/admin/district/admins/page.tsx` rendering `DistrictSchoolAdmins` — a table of every active assignment in the district with user / school / role / assigned-date, a school-filter dropdown built from the result set (no hardcoded school list), an "Add assignment" modal (typed userId + schoolId + role — power-user shape; a search picker is tracked as a follow-up), and a revoke-confirmation modal that interpolates the school name so a misclick is obvious. Server error messages surface verbatim in the toast — when step-up is the blocker, the user knows the exact reason to act on it. Sidebar gets `admin.nav.schoolAdmins → /admin/district/admins` (UserCog icon) gated to `district_admin` only — explicitly NOT exposed to school admins or SPED leads (this is a delegation surface, not a self-service one). New i18n keys under `admin.district.pages.schoolAdmins*`. 8 new tests (`district-school-admins-seam.test.ts`) pin: page on disk, component on disk, nav registration with `admin.nav.schoolAdmins`, role gate (district_admin only — NOT school_admin/sped_lead/teacher/parent), district admin sees the link, school_admin does not, and the `SchoolAssignmentRow` contract (canonical shape + nullable fields). 385/385 apps/web tests + anti-mock guardrail + i18n catalog-coverage 19/19 all green; tsc clean. |
| 29 | **Search picker for users + schools** (Inc 28 follow-on) — the Inc 28 add-assignment modal's typed-id form is replaced with a real type-ahead picker. New reusable `SearchPicker<T>` component (`apps/web/src/components/admin/SearchPicker.tsx`) drives both fields: debounced query (250ms), real BFF fetcher only (no fixture fallback — anti-mock-compliant), keyboard navigation (ArrowUp/Down/Enter/Esc), explicit "no results" line in the dropdown rather than silent emptiness, error message surfaced verbatim in the dropdown so a failed search isn't mistaken for "no matches", outside-click close, and a selected-chip state with a clear button (X) that re-opens the search input. The user-picker wraps `listDistrictStaff` (which already returns TEACHER / THERAPIST / CAREGIVER / DISTRICT_ADMIN with name + email + role); the school-picker wraps `listDistrictSchools`. Both fetchers are memoised so the SearchPicker's effect dependency stays stable across re-renders (otherwise debounce would loop). The "Add assignment" submit button stays disabled until both pickers have a real selection — no more typo-induced 404s. A help line under the user field explicitly documents the multi-school-principal caveat (existing SCHOOL_ADMIN/SPED_LEAD users don't appear in the staff search; tracked as a follow-up). New i18n keys: `schoolAdminsFieldUserSearch`, `schoolAdminsFieldUserMulti`, `schoolAdminsFieldSchoolSearch`, `schoolAdminsPickerNoResults`, `schoolAdminsPickerSearching`, `schoolAdminsPickerClear`. 5 new tests (`search-picker-seam.test.ts`) pin the module surface and BFF fetcher contracts (`listDistrictStaff` callable with search-only, `listDistrictSchools` accepts a string, the multi-school caveat copy is shipped). Browser-level interaction tests (debounce window, ArrowDown highlight, Esc close) belong in a Playwright suite — tracked as a follow-up. 390/390 apps/web tests + anti-mock guardrail + i18n catalog-coverage 19/19 all green; tsc clean. |
| 30 | **Multi-school principal search** (Inc 29 caveat closer) — `services/identity-svc/src/routes/district.ts` `GET /api/district/staff` widens its role allowlist to include SCHOOL_ADMIN and SPED_LEAD so the Inc 29 picker can resolve existing principals for multi-school assignment. The `users.role = ANY(ARRAY[...]::user_role[])` clause and the JS-side `staffRoles` list both pick up the two new values; `SPED_LEAD` was added to the `user_role` enum in migration 0016 so the SQL widens without a schema change. Apps/web i18n drops `schoolAdminsFieldUserMulti` (the "use the API directly" caveat) and updates `schoolAdminsFieldUserHelp` to mention "existing school admins" in the assignable-staff list. The `search-picker-seam.test.ts` assertion that previously pinned the caveat copy is replaced with a positive contract — the help text MUST match `/school admin/i` so a future copy edit can't silently regress discoverability of multi-school assignment. As a side benefit, the existing `/admin/district/staff` page now also shows school admins and SPED leads as staff (which they are), without changing the page itself — district admins get a single roster view. 32/32 focused tests pass; tsc clean across identity-svc + apps/web. |
| 31 | **SPED caseload by therapist** (SCHOOL-SPED-002 / Inc 25 follow-on) — the SPED workspace's second "Coming soon" roadmap item ("Per-case-manager caseload view") graduates to real data. Admin-svc `/admin/schools/:schoolId/overview` gains a `caseloadByTherapist` field built from a real join `caseload_assignments → users (therapist) → learners`, scoped to `tenant_id = :schoolId`, filtered to `status = 'active'` and non-deactivated therapists, hard-limited to 200 rows (covers 20 therapists × 10 learners — well over typical school size), aggregated server-side into per-therapist rollups (active learner count + first 5 learner names as a preview), and sorted by learner count descending so the heaviest caseloads land at the top. Capped to 10 therapists per response; per-therapist drill-down with the full roster is tracked as Inc 32+. New `SchoolOverview.caseloadByTherapist` field with `{therapistUserId, therapistName (nullable), therapistEmail (nullable), activeLearnerCount, sampleLearners: Array<{id, name}>}`. The SPED page renders a new "Caseload by therapist" section: therapist row with name + email, right-aligned learner count, sample-learner names comma-separated, and a "+N more" overflow indicator when activeLearnerCount exceeds the sample. Honest empty state when no active caseload assignments exist. The "Coming soon" roadmap list drops the caseload entry — interventions + parent acknowledgments remain. New ICU-pluralized i18n keys (`spedCaseload*`). 1 new contract assertion in `sped-workspace-seam.test.ts` pins the `caseloadByTherapist` shape (nullable therapist fields + sample-vs-count invariant). 446/446 apps/web tests + anti-mock guardrail + i18n catalog-coverage 19/19 all green; tsc clean across apps/web + admin-svc. |
| 32 | **SPED intervention monitoring** (SCHOOL-SPED-002 / Inc 31 follow-on) — the SPED workspace's third "Coming soon" roadmap item graduates to real data. Admin-svc `/admin/schools/:schoolId/overview` adds `interventionsSummary`: a real query against the `interventions` table joined to `learners` for tenant scoping (the `interventions` table has no tenant_id column — the join is the security boundary), filtered to `status = 'active'`, ordered by `start_date DESC` and hard-limited to 200 rows. Server-side aggregation produces `{activeTotal, byTier: Array<{tier, count}>, recent: Array<{...}>}` — the tier histogram follows the MTSS convention (1 = universal, 2 = targeted, 3 = intensive) so the SPED workspace can show intensity mix, and the recent list (top 10) is a preview. The SPED page renders a new "Active interventions" section: a pill row with the total count and per-tier breakdown, followed by a recent-interventions table with learner, type, tier, and start date. Honest empty state when no active interventions exist; the "Coming soon" roadmap list drops the interventions entry — only parent acknowledgments remain. New ICU-pluralized i18n keys (`spedInterventions*`). 1 new contract assertion in `sped-workspace-seam.test.ts` pins the `interventionsSummary` shape (MTSS tier range, nullable startDate, tier-histogram-sums-to-activeTotal invariant). 450/450 apps/web tests + anti-mock guardrail + i18n catalog-coverage 19/19 all green; tsc clean across apps/web + admin-svc. |
| 33 | **District-level SPED roll-up** (SCHOOL-SPED-002 extension to the district console) — district admins now see the same SPED-workload metrics their SPED leads see, aggregated across every school in the district. Admin-svc `/admin/districts/:districtId/overview` gains a `spedSummary` field with four counts: `activeIepGoals` (joining iep_goals through learners.tenant_id), `activeCaseloadAssignments` (direct count from caseload_assignments.tenant_id), `upcomingIepReviews` (joining iep_profiles to learners.tenant_id with the same 120-day-forward / 365-day-back window as the school-overview equivalent, so a district admin's "due soon" number matches a SPED lead's), and `activeInterventions` (joining interventions through learners.tenant_id, since the interventions table has no tenant column). Each metric is a real `count()` from the same tables that drive the school workspace — no fabrication, no per-school padding. New `DistrictOverview.spedSummary` field documents the shape including `reviewWindowDays` (always 120 for now; lets the district console label its boundary correctly without hardcoding). The district overview page renders a new "SPED workload across the district" card with four metric tiles (IEP goals, caseload, reviews, interventions) and a sub-line announcing the window using ICU pluralisation. New i18n keys under `admin.district.pages.spedSummary*`. 3 new contract assertions in `district-sped-summary-seam.test.ts` pin: canonical shape, non-negative-integer invariant (a newly-provisioned district legitimately returns zeros), and the review-window-mirrors-school-workspace contract so district + SPED leads never see divergent "due soon" counts for the same data. 450/450 apps/web tests + anti-mock guardrail + i18n catalog-coverage 19/19 all green; tsc clean across apps/web + admin-svc. |
| 34a | **Parent acknowledgments on the SPED workspace** (SCHOOL-SPED-002 final roadmap item) — the SPED workspace's last "Coming soon" row graduates to real data; the workspace is now feature-complete against the original SCHOOL-SPED-002 plan. Admin-svc `/admin/schools/:schoolId/overview` gains a `parentAcknowledgmentsSummary` field with active/revoked tallies, a per-consent-type histogram, and a top-10 recent list. Scoping path is `consent_records.child_id → users.id → learners.user_id → learners.tenant_id` (consent_records has no tenant column — the double join is the security boundary); aliasing the users table for both child and parent joins would be verbose, so the parent display-name lookup is a second `WHERE id IN (...)` query against `users` only for the recent slice. Backend hard-limit of 200 rows means `activeTotal + revokedTotal` is bounded — the page labels this honestly. New `SchoolOverview.parentAcknowledgmentsSummary` field with nullable `parentName` / `parentEmail` (a system-created user can lack a display name) and nullable `revokedAt`. The SPED page renders a new "Parent acknowledgments" section with HeartHandshake icon: emerald active pill, red revoked pill (when > 0), per-type pills with `{type}: {count}` labels, then a recent-acknowledgments table per row showing learner / type / parent (with email) / status badge (granted or revoked with date). Empty state honest when no acknowledgments exist. The "Coming soon" roadmap list now empties — Inc 25 → 26 → 31 → 32 → 34a have shipped the original 4 items, and the section reframes as "new SPED workflows surface here as they're scheduled". New i18n keys under `admin.school.pages.spedAcknowledgments*`. 1 new contract assertion in `sped-workspace-seam.test.ts` pins shape (nullable parent fields, nullable revokedAt, per-type-sums-to-active+revoked invariant). |
| 34b | **Per-school SPED breakdown on the district console** (Inc 33 follow-on) — the Inc 33 district SPED card gains a per-school table. Same 4 metrics (IEP goals, caseload, reviews, interventions) GROUP BY learners.school_id (or caseload_assignments.school_id for the caseload metric, since that's the column with the explicit school FK). Schools with `school_id IS NULL` (learners not yet rostered to a school) are dropped from the per-school breakdown — they're still counted in the top-level totals, so the column sums ≤ the totals (invariant pinned by `district-sped-summary-seam.test.ts`). Schools with zero workload across all four metrics are dropped from the breakdown entirely. Sorted by `activeIepGoals DESC` with `activeCaseloadAssignments` as tiebreaker. The district console renders a 5-column table (school, goals, caseload, reviews, interventions) below the 4 metric tiles. Empty state when no school has any SPED workload yet. New `DistrictOverview.spedSummary.bySchool` field documents the shape; new i18n keys under `admin.district.pages.spedSummaryBySchool*`. 1 new invariant assertion in `district-sped-summary-seam.test.ts` pins that per-school sums never exceed the district-wide totals (catches future regressions like a missing GROUP BY that would double-count). |
| 34c | **Per-therapist caseload drilldown** (Inc 31 follow-on) — the Inc 31 SPED caseload table's 5-learner-sample preview gets a "View full roster" action per row. New backend endpoint `GET /admin/schools/:schoolId/caseload/:therapistId` returns the full active learner roster: therapist identity (id/name/email) + array of `{assignmentId, learnerId, learnerName, gradeLevel (nullable), assignedAt ISO}` sorted by learner name, hard-limited to 500 (a single therapist shouldn't carry that many — higher means a data-entry error, and returning unbounded would be a footgun). Same auth gate as the parent route (SCHOOL_ADMIN / SPED_LEAD / DISTRICT / PLATFORM). Cross-tenant guard: the therapist must belong to the school's tenant AND not be deactivated; a SPED lead in tenant A can't peek at tenant B's therapist roster even with a guessed uuid. New `SchoolTherapistCaseload` type + `getSchoolTherapistCaseload(schoolId, therapistId)` BFF function. The SPED workspace adds a "View full roster" button to each caseload row (disabled when the therapist has zero learners — avoids a button that returns nothing), and clicking it opens a modal with a real fetched table (learner name, grade level, assignment date). Honest empty state if the roster fetched empty (race: caseload removed between page load and drilldown click). New i18n keys (`spedCaseloadViewAll`, `spedCaseloadRosterTitle/Empty/LearnerCol/GradeCol/AssignedCol`). 1 new contract assertion in `sped-workspace-seam.test.ts` pins the `SchoolTherapistCaseload` shape including nullable `gradeLevel`. 453/453 apps/web tests + anti-mock guardrail + i18n catalog-coverage 19/19 all green; tsc clean across apps/web + admin-svc. |
| 35 | **Sensitive-read audit on SPED endpoints** (Phase 5 hardening, section 11 of the plan) — every fetch of the SPED workspace's data and every per-therapist drilldown now leaves a row in `admin_audit_log`. The SchoolOverview response includes learner names (upcoming reviews, caseload preview, interventions, parent acks) so the fetch itself is a sensitive read; the drilldown is even tighter (full active roster for one therapist). Two new action strings — `school_sped_overview_view` and `school_caseload_drilldown_view` — written via the existing hash-chained `appendAudit` helper with the actor (real + on-behalf-of for impersonation), tenantId, resource type/id, and details. Details carry workload **counts** (learners in scope, IEP goals, upcoming reviews, caseload therapists, intervention rows, ack rows) without copying learner-identifiable rows into the audit row — the underlying data is recoverable from the database if a compliance review needs it later. Best-effort: a failed audit write does NOT block the read (admins viewing learner data must never get a 500 because the audit table briefly went sideways); the catch swallows the error and the response goes out unchanged. `requireSchoolAdmin`'s payload cast also widens to declare `email?` and `impersonatedBy?` so the audit row carries the right actor identity in impersonation contexts. tsc clean across admin-svc; the existing 453/453 apps/web tests are unaffected (the audit write is server-side only). |
| 36 | **Tenant-isolation tests for the caseload drilldown** (Phase 5 hardening; SPED-equivalent of `school-overview-authz.test.ts`) — new `services/admin-svc/tests/caseload-drilldown-authz.test.ts` with 5 DB-gated assertions pinning every cross-tenant boundary on the Inc 34c endpoint: SCHOOL_ADMIN reads OWN-tenant therapist (200 with a real seeded learner round-tripping through), SCHOOL_ADMIN handed a CROSS-tenant therapist id gets 404 (the guard refuses to acknowledge therapists outside the caller's scope — 404 rather than 403 so the response doesn't leak the existence of a therapist in another tenant), SCHOOL_ADMIN requesting another tenant's :schoolId gets 403 with `forbidden_cross_tenant` (caught by requireSchoolAdmin before the route handler runs), PLATFORM_ADMIN may read across tenants (200), and TEACHER role gets 403 (non-admin roles are denied even within their own tenant). The bootstrap seeds two tenants, two therapists (one per tenant), a learner under therapist A, an active caseload row, and a real signed JWT for each path. Skipped without `DATABASE_URL` so CI without Postgres still runs cleanly; with `DATABASE_URL` set, every guard is exercised against the real authz boundary. tsx --test smoke pass: 5 tests, 5 SKIP (CI), 0 fail. |
| 37 | **Phase 2 district pages complete** (district operational routes from section 8 of the plan) — wires apps/web BFF + page UI for the four Phase-2 district routes that were missing on disk despite already having identity-svc backends: `/admin/district/families`, `/admin/district/classrooms`, `/admin/district/usage`, `/admin/district/settings`. Backend was already real (identity-svc `/api/district/{families,classrooms,usage,settings}` all live + tenant-scoped through `requireDistrictAdmin`); Inc 37 is pure apps/web wiring. New BFF wrappers `listDistrictFamilies(search?)`, `listDistrictClassrooms(schoolId?)`, `getDistrictUsage()`, `getDistrictSettings()` with `DistrictFamilyRow` / `DistrictClassroomRow` / `DistrictUsage` / `DistrictSettings` types in `apps/web/src/lib/api/index.ts`. Pages: **families** lists parents + their learner roster (joined server-side, no N+1), debounced search, nullable email + lastLoginAt rendered honestly as `—`; **classrooms** lists across schools with a server-set ?schoolId= filter, the dropdown options are derived from the unfiltered result so a school filter can be cleared without losing the dropdown (no hardcoded school list); **usage** renders 7 quota tiles (users / learners / teachers / schools / AI calls (monthly) / tutor sessions (monthly) / storage in MB) with a real progress bar coloured by severity (green < 75%, amber < 90%, red ≥ 90%) — AI calls and tutor sessions show 0 used today because the backend returns placeholders for those, and we render that honestly with a "this month" badge rather than fabricating fake usage; **settings** is a read-only view of the four `district_settings` jsonb fields (notificationPrefs, ssoConfig, branding, featureOverrides) each rendered as a section card with key count + JSON-style preview. Edits land via the dedicated SSO, branding, and feature-flag screens (not yet built — tracked separately). New nav items `admin.nav.{families,classrooms,usage,districtSettings}` gated to `district_admin` only. New i18n keys under `admin.district.pages.{families*,classrooms*,usage*,settings*}` + the four nav labels. 18 new tests in `district-phase2-seam.test.ts` pin page existence on disk, nav registration, role-gate (district_admin only, NOT school_admin/sped_lead/teacher/parent), district admin sees all four, and the BFF contract shapes (canonical, nullable email/lastLoginAt for families, optional schoolName for classrooms, used+limit invariant for usage, normalized-to-{} for settings). 471/471 apps/web tests + anti-mock guardrail + i18n catalog-coverage 19/19 all green; tsc clean. |

## Deferred / not done (with rationale)

| Item | Why deferred |
| --- | --- |
| **Impersonation actor/subject name resolution** | The audit console (Inc 17) shows actor/subject UUIDs; resolving them to names means a `users` join inside the security-sensitive `/api/impersonation/history` handler. Additive and low-risk, but left as a follow-up to keep that endpoint change reviewable on its own. |
| **Shared `@aivo/admin-*` package extraction** | The district/school pages share row/detail/table patterns; extracting them is a refactor with no user-visible change. Worth doing now the surface has stopped growing. |

## Backend de-stubs & migrations — Increment 15 + DB

| Item | What shipped |
| --- | --- |
| **`analytics/mastery` de-stub** (`b2ae353`) | Defined the v1 mastery metric (mean of each completed session's `masteryAfter` skill scores, 0–1 scale, rolled up by subject / grade / school over a 90-day window) in a pure, unit-tested `aggregateMastery` helper; the handler joins `lessonSessions → learners → schools` and aggregates in JS. Surfaced on the district analytics page (mastery bars banded by level). The unit test caught a real `Number(null)===0` bug. |
| **Canonical schools FK migration** | Authored `drizzle/0129_canonical_schools_fk.sql` (journaled) + added `.references(() => schools.id, { onDelete: "set null" })` to `learners.school_id` and `users.school_id`. The migration is **safe and idempotent**: it NULLs orphaned `school_id` values, then adds the FK as `NOT VALID` (fast, no full scan; enforces all new writes immediately). **DBA follow-up:** run `ALTER TABLE … VALIDATE CONSTRAINT …` once in a low-traffic window (commands in the migration header) to validate existing rows — orphans are already cleaned, so it will succeed. `packages/db` type-checks with the new FK; the cyclic schema import is handled by Drizzle's reference thunks. |

## Verification run on every increment

- `pnpm exec tsc --noEmit` — 0 errors across `apps/web`
- `node scripts/check-admin-no-mock.mjs` — anti-mock guardrail
- i18n key-resolution (all `t(...)` keys resolve in `en.json`); new keys added
  to `en.json` only (locales fall back), so the i18n coverage test stays green
