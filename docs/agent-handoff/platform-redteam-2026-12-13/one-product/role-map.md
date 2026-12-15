# Role and route map (D15 Phase A.1)

**Author:** Devin
**Branch:** `integration/platform-redteam-2026-12-13`
**Sources verified:**
- `packages/db/src/schema/enums.ts:3-52` (`user_role` enum — 25 roles)
- `services/identity-svc/src/lib/provisionable-roles.ts` (10 district-provisionable roles)
- `apps/web/src/lib/auth/identity.ts` (`ROLE_MAP`, `mapIdentityRoleStrict`)
- `apps/web/src/lib/auth/roles.ts` (`roleHome`, `roleHomeAdmitsRole`, `roleSettings`)
- `apps/web/src/server/core/rbac.ts:79-109` (`ROLE_PERMS`)
- `apps/web/src/lib/admin/access.ts` (`ADMIN_ROLES`, `SCHOOL_CONSOLE_ROLES`, `DISTRICT_CONSOLE_ROLES`)
- `apps/web/src/lib/iep/workspaceAccess.ts` (`IEP_WORKSPACE_ROLES`)
- `apps/web/src/app/**/layout.tsx` (`requireRole` gates)
- `apps/mobile/App.tsx`, `apps/mobile/src/screens/WorkspaceHandoff.tsx`, `apps/mobile/src/routeParity.ts`
- `design_handoff_aivo_studio_v15/Prototype/adult/permissions.csv`

---

## 1. Every `identity-svc` role: web, mobile, and layout admission

