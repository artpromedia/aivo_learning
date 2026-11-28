# WS2 handoff: Claude Code (`wip/claude-lj-ws2`)

Workstream: WS2, tie discovery to what caregivers report (README section 7, "Claude Code"). Base: `96c5678aa`.

## Commits and the findings they serve

| Commit | What | Findings |
| --- | --- | --- |
| `test(e2e): add a gated harness and configs for the LJ wave acceptance journeys` | Shared LJ harness (`e2e/tests/learner-journeys/lj-harness.ts`), `e2e/playwright.lj-discovery.config.ts`, `e2e/playwright.lj-staging.config.ts`, api project ignores `tests/learner-journeys/`, discovery launcher takes `DISCOVERY_UI_PLAYWRIGHT_CONFIG` | none on its own (infrastructure for B-01, B-02, B-13) |
| `feat(staging): seed LJ Persona 2 (p2LjMotorAccess) for the WS2 acceptance journeys` | Persona 2 in the manifest and the platform seed, LJ fixtures builder, unit and DB tests, release gate runs the LJ self-test and unit tests | test data for B-01, B-02, B-13 |
| `test(e2e): add gated LJ WS2 journeys for Persona 2, SLP-to-Speech and caregiver visibility` | `e2e/tests/learner-journeys/ws2-caregiver-linkage.staging.spec.ts` | acceptance checks for B-01, B-02, B-13 |
| this note | handoff | |

The harness commit is the same change on `wip/claude-lj-ws3` and `wip/claude-lj-ws4` (cherry-picked, byte-identical), so the three branches merge without conflicts on those files.

None of these commits fixes B-01, B-02 or B-13. The fixes are Devin's (WS2 items 1 and 8) and Codex's (WS2 item 1). This branch adds the proof that will go green when those land.

## Files touched (all in lane)

- `e2e/playwright.config.ts`, `e2e/discovery-ui/launcher.ts`, `e2e/playwright.lj-discovery.config.ts`, `e2e/playwright.lj-staging.config.ts`
- `e2e/tests/learner-journeys/lj-harness.ts`, `e2e/tests/learner-journeys/ws2-caregiver-linkage.staging.spec.ts`
- `scripts/ops/seed-staging-personas.mjs`, `scripts/ops/seed-staging-personas.d.mts`, `scripts/ops/seed-staging-personas-lj.mjs`, `scripts/ops/seed-staging-personas-lj.d.mts`, `scripts/ops/__tests__/seed-staging-personas-lj.test.mjs`
- `services/identity-svc/scripts/staging-personas-seed.ts`, `services/identity-svc/tests/d02-staging-personas-seed.test.ts`, `services/identity-svc/tests/lj-staging-personas-seed.test.ts`
- `.github/workflows/adaptive-persona-release-gate.yml` (two lines in the INFRA-0 step)
- this file

## Persona 2 and Persona 1

- Persona 2 key `p2LjMotorAccess` (this branch): "Rosa (Synthetic)", grade 4, ELA and math at grade 4, `STANDARD`, verbal, responds through a partner, IEP `scribe` + `extended_time`, Pro trial. Her family has a guardian, a grandparent caregiver (role `CAREGIVER`, relationship `grandparent`) and a parent-invited speech-language pathologist (role `THERAPIST`, `learner_therapists.specialty = speech`). Ids use segment `0b02` (tenant `a1b00000-0b02-4000-8000-000000000001`), listed in `syntheticTenants` and `testBridgeTenants`.
- Her intake answers are deliberately not seeded. B-01 is written to `learners.functioning_level` when the parent submits a partner-assisted intake (`routes/parent-assessment.ts:446`), and B-02 is lost in the web bridge, so the journeys enter both through the forms. A re-seed resets the learner to `STANDARD` and verbal, re-accepts the caregiver link and writes no second therapist link (DB test).
- Persona 1 key `p1LjMathAtGrade5` (grade 7, math at grade 5, ELA on grade, IEP read-aloud + extended time, soccer, Spanish-speaking parent) is seeded on `wip/claude-lj-ws1`, not here. This branch only reserves the key (`LJ_PERSONA_KEYS.persona1`) and a comment in the manifest.

