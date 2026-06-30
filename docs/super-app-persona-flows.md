# Super-app persona flows

How each persona uses the Aivo super-app (`apps/mobile`), and how it maps to web.
The super-app is a first-class client of the **same** backend: it imports web's
`@/lib/api` data layer verbatim, so endpoints, RBAC, tenant scoping, seats,
invitations, curriculum and audit are identical. See
[parity matrix](./super-app-web-parity-matrix.md).

## Shell, roles, and tenant selection

- `App.tsx` is a role-gated shell. After sign-in, `AppContext` holds the active
  role and routes to the learner shell or the adult shell
  (parent/caregiver/teacher/therapist), phone or tablet layout.
- **Today**: one role per session. A user with multiple roles (e.g. parent *and*
  therapist) or who needs to jump between learner tenants signs in to one context.
- **Planned (P0)**: a post-login **role + learner-tenant switcher** grouped by
  context — "My children", "Learners I teach", "Learners I support", "Learners I
  care for" — with the active tenant re-validated server-side on every call.

## Learner

1. Open app → pick profile → **PIN** (`PinGate` → `auth.pinLogin`) →
   `/api/bff/identity/.../pin-login` mints a tenant-scoped session.
2. Land in the learner's own experience (`LearnerHome`); access is limited to that
   learner's brain/curriculum/progress (server-enforced).
3. If baseline is incomplete → continue in `Onboarding`/`Assessment`; completion
   updates the same backend state web uses and provisions the PIN.
4. Tutor sessions (`TutorStage`), homework, calm, rewards.

## Parent

1. Sign in → `ParentHome` lists owned learners (+ accepted-access learners).
2. Subscription/seat state in `Billing` (same entitlement API as web).
3. Provision a learner via `Onboarding` (plan-limited); enter location → curriculum
   resolves server-side.
4. Manage the care team in `CareTeam`: invite teacher/caregiver/therapist, see
   pending/accepted, remind, remove — seat-enforced.
5. **Gap**: view/regenerate a learner's PIN (P1) and calendar (placeholder).

## Caregiver

1. Receive an invite → open `/accept-invite` (today via web link; **P0** deep
   link) → `AcceptInvite` validates against the verified email.
2. `CaregiverHome` shows only granted learners (scoped); `GuardianProgress` for
   scoped progress; `Assessment` to complete the invited-assessor instrument.
3. Caregiver scope ≤ parent: no billing, no PIN regen, no inviting others unless
   explicitly granted (enforced server-side). Secondary tabs are placeholders.

## Teacher

1. Sign in → `TeacherHome` shows the caseload/roster.
2. **Provision** a learner. **Gap (P0)**: mobile currently uses the legacy
   `enrollLearner` quick-add (creates learner + parent invite, no
   guardian-assessment onboarding / curriculum). Target: the same flow web uses —
   guardian onboarding invite + curriculum resolution + caseload **and** classroom
   enrollment — so the provisioned learner reaches the parent assessment.
3. Gradebook/IEP/quizzes/syllabus are real; learner drill-in via `LearnerDetail`.
4. **Gap (P1)**: invite parent/caregiver/therapist from mobile (reuse `CareTeam`).

## Therapist

1. Sign in → `TherapistHome` shows assigned learners (caseload).
2. Goals (`TherapistGoals`) and sessions (`TherapistSessions`) are real;
   assessment summaries via `LearnerDetail`.
3. **Gaps**: session-notes write (P1), invite collaborators (P1), access view.

## Onboarding (new-account acceptance)

Two acceptance surfaces on mobile, mirroring web:

- **Password-based (new account)** — staff and school/NGO-provisioned **guardians**
  who have no account. The deep link / Login probes `previewInvite` (BFF →
  identity); a recognised token shows `WelcomeAccept` (set password →
  `acceptInviteWithPassword` → session established). A **guardian** is then routed
  into `Onboarding` for their provisioned child starting at the **assessment**
  phase (`AppContext.acceptPasswordInvite` → screen `onboarding` with the learner
  in `detail`); staff land on their role home.
- **Collaboration (existing account)** — an already-signed-in caregiver/teacher/
  therapist accepts via `AcceptInvite` (matches their verified email), then runs
  the shared assessment.

Parent onboarding on mobile: `Onboarding` = add learner → **assessment**
(`AssessmentForm`, the shared `@/lib/assessment/instrument`) → brain review +
approve → PIN.

> **Known gap (tracked):** the learner **baseline / discovery quiz** step that
> web runs between the assessment and brain review (`/onboarding/baseline-adaptive`)
> is **not** yet on mobile — the adaptive baseline is a web server-action surface
> not exposed in the shared `@/lib/api` client, so a faithful port needs that API
> surfaced first (rather than fabricating a quiz). Mobile-onboarded learners
> otherwise complete assessment → brain → PIN; they show as "pending baseline" on
> web until the baseline is run.

## Invitation directions (parity with web)

Parent→teacher/therapist/caregiver, teacher→parent/caregiver/therapist,
therapist→parent/teacher/caregiver — all run through the shared family-svc
collaboration / access-grant + identity invite APIs. The super-app reaches them
through the **same** `api.*` calls; the only mobile-specific work is the
**acceptance deep link** and the missing teacher/therapist invite UIs.