| `identity-svc` role | Web `Role` (`ROLE_MAP`) | Web `roleHome` | Layouts that admit it today | Web destinations | Mobile destination (`App.tsx`) |
|---|---|---|---|---|---|
| `PARENT` | `parent` | `/parent/home` | `app/parent/layout.tsx`, `app/onboarding/layout.tsx`, `app/(staff)/layout.tsx`, `app/(iep-workspace)/layout.tsx` | `/parent/*`, `/family/[learnerId]/iep`, `/learners/[learnerId]/iep/*`, `/onboarding/*`, `/assessment/*`, `/profile-review/*` | `ParentApp` (tabs: Home, Learners, Calendar, Messages, Reports, Settings; canonical IEP review `ParentIepReviewCanonical`) |
| `CAREGIVER` | `caregiver` | `/caregiver` | `app/caregiver/layout.tsx` | `/caregiver/*`, `/caregiver/settings` | `CaregiverApp` (Home, Goals, Calendar, Messages, Reports, Settings) |
| `TEACHER` | `teacher` | `/teacher` | `app/teacher/layout.tsx`, `app/(staff)/layout.tsx`, `app/(iep-workspace)/layout.tsx`, `app/discovery/[learnerId]/page.tsx` | `/teacher/*`, `/learners/[learnerId]/iep/*`, `/staff/me/caseload/[learnerId]/brain`, `/providers/me/services`, `/discovery/[learnerId]` | `TeacherApp` (Home, Roster, Calendar, Gradebook, Quizzes, Messages, Reports, IEP import/create, Settings) |
| `THERAPIST` | `therapist` | `/therapist` | `app/therapist/layout.tsx`, `app/(staff)/layout.tsx`, `app/(iep-workspace)/layout.tsx` | `/therapist/*`, `/learners/[learnerId]/iep/*`, `/staff/me/caseload/[learnerId]/brain`, `/providers/me/services` | `TherapistApp` (Home, Caseload, Sessions, Messages, Reports, IEP import/create, Settings) |
| `LEARNER` | `learner` | `/learner` | `app/learner/(app)/layout.tsx` | `/learner/*`, `/family/[learnerId]/transition` (narrow self-scoped read) | `LearnerApp` |
| `DISTRICT_ADMIN` | `district_admin` | `/admin` | `app/admin/layout.tsx`, `app/admin/district/*`, `app/admin/compliance/*`, `app/admin/safety`, `app/admin/continuity/*`, `app/admin/sponsor/facilitators`, `app/facilitator/page.tsx` | `/admin/district/*`, `/admin/compliance/*`, `/admin/safety`, `/admin/continuity/*`, `/admin/settings` | `WorkspaceHandoff` (opens `/admin` on web) |
| `NONPROFIT_ADMIN` *(sponsor)* | `district_admin` | `/admin` | Same as `district_admin` (terminology switched via `org.term.*`) | `/admin/district/*`, `/admin/sponsor/facilitators`, `/admin/settings` | `WorkspaceHandoff` (opens `/admin` on web) |
| `FOUNDATION_ADMIN` *(sponsor)* | `district_admin` | `/admin` | Same as `district_admin` (terminology switched via `org.term.*`) | `/admin/district/*`, `/admin/sponsor/facilitators`, `/admin/settings` | `WorkspaceHandoff` (opens `/admin` on web) |
| `COMMUNITY_FACILITATOR` *(sponsor)* | `community_facilitator` | `/facilitator` | `app/facilitator/page.tsx` (`["community_facilitator", "district_admin"]`) | `/facilitator` (cohort check-ins only; zero IEP/billing/brain grants) | `FacilitatorHome` (live cohort check-ins) |
| `SCHOOL_ADMIN` | `school_admin` | `/admin` | `app/admin/layout.tsx`, `app/admin/school/*`, `app/(iep-workspace)/layout.tsx`, `app/discovery/[learnerId]/page.tsx`, `app/admin/compliance/*`, `app/admin/safety`, `app/admin/continuity/*` | `/admin/school/*`, `/learners/[learnerId]/iep/*`, `/discovery/[learnerId]`, `/admin/settings` | `WorkspaceHandoff` (opens `/admin` on web) |
| `SPED_LEAD` | `sped_lead` | `/admin` | `app/admin/layout.tsx`, `app/admin/school/*` (SPED subset), `app/(iep-workspace)/layout.tsx`, `app/discovery/[learnerId]/page.tsx`, `app/admin/compliance`, `app/admin/compliance/transition` | `/admin/school/[schoolId]/sped`, `/learners/[learnerId]/iep/*`, `/discovery/[learnerId]`, `/admin/settings` | `WorkspaceHandoff` (opens `/admin` on web) |
| `COUNSELOR` *(support)* | `counselor` | `/therapist` *(refused → translated not-set-up page after S1)* | `app/(staff)/layout.tsx` ONLY (refused by `app/therapist/layout.tsx` and `app/(iep-workspace)/layout.tsx`) | Deep links under `(staff)` only; home `/therapist` renders `RoleDenied` (no loop after S1) | `WorkspaceHandoff` (unsupported role) |
| `PARAPROFESSIONAL` *(support)* | `paraprofessional` | `/teacher` *(refused → translated not-set-up page after S1)* | `app/(staff)/layout.tsx` ONLY (refused by `app/teacher/layout.tsx` and `app/(iep-workspace)/layout.tsx`) | Deep links under `(staff)` only; home `/teacher` renders `RoleDenied` (no loop after S1) | `WorkspaceHandoff` (unsupported role) |
| `CASE_MANAGER` *(support)* | `case_manager` | `/therapist` *(refused → translated not-set-up page after S1)* | `app/(staff)/layout.tsx` ONLY (refused by `app/therapist/layout.tsx` and `app/(iep-workspace)/layout.tsx`) | Deep links under `(staff)` only; home `/therapist` renders `RoleDenied` (no loop after S1) | `WorkspaceHandoff` (unsupported role) |
| `INTERVENER` *(support)* | *unmapped* (`null`) | `/signin/workspace-not-set-up` *(after S1; no session written)* | None | Translated not-set-up page with sign-in link and support contact | Rejected at sign-in / `WorkspaceHandoff` |
| `SCHOOL_NURSE` *(support)* | *unmapped* (`null`) | `/signin/workspace-not-set-up` *(after S1; no session written)* | None | Translated not-set-up page with sign-in link and support contact | Rejected at sign-in / `WorkspaceHandoff` |
| `PLATFORM_ADMIN` *(internal)* | `platform_admin` | `/platform-handoff` | None in customer app (`PLATFORM_ROLES_NEVER_ALLOWED`) | Control plane `apps/platform-admin` (`admin.aivolearning.com`) | Refused (`platform_surface_required`) |
| `SALES`, `MARKETING`, `CUSTOMER_CARE`, `SUPPORT`, `FINANCE`, `DEVOPS`, `ENGINEERING`, `SECURITY` *(8 internal roles)* | *unmapped* (platform plane) | `/platform-handoff` (when knocking on customer door) | None in customer app | Control plane `apps/platform-admin` (`admin.aivolearning.com`) | Refused (`platform_surface_required`) |

---

