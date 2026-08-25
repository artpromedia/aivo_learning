# Aivo Redesign — Route Migration Map

W6 §9 names target routes for every redesigned surface. The repository already has
established canonical routes, a 65-row `@aivo/nav-registry`, a 124-row mobile
route-parity contract (`apps/mobile/src/routeParity.ts`), deep-link allowlists
(`apps/web/src/app/.well-known/app-links.ts`), and CI gates
(`route:audit`, `check:mobile-web-parity`, `route-intent:contract`) that fail on
divergence. Policy applied here (per the implementation prompt): **one canonical
production destination per concept; W6 target routes become tested aliases when
they differ; no working route is deleted or broken.**

| # | Current route | W6 §9 target | Canonical (chosen) | Alias strategy | Web destination | Mobile screen/intent | Role / permission | Tests |
|---|---------------|--------------|--------------------|----------------|-----------------|----------------------|-------------------|-------|
| 1 | `/learner` | `/learner/home` | `/learner` | `/learner/home` → redirect to `/learner` | `learner/(app)/page.tsx` → `LearnerHomeV2` | `learner-home` (parity row exists) | learner (requireRole) | redirect test + existing parity suites |
| 2 | `/learner/stages` | `/learner/tutors[?all=1]` | `/learner/stages` | `/learner/tutors` → redirect to `/learner/stages` (preserving `?all=1`) | `learner/(app)/stages/page.tsx` → `StagesClient` (redesigned discovery) | `learner-stages` | learner | redirect + discovery-section order tests |
| 3 | `/learner/stage/[tutorId]` (`?mode=homework`) | `/learner/lesson/:runId?tutor=:key` | `/learner/stage/[tutorId]` | `/learner/lesson/[runId]` → adapter route resolves runId → tutor + saved step, redirects into canonical shell | `LessonShellClient` | `learner-stage` + RouteIntent `stageTutor` | learner + entitlement (`resolveLearnerTutorAccess`) | adapter test: exact run/tutor/mode/step preserved |
| 4 | `/learner/stages/[tutorId]`(preview) | `/tutors/:id` | `/learner/stages/[tutorId]` | none needed (in-app deep link; `/tutors/:id` not minted anywhere today) | tutor preview / locked view | `learner-stages` subview | learner | preview + locked-request tests |
| 5 | `/learner/homework` (intake) | `/learner/homework/new[/camera]` | `/learner/homework` | `/learner/homework/new` → redirect to `/learner/homework`; camera is an intake mode step | `HomeworkIntakeClient` (redesigned capture chooser) | `homework` | learner + entitlement | intake mode tests |
| 6 | `/learner/homework/[assignmentId]` | `/learner/homework/:id/(pages\|review\|plan\|q/:n\|break\|saved\|summary)` | `/learner/homework/[assignmentId]` with in-session phase segments | new nested segments implemented under the existing dynamic route; old bare link resumes at the correct phase | `HomeworkSessionClient` → new phase screens | `homework-session` | learner | session/phase state-machine tests |
| 7 | *(none — staff homes today are `/teacher`, `/therapist`, admin queues)* | `/staff/(caseload\|teacher\|provider\|school\|district)` | **new** `/staff/*` role homes | additive; existing `/teacher`, `/therapist` keep working and cross-link | new pages under `(staff)` group | new parity rows + nav-registry rows | per-role RBAC (server-side `requireRole`) | role/permission matrix tests |
| 8 | `/learners/[learnerId]/iep` (staff cutover route) | `/staff/iep/:learner[/…]` | `/learners/[learnerId]/iep` remains the record shell; new flow segments added | `/staff/iep/:learner` → redirect to canonical record shell | `LearnerOverviewCanonical` (redesigned W4 shell) | existing parity rows | staff roles; `iep_canonical_cutover` flag chooses data plane, not mental model | lifecycle/action matrix + e2e:iep-canonical |
| 9 | *(none)* | `/staff/iep/new` · `/staff/iep/import/:id` | **new** | additive | plan chooser + import review | new parity rows | case manager / SPED lead | import confidence + bulk-accept audit tests |
| 10 | `/family/[learnerId]/iep` + `/parent/learners/[learnerId]/iep` (legacy, untouched) | `/family/:child[/…]` | `/family/[learnerId]` home + nested W5 segments; `/family/[learnerId]/iep` stays as canonical IEP overview data source | additive segments; legacy parent route untouched | `FamilyIepCanonical` + new W5 screens | new parity rows | guardian-gated (server projection) | family projection/privacy tests |
| 11 | *(none)* | `/student/:self/plan` | **new** `/student/[learnerId]/plan` | additive | student transition mode (existing `StudentTransition` component reused) | new parity row | eligible student (age-of-majority rules server-side) | learner-voice verbatim + scope tests |

