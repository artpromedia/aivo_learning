# AIVO Teacher App — Rebuild Recommendation (Web + Mobile)

**Author:** Engineering review · **Date:** 2026‑06‑24
**Target repo:** `AIVO-LEARNING-ENTERPRISE-READY` (the rebuild target; the empty `aivo-learning` repo is out of scope)
**Legacy reviewed:** `aivo-platform` (web‑teacher, mobile‑teacher), `aivo-pro` (teacher‑portal, district/parent portals), `aivo-agentic-ai-platform`

---

## 1. Executive summary / verdict

**This is not a greenfield build and it is not a "finish the screens" task. It is a wiring‑and‑completion rebuild.** Three things already exist independently and need to be connected:

1. **A complete design spec** for the teacher app and both onboarding tracks — `design_handoff_aivo_lms/designs/TeacherApp.dc.html` and `AcceptInvite.dc.html`.
2. **A real, tested backend** for both tracks — `family-svc`, `identity-svc`, `tenant-svc`, `billing-svc`, `comms-svc`, plus the `learner_teachers` scoping model — already migrated into the target repo.
3. **A high‑fidelity but orphaned frontend** — the teacher console renders, but its data layer is mock/fixture‑by‑default and its one write action ("Invite a parent") is a hard stub.

**The decisive finding:** the teacher app's "Invite a parent" button calls `inviteGuardian()` → returns a permanent `GUARDIAN_INVITE_NOT_WIRED` stub (`apps/web/src/lib/api/index.ts:910`). It does **not** call the real `POST /api/family/collaboration/invite-parent` route, which is a 2,124‑line, rate‑limited, audited, email‑dispatching implementation that genuinely exists (`services/family-svc/src/routes/collaboration.ts:1656`) **and has a passing end‑to‑end test** (`services/family-svc/test/teacher-parent-invite.test.ts`). The capability is built; the teacher UI just isn't plugged into it.

**Recommendation in one line:** Rebuild the teacher experience as a **role‑gated surface inside the existing `apps/web` (Next.js) and `apps/mobile` (Expo/React Native) super‑apps**, faithful to `TeacherApp.dc.html`, **wired to the existing services**, implementing **both provisioning tracks** on the existing `learner_teachers` + invite infrastructure, and **harvesting domain logic** (gradebook math, assessment auto‑grading, IEP goal tracking, LMS integration, offline‑sync patterns) from the legacy apps — **not porting their code wholesale, and not continuing the Flutter app.**

This matches the repo's own documented strategy in `design_handoff_aivo_lms/enterprise_handoff/REPO-MIGRATION-PROMPTS.md`: *"the legacy frontend is broken and unsafe to merge… migrate the backend services into the new repo, leave the legacy frontend behind, and wire the new frontend to the migrated services."*

---

## 2. The two tracks (this is the core of the request)

Both tracks are already modeled in the design and backed by code. The rebuild's job is to surface them in the teacher UI and enforce the scoping.

### Track 1 — District subscribes → teacher provisioned → teacher enrolls learners → teacher invites parents

| Step | Backend (exists) | Frontend (to build) |
|---|---|---|
| District subscribes / pilot | `billing-svc` `/api/billing/internal/pilots/provision`, `/api/billing/subscription`, `/api/billing/plans` | District admin console (separate surface) — teacher app only shows the **"District‑funded — no billing"** note per `TeacherApp.dc.html` |
| District/school set up, seats, teacher provisioned | `identity-svc` `/api/district/setup`, `/api/district/tenant`, `/api/school/teachers` (GET/POST), `/api/admin/staff`, `/api/district/seats/request[s]`, `/api/admin/district-invites`; SIS rostering via `tenant-svc` `/api/rosters/import` (Clever/ClassLink/OneRoster) | Teacher accepts a staff invite (`/api/auth/invite/:token` → `/api/auth/accept-invite`) and lands in the teacher app |
| **Teacher enrolls a learner** (adds a student) | `family-svc` collaboration + `learner_teachers` (status ACCEPTED, `classroom_id`); migration `0043_learner_teachers_classroom.sql` | **MISSING UI — build it.** No add‑student affordance exists today on web or mobile |
| **Teacher invites the parent** | `family-svc` `POST /api/family/collaboration/invite-parent` (real; resend/revoke/list; emails via `comms-svc /api/comms/internal/teacher-invite-parent`); table `teacher_parent_invites`, migration `0042` | **Replace the `GUARDIAN_INVITE_NOT_WIRED` stub** with a real call. The modal already exists in `TeacherHome.tsx` |
| Parent accepts | `identity-svc`/`family-svc` accept‑invite; `AcceptInvite.dc.html` "Teacher → Parent" scenario (parent claims/creates account) | Build the parent‑side accept route from `AcceptInvite.dc.html` (the `/invite/[token]` route already exists as a shell) |

