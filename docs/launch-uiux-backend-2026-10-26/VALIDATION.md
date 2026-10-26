# Backend verification and release boundary

Base: a204f3aa89726f9e92ff0acbeda6903ad4e97488 on
claude/relaxed-ptolemy-675l8d. Backend branch:
codex/dashboard-backend-a204f3a. Verification date: 26 October 2026.

## Changes

- Role tasks have optional authorized learner scope and per-kind live-keyset
  continuation. Completeness is explicit; a bounded preview cannot assert an
  exact total. Timestamp and timestamptz ordering uses epoch milliseconds and
  a unique ID tie-breaker. Assignment cursors bind the resolved civil day.
- A shared task action manifest replaces fictitious native component names.
  It records missing frontend routes and record consumers explicitly.
- Exact submission read and pending-only review use current quiz ownership,
  tenant and learner authorization, version preconditions, idempotency,
  transactional audit and bounded teacher-supplied scores. Normal automatic
  grading remains unchanged.
- Care evidence now has a durable family-owned supports-only record and
  receipt. The native/browser adapter and forwarding route use the current
  authentication and deadline behavior. It writes no mastery, profile, IEP,
  clinical note or adaptive-plan side effects.
- Migration 0351 includes schema, immutable-update trigger, tenant RLS,
  journal registration, destructive rollback export registration and down SQL.
  Parent export and the existing canonical DSAR export/erase owner include
  this data class.

## Executed checks

| Check | Result |
|---|---|
| Focused real PostgreSQL/HTTP service suites, including existing quiz/task regressions | 61 passed, zero failed/skipped |
| Shared role-task action, existing contract and pagination tests | 34 passed |
| Shared web/native submission/care adapters and care forwarding tests, repository-locked Vitest 2.1.9 | 27 passed |
| Learner lifecycle inventory/schema classification test | 1 passed |
| Down-migration coverage gate | Passed: all 369 migrations have a down file |
| Family service TypeScript, DB package TypeScript and role-task package TypeScript | Passed |
| Family OpenAPI coverage gate | Passed: 237/302 routes have response schemas; 65 uncovered matches the existing baseline |

The 123 focused tests are unique runner test counts, including nested
node:test cases. Targeted reruns after the final changes are not added to
that total. This is not a full monorepo test-suite or deployed-journey claim.

The service suites executed with the complete migration chain and required
database certification. Negative cases cover foreign/ended/narrowed grants,
actor/scope-bound cursors, filtered empty continuation, equal timestamps,
PostgreSQL microseconds, non-UTC timestamptz ordering, concurrent retry,
idempotency mismatch, stale grading versions and audit-failure rollback.
Production-like RLS checks used app_runtime as a non-owner, non-superuser,
non-bypassing role. Those checks caught and fixed unscoped submission/name
hydration and nested tenant-context restoration on care evidence.

Care-specific tests also exercised parent export, canonical DSAR export and
erasure, denial of a wrong tenant, immutability, and actual down/reapply of
0351 in a disposable database. These checks are included in the 61, not
counted again.

The local environment used isolated PostgreSQL 18.3. Its sandbox maps only
UID 0, so a scratch-only process identity shim was needed to launch the
database. The shim did not alter SQL, product source, policies or test
assertions and is not part of this change. Normal CI should rerun these
checks with standard nonroot PostgreSQL. No external/customer database was
used.

## Reproduction in a normal configured checkout

Build the changed shared packages and their existing dependency graph, then
provide DATABASE_URL for a disposable migrated database and an explicit
AIVO_RLS_RUNTIME_DATABASE_URL using the non-bypassing app_runtime role.
Run from services/family-svc with AIVO_REQUIRE_DB_CERTIFICATION=1:

    node --import tsx --test --test-concurrency=1 --test-force-exit \
      test/role-tasks.test.ts test/role-task-http.test.ts \
      test/role-task-pagination.test.ts test/role-task-microseconds.test.ts \
      test/teacher-quiz-submission-review.test.ts \
      test/teacher-quiz-review-bff.test.ts test/teacher-quizzes.test.ts \
      test/learner-quizzes.test.ts test/care-support-evidence.test.ts

The care suite deliberately performs a destructive migration down/reapply
check. Use only a disposable test database. The suites must not be pointed
at staging or production customer storage.

## Existing limits retained honestly

The schema inventory check found two pre-existing unclassified learner-key
tables on the integration base: billing_discount_reservations and
lms_passback_attempts. They are now explicitly review_required in the
existing matrix. Populated records block a completed lifecycle
receipt pending the proper owner disposition; this change does not invent
retention/erasure rules or certify those data classes as handled.

The exact teacher-review route cannot reconstruct historical question
versions that were never stored. It labels current authored questions and
refuses obvious incompatible pending records. See the submission-review
handoff for its recovery contract.

Frontend routes, exhaustive primary-card presentation, task-center overflow,
native record consumers, accessible confirmation/navigation work, device
captures and deployed end-to-end journeys remain Devin's work. Do not deploy
this branch alone as proof of dashboard launch readiness. Apply 0351 through
the existing controlled migration path when the combined release is ready;
rollback exports the new support table before dropping it.
