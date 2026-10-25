# Lead fix: learner access grants honour their time window

Found by B02. `resolveLearnerAccess` (`packages/db/src/learner-access.ts`) admitted any `learner_access_grants` row with `status = 'ACCEPTED'`, so a grant past `expires_at` (or before `effective_at`) still conferred teacher, therapist or caregiver access in every service using the shared resolver (engagement-svc after B02, learning/homework/problem-session after B03, recommendation, reports, brain reads).

Changed: the grant query also requires `effective_at <= now()` and `expires_at IS NULL OR expires_at > now()`.

Tests: `packages/db/src/__tests__/learner-access-grant-window.db.test.ts` (4, live Postgres): open-ended grant and unexpired grant allow; expired and not-yet-effective grants deny. Both deny cases fail on the old code. `packages/db` vitest 172 passed / 33 skipped (one file needs a Docker runtime unavailable in this environment); `tsc --noEmit` clean; engagement-svc 40/40.

Contract: no shape change. Callers with expired grants now get their service's denial.