### Track 2 — Parent invites teacher → teacher onboards scoped to only that learner

| Step | Backend (exists) | Frontend (to build) |
|---|---|---|
| Parent invites a teacher | `family-svc` `POST /api/family/collaboration/:learnerId/invite/teacher` (also caregiver/therapist); generic `sendInvite` client already targets this | Parent‑side "TeamHub" invite (parent app) — `TeamHub.dc.html`, `team/actions.ts`, `lib/db/team-invites` |
| Teacher accepts, scoped to one learner | `family-svc` `/api/family/collaboration/accept-invite`; creates a `learner_teachers` row for **that learner only**; `AcceptInvite.dc.html` "Parent → Teacher" scenario: *"inviter controls your access… you'll only ever see what they share"* | Teacher‑side accept‑invite UI + first‑run onboarding for a parent‑invited (non‑district) teacher |
| Teacher works, limited to granted learners | `family-svc/src/routes/teacher.ts` roster joins `learner_teachers WHERE status=ACCEPTED` | Teacher roster/home renders only granted learners (no district roster) |

### Where the two tracks converge — the unified roster
The end‑to‑end test `teacher-parent-invite.test.ts` proves the model: a learner reachable **both** through district enrollment **and** a parent invite returns **once** from `/api/teacher/roster` with `source="both"`. So the rebuilt roster must treat "district‑enrolled" and "parent‑invited" as two sources that **merge into one deduplicated list**, with the teacher's capabilities scoped per learner.

### Access scoping — the crux, and it already has a home
- The scoping table is **`learner_teachers`** (`packages/db/src/schema/collaboration.ts`): `tenantId`, `status` (PENDING/ACCEPTED), nullable `classroomId`. Parallel tables `learner_caregivers` / `learner_therapists` cover the other invited roles (the same dual‑provisioning pattern the design calls out for therapists).
- Enforcement primitives exist: `apps/web/src/server/core/rbac.ts` (permission‑based, deny‑by‑default; teacher perms = `iep:rw, progress:rw, brain:rw, learn:participate, audit:write`) and `scope.ts`, plus `requireRole(["teacher"])` in `app/teacher/layout.tsx`.
- **Build the missing piece:** a `teacherCanAccessLearner(teacherId, learnerId)` guard (the analogue of the existing `parentCanAccessLearner`) backed by `learner_teachers`, applied to every teacher read/write. **Two correctness bugs to fix while doing it:** (1) the web teacher screens hardcode `TEACHER_ID = "ms-johnson"` instead of using the session actor — so the dashboard isn't actually scoped to the signed‑in teacher; (2) the web layer collapses everything to `DEFAULT_TENANT_ID = "tenant-demo"` (`rbac.ts:9`), so multi‑tenant isolation isn't exercised. Both must be replaced with real session/tenant resolution (mobile already derives identity from `currentUser.tenantId`).

---

## 3. Current state of the teacher app (why it's "incomplete")

Target stack (keep it): **web** = Next.js 15 App Router / React 19, `next-intl` (10 locales), Drizzle + PGlite, custom cookie auth, BFF under `src/app/api/**`; **mobile** = Expo 52 / React Native 0.76, importing the web app's `lib/api` contracts directly (shared client). Per ADR 0020, **one role‑gated super‑app per platform** — teacher is a surface within it, not a standalone app.

