# Handoff — Devin, round 2, PR 1 (`devin/e2e-pr1-iep-backend`)

Bug 2 (canonical IEP) backend + fixture half. Deploy this to staging BEFORE the
PR 2 (`devin/e2e-pr2-iep-client`) Mobile E2E run.

- Base: `origin/main` @ `195069a37ec1934a574f7953c2ea06310e38470e`
- Implementation commits: `b3e0941a1` (fixture + backend), `9b0639919` (guard test no longer pins the transitional entry, so PR 2's removal needs no test edit here). The branch head is the handoff commit on top; its SHA is reported in chat.
- No PR opened, no workflow dispatched, no staging route called.

## Files changed (one line each)

- `services/iep-svc/src/lib/fixture-auth.ts` — new: `x-fixture-auth` constant-time check + `IEP_TEST_MODE` / non-production gate.
- `services/iep-svc/src/lib/plan-head-bootstrap.ts` — new: shared `createEvidenceCollectingPlanHead` (human_entry, `IEP_PLAN_CREATED`, `reconcilePrePlanEvidence`).
- `services/iep-svc/src/routes/case-manager.ts` — normal plan-head creation now uses the shared bootstrap (no behavior change).
- `services/iep-svc/src/routes/test-helpers.ts` — new: `POST /api/fixtures/iep-case-manager` (+ `/api/__test__/…` alias): same-tenant check, archive prior plan/draft, fresh plan, active case_manager; 201 changed / 200 idempotent; 404 when gate/auth fails.
- `services/iep-svc/src/routes/schemas.ts` — body/response schemas for the fixture route.
- `services/iep-svc/src/index.ts` — registers the fixture routes only when the gate is on.
- `services/iep-svc/src/routes/__tests__/iep-fixture.test.ts` — new: gate, auth, cross-tenant refusal, idempotency, re-arm, draft open after converge.
- `services/family-svc/src/routes/test-helpers.ts` — `teacherClassroom` can roster a named school learner in the teacher's own tenant (`learners.schoolId` set).
- `services/family-svc/test/quiz-fixture-helper.test.ts` — tests for the school-learner fixture path.
- `infra/helm/aivo-service/values-staging.yaml` — `IEP_TEST_MODE: "1"`.
- `infra/helm/aivo-service/values-production.yaml` — `IEP_TEST_MODE: "0"`.
- `e2e/fixtures/schema.ts` — `learner.iep_canonical` alias + per-platform `MAESTRO_IEP_LEARNER_ID` bridge.
- `e2e/fixtures/journey-fixture.schema.json` — alias added to the enum.
- `e2e/fixtures/required-state.yaml` — revision bump, `learner.iep_canonical.iep` lease, transitional `learner.alpha.iep` kept, alias contract.
- `e2e/journeys/journey-manifest.yaml` — `fixtureRevision` follows required-state.
- `scripts/ops/staging-fixture-controller-core.mts` — alias convergence/verification, `iepCaseManager` fixture API, `aliasBlocksVerb` / `CONVERGE_LANE_SCOPED_ALIASES`, transitional `learner.alpha.iep` in `REPEATABLE_LEASE_RESOURCES`.
- `scripts/ops/staging-fixture-controller.mts` — live wiring: iep-svc fixture call, `/api/iep/authorable-learners`, `/api/iep-canonical/learners/:id/draft`.
- `scripts/__tests__/staging-fixture-controller.test.mjs` — refusal cases (403/404/409×2, missing chooser), per-platform, lane-scoped converge; the transitional lease is checked by the existing exactly-one-map guard.
- `scripts/e2e/__tests__/adopt-fixture-manifest.test.mjs` — platform-qualified IEP ids in the base manifest.
- `apps/web/src/lib/services/bff-allowlist.ts` — `iepCanonical` added to `FIXTURE_ROUTE_SERVICES`.
- `apps/web/src/app/api/bff/[svc]/[...path]/route.ts` — excluded `iepCanonical` passes only for its fixture route under the fixture gate.
- `apps/web/src/server/__tests__/bff-allowlist.test.ts` — fixture pass-through allowed with token, denied without / in production, other iepCanonical paths still denied.

Not in this PR: `apps/mobile/**`, `apps/web/messages/**`, `.github/workflows/mobile-e2e.yml`, other `apps/web/src/**`.

## Compatibility with main's client (decisions)

1. **Transitional lease.** `learner.alpha.iep` stays in `REPEATABLE_LEASE_RESOURCES` and in `mutableLeases.resources`, with a comment that PR 2 removes it. `learner.iep_canonical.iep` is in `REARMED_RESOURCES`. The guard test (each mutable resource in exactly one map) passes.
2. **Preflight / converge scoping.** `learner.iep_canonical` is added to `BLOCKING_SCOPE.preflight`, but a lane only selects it when its flows ask for it (main's `e2e-journey-groups.mjs` never does, so main's lane preflights are unchanged). On the shared `converge` (`"all"`), it is listed in `CONVERGE_LANE_SCOPED_ALIASES`: a failure is recorded in the manifest (verification `failed`, `failures[]`) but is not a blocking failure, so it can never fail every lane of a run. In PR 2 the iep lane selects it and its lane preflight blocks on it.
3. **Workflow presence list.** The controller DOES emit `MAESTRO_IEP_LEARNER_ID_ANDROID/_IOS` on PR 1. Main's workflow is safe with that: adoption writes `RESOLVED_*` for every output, and the seed-preflight presence loop only checks variables that main's flows reference. Main's `iep-lifecycle.yaml` does not reference `MAESTRO_IEP_LEARNER_ID`, so no case is needed until PR 2 adds the flow change and the presence case together.

## Commands and results (this branch, main's `apps/mobile`)

| Command | Result |
|---|---|
| `node --experimental-strip-types --test scripts/__tests__/staging-fixture-controller.test.mjs` | 273/273 pass |
| `node --experimental-strip-types --test scripts/e2e/__tests__/adopt-fixture-manifest.test.mjs` | 13/13 pass |
| `node scripts/ci/check-journey-manifest.mjs` | exit 0 |
| `cd apps/mobile && node --experimental-strip-types --test src/__tests__/e2e-flow-contracts.test.ts src/__tests__/e2e-plan.test.ts src/__tests__/e2e-journey-groups.test.ts` | 105/105 pass (main's mobile files) |
| `cd services/iep-svc && AIVO_TEST_DATABASE_URL=<local pg> npx vitest run` (full suite, fresh migrated DB) | 627/628; the 1 failure is `c07-probe-verify4` R2 (lock-wait timeout under parallel load, untouched file); rerun alone: 3/3 pass |
| `cd services/iep-svc && npx vitest run` (no DB) | 401 pass, 227 DB-skipped |
| `cd services/iep-svc && npx tsc --noEmit -p .` | exit 0 |
| `cd services/family-svc && DATABASE_URL=<local pg> tsx --test test/*.test.ts` | 1160/1169 pass (6 skipped), 3 fail: all need `AIVO_RLS_RUNTIME_DATABASE_URL` |
| same 2 files with `AIVO_RLS_RUNTIME_DATABASE_URL=<local app_runtime role>` | 12/12 pass |
| `cd apps/web && npx vitest run src/server/__tests__/bff-allowlist.test.ts` | 23/23 pass |
| `cd apps/web && NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit -p .` | exit 0 |

## Not verified

- Nothing ran against staging or a device (forbidden by the round-2 rules).
- Whether teacher.primary's staging tenant is cut over to canonical IEP. If it is not, preflight reports `IEP_CANONICAL_NOT_ENABLED`.
- That `FIXTURE_AUTH_TOKEN` is mounted on iep-svc pods (Helm adds only `IEP_TEST_MODE`; the existing externalSecrets block is shared by all services).

## Shared-file hunks (quoted)

`infra/helm/aivo-service/values-staging.yaml`
```diff
-  # Registers /api/__test__/* fixture routes in the five services the Mobile
+  # Registers /api/__test__/* fixture routes in the six services the Mobile
@@
   COMMS_TEST_MODE: "1"
+  # iep-svc: POST /api/__test__/iep-case-manager (learner.iep_canonical).
+  IEP_TEST_MODE: "1"
```

`infra/helm/aivo-service/values-production.yaml`
```diff
   COMMS_TEST_MODE: "0"
+  IEP_TEST_MODE: "0"
```

`e2e/fixtures/required-state.yaml` (lease list)
```diff
-revision: r2026-11-14.2
+revision: r2026-12-03.1
@@
     - learner.beta.care-team
+    # TRANSITIONAL: main's mobile journey groups still lease learner.alpha.iep;
+    # the client PR moves iep-lifecycle to learner.iep_canonical.iep and drops it.
     - learner.alpha.iep
+    - learner.iep_canonical.iep
```
(plus the new `learner.iep_canonical` alias block.)

`e2e/journeys/journey-manifest.yaml`
```diff
-fixtureRevision: r2026-11-14.2
+fixtureRevision: r2026-12-03.1
```

`scripts/ops/staging-fixture-controller-core.mts` (classification + scoping)
```ts
export const REPEATABLE_LEASE_RESOURCES: Readonly<Record<string, string>> = Object.freeze({
  // TRANSITIONAL (removed by the mobile/CI PR that moves iep-lifecycle onto
  // learner.iep_canonical): main's apps/mobile journey groups still lease the
  // legacy resource, so it stays classified until that client change lands.
  "learner.alpha.iep":
    "legacy iep-lifecycle lease domain — kept valid only until the client PR retires it for learner.iep_canonical.iep",
});
...
export const CONVERGE_LANE_SCOPED_ALIASES: readonly FixtureAlias[] = ["learner.iep_canonical"];
export function aliasBlocksVerb(verb: Verb, alias: FixtureAlias): boolean { ... }
```

`apps/web/src/lib/services/bff-allowlist.ts`
```diff
-const FIXTURE_ROUTE_SERVICES = new Set(["identity", "family", "tutor", "learning", "comms"]);
+const FIXTURE_ROUTE_SERVICES = new Set(["identity", "family", "tutor", "learning", "comms", "iepCanonical"]);
```

## Requests for the lead

1. Merge PR 1 and deploy staging before the PR 2 Mobile E2E run.
2. Confirm iep-svc pods have `IEP_TEST_MODE=1` and `FIXTURE_AUTH_TOKEN`.
3. Confirm teacher.primary's staging tenant is on the canonical IEP cutover.

## Merge note for PR 2

PR 2 is cut from `origin/main`, so after this PR merges it conflicts in three places: `required-state.yaml`, `staging-fixture-controller-core.mts` and `staging-fixture-controller.test.mjs`. Each is the transitional `learner.alpha.iep` block. Resolve by deleting it: keep `- learner.iep_canonical.iep`, set `REPEATABLE_LEASE_RESOURCES = Object.freeze({})`, and drop `"learner.alpha.iep"` from the released-lease list. The exact resolution was tested locally; see PR 2's handoff.

## Open questions

- Is it acceptable that the shared converge records a failed `learner.iep_canonical` without blocking the run (so only the iep lane stops)? The alternative is to block every lane of the run.
