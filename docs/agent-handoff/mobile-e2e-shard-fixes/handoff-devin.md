# Handoff — Devin (Prompt 2: Bug 2, canonical IEP fixture)

- Branch: `devin/mobile-e2e-bug2-iep-canonical` (no PR, per prompt)
- Base: `195069a37ec1934a574f7953c2ea06310e38470e` (`main`)
- Implementation commits: `43153f836` (service/product), `434da5a4e` (controller/fixtures/flow/workflow)
- Head: the commit that adds this file (tip of the branch at push)

## What changed and why

`iep-lifecycle` died after the mobile wizard moved to canonical IEP: the draft
open (`POST /api/iep/learners/:id/draft`, capability `version.create`) admits
only the learner's ACTIVE `case_manager`, the fixture never created a plan head
or membership, and learner.alpha (parent tenant) can never be managed by
teacher.primary (teacher tenant). The app also rendered the 403 as a
connection error.

Fix: a new alias `learner.iep_canonical` — ONE school-rostered learner PER
PLATFORM (`IEP Canonical E2E Android` / `IEP Canonical E2E iOS`) in
teacher.primary's tenant, enrolled in E2E Fixture School/Classroom with
`learners.schoolId` set — converged by a guarded iep-svc fixture route that
creates the `evidence_collecting` plan head and the active case-manager
membership, and re-arms (archives) the previous run's plan/draft. Per platform
because `iep-lifecycle` saves the draft it opens and runs on both platforms
(enforced by `apps/mobile/src/__tests__/e2e-flow-contracts.test.ts`
"an adopted id a flow mutates on BOTH platforms is resolved per platform").

## Files (one line each)