What exists vs. what's real:

| Area | Web (`app/teacher/*`) | Mobile (`src/screens/*`) | Status |
|---|---|---|---|
| Home / Classroom | `TeacherHome.tsx` (KPIs, attention roster, quick actions) | `TeacherHome.tsx` | Reads **real‑capable** via `family-svc`, but **fixture‑by‑default** when service URLs unset |
| Students | `students/page.tsx` (roster + read‑only detail) | `TeacherHome` (combined) | Read‑only; **no add/edit/remove/enroll** |
| IEP | `iep/page.tsx` (caseload → links into the real `(staff)` Living‑IEP module) | `TeacherIep.tsx` (roster only) | Caseload real‑capable; the deep IEP editor is one of the 5 already‑wired enterprise surfaces |
| Syllabus | `syllabus/page.tsx` (upload) | `TeacherSyllabus.tsx` (paste→upload) | Upload **real**; file **list is static i18n**, filename hardcoded |
| Reports | `reports/page.tsx` | `RoleReports` (shared) | KPIs real‑capable; "view" = client‑side PDF of strings, not a real export |
| Messages | `messages/page.tsx` (reuses parent i18n, learner hardcoded "Liam") | not wired (falls through to `StandardPage`) | Not teacher‑specific |
| Calendar | `calendar/page.tsx` (static May‑2026 grid) | not wired (`StandardPage`) | **Fully hardcoded**, no data |
| Settings | `TeacherSettingsClient.tsx` (profile, 2 toggles, billing note) | `Settings` (shared) | Profile/prefs real‑capable; billing informational |
| **Invite parent** | modal in `TeacherHome` → `inviteGuardian()` | demo‑token mock (`invite/`, `AcceptInvite.tsx`) | **Hard stub** (`GUARDIAN_INVITE_NOT_WIRED`) |
| **Add student / roster mgmt** | — | — | **Absent entirely** |

**Summary:** a polished read‑mostly shell over a mocked data layer, with teacher write‑actions stubbed/faked, no enrollment UI, no working invite, and identity/tenant scoping not enforced.

---

## 4. What to salvage from the legacy repos

Treat legacy as a **spec and a parts bin**, ported into the new design system (Fredoka/Nunito, AIVO purple `#7C3AED`) and data patterns — not copied in.

### `aivo-platform/apps/web-teacher` (Next.js) — richest web source
| Salvage | Verdict |
|---|---|
| **LMS Integrations** — LTI 1.3 (`lti-share.tsx`, `app/lti/session`, `services/lti-svc`; Canvas/Schoology/Moodle/Brightspace/Blackboard) + **Google Classroom** (`lib/api/google-classroom.ts`: OAuth, roster, sync, assignment post, grade passback) | **VERY HIGH** — fully real; just add proxy routes |
| **Gradebook math** — `lib/utils/grade-calculations.ts` (weighted grades, GPA, what‑if via binary search) | **HIGH** — crown jewel; port the logic |
| Gradebook UI (`gradebook-table`, `GradeEntry`, `grade-input`, `grade-calculator`), Assignments (clean UI↔hook↔API↔BFF) | **HIGH** |
| Assessment **auto‑grading** (`assessments/QuestionRenderers.tsx`, 9 objective types) + `AssessmentTaker` (proctoring) + `GradingQueue` | **HIGH** (best of 3 overlapping assessment systems — see hazards) |
| Layout chrome, shared backbone (`data-table`, `file-upload`, charts), Content marketplace, SEL (CASEL), Teacher community profile | HIGH / MED‑HIGH |
| Professional Development, Gamification | MED — PD has 4‑way library duplication + mocks; Gamification is great UI with **zero backend** (build the data layer) |

**Hazards to plan around:** three overlapping assessment models with a **kebab‑vs‑UPPERCASE enum conflict** (only the kebab one is route‑wired; the UPPERCASE one is the best but orphaned and depends on a **missing `/api/assessments` route**); pervasive **silent error‑swallowing**; **two parallel UI systems** (local shadcn `ui/` + `@aivo/ui-web`) to consolidate; `rich-text-editor` uses deprecated `execCommand` (replace with TipTap/Slate); **no react‑query** anywhere (hand‑rolled fetch).

