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

Parent onboarding on mobile (full parity): `Onboarding` = add learner →
**assessment** (`AssessmentForm`, shared `@/lib/assessment/instrument`) →
**baseline** (`Baseline`, the server-authoritative adaptive discovery) → brain
review + approve → PIN. The guardian hand-off resumes this same flow at the
assessment phase for their provisioned child.

The **adaptive baseline** uses the shared `@/lib/api/baseline-new` client
(`start`/`respond`/`finalize` → assessment-svc via the BFF) — the exact client
web's `/onboarding/baseline-adaptive` uses. The mobile runner sends only a raw
choice; the server owns the item bank, adapts each next item, and finalizes θ
placement (which feeds the learner's brain). If assessment-svc is unavailable the
runner degrades to "continue for now" so onboarding is never blocked.

## Invitation directions (parity with web)

Parent→teacher/therapist/caregiver, teacher→parent/caregiver/therapist,
therapist→parent/teacher/caregiver — all run through the shared family-svc
collaboration / access-grant + identity invite APIs. The super-app reaches them
through the **same** `api.*` calls; the only mobile-specific work is the
**acceptance deep link** and the missing teacher/therapist invite UIs.