## 2. IEP, assessment, and learner-record powers per customer role

Powers key: **R** = read, **P** = propose/input, **E** = edit/author, **A** = approve/activate, **S** = sign/consent, **—** = none.

| Role | Legacy IEP (`/api/iep/*`, `LivingIEP`) | Canonical IEP (`iep-svc`, `/learners/:id/iep`, `/family/:id/iep`) | Assessments (`/assessment/*`, `/discovery/:id`, baseline/intake) | Learner record (`family-svc` mastery, engagement, brain profile) |
|---|---|---|---|---|
| `parent` | **R, S** (`iep:read`, own-learner signature; cannot author goals/accommodations) | **R, P, S** (family overview, consent/refusal, signature, notice receipt, input response) | **R, E** (parent intake/assessment, discovery results approval, brain-clone approval `brain:write`) | **R, A** (full own-learner record, approves recommendations & brain clone) |
| `caregiver` | **R** (`iep:read` in web RBAC, gated by parent grant in `family-svc` / `CaregiverScope`) | **—** (no `/family/:id/iep` or `/learners/:id/iep` route; grant-scoped goals summary only) | **R, P** (if granted: caregiver observation request / preparation invite) | **R** (only categories granted by parent; clinical/IEP require explicit grant) |
| `teacher` | **R, E, S** (`iep:read`, `iep:write`, `progress:write`, `brain:write` — can add/toggle accommodations, log progress, amend, sign) | **R, P, E** (staff workspace; authoring gated by `iep-svc` case-manager/staff capability; `implementation` view) | **R, E** (`/discovery/:id`, baseline/observations, classroom quizzes/gradebook) | **R, P** (class-scoped learners; summary brain projection; cannot read family intake) |
| `therapist` | **R, E, S** (`iep:read`, `iep:write`, `progress:write`, `brain:write` — **same write powers as teacher**, see contradiction IA-14) | **R, P, E** (staff workspace, provider services `/providers/me/services`, discipline goals/sessions) | **R, P, E** (discipline observations & preparation invites when granted) | **R** (caseload-scoped; clinical/sensory only when granted) |
| `school_admin` | **R, E, A, S** (`ALL` in web RBAC) | **R, E, A, S** (school-scoped via `IEP_WORKSPACE_ROLES` and `iep-svc` school authz) | **R** (`/discovery/:id`, school readiness overview) | **R** (school-scoped) |
| `sped_lead` | **R, E, A, S** (`iep:read`, `iep:write`, `progress:write`, `brain:write`, `audit:read`) | **R, E, A, S** (owns school IEP pipeline, case-manager assignment, sign-off) | **R, A** (`/discovery/:id`, district brain approval when no parent on record) | **R** (school-scoped) |
| `district_admin` / `NONPROFIT_ADMIN` / `FOUNDATION_ADMIN` | **R** (only with audited support reason on canonical; `ALL` in web RBAC, deliberately excluded from `IEP_WORKSPACE_ROLES`) | **—** (deliberately excluded from `IEP_WORKSPACE_ROLES`; aggregate compliance only) | **R** (aggregate measurement protocols `/admin/district/measurement`) | **R** (aggregate counts only; no child-level insight contents) |
| `counselor` | **R** (`iep:read` in RBAC; **cannot open `/learners/:id/iep`**, see contradiction IA-14) | **—** (refused by `IEP_WORKSPACE_ROLES`) | **—** (refused by `/therapist` and `/discovery/:id`) | **R** (caseload-scoped in RBAC `progress:read`, `brain:read`, unreachable via home) |
| `paraprofessional` | **—** (no `iep:read` in RBAC; `progress:read`, `brain:read`, `learn:participate`) | **—** (refused by `IEP_WORKSPACE_ROLES`) | **—** (refused by `/teacher`) | **R** (`progress:read`, `brain:read` in RBAC, unreachable via home) |
| `case_manager` | **R, E** (`iep:read`, `iep:write`, `progress:write` in RBAC; **cannot open `/learners/:id/iep`**, see contradiction IA-14) | **—** (refused by `IEP_WORKSPACE_ROLES` despite being the canonical IEP author role!) | **—** (refused by `/therapist` and `/discovery/:id`) | **R** (`progress:read`, `brain:read` in RBAC, unreachable via home) |
| `community_facilitator` | **—** | **—** | **—** | **R** (cohort check-in roster only via `facilitator:*`) |
| `intervener` / `school_nurse` | **—** (unmapped) | **—** (unmapped) | **—** (unmapped) | **—** (unmapped; `@aivo/security` bundles zero permissions) |

