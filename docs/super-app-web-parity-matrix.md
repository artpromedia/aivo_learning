---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Super-app ↔ web parity matrix

Audit of the Aivo **super-app** (`apps/mobile`, Expo 52 / React Native 0.76) against
the **web** persona experiences (`apps/web`) for the five in-scope personas:
**learner, parent, caregiver, teacher, therapist**.

Scope note: district/school/nonprofit/**platform admin** consoles are a deliberate
**web-only control plane** (`/platform/*`, `/admin/district/*`, `/admin/school/*`)
and are **not** super-app personas — they are out of scope for this matrix.

## How parity actually works here (important)

- **One API contract, not two.** `apps/mobile` imports web's data layer verbatim
  via the `@/*` tsconfig path alias (`apps/mobile/src/shared.ts` →
  `export * as api from "@/lib/api"`). Every `api.*` call is the **same function**
  web calls, hitting the **same backend** through the same `viaService` transport.
  So endpoint/contract/permission parity is structural, not reimplemented.
- **Auth is real.** Mobile signs in via `POST /api/auth/token` (email/password)
  and `POST /api/bff/identity/api/auth/pin-login` (learner PIN), stores the bearer
  token in `expo-secure-store`, and injects `Authorization: Bearer …` into every
  shared `api.*` call (`apps/mobile/src/auth.ts`).
- **Backend authority is shared.** RBAC, tenant scoping, seat/entitlement rules,
  invitation validation, curriculum resolution and audit all run server-side; the
  client cannot escalate. The same guarantees that hold for web hold for mobile.
- **Four release gates enforce structural parity**:
  `check-mobile-web-parity`, `check-mobile-role-audit`, `check-mobile-parity-strict`,
  `check-ux-parity` — routes ⇆ `apps/mobile/src/routeParity.ts` ⇆ `App.tsx`
  components ⇆ visible copy ⇆ read-shaped API calls. Currently green (23/23 in the
  release gate).

What the gates do **not** prove: that every mapped screen calls live data (some
render shared types with fixtures until a `*_SVC_URL` is configured — same
fixture-fallback behavior as web), nor mobile-specific native infra (deep links,
push) — those need a device/native build.

¹ Native verification caveat: deep links and push touch native config + an
optional native module, so they're verified by **review + on-build steps**
(see [mobile-deep-linking](./mobile-deep-linking.md),
[mobile-notifications](./mobile-notifications.md)), not the static gates. The
mobile RN/Expo deps are not linked in CI here, so `tsc` can't run on mobile —
the parity gate suite remains the in-repo bar.

## Legend

✅ Real, wired to the shared API · 🟡 Partial / placeholder (`StandardPage` or
mock) · ❌ Missing · ➖ N/A · 🔗 Backend shared via `@/lib/api`

## Cross-cutting infrastructure

| Capability | Web | Super-app | Backend | Status | Notes |
|---|---|---|---|---|---|
| Email/password auth | ✅ | ✅ `auth.ts signIn` | 🔗 `/api/auth/token` | ✅ | SecureStore + Bearer injection |
| Learner PIN login | ✅ | ✅ `auth.ts pinLogin`, `PinGate` | 🔗 `/api/bff/identity/.../pin-login` | ✅ | Rate-limit/404/401 handled |
| Shared API client | ✅ | ✅ `@/lib/api` via alias | 🔗 | ✅ | No duplicated business logic |
| Shared types | ✅ | ✅ `@/lib/contracts/types` | ➖ | ✅ | |
| Tenant/learner switcher | ✅ (role homes) | ✅ | 🔗 | ✅ | Role switcher + caregiver active-learner picker; backend re-scopes per learner |
| Role switching (multi-role user) | ✅ | ✅ `RoleSwitcher` (ADR 0020 `x-aivo-active-role`) | 🔗 | ✅ | Active-role header; server re-validates vs token `availableRoles`; no re-auth |
| Invitation **deep links** | ✅ (`/accept-invite`) | ✅ `linking.ts` + `App.tsx` handler | 🔗 | ✅¹ | `aivo://accept-invite?token` + universal/app links route to the invite surface |
| Push notifications | ➖ (email/in-app) | 🟡 client done (`push.ts`) | ✅ register + **event emission** (`in-app-notify` → `pushToUser`) | 🟡¹ | Backend complete — events fan out to devices (no-op without tokens); remaining is ops only (dep + APNs/FCM creds + native build) |
| In-app notifications center | ✅ | ✅ parent + caregiver | 🔗 `listNotifications` | ✅ | |
| Secure token storage | ➖ (httpOnly cookie) | ✅ `expo-secure-store` | ➖ | ✅ | |
| Accessibility | ✅ | ✅ | ➖ | ✅ | controls have role+label; data screens have loading/empty/error; status conveyed by text, not colour alone |
| Offline / poor-network | partial | ✅ | ➖ | ✅ | `DataState` gives loading/empty/error+retry on every data screen; no sensitive mutation queued offline (api error envelope surfaces failures) |
| Automated tests | ✅ vitest + node:test | 🟡 unit+contract (run today) | ➖ | 🟡 | `pnpm --filter @aivo/mobile test` (jwt/linking/contract, 17 green); component/E2E harness committed but dep-gated |

## Learner

| Feature | Web | Super-app | Backend | Status |
|---|---|---|---|---|
| PIN login → correct tenant | ✅ | ✅ `PinGate`/`auth.pinLogin` | 🔗 | ✅ |
| Baseline assessment (adaptive discovery) | ✅ | ✅ `Baseline` (shared `@/lib/api/baseline-new` → assessment-svc) | 🔗 | ✅ |
| Learning session / tutor stage | ✅ | ✅ `TutorStage`, `Tutors` | 🔗 | ✅ |
| Progress / journey | ✅ | ✅ `LearnerHome` | 🔗 | ✅ |
| Rewards / badges | ✅ | ✅ `Rewards`, `Badges` | 🔗 | ✅ |
| Calm / homework / special-needs | ✅ | ✅ | 🔗 | ✅ |
| Cross-tenant isolation | ✅ | ✅ (server-enforced) | 🔗 | ✅ |

**Learner verdict: full parity.**

## Parent

| Feature | Web | Super-app | Backend | Status |
|---|---|---|---|---|
| Subscription / billing state | ✅ | ✅ `Billing` | 🔗 | ✅ |
| My-learners list (multi-tenant) | ✅ | ✅ `ParentHome` | 🔗 | ✅ |
| Create / provision learner | ✅ wizard | ✅ `Onboarding` | 🔗 | ✅ |
| Learner PIN (set at onboarding) | ✅ onboarding | ✅ `Onboarding` | 🔗 | ✅ |
| Invite teacher / caregiver / therapist | ✅ | ✅ `CareTeam` | 🔗 | ✅ |
| View / accept / revoke invitations | ✅ | ✅ `CareTeam`, `AcceptInvite` | 🔗 | ✅ |
| Learner progress / brain / IEP | ✅ | ✅ `LearnerDetail`, `GuardianProgress` | 🔗 | ✅ |
| Calendar | ✅ | 🟡 `StandardPage` | 🔗 | 🟡 |

**Parent verdict: full parity on core flows; calendar is a placeholder. (PIN has
no standalone regen surface on *either* client — set at onboarding — so it is not
a gap.)**

## Caregiver

| Feature | Web | Super-app | Backend | Status |
|---|---|---|---|---|
| Accept invitation (scoped) | ✅ | ✅ `AcceptInvite` | 🔗 | ✅ |
| Assigned learners | ✅ | ✅ `CaregiverHome` | 🔗 | ✅ |
| Scoped progress | ✅ | ✅ `GuardianProgress` | 🔗 | ✅ |
| Complete assessment (invited assessor) | ✅ | ✅ `Assessment` | 🔗 | ✅ |
| Active-learner picker (multi-learner) | ✅ | ✅ `CaregiverHome` chips | 🔗 | ✅ |
| Notifications | ✅ | ✅ `ParentNotifications` | 🔗 `listNotifications` | ✅ |
| Access / permissions view | ✅ | ✅ `CaregiverAccess` | 🔗 `getEffectivePermissions` | ✅ |
| Assignments | ✅ | ✅ `CaregiverAssignments` | 🔗 `listHomework` | ✅ |
| Goals | ✅ | ✅ `CaregiverGoals` | 🔗 `getIEPForLearner` | ✅ |

**Caregiver verdict: full parity — every route is a real, shared-API-backed
screen (no placeholders), with active-learner switching and server-enforced scope.**

## Teacher

| Feature | Web | Super-app | Backend | Status |
|---|---|---|---|---|
| Caseload / roster | ✅ | ✅ `TeacherHome` | 🔗 | ✅ |
| Provision learner | ✅ **wizard** (guardian onboarding + curriculum + classroom) | ✅ `ProvisionLearner` (`api.provisionLearner` + live `previewCurriculum`) | 🔗 | ✅ |
| Gradebook / IEP / quizzes / syllabus | ✅ | ✅ | 🔗 | ✅ |
| Learner progress | ✅ | ✅ `LearnerDetail` | 🔗 | ✅ |
| Invite parent (learner-scoped) | ✅ | ✅ `LearnerDetail` team tab (`api.inviteParent`) | 🔗 | ✅ |
| Calendar | ✅ | ✅ `TeacherCalendar` | 🔗 | ✅ |
| Assignments | ✅ | ✅ `TeacherAssignments` | 🔗 `listGradeAssignments` | ✅ |

**Teacher verdict: roster/gradebook + provisioning parity (mobile now uses the
same `api.provisionLearner` flow — guardian onboarding, curriculum, caseload &
classroom — replacing the legacy quick-enroll); teacher→parent invite now on
mobile (`LearnerDetail` team tab). (Teacher→caregiver/therapist is not a web
teacher feature either, so not a gap.)**

## Therapist

| Feature | Web | Super-app | Backend | Status |
|---|---|---|---|---|
| Assigned learners / caseload | ✅ | ✅ `TherapistHome` | 🔗 | ✅ |
| Goals / support plan | ✅ | ✅ `TherapistGoals` | 🔗 | ✅ |
| Sessions | ✅ | ✅ `TherapistSessions` | 🔗 | ✅ |
| Session notes (write) | ✅ (UI-only) | ✅ `TherapistNotes` (`api.createObservation`) | 🔗 `/api/family/observations` | ✅ |
| Assessment summaries | ✅ | ✅ `LearnerDetail` | 🔗 | ✅ |
| Invite collaborators | 🟡 | ❌ | 🔗 | 🟡 |
| Access/permissions view | ✅ | ✅ `TherapistAccess` | 🔗 `getEffectivePermissions` | ✅ |

**Therapist verdict: caseload/goals/sessions/assessment-summaries/session-notes/
access parity — no placeholders. (Notes persist to family-svc observations,
role-tagged + access-scoped — ahead of web's UI-only notes. Collaborator-invite is
not a confirmed web therapist feature, so not a gap.)**

## Prioritized gap backlog

**P0 — DoD-blocking, cross-cutting**
1. ✅ **DONE — Invitation deep links** — `aivo://accept-invite?token=…` + universal
   /app links (`app.json` associatedDomains/intentFilters) parsed by `linking.ts`
   and routed in `App.tsx` to the invite surface (signed-in → in-shell; signed-out
   → Login invite view). Acceptance re-validated server-side. Verify on a build per
   [mobile-deep-linking.md](./mobile-deep-linking.md).
2. ✅ **DONE — Teacher provisioning parity** — mobile `teacher/learners/provision`
   is now the real `ProvisionLearner` screen calling the shared
   `api.provisionLearner` (guardian onboarding + curriculum + caseload &
   classroom) with a live `previewCurriculum`; `TeacherHome` "Add learner" routes
   to it and the legacy `enrollLearner` quick-add is retired (parity with web).
3. ✅ **DONE (role half) — Role switcher** — multi-role users switch the active
   role from the adult shell header (`RoleSwitcher`), sending `x-aivo-active-role`
   (ADR 0020); the server re-validates against the token's `availableRoles` and
   re-scopes — no re-auth. The per-learner **active-learner picker** is also done
   for the caregiver context (`CaregiverHome`).

**P1 — persona feature gaps**
4. ✅ **DONE — Teacher → parent invite** on mobile (`LearnerDetail` team tab,
   `api.inviteParent`), matching web's teacher quick action.
5. ✅ **DONE — Therapist session notes.** `TherapistNotes` lists + writes notes via
   new shared `api.listObservations` / `api.createObservation` →
   `/api/family/observations` (role-tagged, `verifyLearnerAccess`-scoped). The web
   therapist notes page is UI-only, so this also gives web a real backend to adopt.
6. ✅ **DONE — Placeholder tabs all closed (0 `StandardPage` in routeParity).**
   All 8 now real, shared-API-backed screens: teacher `calendar`/`assignments`
   (`TeacherAssignments` → `listGradeAssignments`), caregiver `notifications`/
   `access` (`CaregiverAccess` → `getEffectivePermissions`)/`assignments`
   (`listHomework`)/`goals` (`getIEPForLearner`), therapist `notes`/`access`. Each
   wired into `nav.ts` for reachability (en `mobile.nav.access`/`assignments` keys
   added across all 10 locales to keep the i18n backlog from regressing).

> Re-audit corrections (this pass): "parent PIN view/regenerate" and
> "teacher→caregiver/therapist invite" were **removed** as gaps — neither is a
> feature on web either (PIN is set at onboarding on both clients; web teachers
> only invite parents), so building them on mobile would be reverse-divergence,
> not parity.

**P2 — reliability & infra**
8. 🟡 **Push notifications — client wired to the existing comms backend
   (disabled-by-default).** `push.ts` registers the native token with
   `POST /api/comms/devices` (de-registers on logout) and tap→deep-link routing is
   in. Enablement is a one-step add of the `expo-notifications` dep + `app.json`
   plugin (left out here to avoid `pnpm-lock.yaml` drift — the package didn't
   resolve through this env's registry proxy) + a native build. Remaining ops:
   APNs/FCM credentials + emitting push on the documented events.
   (`mobile-notifications.md`)
9. **Mobile test harness** (jest-expo + RN Testing Library) + API contract tests
   shared with web.
10. Offline/stale-data marking; complete error/empty-state parity.

## Definition-of-done tracking

This matrix is the source of truth. A persona row is "done" when its features are
✅, the deep-link + switcher cross-cutting items are ✅, and the QA checklist
(`super-app-qa-checklist.md`) passes for that persona. Current overall state:
**learner ✅; parent, caregiver, therapist near-parity with named gaps; teacher has
a provisioning divergence to close; deep links + push + switcher are the
cross-cutting blockers.**
