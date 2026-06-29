# Core flows

## Parent subscription onboarding

1. Parent signs up / signs in (`apps/web` → identity-svc).
2. Parent subscribes via Stripe checkout.
3. Stripe webhook (`billing-svc` `/api/billing/webhooks/stripe`) on
   `checkout.session.completed` / `customer.subscription.created` writes the
   subscription row **and enqueues the confirmation email** (idempotent on the
   Stripe subscription id).
4. The billing outbox drains to comms-svc, which writes a parent in-app
   notification and sends the **subscription confirmation** email via the durable
   email outbox.
5. Parent creates learners (plan-limited), enters location → curriculum resolves.
6. Learner completes baseline → PIN provisioned → learner can log in.

The confirmation email is visible + resendable in `/platform/emails`.

## Learner PIN login (§5)

- PIN credentials are stored in identity-svc `learner_pin_credentials` (argon2 +
  per-account lockout) — the **single authoritative store**.
- `apps/web` `signInLearner` verifies against identity-svc first
  (`POST /api/auth/internal/learner-pin-login` — learner-id + PIN, no parent
  context), mints a tenant-scoped learner session, and lands the learner in
  their own experience. It falls back to the in-process scrypt hash only when
  identity-svc is unconfigured (local dev) or for a pre-consolidation PIN
  (migration bridge), and re-hashes scrypt→argon2 on next login.
- A web-side brute-force guard (5 fails / 10 min / 15-min lock) backs up
  identity-svc's authoritative lockout.
- Legacy PINs migrate via `pnpm --filter @aivo/db run db:seed`-adjacent backfill:
  `apps/web/scripts/backfill-learner-pins.ts` (`--commit`).

Guarantees (tested): per-child PINs, wrong PIN rejected, **cross-learner PIN
rejected**, disabled/unset → denied, regenerated PIN invalidates the old one,
failed login audited without leaking secrets.

## Bidirectional invitations (§10)

Both directions use token-hashed, single-use, time-limited (72h), revocable
invites scoped to a learner + email; tokens are never stored or logged in
plaintext.

- **Parent → teacher**: `family-svc` learner-team routes
  (`POST /api/learners/:id/team/teachers/invite`, `…/resend`, `…/cancel`).
  Seat-enforced via `@aivo/billing-entitlements`.
- **Teacher → parent**: `family-svc` collaboration routes
  (`POST /api/family/collaboration/invite-parent`, `…/accept-invite`,
  `…/decline-invite`).

Handled: expired, already-accepted, revoked, wrong-email, duplicate, existing vs
new user accept. A teacher who accepts a single-learner invite cannot see the
parent's other children unless separately invited.

## Curriculum by location (§11)

### Resolution

On learner create/update, `identity-svc` calls `lookupCurriculumAsync({ zipCode,
country, region, districtId })`, which resolves in priority order:

1. ZIP → NCES district (DB) → 2. ZIP → major-district map → 3. country →
curriculum-svc authoritative resolver → 4. country → static intl map →
5. default (country framework or US CCSS).

The resolved `districtId`, `districtName`, `curriculumFramework`, and
`curriculumAlignment` are persisted on the learner row (and drive the brain).

### Mappings (admin)

Platform admins manage jurisdictions in `/platform/curriculum-mappings`
(admin-svc proxies CRUD + preview to curriculum-svc and triggers a catalogue
reload). **Writes persist + drive resolution only when curriculum-svc runs with
`CURRICULUM_PERSISTENCE=postgres`** (the console shows a banner; otherwise
authoring is 503 in snapshot mode). "Preview" dry-runs resolution for a given
location.

### Manual override

`PATCH /api/users/learners/:id/curriculum` (DISTRICT_ADMIN/PLATFORM_ADMIN +
tenant scope) sets `curriculumSource: "manual_override"` with a required reason,
audited (`LEARNER_CURRICULUM_OVERRIDDEN`) with before/after.

## Provisioning flows (§12)

- **Family**: parent subscription (above).
- **District / nonprofit / foundation**: platform `/platform/provision` wizard →
  tenant + seats + first-admin invite; admin then CSV-imports schools/teachers,
  teachers/admins provision learners; location resolves curriculum; PIN; login.