## How the journeys are gated

- They target behaviour other lanes have not built, so no CI job runs them. Every test calls `ljGate()` and skips unless `AIVO_LJ_ACCEPTANCE=1`. The `api` project ignores `tests/learner-journeys/`. The discovery-ui lane only runs `playwright.discovery-ui.config.ts` (its runner fails on any skip, so nothing gated lives in `tests/discovery-ui/`). CI still typechecks the specs through `npm run typecheck` (tsconfig includes `tests/**`).
- Staging run: re-seed (identity-svc `seed:staging-personas`, then `node scripts/ops/seed-staging-personas.mjs`), build fixtures with `STAGING_PERSONA_PASSWORD=... node scripts/ops/seed-staging-personas-lj.mjs --fixtures-out lj-fixtures.json --sign-in`, then from `e2e/`: `AIVO_LJ_ACCEPTANCE=1 E2E_BASE_URL=https://staging.aivolearning.com AIVO_LJ_FIXTURES_JSON="$(cat lj-fixtures.json)" npx playwright test --config playwright.lj-staging.config.ts --grep "LJ WS2"`. The fixtures file holds cookies (mode 0600); keep it out of git.

What each journey asserts:

- B-01: the guardian submits the intake with "Speaks in words & sentences", "With a partner's help", "Through a partner" and reported context "Occupational therapy". The learner starts discovery in partner mode (`baseline-mode-partner`). The start response must not be done, must serve an item whose `sourceMode` is not `observational`; every item is answered (never skipped), at least 6; finalize succeeds; the guardian's `/placements` shows the reading/ELA subject as `sufficient`, `provisional` or `placed` with a delivery band and items seen, and `placementSource` is not observational.
- B-02: the SLP submits the form with "Speech-language" and two SVC-SLP-01 focus areas. The guardian's `/discovery` coverage must show the Speech area as `provisional` or `sufficient` with a reason other than `awaiting_external_evidence`.
- B-13: the guardian's parent insights carry `documentedConditions` (control). The caregiver's call is either refused (403/404) or returns no `documentedConditions`, no "occupational therapy" label and none of the SLP's note text.

## Commands run (real results)

- `node scripts/ops/seed-staging-personas.mjs --self-test`: PASSED (P1-P5 valid; P2 roster=30, SLP caseload=5, bridgeTenants=5).
- `node scripts/ops/seed-staging-personas-lj.mjs --self-test`: PASSED (learnerJourneyPersonas=p2LjMotorAccess; actors=4).
- `node --test scripts/ops/__tests__/seed-staging-personas-lj.test.mjs scripts/ops/__tests__/seed-staging-personas.test.mjs`: 10 tests, 10 pass, 0 fail.
- identity-svc, scratch Postgres 16 migrated with `pnpm --filter @aivo/db run db:migrate`: `npx tsx --test tests/lj-staging-personas-seed.test.ts tests/d02-staging-personas-seed.test.ts`: 6 tests, 6 pass, 0 skipped.
- identity-svc whole suite, `DATABASE_URL=... pnpm test`: 1105 tests, 1105 pass, 0 fail, 0 skipped.
- identity-svc typecheck of the seed script and tests (the package tsconfig covers only `src`, so a temporary config added `scripts/staging-personas-seed.ts`, `scripts/seed-staging-personas.ts` and both seed tests): `tsc` exit 0.
- `e2e`: `npm install --no-package-lock` (the e2e pnpm lockfile is stale against its package.json, so `pnpm install --frozen-lockfile --offline` refuses there; CI uses `npm install` too), then `NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck`: tsc clean, "typecheck-guards: OK".
- `npx playwright test -c playwright.lj-staging.config.ts --list`: 3 tests in 1 file. Run without the gate: 3 skipped. `--project=api --list`: 226 tests in 34 files, none from `tests/learner-journeys/`.
- `node --test scripts/ci/__tests__/copy-selector-ratchet.test.mjs scripts/ci/__tests__/e2e-heavy-isolation.test.mjs scripts/ci/__tests__/staging-journeys-expected.test.mjs`: 7 tests, 6 pass, 1 fail. The failure is pre-existing on the base commit (`adaptive-persona.spec.ts` and `learning-loop/learner-stage-v1.e2e.spec.ts` each have one `getByText` with allowance 0; same result in the main checkout). No new copy selectors were added.
- Not run: the B-01, B-02 and B-13 journeys themselves (no staging access from here, and they target unbuilt fixes). `actionlint` (not installed). commitlint (not installed locally; subjects follow config-conventional).