---

## 3. Comparison with V2 `permissions.csv`

Comparing `design_handoff_aivo_studio_v15/Prototype/adult/permissions.csv` (Parent, Caregiver, Teacher, Therapist) against current web/service enforcement:

1. **Therapist IEP write power exceeds V2 (`IA-14`, `IA-2`).** `permissions.csv` gives Therapist *"Sees only if granted"* for IEP versions, goals, accommodations, and draft changes — never unilateral editing of the plan in force. Current web RBAC (`apps/web/src/server/core/rbac.ts:81`) grants `therapist` full `iep:write` and `brain:write`, identical to `teacher`.
2. **Caregiver IEP / clinical boundaries.** `permissions.csv` sets Caregiver to *"Never"* for full IEP versions, notices, consent/signatures, and school enrollment, and *"Sees only if granted"* for IEP goals, accommodations, diagnosis, and sensory needs. Current `apps/web/src/server/core/rbac.ts:85` grants `caregiver` `iep:read` at the BFF layer; enforcement relies on `family-svc` grant checks (`C01` authoritative policy denials).
3. **Teacher access to family intake & clinical profile.** `permissions.csv` sets Teacher to *"Never"* for *"Family intake and reported needs"*, *"Reported or documented diagnosis"*, and *"Sensory needs and clinical support profile"* (teachers see only *"how to implement approved supports"*). Web's `/api/team/learners/:id/brain-summary?role=teacher` enforces server-side projection, but legacy `LivingIEP` exposes full PLAAFP and accommodations to any teacher with `iep:read`.
4. **Support-level separation (alone / prompted / shown how).** `permissions.csv` lines 18–20 require all four roles (when granted) to see *"What the learner did alone"*, *"with a prompt"*, and *"was shown how to do"* separately, never counting prompted/modeled work as independent. Current `ParentHomeV2` / progress figures collapse these (tracked in `data-inventory.md` and `proposal-d15-support-level-vocabulary.md`).
5. **School nurse health-check routing.** `permissions.csv` line 84 explicitly notes: *"Learner says they feel sick — Show the request only to routed recipients. A school nurse can be a separate recipient."* Today `SCHOOL_NURSE` has no web route or permission bundle to receive those requests.

---

## 4. Contradictions and orphan routes

### Contradictions
- **IA-14 (Case manager locked out of IEP workspace; therapist over-privileged):** `apps/web/src/server/core/rbac.ts:84` grants `case_manager` `iep:read` + `iep:write`, and `apps/web/src/app/(staff)/layout.tsx:15` admits `case_manager`, `counselor`, and `paraprofessional`. Yet `apps/web/src/lib/iep/workspaceAccess.ts:22` (`IEP_WORKSPACE_ROLES`) admits `["teacher", "therapist", "parent", "school_admin", "sped_lead"]` and **omits `case_manager` and `counselor`**, while granting `therapist` full `iep:write` on legacy IEP routes.
- **IA-15 (Two IEP planes with divergent role gates):** Legacy `/api/iep/*` uses `apps/web/src/server/core/rbac.ts` (`iep:write` for teacher, therapist, case_manager, sped_lead, school_admin, district_admin). Canonical `iep-svc` enforces per-learner case-manager capability and refuses `district_admin` without an audited support reason.
- **ED-1 (Support-role home vs layout mismatch):** `roleHome` routes `paraprofessional → /teacher` and `counselor`, `case_manager → /therapist`, while `app/teacher/layout.tsx` admits only `["teacher"]` and `app/therapist/layout.tsx` admits only `["therapist"]`. Phase 0 S1 broke the refusal loop without changing admission.
- **ED-2 (Provisionable roles unmapped on web):** `services/identity-svc/src/lib/provisionable-roles.ts` allows district admins to invite `INTERVENER` and `SCHOOL_NURSE` (10 roles total), and `identity-svc` emails them via `/api/comms/internal/teacher-invite` (`services/identity-svc/src/routes/district.ts:1420-1421`), but `apps/web/src/lib/auth/identity.ts` has no `ROLE_MAP` entry for either. Phase 0 S1 routes them to the translated `/signin/workspace-not-set-up` page without throwing English errors.
- **Deactivation mismatch in `identity-svc`:** `services/identity-svc/src/routes/district.ts:1795` lists `DEACTIVATABLE_STAFF_ROLES = ["TEACHER", "THERAPIST", "CAREGIVER", "SCHOOL_ADMIN", "SPED_LEAD"]` — omitting `COUNSELOR`, `PARAPROFESSIONAL`, `CASE_MANAGER`, `INTERVENER`, and `SCHOOL_NURSE`, so a district admin can invite those five roles but cannot deactivate them via that endpoint.

