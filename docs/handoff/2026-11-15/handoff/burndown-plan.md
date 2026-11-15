# Burn-down plan for the code-now items

Repository: artpromedia/AIVO-LEARNING-ENTERPRISE-READY. `deferred.md` was written at main `0005a08a7`; main is now `1a2165876`, which already carries the CI split (`79226bc15`, `520d3e5a6`) and the O39 engineering. Base branch `burn/deferred`. Written 2026-11-15 by the release integration lead; corrected the same day after an independent review.

68 of the 161 open items in `deferred.md` are code-now: engineering can close them with code and tests, and no decision is open. 27 of them are being closed by other agents now and are not planned here:

- comms and safety: X14, X15, X16, X17, X28
- service auth and docs exposure: X8, X9, X10, X11
- identity, admin and audit: X20, X22, X24, X25, X31, X33, X34, X35
- data and family: D1, D2, D4, D9, D10, D11, D12, D14
- CI split, already built on `burn/deferred`: T10, T11

Already fixed on `burn/deferred`, not yet on main:

- X7: `9b3f073af` (the X9 lane) makes every receiver and sender accept or send the public dev fallbacks only when neither `NODE_ENV` nor `ENV` is `production` or `staging` (`isDeployedEnvironment` in `packages/security/src/internal-service-token.ts`). What remains: a pod with `NODE_ENV` unset or an unknown name still counts as local; the helm chart sets `NODE_ENV` in every deployed values file, so this is not reachable on staging or production today.

Moved out of code-now by the review: X12 and P16 are owner decisions (see `decision-sheet.md`). Moved in: X30.

The other 40 are below, in 13 lanes whose files do not overlap. Sizes: small is under 50 changed lines, medium is 50 to about 300, large is more.

## Rules every lane follows

- A changed behaviour gets a test that fails on the old code. No test, assertion, budget or gate is weakened.
- A new suite that needs `DATABASE_URL` is registered in `scripts/ci/db-certification-manifest.json` and `scripts/ci/candidate-evidence-policy.json`, and both self-tests are run. Those two files are shared: each lane appends its own entries and rebases before it commits.
- A lane that needs a migration takes its number from the packages/db owner, because the data and family lane is allocating numbers above 0409 now.
- One commit per item where practical, with the item id in the body.

## Ordering against the lanes already running

| Lane | Starts after | Why |
|---|---|---|
| A ci-gates | nothing: T10 is on main | `79226bc15` and `520d3e5a6` are on main `1a2165876`; the `verify` and `db-certification` loops sit at `.github/workflows/ci.yml` lines 1494 and 1549 there. |
| G assessment-authority | X34 lands | X34 and O25 both edit `services/assessment-svc/src/routes/learner-baseline.ts`. |
| K safety-runtime | the comms and safety lane lands | X13 edits the same safety-queue block in `services/comms-svc/src/routes/notifications.ts` as X14 and X15. |
| L security-shared | the service-auth and identity lanes land | `9b3f073af`, `264e9beb4` and `138771bd9` edit `packages/security`; X19 edits identity-svc and admin-svc call sites that X24 and X25 touch (`87f2e0a40`, `1c9b6b841`). |
| E web-bff, item C6 | the data and family lane lands D10 and D12 | they change the roster the learner profile header reads. |

All other lanes can start now.

## Lanes

### A. ci-gates

Owns `.github/workflows/ci.yml`, `.github/workflows/security.yml`, `.github/workflows/migrations.yml`, `.github/workflows/gitleaks.yml`, `.gitleaks.toml`, `scripts/__tests__/check-branch-protection.test.mjs`, `scripts/ci/` (except `scripts/ci/check-log-pii.mjs`, which lane L owns), `docs/devops/environment-credential-matrix.json`.

