# Onboarding Part B: frontend status and backend requests

Frontend for `docs/onboarding/dob-grade-wire-contract.md` (web + mobile).

## Built

- Add learner: day / localized month / year fields in locale order, calendar-safe
  validation (`apps/web/src/lib/onboarding/dob.ts`), grade suggestion with
  Confirm / Change, near-cutoff alternatives, default-rule and district notes,
  a gentle far-grade note, and an exact-grade fallback when the suggestion fails.
- Retry: corrected `dateOfBirth` and ZIP/country are applied to the adopted
  learner through `PUT …/users/learners/:id` (IEP stays in `unappliedCorrections`).
- Child settings: DOB (optional, never prefilled) and exact grade, web and mobile.
- Parent home: one-time card from `needsDateOfBirth` / `needsGradeConfirmation`
  (read from `/api/parent/onboarding-context`), linking to child settings.
- Welcome: `terms` and `guardian_attestation` recorded as two versioned
  confirmations before continuing (`apps/web/src/lib/legal/document-versions.ts`).
- Lesson shell (web + mobile): learner note when `placementDeferral` is present.

## Requests for the backend

1. **Rollover notice localization.** The in-app notification arrives with an
   English `title`/`body` and the frontend only receives `text` + `template`.
   To localize `grade_rollover` / `grade_rollover_at_top`, expose
   `{ learnerName, fromGrade, toGrade, schoolYear }` on the notification read
   (or localize server-side). Until then the notice renders the server text and
   links to `/parent/learners/{id}/edit`.
2. **Guardian attestation version.** The frontend records
   `guardian-attestation-1`; tell us if counsel wants a different identifier.
3. **Parent-facing placement-deferred copy.** No parent read exposes the
   deferral today; a flag on the learner dashboard would let the parent home
   show "lessons begin at the start of the grade while the level check becomes
   available".
4. **Local-store create ignores `Idempotency-Key`.** With identity-svc
   unconfigured (dev/PGlite), `POST /api/parent/learners` inserts a new learner
   for every call, so replaying the same body with the same key creates a
   duplicate. The production path forwards the key to identity-svc, which
   dedupes. The local insert should record the key and return the first
   learner on a same-key, same-body replay (and 409 on a different body), or
   the retry flow can't be exercised locally.