| File | Purpose |
|---|---|
| `services/iep-svc/src/lib/fixture-auth.ts` | `FIXTURE_AUTH_TOKEN`/`x-fixture-auth` constant-time check; routes enabled only `IEP_TEST_MODE=1` and non-production |
| `services/iep-svc/src/lib/plan-head-bootstrap.ts` | Shared `evidence_collecting` plan-head creation (`source: human_entry`, `IEP_PLAN_CREATED` outbox, `reconcilePrePlanEvidence`) |
| `services/iep-svc/src/routes/case-manager.ts` | Uses the shared bootstrap; adds `GET /api/iep/case-manager/caseload` (caller's active case-manager learners) |
| `services/iep-svc/src/routes/schemas.ts` | Schema for the caseload route |
| `services/iep-svc/src/routes/test-helpers.ts` | `POST /api/fixtures/iep-case-manager` (+ `/api/__test__/iep-case-manager` for the BFF fixture shape): one transaction, idempotent (200), re-arm/create (201), 404 on bad auth |
| `services/iep-svc/src/index.ts` | Registers the fixture routes |
| `services/iep-svc/src/routes/__tests__/iep-fixture.test.ts` | Real-Postgres: auth 404, pre-fixture 403, create 201 / repeat 200, outbox, draft opens 201, caseload, re-arm empties the wizard, cross-tenant refusal, no token in body |
| `services/family-svc/src/routes/test-helpers.ts` | `teacher-classroom` accepts `schoolLearnerName` (exclusive with `learnerId`): same-tenant school learner, created once, enrolled |
| `services/family-svc/test/quiz-fixture-helper.test.ts` | Test for `schoolLearnerName` (exclusivity, tenant, `schoolId`, idempotency, one enrollment) |
| `apps/mobile/src/lib/iepCanonicalAuthoring.ts` | 403 `IEP_CAPABILITY_REQUIRED` → refusal `not_case_manager` (not `failed`) |
| `apps/mobile/src/screens/IepCreate.tsx`, `IepImport.tsx` | Map `not_case_manager` → `iep.mobile.canonical.refusal.notCaseManager` |
| `apps/mobile/src/__tests__/components/iep-canonical-authoring.test.tsx` | Capability mapping tests |
| `apps/web/messages/*.json` (10) | `notCaseManager` copy, translated per locale |
| `apps/web/src/server/services/iep/canonical-caseload.ts` | Narrows authorable learners to the teacher's canonical caseload on cut-over tenants; admins and non-cutover unchanged; fails closed |
| `apps/web/src/app/api/iep/authorable-learners/route.ts` | Applies the narrowing |
| `apps/web/src/server/services/iep/__tests__/canonical-caseload.test.ts` | Narrowing tests |
| `apps/web/src/lib/services/bff-allowlist.ts`, `apps/web/src/app/api/bff/[svc]/[...path]/route.ts` | `iepCanonical` passes the generic BFF ONLY for the `/api/__test__/*` fixture shape under the existing fixture gate |
| `apps/web/src/server/__tests__/bff-allowlist.test.ts` | Gate test for the `iepCanonical` fixture route (no token / wrong token / non-fixture path / production all 404) |
| `e2e/fixtures/schema.ts`, `journey-fixture.schema.json` | Alias `learner.iep_canonical`; bridge `MAESTRO_IEP_LEARNER_ID` (`perPlatform`) |
| `e2e/fixtures/required-state.yaml`, `e2e/journeys/journey-manifest.yaml` | Alias contract; `learner.alpha.iep` → `learner.iep_canonical.iep`; revision `r2026-12-03.1` |
| `scripts/ops/staging-fixture-controller-core.mts` | Resource re-armed (not repeatable); write lease; converge + teacher preflight (chooser offers learner AND draft opens 200/201; 403/404/409 fail); per-platform resolved env |
| `scripts/ops/staging-fixture-controller.mts` | Live wiring: `fixtures.iepCaseManager`, `iep.authorableLearners`, `iep.openDraft`, `iep-svc` → `iepCanonical` segment, replay class |
| `scripts/__tests__/staging-fixture-controller.test.mjs` | Fake + tests: classification guard, per-platform converge/re-arm, in-lane preflight, refusal statuses fail |
| `scripts/e2e/__tests__/adopt-fixture-manifest.test.mjs` | Base manifest carries the per-platform IEP ids (iep-lifecycle now reads one) |
| `apps/mobile/.maestro/flows/iep-lifecycle.yaml` | `${MAESTRO_LEARNER_ID}` → `${MAESTRO_IEP_LEARNER_ID}` |
| `apps/mobile/scripts/e2e-journey-groups.mjs` | iep group mutates `learner.iep_canonical.iep` |
| `.github/workflows/mobile-e2e.yml` | Seed-preflight env + presence case list gain `MAESTRO_IEP_LEARNER_ID` |
| `infra/helm/aivo-service/values-staging.yaml` / `values-production.yaml` | `IEP_TEST_MODE: "1"` staging / `"0"` production |

## Commands and results (local VM)

| Command | Result |
|---|---|
| `services/iep-svc`: `npx tsc --noEmit -p .` | exit 0 |
| `services/iep-svc`: `AIVO_TEST_DATABASE_URL=…/iep_fixture_test pnpm exec vitest run src/routes/__tests__/iep-fixture.test.ts src/routes/__tests__/case-manager.test.ts` | 2 files, 7 tests passed |
| `services/family-svc`: `DATABASE_URL=…/iep_fixture_test npx tsx --test test/quiz-fixture-helper.test.ts` (after `pnpm --filter @aivo/db run db:migrate`) | 8/8 passed, 0 skipped |
| `node --test scripts/__tests__/staging-fixture-controller.test.mjs` | 272/272 passed |
| `node --test` on the rest of ci.yml's controller list (http-retry-policy, fixture-lease, device-family-invitation, device-invitation-issuer, mobile-collab-fixture-path, adopt-fixture-manifest, staging-release-verify, mobile-e2e-verdict) | all passed (adopt + collab re-run after the last change: 39/39) |
| `node scripts/ci/check-journey-manifest.mjs` | OK, 54 journeys, fixtureRevision r2026-12-03.1 |
| `apps/web`: `pnpm exec vitest run src/server/__tests__/bff-allowlist.test.ts` | 23/23 passed |
| `apps/web`: `pnpm exec vitest run src/server/services/iep/__tests__/canonical-caseload.test.ts` | passed |
| `apps/web`: `NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit -p .` | exit 0, no `error TS` (first attempt without the heap flag OOM'd) |
| `apps/mobile`: `npx tsc --noEmit` | exit 0 |
| `apps/mobile`: `npx jest src/__tests__/components/iep-canonical-authoring.test.tsx src/__tests__/components/iep-vertical.test.tsx` | 19/19 passed |
| `apps/mobile`: `node --experimental-strip-types --test src/__tests__/e2e-flow-contracts.test.ts src/__tests__/e2e-plan.test.ts src/__tests__/e2e-journey-groups.test.ts` | 105/105 passed |

## Not verified (and why)

- No staging call, no workflow dispatch, no device run (prohibited by the prompt). The fixture route has never answered on staging.
- Staging iep-svc must pick up `IEP_TEST_MODE=1` and `FIXTURE_AUTH_TOKEN` (shared chart externalSecret) from a `main` deploy before the controller can converge the alias; until then the alias fails as `iep-svc` fixture-dark — the honest blocked state.
- The teacher tenant must be canonical-IEP cut over on staging; otherwise preflight fails with `IEP_CANONICAL_NOT_ENABLED` (not checked against staging).
- Live `api.iep.openDraft` goes through `/api/iep-canonical/learners/:id/draft` (the web's flag-gated proxy); exercised only via the controller fake, not live.
- Full family-svc and iep-svc suites were not run; only the touched files.

## Shared-file hunks (exact)

`.github/workflows/mobile-e2e.yml`
```diff
@@ -687,2 +687,3 @@ jobs:
           MAESTRO_CLASSROOM_ID: ${{ env.RESOLVED_MAESTRO_CLASSROOM_ID }}
+          MAESTRO_IEP_LEARNER_ID: ${{ env.RESOLVED_MAESTRO_IEP_LEARNER_ID }}
           MAESTRO_CURRICULUM_DIRTY_VERSION_ID: ${{ env.RESOLVED_MAESTRO_CURRICULUM_DIRTY_VERSION_ID }}
@@ -723,3 +724,3 @@ jobs:
-                MAESTRO_LESSON_TUTOR_SLUG|…|MAESTRO_CLASSROOM_ID|MAESTRO_CURRICULUM_DIRTY_VERSION_ID|…)
+                MAESTRO_LESSON_TUTOR_SLUG|…|MAESTRO_CLASSROOM_ID|MAESTRO_IEP_LEARNER_ID|MAESTRO_CURRICULUM_DIRTY_VERSION_ID|…)
```
Device lanes need no edit: they adopt the manifest artifact, which exports the lane's own `MAESTRO_IEP_LEARNER_ID_<PLATFORM>` under the plain name (same path as the curriculum per-platform ids).

`apps/mobile/scripts/e2e-journey-groups.mjs`
```diff
   iep: {
-    mutates: ["learner.alpha.iep"],
+    // learner.iep_canonical's canonical plan/draft (re-armed by the controller).
+    mutates: ["learner.iep_canonical.iep"],
```

`apps/web/src/app/api/bff/[svc]/[...path]/route.ts`
```diff
-  // iepCanonical is reachable only through the flag-gated app/api/iep-canonical route.
-  if (GENERIC_PROXY_EXCLUDED.has(svc)) return routeDenied(svc, req.method, segments, "excluded_service");
+  // iepCanonical is reachable only through the flag-gated app/api/iep-canonical route
+  // — except its staging fixture routes, under the same fixture gate as every service.
+  if (GENERIC_PROXY_EXCLUDED.has(svc) && !(isFixtureRoute(svc, segments) && fixtureRequestAllowed(req))) {
+    return routeDenied(svc, req.method, segments, "excluded_service");
+  }
```

`apps/web/src/lib/services/bff-allowlist.ts`
```diff
-const FIXTURE_ROUTE_SERVICES = new Set(["identity", "family", "tutor", "learning", "comms"]);
+const FIXTURE_ROUTE_SERVICES = new Set(["identity", "family", "tutor", "learning", "comms", "iepCanonical"]);
```

`e2e/fixtures/schema.ts`
```diff
+  "learner.iep_canonical", // school-rostered learner in teacher.primary's tenant whose canonical IEP plan names the teacher as active case manager (iep-lifecycle; writes learner.iep_canonical.iep)
…
+  "learner.iep_canonical": [
+    { env: "MAESTRO_IEP_LEARNER_ID", secret: false, perPlatform: true },
+  ],
```

`e2e/journeys/journey-manifest.yaml`
```diff
-fixtureRevision: r2026-11-14.2
+fixtureRevision: r2026-12-03.1
```

`infra/helm/aivo-service/values-staging.yaml` / `values-production.yaml`
```diff
-  # Registers /api/__test__/* fixture routes in the five services the Mobile
+  # Registers /api/__test__/* fixture routes in the six services the Mobile
@@
   COMMS_TEST_MODE: "1"
+  # iep-svc: POST /api/__test__/iep-case-manager (learner.iep_canonical).
+  IEP_TEST_MODE: "1"
--- production
   COMMS_TEST_MODE: "0"
+  IEP_TEST_MODE: "0"
```

## Requests for lead

1. Merge order: `required-state.yaml` revision (`r2026-12-03.1`), `journey-manifest.yaml` `fixtureRevision`, `schema.ts` alias list and the controller core/test files are shared with other prompts — expect textual conflicts; keep every agent's aliases and bump the revision once.
2. After merge to `main` and Deploy — Staging, confirm iep-svc pods carry `IEP_TEST_MODE=1` and `FIXTURE_AUTH_TOKEN` before dispatching Mobile E2E.
3. Confirm teacher.primary's staging tenant has `iepCanonicalCutover` on.

## Open questions

- `learner.alpha`-based IEP data that other suites may still read is untouched; is any non-mobile consumer of `learner.alpha.iep` expected? (None found in-repo.)
- The re-arm archives prior fixture plans (state `archived`) rather than deleting rows, so archived plans accumulate one per run per platform on the fixture learners. Acceptable, or should a cleanup verb prune them?