Rules honored:

1. No working route deleted; aliases are Next.js `redirect()` route handlers with tests.
2. All navigation changes go through `@aivo/nav-registry` (no second table).
3. Every new/changed web role page gets a `routeParity` row + destination contract, or `check:mobile-web-parity` fails.
4. "Continue" CTAs deep-link the exact run/session/step via existing RouteIntent carriage — never a generic catalog.
5. Deep-link sources to test: home mission → lesson shell; homework list → session phase; staff queue → case section; family action → consent/signature; notification/email links through `.well-known` allowlist.

## Phase 7 addendum — W4 staff role homes (row 7, implemented)

Per-route decisions for the five `/staff/*` role homes (w4-spec §4). Registry rows live under the
web-only `staff` NavRole in `@aivo/nav-registry`; no existing route was changed.

| Route | Decision | Composed over | Gating | Tests |
|---|---|---|---|---|
| `/staff/caseload` | **New page** (`(staff)/staff/caseload`) | `CaseManagerCenter`'s reads (`getStaffCaseload` + `getStaffCaseloadActions`); cross-links the untouched `/staff/me/caseload` for the evidence fan-out | `(staff)` group + `(staff)/staff` layouts (teacher/therapist) | `components/staff-iep/CaseManagerHome.test.tsx` + W4 e2e spec |
| `/staff/teacher` | **New page** | `/teacher/iep`'s read (`api.listStudentsForTeacher`); cross-links `/teacher/iep` | layouts + page narrows to `teacher` (honest permission screen otherwise) | `role-gating.test.tsx` + component tests |
| `/staff/provider` | **New page** | `ProviderWorkspace`'s read (`getProviderServices`); the log form stays on `/providers/me/services` (linked, not duplicated) | layouts + page narrows to `therapist` | `role-gating.test.tsx` + component tests |
| `/staff/school` | **Tested redirect** → `/admin/school/{schoolId}/sped` (schoolId claim, else tenant-is-school convention; `/admin` when neither) | canonical `SchoolSpedWorkspaceCanonical` | admin school console gate at the target | `redirect-aliases.test.ts` + W4 e2e spec |
| `/staff/district` | **Tested redirect** → `/admin/district/sped` | canonical `DistrictSpedCommandCenter` | admin district console gate at the target | `redirect-aliases.test.ts` + W4 e2e spec |

Redirect rationale: the `(staff)` route group's layout admits teacher/therapist/parent only, so a
`/staff/school|district` PAGE could never render for its school/district-admin audience without
re-gating a shared layout other routes depend on — and the canonical centers already exist. One
canonical destination per concept; the W6 §9 target is the alias (same policy as rows 1–2).

Affordances that do NOT ship (no real endpoint — a §4 control ships only over one): SPED bulk
actions (`services/iep-svc` has no bulk assignment/reminder route), district per-school freshness
(`DistrictSpedSummaryWire` is district-aggregate only), teacher observation/probe fast entry, and
provider future-session schedule / note-status KPIs.