| Id | Fix | Size |
|---|---|---|
| T12 | Parse `needs` into a variable before the loop (as `520d3e5a6` does for the shard fan-ins) in the `verify` and `db-certification` fan-ins and in the same loop at `.github/workflows/security.yml:393`, refuse an empty verdict, and extend the fan-in executor test to cover all three. | small |
| T1 | The workflow is right and the test is stale: the comment at `migrations.yml:83-91` explains `\|\| inputs.environment == ''`. Assert that exact condition and add cases that a CI-called dispatch runs the cycle and an operator dispatch skips it. | small |
| T6 | Correct the db-certification-web comment (`ci.yml:814` at `0005a08a7`, line 1062 at `1a2165876`) from "18 cases" to read the manifest floor (31), and add a self-test that the comment matches the manifest. | small |
| S23 | Map each check S23 names (testcontainers compatibility test, identity-svc helm-render cases, Dockerfile build-context probe, admin-svc and guardrail render gates, `ci:k8s-validate`, actionlint on the fixture workflow, `coverage:matrix --check`, whole-app web typecheck, full Metro export, pgBackRest restore suites) to its CI step, add a step for any that has none, and record the map in `docs/ci/run-ci-locally.md`. | medium |
| X1 | Pin the gitleaks image by digest (v8.30.1), set `useDefault = true` in `.gitleaks.toml`, and triage the 7 findings: fix each one, or allowlist it by path and rule with a reason. A finding that is a live secret goes to the operator for rotation before the commit. | medium |
| X18 | Add the `SAFETY_MODERATOR_EMAIL` row to the credential matrix and port the boot-contract parity script from `8e070a96d` with its self-test, wired into verify-static. | medium |

### B. deploy-gates

Owns `.github/workflows/deploy-staging.yml`, `.github/workflows/deploy-production.yml`, `.github/workflows/reusable-smoke.yml`, a new `.github/workflows/e2e-stacks.yml`, `scripts/smoke/`, `scripts/e2e/`, `docs/runbooks/district-fault-injection.md`.

| Id | Fix | Size |
|---|---|---|
| O34 | A stored identity-svc bearer expires in 15 minutes, so mint the district-admin token at run time in the probe job from fixture credentials (as platform-login-gate signs in), drop `STAGING_DISTRICT_ADMIN_TOKEN`, and correct runbook section 5. | medium |
| S14 | Add a workflow that runs the fullstack, lms-stack, baseline-stack and iep-canonical stacks with the authority check on, including the launcher change `013de3f09` and the public-enquiry browser journey. It closes only when a CI run of it passes, which this workflow does not trigger. | large |

Follow-on for operator item S20 (not counted here): once the staging Postmark token is rotated, remove `allow-degraded-postmark: true` at `.github/workflows/deploy-staging.yml:1334`.

### C. fixtures

Owns `scripts/ops/staging-fixture-controller-core.mts`, `scripts/ops/staging-fixture-controller.mts`, `scripts/__tests__/staging-fixture-controller.test.mjs`, `scripts/__tests__/fixture-lease.test.mjs`, `e2e/fixtures/`, `.github/workflows/mobile-e2e.yml`.

| Id | Fix | Size |
|---|---|---|
| O33 | The controller's own contract (comment above `mayMutateLeased`) says a refused lease writes nothing; gate every remaining converge write, including the baseline-handoff PIN write, on `mayMutateLeased` and the held resource, with a test per write. | medium |
| D13 | On re-arm, archive or delete the fixture teacher's older generated drafts and versions beyond the newest per flow and platform, so the lists stop growing toward the 100-row cap. | medium |
| S8 | Make session-review take a lease on `learner.alpha.progress`, and make every fixture write a PR lane makes go through a held lease, with tests. Do not move PR lanes into the release group: `mobile-e2e.yml:187-197` cancels in progress for every event except schedule, so a PR push would cancel an exact-release certification run. | medium |

### D. billing

