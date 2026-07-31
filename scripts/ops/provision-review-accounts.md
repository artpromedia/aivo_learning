# App-store review account provisioning

`provision-review-accounts.mts` provisions the working sign-in credentials
Google Play / Apple App Store review requires, inside a **dedicated, isolated
review tenant** (`tenants.settings.seedKey = "app-store-review"`, B2C_FAMILY).
No real learner data is involved and nothing outside that tenant is touched.

## What it creates

| Account | Role | Signs in with |
| --- | --- | --- |
| `testparent@aivolearning.com` | PARENT (family owner) | email + `REVIEW_PASSWORD` |
| `testteacher@aivolearning.com` | TEACHER | email + `REVIEW_PASSWORD` |
| `testtherapist@aivolearning.com` | THERAPIST | email + `REVIEW_PASSWORD` |
| `testcaregiver@aivolearning.com` | CAREGIVER | email + `REVIEW_PASSWORD` |
| “Alex Review” | LEARNER | profile pick under the parent + `REVIEW_LEARNER_PIN` (server-verified via `POST /api/auth/pin-login`) |

All five platform review roles (parent, teacher, therapist, caregiver,
learner-via-PIN) exist after one run.

Access wiring uses the platform's real model:

- learner ownership via `learners.parent_id` (+ canonical `learner_parents`
  primary seat, COPPA consent record);
- teacher/therapist visibility via **ACCEPTED** `learner_teachers` /
  `learner_therapists` rows — the exact shape the collaboration
  accept-invite flow writes — plus an explicit `learner_access_grants`
  row (preset `therapist.clinical_full`, 16 permission rows) so clinical
  therapist surfaces pass the deny-by-default policy resolver;
- caregiver visibility via an **ACCEPTED** `learner_caregivers` row (the
  parent caregiver-invite auto-accept shape) plus a
  `learner_access_grants` row (relationship `caregiver`, preset
  `caregiver.full_support`, 23 permission rows);
- Premium entitlement on both reads of
  `@aivo/entitlement-runtime` `loadLearnerPlan`: an `active`
  `learner_plan_assignments` row (`plan_id = premium`) and an ACTIVE
  tenant `subscriptions` row (`plan = premium`, `stripe_status = active`,
  no Stripe objects behind it — reviewers get every feature, but the
  billing screen will show no card/invoices).

All adult emails are marked verified; MFA is off (PARENT/TEACHER/THERAPIST/
CAREGIVER are not MFA-forced roles, and the review tenant does not force MFA). Password hashing mirrors identity-svc
(`argon2.hash` → argon2id); the PIN mirrors `setLearnerPin`
(`argon2.hash(pin, { type: argon2id })`).

## Run

```bash
DATABASE_URL='postgres://…' \
REVIEW_PASSWORD='<shared password, min 12 chars>' \
REVIEW_LEARNER_PIN='7391' \
pnpm exec tsx scripts/ops/provision-review-accounts.mts
```

- `DATABASE_URL` **must be an admin/owner role** (the one migrations run
  as), not `app_runtime` — RLS on `app_runtime` would hide/deny rows.
- `REVIEW_PASSWORD` is required (no default) and refused under 12 chars.
- `REVIEW_LEARNER_PIN` defaults to `7391` (4–6 digits enforced).
- Idempotent: safe to re-run. Re-running converges password hashes to the
  current `REVIEW_PASSWORD` (so re-running with a new value **rotates** the
  credentials), resets PIN lockout state, and repairs any drifted row. It
  exits non-zero if any post-provision consistency check fails, or if a
  review email already belongs to a user with a different role.
- Prints a summary table (ids, per-row created/updated/unchanged) and the
  sign-in matrix. Secrets are never printed — only which env vars were
  consumed.

## After review

These are live production credentials while they exist. Rotate
(`REVIEW_PASSWORD='<new>' … provision-review-accounts.mts`) or disable
(`UPDATE users SET deactivated_at = now() WHERE email IN (…)`) once the
store review completes, per security policy.
