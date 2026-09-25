# Journey gap closure — verification report (C6)

Candidate implementation SHA: `9b44a0f78dbea6bfd40743617152680d0164227d`
(branch `devin/1790349073-journey-gap-closure`, base `main` @ `4651262916ce8a68a5e6b6204e423943dcb3efc2`).

Vocabulary used below, deliberately distinct:

- **implemented** — code/flows/fixtures exist on the candidate SHA and their unit/route tests pass locally.
- **executed** — the journey was actually run against a real target (staging web, Android emulator, iOS simulator).
- **verified-closed** — executed on the candidate SHA in the certifying lane and green; only the same-SHA aggregator
  (`scripts/ci/e2e-closure.mjs`) may emit this.

Nothing in this document claims `READY`. Local evidence was produced without staging credentials,
fixture tokens, or CI; those lanes are listed as dependencies.

## Eleven-gap verdicts

| # | Gap | Where | Implemented | Executed locally | Verified-closed | Dependency to close |
|---|-----|-------|-------------|------------------|-----------------|---------------------|
| 1 | Fixture revision integrity (required-state ↔ journey manifest) | `e2e/fixtures/required-state.yaml`, `e2e/journeys/journey-manifest.yaml`, `scripts/ci/journey-manifest-lib.mjs` | yes | yes — `node scripts/ci/check-journey-manifest.mjs` → 40 journeys validated; `check-journey-manifest.test.mjs` 14/14 | no | CI `journey-manifest` check on the candidate SHA |
| 2 | Planner/capacity reconciliation (4 Android / 5 iOS shards inside the 480 min lease) | `apps/mobile/scripts/e2e-plan.mjs`, `e2e-timing-baseline.*`, `e2e-journey-groups.mjs` | yes | yes — planner 38/38, journey groups 17/17; Android longest shard 166 min, adoption chain 296 min, headroom 184 min | no | Real shard timings from a same-SHA `mobile-e2e` run |
| 3 | Exact notification destinations (comms-svc contract → web + Android routing) | `services/comms-svc/src/lib/notification-destination.ts`, `apps/web/src/lib/api/wire/comms.ts`, `apps/mobile/src/notificationDestination.ts` | yes | yes — comms-svc, web wire and mobile routing tests pass | no | Staging `notification-destinations` web spec + Android `messages-notification-destinations` flow |
| 4 | Web strict browser Focus lock (policy field, server authority, guardian release, UI states) | `packages/focus-contract`, `apps/web/src/server/services/focus/browserSessions.ts`, migration `0066`, `/api/learn/focus/browser-session/*`, `/api/parent/.../focus/browser-sessions/*` | yes | yes — Focus server/route/hook tests pass; DB-backed tests skip without `DATABASE_URL` | no | Staging `focus-browser-strict-lock.spec.ts` (needs `focus.entitlement` alias + parent creds) |
| 5 | Focus entitlement staging fixture (`focus.entitlement`) | `apps/web/src/app/api/e2e-fixtures/focus-entitlement/route.ts`, `scripts/ops/staging-fixture-controller*.mts`, `.github/workflows/mobile-e2e.yml` | yes — projected through `applyFocusAddonLifecycle`, re-read through `resolveLearnerFocusEntitlement` | yes — route tests 3/3, controller tests 106/106 | no | Fixture route enabled on staging (`E2E_FIXTURES_ENABLED` gate) and a controller `provision`/`verify` run |
| 6 | Invitation semantics (pending-only `/me`, learner-scoped acceptance) + web invitation Playwright fixtures | `services/identity-svc` invitation routes, `e2e/tests/staging/*invitation*.spec.ts`, invitation lease in fixture controller | yes | yes — identity/collaboration acceptance spec typecheck; controller lease tests | no | Staging run with `FIXTURE_AUTH_TOKEN` + parent credentials |
| 7 | Seven Android Maestro journeys | `apps/mobile/.maestro/flows/{collaboration-invitation-acceptance,care-team-invitation-access,iep-lifecycle,baseline-handoff,messages-notification-destinations,session-review,classroom-sync}.yaml` + registrations | yes | partial — debug APK built (`BUILD_EXIT=0`), installed on API 36 x86_64 emulator, app boots and bundles; journeys not run (no staging fixture token/creds; local dev build lands on the activation-v2 welcome step, not `auth-signed-out-root`) | no | Same-SHA `mobile-e2e` Android shards |
| 8 | Android/web product test IDs from the design handoff | `apps/mobile/src/screens/*`, `apps/web/src/components/*` (`focus-guard-*`, `focus-browser-session-row`, `notif-*`) | yes | yes — source-shape tests and mobile typecheck pass | no | Same as 3, 4, 7 |
| 9 | Fixture controller convergence (baseline handoff, completed alpha session, notification rows, Focus entitlement) | `scripts/ops/staging-fixture-controller-core.mts`, comms-svc fixture route (gated by `COMMS_TEST_MODE`) | yes | yes — 106 controller tests | no | `staging-fixture-health.mjs` against staging |
| 10 | Graceful staging prerequisites | `e2e/tests/staging/*.spec.ts` | yes — missing `E2E_BASE_URL` / `JOURNEY_FIXTURE_MANIFEST` / `FIXTURE_AUTH_TOKEN` / `E2E_STAGING_PARENT_EMAIL` / `E2E_STAGING_PARENT_PASSWORD` skip with the missing list; `E2E_REQUIRE_STAGING_CREDS=1` turns skips into failures | yes — no-env run: `Running 35 tests using 1 worker — 35 skipped` | n/a | — |
| 11 | Closure evidence and same-SHA certification | `docs/e2e-closure/*`, `scripts/ci/e2e-closure.mjs` | yes | yes — aggregator tests 12/12, certification tests 30/30 | no | Twenty same-SHA lanes; aggregator decides |