Owns `services/billing-svc/` (except `src/lib/tenant-scope.ts` and `src/routes/seats.ts`, which the identity, admin and audit lane owns, and `tests/ops-recovery.test.ts`, which lane I owns), `scripts/check-billing-env.mjs`, `scripts/__tests__/check-billing-env.test.mjs`, `packages/api-client/openapi/billing-svc.json`, `packages/api-client/src/billing-svc.ts`, `packages/api-client/scripts/dump-openapi.mjs`, and `services/tutor-svc/src/routes/schemas.ts` (the parent homework route's schema, `GET /api/tutors/homework/parent/:parentId`).

| Id | Fix | Size |
|---|---|---|
| O38 | Do not apply an add-on invoice transition older than the add-on's last applied event (`eventCreated` is already passed in): an `invoice.payment_failed` delivered after `invoice.paid` leaves the add-on active. Test both orders. | medium |
| P13 | Rate a missing `STRIPE_WEBHOOK_SECRET` P0 in the preflight (billing-svc refuses to boot without it) and add the preflight run with `AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY` to the rollout checklist. The `RTDN_PUSH_TOKEN` boot requirement is not in this fix: main pins it optional on purpose (`check-billing-env.test.mjs:195-208`), so it is a decision-sheet row and lands only after the operator sets the token and push URL. | small |
| D7 | Write a dry-run-first repair script for subscriptions marked paid by `invoice.finalized` and open invoices with a receiver-clock `paid_at`, and store `paid_at` from the event time when `status_transitions.paid_at` is absent. The production run and the Stripe API version check go to the production checklist. | medium |
| C3 | Replace the stale "plan change affects the stored plan only" warning in `src/lib/entitlement-preview.ts:208` with text that matches the R10 fail-closed plan change, and update the admin-svc review-digest fixture that pins it. | small |
| T4 | Make `dump-openapi.mjs` produce the billing-svc spec, regenerate it with the plan-change 404, 409 and 503 responses, and add the parent homework 503 to its schema in `services/tutor-svc/src/routes/schemas.ts`. | medium |

### E. web-bff

Owns `apps/web/src/server/` (except `services/compliance/` consent files the other lanes touch, and `__tests__/consent-decision-authority.pg.test.ts`, which lane I owns), `apps/web/src/app/parent/`, `apps/web/src/components/parent/views/`, `apps/web/src/lib/api/`, `apps/web/messages/`. Lane F asks this lane for any new web message key.

| Id | Fix | Size |
|---|---|---|
| O35 | Share one in-flight roster read per parent between parallel scope checks (single-flight keyed by parent) with a fetch timeout that fails closed, with tests for concurrency and timeout. | medium |
| O36 | Clear the parent's guardian-sync throttle when the BFF proxy sees a successful invitation accept, with a test that the next scope check refetches. | medium |
| O37 | Scope the `listRecommendations` read that keeps missing to the learners in the parent's roster, which removes the repeated miss; keep the 5 s bound and test that a missing learner no longer drives fetches. | medium |
| C1 | The list is past sessions, newest first: rename `upcomingTitle` (read in `apps/web/src/components/parent/views/SessionsView.tsx:123`) to a past-sessions heading in `en.json` and every locale (new strings flagged for translator review under C5's process). | small |
| C6 | Refresh the learner profile header from the saved child settings, fix the doubled "Grade Grade 4", replace the hard-coded "Reading & Math focus" (`parent.learnerProfile.meta` in `en.json:2691`, rendered from `apps/web/src/app/parent/learners/[learnerId]/`) with the learner's subjects, and prefill and save the full name, with tests. | medium |
| C7 | Carry the BFF correlation id into the baseline-contributor diagnostic line and add the leg names and statuses to the audit row beyond `partial` and `failedLeg`. | small |

### F. mobile-grade

Owns `apps/mobile/` and `apps/web/src/components/parent/learning-profile/`.

| Id | Fix | Size |
|---|---|---|
| C4 | Render grades through the shared grade-label helper in mobile `LearningProfile.tsx` and web `SubjectPlacementCard`, mapping "unspecified" and band values like "3-5" to labels, with tests. | small |
| C8 | Announce through the accessibility API when the deep-link seek finds its session on a later page, move focus to the found row when the control unmounts, and cancel the seek on a learner switch; jest tests. | medium |
| C9 | Add Maestro flows for the parent CurriculumTab (effective sources, weekly plans) and register them in the device matrix; device proof comes from the next Mobile E2E run. | medium |

### G. assessment-authority

Owns `services/assessment-svc/src/routes/learner-baseline.ts` and `services/assessment-svc/test/learner-baseline-access.test.ts`.

| Id | Fix | Size |
|---|---|---|
| O25 | Decide the Discovery chapter and complete writes with `resolveBaselineRunAuthority` instead of `canAccessLearner`, as the other run writes already do, so a linked teacher or caregiver gets the typed input-only refusal; tests per capability. | medium |

### H. e2e-tests

Owns `e2e/tests/`, `e2e/copy-selector-baseline.json`, `e2e/playwright*.config.*`.

| Id | Fix | Size |
|---|---|---|
| T2 | Make learning-loop test 2 answer a fixed item order (seeded order or answers keyed by item id) so the baseline lands at band 5 every time; the band assertion stays. | small |
| T13 | Convert the excess `getByText` selectors in the 9 offending specs to role or test-id selectors until each is within its allowance, then lower the stale `marketing-home.ui.spec.ts` allowance from 3 to 2. | medium |
| S16 | Add web journeys for the 168 studio kinds grouped by renderer, plus the two Nova pinned studios, and record `web_journey` from their results; `native_journey` comes from the device lane. | large |

### I. test-isolation

Owns only these test files: admin-svc `seats.test.ts` and `lead-intake-backfill-recovery.test.ts`, learning-svc `cross-domain-governance.integration.test.ts`, assessment-svc `n5-document-retention.test.ts`, billing-svc `ops-recovery.test.ts`, engagement-svc `bx04-review-fixes.test.ts`, web `consent-decision-authority.pg.test.ts`, the packages/db admin-operations idempotency test, family-svc `sca-ingestion-parse-jobs.test.ts`.

| Id | Fix | Size |
|---|---|---|
| T3 | Give each suite unique tenant and row ids per run and clean up what it wrote, and replace the 50 ms idempotency TTL wait with a controlled clock, so each passes on a reused database; prove it by running each twice against one database in CI. | large |

### J. platform-hygiene

Owns `docker/docker-compose.enterprise.yml`, `docker/docker-compose.iep.yml`, file modes of `scripts/**/*.sh`, `scripts/generate-journey-inventory.mjs`, `docs/completion/route-control-contract.json`, `docs/curriculum-classroom-alignment/CONTRACT.md`.

| Id | Fix | Size |
|---|---|---|
| T9 | Give `pg_isready` `-h localhost` in both compose files and commit executable `.sh` files as 100755, with a check that fails on a non-executable `.sh`. | small |
| T5 | Teach the generator to read `export const POST = ...` handlers, regenerate the route-control contract so no entry has `"methods": []`, and add a generator test. | small |
| D15 | Correct the migration numbers in `CONTRACT.md`. The SQL comments in 0398 and 0401 stay, because forward SQL must stay byte-identical to `c5287fc3`; I record that as final, not deferred. | small |

### K. safety-runtime

Owns `services/comms-svc/` (after the comms and safety lane lands), `services/ai-svc/src/ai_svc/speech_buddy/`, and `services/tutor-svc/src/routes/homework.ts` (district-admin scope lookups and the single-learner drilldown).

| Id | Fix | Size |
|---|---|---|
| X13 | Move comms-svc's hard-flag fallback queue from the pod file system (`src/lib/safety-queue.ts`, default `.data/safety-queue`) into a Postgres table (migration number from the packages/db owner), and add the reader the queue has never had: nothing in the repository reads the queue today, so a queued flag pages no one. The reader re-sends to the moderator and raises an ops alert while an entry stays unsent. Make ai-svc's fallback (`events.py:389`) hand off to comms-svc or fail at boot when its directory is not writable. Tests for each. | large |
| X29 | Run the district-admin scope lookups in comms-svc and tutor-svc inside `withTenantContext`, with a test under the `app_runtime` role. | medium |
| X30 | Apply the list route's fail-closed audit (`homework.ts:3324`, 503 "Audit trail unavailable") and released-learner exclusion to the `verifyLearnerOwnership` drilldown routes, and audit an admitted admin read of the parent homework route that serves no child; tests with a failing audit store. | medium |

### L. security-shared

Owns `packages/security/`, `scripts/ci/check-log-pii.mjs`, the log call sites in `services/identity-svc/` and `services/admin-svc/` (not `services/admin-svc/src/routes/support*`), `SECURITY_MODEL.md`.

| Id | Fix | Size |
|---|---|---|
| X19 | Port `emailLogHash` and the identity-svc and admin-svc call-site substitutions, log the password-reset, verification and SSO JIT rejection errors with hashed identifiers, and wire `check-log-pii.mjs` into verify-static. | medium |
| X36 | Bring `SECURITY_MODEL.md` up to date with the SCIM and grant fixes, constant-time compares, consent and quiz binding, baseline authorization, the authority recheck, the dev-secret rule (`9b3f073af`) and the docs rule (`138771bd9`, plus the X12 answer), citing their commits. | small |

### M. support-console

Owns `services/admin-svc/src/routes/support*` and its tests, and `apps/platform-admin/`.

| Id | Fix | Size |
|---|---|---|
| D8 | Let a PATCH that only reopens or adds a note pass on a resolved case with an empty note, check assignee eligibility against `user_roles`, and make the 409 compare the stored version in the write itself. | medium |
| C2 | Add localized messages for each new PATCH refusal code and re-read the case on a 409, with tests. | medium |