## Contract shapes other lanes must match

- `AIVO_LJ_FIXTURES_JSON` (built by `buildLjFixtures`): `{ actors: { p2LjGuardian, p2LjLearner, p2LjCaregiver, p2LjSlp }, p2LjMotorAccess: { tenantId, learnerId, learnerName, enrolledGrade, guardianUserId, caregiverUserId, speechTherapistUserId } }`. WS1 adds its own section next to it.
- The web runner keeps `data-testid="baseline-mode-partner"` and the start and respond calls through `/api/bff/assessment/api/baseline/:learnerId/{start,respond,finalize}`.
- `/api/baseline/:learnerId/placements` keeps `placements[].{subjectKey,status,deliveryBand,itemsSeen}` and `placementSource`; `/api/baseline/:learnerId/discovery` keeps `discovery.areas[].{key,state,reason}`.
- Parent insights for a non-parent caregiver: either 403/404, or a profile with `documentedConditions: []` and no informant notes.

## Requests for other lanes

- Devin (`services/assessment-svc`): B-01, derive PRE_SYMBOLIC only from `communicationMode === "pre_symbolic"` (`services/legacy-functioning-level.ts:47-58`, `routes/parent-assessment.ts:446`), so a partner-assisted intake leaves Persona 2 `STANDARD` and the start route serves a scored partner-mode run. B-13, filter `routes/parent-insights.ts:104-139` by role, as in the shape above. Add route tests for both (README WS2 Devin item 9).
- Codex (`apps/web/src/server/services/assessment/sync.ts:186-201`, mobile twin): B-02, send `areasOfFocus` (from `service.SVC-SLP-01`), `challenges` and `communicationNotes` for therapists.
- Codex (`apps/web/src/server/services/e2e/staging-personas.ts`): the web persona seed now receives `learnerJourneyPersonas` in the manifest body and ignores it (it destructures P1 to P5 only). If the web app needs its own rows for Persona 2 (people, guardians, consents) for the parent and caregiver pages, seed them from `learnerJourneyPersonas.p2LjMotorAccess`; the platform seed here does not write the web database.
- Antigravity: nothing required. If the crosswalk (WS2 step 0) retires "Through a partner" or "With a partner's help", tell me so the journey picks the new label.

## Merge risks for the lead

- `wip/claude-lj-ws1` also edits the persona seeder for Persona 1. Expect small conflicts in `scripts/ops/seed-staging-personas.mjs` (the `learnerJourneyPersonas` object, `syntheticTenants`, `testBridgeTenants`, the validator), `scripts/ops/seed-staging-personas.d.mts` (`learnerJourneyPersonas` type), `services/identity-svc/scripts/staging-personas-seed.ts` (plan arrays and consumer plans) and possibly `services/identity-svc/tests/d02-staging-personas-seed.test.ts` (tenant count). Keep both personas. The d02 test on this branch compares the tenant count to `manifest.syntheticTenants.length`, so it stays right with both.
- The harness commit is identical on WS2, WS3 and WS4; merge any order.
- The release gate step gains two lines; if WS1 edits the same step, keep all lines.

## Still open

- B-01, B-02, B-13 are not fixed by this branch (other lanes). They are open until those fixes land and the journeys pass on staging.
- The hermetic discovery-stack variant of B-01 (on `playwright.lj-discovery.config.ts`) was not written; the staging journey covers README 6.6.