## Local evidence (candidate SHA)

All commands under Node 22.22.1 (`source ~/.nvm/nvm.sh && nvm use 22.22.1`), pnpm 10.26.1.

| Command | Result |
|---|---|
| `node scripts/ci/check-journey-manifest.mjs` | 40 journeys validated |
| `node --test scripts/__tests__/check-journey-manifest.test.mjs` | 14 pass |
| `node --test scripts/ops/__tests__/staging-fixture-controller.test.mjs` | 106 pass |
| `pnpm --filter web exec vitest run src/app/api/e2e-fixtures/__tests__/focus-entitlement-fixture-route.test.ts` | 3 pass |
| `apps/mobile`: `node --experimental-strip-types --test src/__tests__/e2e-plan.test.ts src/__tests__/e2e-journey-groups.test.ts` | 55 pass |
| `pnpm --filter web typecheck` | pass |
| `tsc --noEmit -p e2e/tsconfig.json` | pass |
| `npx playwright test e2e/tests/staging` with no staging env | 35 skipped, 0 failed |
| `apps/mobile/android`: `./gradlew assembleDebug` | `BUILD SUCCESSFUL`, `app-debug.apk` produced and installed on `emulator-5554` |
| `maestro test .maestro/flows/clerk-start-methods.yaml` (local dev build) | FAILED at `normalize-auth-state` — app rendered the activation-v2 welcome step; this is a local build-flag mismatch (`EXPO_PUBLIC_ACTIVATION_V2=true` set for the dev build), not evidence about the seven journeys |

### Known pre-existing failures (also on `main` @ `4651262916`)

- `node --test scripts/__tests__/*.test.mjs`: tutor mutation-probe tests fail because
  `services/tutor-svc/src/routes/__mutation_probe__.ts` and `services/tutor-svc/src/lib/__mutation_probe__.ts`
  do not exist. Reproduced on `main`; not introduced or fixed here.

### Not executed

- Staging web journeys (no `FIXTURE_AUTH_TOKEN`, `E2E_STAGING_PARENT_EMAIL`, `E2E_STAGING_PARENT_PASSWORD`).
- Android journeys against staging fixtures (no fixture token; see gap 7).
- iOS simulator/device lanes (no macOS runner locally).
- Two independent clean full same-SHA runs.

Redaction: no credentials, invitation tokens, or manifest secrets are recorded here; page diagnostics
redact leased invitation tokens (`e2e/utils/fixture-manifest.ts`).