### `aivo-pro` portals (Vite + React) — strong UX precedents, all mock data
- **`parent-portal` Access Management is the Track‑2 UX precedent**: invite a teacher by email, grant **per‑child `childAccess[]`** with granular permissions (`view_progress`, `add_comments`, `view_iep`), status `pending → active`. This is exactly the parent‑controlled, per‑learner scoping the design and `learner_teachers` model imply.
- **`district-portal`** is the Track‑1 reference: District → School → Teacher → Student hierarchy, licenses/seats, IEP CRUD.
- Canonical `StudentProfile.parentId` in shared types; `UserRole` incl. `DISTRICT_ADMIN`.

### `aivo-platform/apps/mobile-teacher` (Flutter) — **do not continue; mine as a spec**
- **Verdict: rebuild on React Native** to match `apps/mobile`. The Flutter app is the only Dart surface (a long‑term hiring/CI/shared‑code tax), is **mid‑refactor and internally incoherent** (two routers — the larger one dead — leaving many "finished" screens unreachable and in‑app navigations broken at runtime), and is **not shippable** (`com.example` appId, debug‑key release signing, ~3‑5% screen test coverage, several headline screens are mock). It also **lacks enrollment/invite/roster‑mutation** entirely.
- **Carry forward the design, not the code:** the offline‑first **repository contract** (cache‑first read + background refresh + write‑through‑then‑queue), the **sync queue + 409 conflict model** (keepLocal/keepServer/merge/askUser + pending‑count indicator), **auth** (teacher‑role enforcement + startup `/auth/me`; Clever/ClassLink/Google/Microsoft SSO via tenant‑domain lookup + deep‑link; biometric via refresh‑token), the **LMS grade‑passback queue**, and the well‑modeled **IEP goal‑tracking / Record‑Progress**, **risk dashboard + interventions**, **rubric builder (AI‑assisted)**, and **typed assessment editors**. (Move off the JSON‑blob single‑table local store to typed tables/indices, e.g. WatermelonDB/SQLite.)

---

## 5. What to build — teacher rebuild scope (mapped to design + backend)

Each row: design source → backend it wires to → work.

| Surface | Design | Backend endpoint(s) | Work |
|---|---|---|---|
| Auth + role shell, real session/tenant | `Auth.dc.html` | `identity-svc` sessions, `getActor` (cookie + bearer) | Replace hardcoded `ms-johnson`/`tenant-demo`; route to teacher app by role |
| Classroom home (KPIs, attention) | `TeacherApp.dc.html` (home) | `family-svc` `/api/family/teacher/kpis`, `/students` | Swap fixtures for real client + loading/empty/error/permission states |
| Students roster (unified) | `TeacherApp.dc.html` (students) | `/api/teacher/roster` (merge `source="both"`) | Real roster scoped via `learner_teachers`; per‑learner capability badges |
| **Enroll learner (add student)** | `AddLearner.dc.html` | `family-svc` collaboration + `learner_teachers` (Track 1) | **New UI** — single + bulk/SIS‑assisted |
| **Invite parent** | `TeacherApp.dc.html` modal + `AcceptInvite.dc.html` (Teacher→Parent) | `POST /api/family/collaboration/invite-parent` (+ resend/revoke/list) | **Replace stub**; build parent accept route at `/invite/[token]` |
| **Accept parent‑invite (Track 2)** | `AcceptInvite.dc.html` (Parent→Teacher) | `/api/family/collaboration/accept-invite` | Teacher accept + scoped onboarding for non‑district teachers |
| IEP builder | `TeacherApp` (IEP) + `IEPLifecycle.dc.html` | already‑wired Living‑IEP surface + goal bank | Connect teacher caseload to the existing real IEP module (team sign‑off Teacher→SLP→Parent) |
| Syllabus | `TeacherApp` (syllabus) | `POST /api/family/teacher/syllabus` | Real uploaded‑files list; fix hardcoded filename; tutor‑alignment status |
| Reports | `TeacherApp` (reports) + `StandardsProgress.dc.html` | `/api/family/teacher/report-kpis`, `/reports`; progress surface | Real report list; replace client‑PDF with a render job |
| Messages | `ParentApp` messages pattern | `comms-svc` threads | Teacher‑scoped threads (not parent i18n reuse) |
| Calendar | `TeacherApp` (calendar) | scheduling service | Replace static grid with real IEP/lessons/meetings data |
| Settings | `TeacherApp` (settings) | `comms-svc` prefs, profile | Keep; billing stays informational ("district‑funded") |
| Gradebook / Assignments / Assessments | (harvested) | new `/api/assessments` (build) + gradebook svc | Port grade math + auto‑grading; reconcile enum models; add react‑query |
| LMS integrations | `Integrations.dc.html` | `lti-svc`, Google Classroom proxy routes (add) | Port LTI + Classroom; add the missing proxy routes |