### Orphan routes
- **ED-3 (`/teacher/implementation`, `/providers/me/services`, `/staff/me/caseload/[learnerId]/brain`):** Reachable by URL under `(staff)` or `teacher`, but absent from or inconsistently linked in the primary role navigation (`nav-config.ts`).
- **AU-9 (`/account/security`):** Standalone Clerk security page with its own header and no back-link to the role home; Phase 0 S7 mounted `SecurityCenter` inside `/parent/settings?tab=security` for Clerk parent accounts, leaving `/account/security` as an invitation/exchange edge-path surface only.
- **AU-3 (`/signin/district`):** Live legacy identity-svc password page with no V2/Clerk gate; its "Forgot password" link points to `/forgot-password` (which under V2 routes to Clerk recovery). Phase 0 S7 preserved its error state on `/signin/district?error=...`.

---

## 5. Proposals for BRIEF §8 item 7 (support roles)

Nothing below is implemented until the owner answers BRIEF §8 item 7.

| Support role | Recommended option (smallest safe scope) | What changing admission would expose | Alternative if owner wants a dedicated workspace later |
|---|---|---|---|
| `CASE_MANAGER` | **Admit to `IEP_WORKSPACE_ROLES` (`/learners/:id/iep/**`) and give a dedicated caseload home `/caseload` (or scoped `/therapist/caseload` + `/learners/:id/iep`)** — do NOT admit to full `/therapist` clinical notes. | Exposes IEP authoring, draft management, meeting scheduling, PWN, and caseload progress for assigned learners (already granted by `rbac.ts:84` and `iep-svc`). Does **not** expose therapist private discipline notes or teacher class gradebooks. | Keep refused on `/therapist` until a dedicated `/case-manager` shell is built in Phase B. |
| `PARAPROFESSIONAL` | **Admit to a read-only classroom support view (assigned learners' approved classroom accommodations, "how to help during a task", and today's plan)** — do NOT admit to full `/teacher` (which exposes gradebook, unreleased marking, class syllabus, IEP editing, and parent invites). | Exposes approved support instructions and active-session assistance for assigned learners only (`permissions.csv` lines 42–53, 57). Keeps IEP editing, diagnoses, family intake, and gradebook hidden. | Keep on `/signin/workspace-not-set-up` if no paraprofessional read-only view is prioritized for Phase B. |
| `COUNSELOR` | **Admit to read-only caseload overview + IEP summary + non-clinical progress for assigned learners** — do NOT admit to `/therapist` clinical notes or `iep:write`. | Exposes assigned-learner IEP goals/accommodations summary, attendance/activity, and care-team messaging (matching `rbac.ts:82`: `iep:read`, `progress:read`, `brain:read`). Keeps clinical therapy notes, diagnoses without clinical grant, and IEP authoring hidden. | Keep on `/signin/workspace-not-set-up` until a counselor caseload route is added. |
| `INTERVENER` | **Add to `ROLE_MAP` as `intervener` with a narrow, 1:1 learner-scoped read-only view (assigned deafblind learner's communication/access supports, talk-board settings, and co-learning session)** — requires explicit `@aivo/security` least-privilege grant first. | Exposes ONLY the assigned learner's approved access/communication supports and live session assistance. Never exposes class rosters, billing, IEP editing, or other learners. | Keep on `/signin/workspace-not-set-up` (current S1 behavior) and remove from district invite picker until ready. |
| `SCHOOL_NURSE` | **Add to `ROLE_MAP` as `school_nurse` with a narrow health-check inbox only** (per `permissions.csv` line 84: receives *"Learner says they feel sick"* requests routed to the nurse, plus emergency contact/health-support summary if granted). | Exposes ONLY routed health-check requests and acknowledgement/closure for the nurse's assigned school. Never exposes academic gradebooks, IEP authoring, therapy notes, or family billing. | Keep on `/signin/workspace-not-set-up` (current S1 behavior) until health-check routing is wired. |
