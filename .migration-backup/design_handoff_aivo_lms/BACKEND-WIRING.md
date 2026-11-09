# AIVO Parent — Design ↔ Code Wiring Notes

How each screen in this design maps to the real `apps/web-v2` codebase, and what backend is needed where the design goes beyond what exists. Principle: **the design leads; the code wires into it.**

---

## ParentApp.dc.html — Dashboard (`/parent/home`)
Renders `ParentHomeView`. Wire each tile to a real repo call:

| Tile | Source (lib/db/repos) |
|---|---|
| Snapshot streak + week dots | `getLearnerEngagement` (`currentStreakDays`) + `listLessonRunsForLearner` (completed-by-UTC-day) |
| Today at a glance metrics | `listLessonRunsForLearner`, `getMasteryMap` (`skillMasteries`), engagement |
| IEP reports card | `getIEPForLearner` → `acceptedAccommodations`, `confirmedAt`; mastery % from `getMasteryMap`; KPI deltas via `lib/analytics/trend-compute` |
| Next session / Upcoming | `listLessonRunsForLearner` (ready/in_progress) + `listActiveAssignmentsForLearner` |
| Learner switcher | `listLearnersForParent(userId, tenantId)` (parent-scoped — access control implicit) |

### Live updates feed — **build the backend**
The feed mirrors `lib/use-live-refresh.ts` (visibility-aware polling, in-flight guard). Today it ticks client-side.
- **Now:** poll a BFF endpoint e.g. `GET /api/parent/activity?learnerId=` returning recent `lesson_run`, `mastery_snapshot`, `message`, `consent`, `team` events (newest first), cursor-paged.
- **Next:** upgrade the single hook to the SSE/WebSocket fan-out (`lib/realtime`) — every consumer upgrades at once. Event envelope: `{ id, kind, text, occurredAt, learnerId }`.
- **Design-only** (note for backend): "Download PDF" on IEP reports needs a report-render job (see Reports).

---

## ParentAssessment.dc.html — Parent assessment (`/parent/learners/[id]/assessment`)
Faithful to the real wizard. Sections map 1:1 to `lib/validators/parent-assessment` (`AssessmentSectionId`): `basics, strengths, grade_subject, reading, math, attention, communication, sensory, accommodations, goals, motivation` (+ `background, learning_profile, homework, frustration, pace, concerns` in the full code form).
- Persistence: `getOrCreateParentAssessment` + `patchParentAssessmentSection(learnerId, tenantId, sectionId, data)` per step (server action). The "All changes saved" chip = the real autosave (`assessment-autosave.tsx`).
- Each save calls `refreshLearnerReadiness` → drives the home setup track + `submitted` → baseline.
- Access: gate with `parentCanAccessLearner`; `audit("parent_assessment.section.patch")`.
- **Design-only:** AI suggestion affordance (✨) → `lib/ai/suggestions` (`AISuggestionsToolbar`). Needs the AI suggest endpoint per `FieldType`.
- Option lists (grade/subjects/comfort/breaks/comm/sensory/timeline/accommodations) are copied verbatim from the code page.

## TeamHub.dc.html — Care team (`/parent/learners/[id]/team`)
- Roles `teacher | caregiver | therapist` = `TeamRole` (`lib/db/team-invites`).
- Member stages (Invited → On the team → Contributed) = `MemberContributionStatus` (`status` + `contributed`/`lastContributionAt`), see `lib/collaboration/contribution-status`.
- Actions are real server actions: `remindTeamMemberAction` (rate-limited, surfaces Retry-After), `revokeTeamMemberAction` (confirm step). Invite send → `team/actions.ts`.
- **Design-only:** none — fully backed. Wire the invite form `POST` to the invite action; "Remind" disables after send per rate-limit window.

## AddLearner.dc.html — Add a learner (`/onboarding/learner/new`)
- Fields match `createOnboardingLearnerAction`: `firstName` (required), `grade` band, `hasIep` (yes/no/unsure).
- Stepper = `StepperHeader` (about_you → role → family → consent); this screen is step 2.
- On submit → create learner → route into the assessment (this design links straight to `ParentAssessment.dc.html`).
- **Design-only:** none.

---

## Cross-cutting
- Auth/role gate every page with `requirePageRole(["parent"])`.
- All learner reads are parent-scoped via `listLearnersForParent` / `parentCanAccessLearner` — no cross-parent leakage.
- Tenant white-label vars + support link come from `getTenantBranding`.
## Settings (ParentApp `settings` page)
- **Account sub-nav** — Profile, Family info, Communication, Connected accounts (Google/Microsoft/Clever SSO via `lib/auth` providers), Data export (→ `listDataExportRequestsForUser` + export job), Delete account (→ deletion-request flow). Right rail mirrors `parent/settings/page.tsx` cards.
- **Billing & plan** — plan/status from `getBillingForTenant`; Manage plan (tier change → Stripe subscription update), View invoices (Stripe invoice list), Cancel subscription (set `cancel_at_period_end`, keep access until period end), Reactivate.
- Other tabs: Accessibility (writes `a11y` prefs / sensory-mode), Notifications (channel×category prefs → notifications service), Privacy & data (→ `/parent/privacy`), Team (→ team-invites), Security (password / 2FA / session revocation).

## i18n — wiring the design to translations
Every visible string in these prototypes is the **English source of truth**. To wire i18n:
1. Lift each literal into a `next-intl` message key under the matching namespace (`parent.home_v2`, `parent.reports`, `parent.settings`, `parent.recommendations`, …) — the real pages already define these.
2. Resolve via `getTranslations(ns)` (server) / `useTranslations(ns)` (client) instead of hardcoded text.
3. The top-bar `EN` control is the locale switcher (`components/language-switcher.tsx`) — switching locale re-renders all keyed copy. In this prototype it's a visual stub; making it functional means keying every string + supplying locale catalogs (e.g. `es`).
4. Keep dates/numbers locale-aware via `Intl.*` (the real home already does this for weekday dots and relative times).
- Real pages use `next-intl` keys (`parent.*`); copy here is the English source.