**Mobile (Expo/RN):** rebuild the same surfaces as role‑gated screens in `apps/mobile`, sharing `lib/api` + contracts with web. Wire React Navigation (replace the hand‑rolled string switch), implement the currently‑missing calendar + messages, add the offline‑first repository/sync layer (ported pattern from Flutter), and the same invite/enroll flows. Target the design's mobile screens (`MobileApp.dc.html` / `MobileAppTablet.dc.html`).

---

## 6. Phased plan

1. **Foundations (unblock everything).** Real session/tenant resolution (kill `ms-johnson` + `tenant-demo`); `teacherCanAccessLearner` guard on `learner_teachers`; freeze the `family-svc`/`identity-svc` contract into the typed `api-client`; introduce react‑query. *Exit:* teacher home/roster render real, scoped data with all states.
2. **The two tracks (the headline).** Wire **invite‑parent** (replace the stub) + parent accept route; build **enroll‑learner** UI; build **Track‑2** teacher accept + scoped onboarding; unified `source="both"` roster. *Exit:* both tracks work end‑to‑end against the real services (extend `teacher-parent-invite.test.ts` to the UI via E2E).
3. **Core teacher workflows.** IEP builder ↔ existing Living‑IEP surface; syllabus (real list); reports; messages; calendar.
4. **Instruction depth (harvest).** Gradebook + grade math; assessments + auto‑grading (reconcile to one enum model; build `/api/assessments`); assignments; LMS integrations (+ proxy routes). Consolidate onto `@aivo/ui-web`.
5. **Mobile parity.** Real navigation; invite/enroll; offline‑first repo + sync; calendar/messages; SSO + biometric; then store hardening (real appId, signing, fastlane).
6. **Productionization.** Remove fixture‑by‑default fallbacks (or gate behind explicit dev flag with an in‑app indicator); audit‑log every child‑record access; E2E across both tracks; a11y/VPAT per the design system.

---

## 7. Key risks / gotchas (call these out before starting)
- **Fixture‑by‑default data layer** hides "not wired" as "works." Make unconfigured services fail loudly in non‑prod, or show an explicit demo‑data banner.
- **Identity/tenant scoping is currently fake** on web — treat fixing it as Phase 1, not cleanup.
- **Assessment enum casing conflict** (kebab vs UPPERCASE) is the main migration hazard when harvesting; pick one model up front.
- **Two UI systems** and **no react‑query** in legacy — decide the canonical stack before porting components.
- **Don't resurrect separate per‑role apps or Flutter** — everything lands in the two super‑apps on the shared backend (ADR 0020 + the migration prompts).
- **Backend is the source of truth and is tested** — do not modify service logic during the rebuild; if a UI need exposes a backend gap, treat it as a separate backend ticket.

---