- **Teacher**: created via the teacher CSV invite or individual staff invite;
  once accepted, can provision learners where role/seats allow.

### Who provisions whom (§24)

| Actor | Provisions | Where |
|---|---|---|
| District admin | **staff** (school admins, SPED leads, teachers, therapists, caregivers) + learners | `/admin/district/staff` (Invite staff), `/admin/district/learners/provision` |
| School admin | **teachers** + learners (own school) | `/admin/school/staff` (Invite teacher), `/admin/school/learners/provision` |
| Teacher | **learners** (own school, auto-joins caseload) | `/teacher/learners/provision` |

Staff invites are single-use token-hashed invites (`POST /api/district/staff`,
`POST /api/school/teachers`) emailed with a role-appropriate template; the
recipient sets a password at `/accept-invite` to create the account. Full
coverage — roles, lifecycle, the two invite systems, and acceptance — is in
[Staff & collaborator invitations](./staff-invites.md). Learner provisioning uses
the shared wizard below.

### School / NGO learner provisioning + guardian onboarding (§24)

A teacher, school admin, or district admin provisions a child on a guardian's
behalf via the shared learner wizard (learner → guardian → teacher → school &
location → review). School admins and teachers provision into their own school
(resolved server-side); the location step shows a **live curriculum preview**
from the same resolver create-learner runs. On confirm, identity-svc `POST /api/users/learners` (admin
actor) atomically:

1. Creates the canonical learner under the admin's tenant — **seat-enforced**,
   **curriculum-resolved** from the location, school-stamped.
2. Creates/links a **PENDING guardian** PARENT user as the learner's parent.
3. Issues a single-use **guardian onboarding invite**
   (`district_admin_invites`, role `PARENT`, carrying `learner_id`) emailed via
   the durable comms `parent-invite` template.
4. Optionally links a **teacher** to the caseload (`learner_teachers`,
   `source=district`) — accepted immediately if they already have an account,
   otherwise a single-use invite the family-svc collaboration flow accepts.

When the **actor is a teacher**, they auto-join the learner's caseload (no
self-invite) **and** the learner is enrolled in the teacher's classroom
(find-or-create `classrooms` + `classroom_enrollments`, idempotent) — so
classroom-scoped surfaces (gradebook-by-class, classroom quizzes, class
analytics) include the learner. This is parity with the legacy quick-enroll path,
which is now retired on web in favour of this single wizard.

**Live curriculum preview.** The wizard's location step calls the read-only
`GET /api/curriculum/lookup` (identity-svc) — the *same* resolver
`create-learner` runs — debounced as the ZIP/country changes, and shows the
matched framework + district before you submit. Because it's the same resolver,
the preview is exactly what gets persisted; with no location it falls back to the
country default. The resolved framework is shown again on the result screen.

The guardian clicks the email link → `/accept-invite?token=…` detects the
identity invite and renders a **set-password** surface (no prior sign-in). On
accept the pending account is **activated** and the response routes the guardian
into **`/onboarding/assessment?learnerId=…`** → parent assessment →
`/onboarding/baseline-adaptive` (helps the child complete the learner baseline)
→ brain review → PIN. Every linkage step is fail-soft: a delivery failure never
rolls back a provisioned learner, and the invite row persists for resend.

Acceptance routing for collaborators: an accepted **caregiver** gets a "Complete
assessment" link (shown only for `ACCEPTED` grants) to the shared invited-assessor
instrument (`/assessment/[learnerId]`); the same instrument serves invited
teachers and therapists. Access is enforced server-side by `canAssess` — parents
and caregivers must be on the learner's guardian list, staff must be tenant-scoped
— and answers are stored keyed by respondent role for multi-rater input. Parents
reach the same instrument through `/onboarding/assessment`.

**Caregiver & therapist provisioning** rides the family-svc collaboration /
access-grant routes (parent-initiated, and district-initiated for therapists via
caseload assignment), not the identity staff-invite path. The detailed RBAC,
permission catalogue, and authorization model live in
[`docs/caregiver-therapist/`](../caregiver-therapist/00-overview.md); the
invitation lifecycle is summarized in
[Staff & collaborator invitations](./staff-invites.md).