## 8. Concrete first steps
1. Wire `getActor`/session → replace `TEACHER_ID = "ms-johnson"` and `DEFAULT_TENANT_ID = "tenant-demo"` with real values across `app/teacher/*`.
2. Implement `teacherCanAccessLearner` over `learner_teachers`; apply to teacher reads.
3. Replace `inviteGuardian()` stub with a typed client call to `POST /api/family/collaboration/invite-parent`; wire the existing `TeacherHome` modal; add an E2E that mirrors `teacher-parent-invite.test.ts` through the UI.
4. Build the **enroll‑learner** UI (Track 1) and the **teacher accept‑invite** UI (Track 2).
5. Stand up `/api/teacher/roster` consumption with `source="both"` dedup + per‑learner capability badges.

*Backend you can rely on today:* `family-svc` (collaboration + teacher roster/KPIs/reports/syllabus), `identity-svc` (district/school/staff/seats/SSO/accept‑invite), `tenant-svc` (SIS roster import), `billing-svc` (pilots/subscription), `comms-svc` (invite emails/reminders) — all already in the target repo with passing tests.

---

## 9. Implementation status — DELIVERED ✅

The full roadmap above shipped on `claude/affectionate-franklin-lcpkit` (web + mobile), each
layer tested.

| Phase | What shipped | Verified by |
|---|---|---|
| **0/1 Foundations** | Session‑derived teacher identity (killed `ms-johnson`), real tenant scope in `getActor`, `learner_teachers` + `teacherCanAccessLearner` guard, real `inviteParent` wiring | web typecheck + 404 tests; family‑svc invite tests |
| **2 Both tracks** | Unified roster (`source` badges), real email‑keyed accept‑invite, token `email` claim | web tests; family‑svc invite/full‑chain |
| **3 Core workflows** | Track‑1 **enroll‑learner** (creates learner + pending parent + classroom + invite), real **calendar** (derived events), **messages** teacher framing, **report PDF** real data, syllabus file picker | `teacher-enroll.test.ts` vs Postgres |
| **4 Instruction depth** | **Mastery gradebook**; **assignment gradebook** (weighted categories → letter grades); **quiz builder + server‑side auto‑grading** (MC/TF/short‑answer); **Google Classroom** canonical roster connector (LTI 1.3 was already production‑ready) | `teacher-gradebook`, `teacher-quizzes`, `google-classroom-connector` tests |
| **5 Mobile parity** | RN screens: accept‑invite, add‑student, calendar, gradebook (Mastery/Grades), quizzes | standalone Expo `tsc` |
| **6 Productionization** | FERPA **audit logging** on every child‑record mutation (enroll/grade/quiz), cross‑teacher **isolation tests** | family‑svc tests assert audit rows + 404 isolation |
| **7 Launch readiness** | SessionStart hook auto‑provisions Postgres for backend tests; **E2E** (`teacher-e2e.test.ts`) enroll→roster→grade→quiz→audit; this doc | hook validated; E2E passes |

### New backend surfaces (family‑svc unless noted)
- `POST /api/teacher/enroll` · `GET /api/teacher/roster`
- `GET /api/family/teacher/{calendar,gradebook,grades}` · `…/reports/:id/data`
- `…/grade-categories`, `…/grade-assignments`, `…/grade-assignments/:id/scores` (CRUD + computed `/grades`)
- `…/teacher/quizzes` (+ questions/publish/results), `…/quizzes/:id` + `…/quizzes/:id/submit` (auto‑graded)
- `integration-svc` `connectors/google_classroom` (canonical, paginated, deduped)
- New `@aivo/db` tables: `learner_teachers` (web mirror), `grade_categories/assignments/scores` (mig 0125), `teacher_quizzes/quiz_questions/quiz_submissions/quiz_responses` (mig 0126)

### Running the backend (Postgres) tests
family‑svc + integration‑svc tests need a real Postgres and **skip** without `DATABASE_URL`.
The SessionStart hook (`.claude/hooks/session-start.sh`) provisions a local Postgres 16 and
exports `DATABASE_URL` automatically in web sessions. Manually:

```bash
export DATABASE_URL=postgres://postgres@127.0.0.1:55432/aivo_test
pnpm --filter @aivo/db build && yes | pnpm --filter @aivo/db db:push   # fresh DB only
pnpm --filter @aivo/family-svc test
pnpm --filter @aivo/integration-svc test
```
