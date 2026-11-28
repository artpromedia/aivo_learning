# Staging acceptance

Run the browser journeys from `e2e` against a staging deployment containing this branch. Use disposable synthetic accounts. S1 creates a family, S10 imports a roster, S14 consumes a voucher, and S15 changes a test subscription and requests deletion of one synthetic child. Use a fresh cohort for each run. The existing seed manifest describes the personas. The browser tests also need sign-in states, published lessons, and a billing test portal for that deployment.

| Run | Command |
| --- | --- |
| S1–S16 in the browser | `npx playwright test --config playwright.adaptive-persona.config.ts --grep @persona-ui` |
| Existing WS8 service diagnostics | `npx playwright test --config playwright.adaptive-persona.config.ts --grep-invert @persona-ui` |
| Two functioning levels per tutor | `LS5_MODE=sample LS5_ROTATION=0 npx playwright test --config playwright.studio-matrix.config.ts` |
| All 70 tutor and level combinations plus the two behavior checks | `LS5_MODE=full npx playwright test --config playwright.studio-matrix.config.ts` |
| Matrix coverage and Maestro flow construction, locally | `node --experimental-strip-types --test studio-matrix/matrix.test.ts` |
| Native studio matrix on a connected staging device | `node --experimental-strip-types studio-matrix/native.ts` |

Set `E2E_BASE_URL` to the staging origin. Supply `E2E_PERSONA_FIXTURES_JSON` using the `PersonaData` type in `fixtures.ts`.

To produce it:

1. Seed the platform database: `DATABASE_URL=... AIVO_PERSONA_SEED_TARGET=staging STAGING_PERSONA_PASSWORD=... pnpm --filter @aivo/identity-svc run seed:staging-personas`. Running it again resets the personas, including the P3 voucher.
2. Seed the web app: `FIXTURE_AUTH_TOKEN=... node scripts/ops/seed-staging-personas.mjs`.
3. Build the fixtures: `STAGING_PERSONA_PASSWORD=... node scripts/ops/seed-staging-personas.mjs --fixtures-out persona-fixtures.json --content persona-content.json --sign-in`. Ids come from the seed. Sessions come from signing each actor in. Values that exist only on staging (discovery prompts, lesson names, captions, meeting ids) come from the content file. The command refuses to write the file while any required value is missing; `--dry-run --fixtures` lists them. The file holds session cookies, so it is written with mode 0600 and must stay outside version control. Each entry in `actors` contains Playwright storage state from a synthetic user's UI sign-in. The signup, school badge, roster, and teacher sign-in journeys exercise the login screens. For P2, select the reviewed skill and framework reference from the deployed graph. P4 uses a stage task with the support dialog and a studio task with the saved board. S12 covers both the IEP journey and P4 stage access. S13 completes P4's studio lesson.

For S11, supply `p2.s11LearnerId` for a separate district learner without a parent on record, a pending placement recommendation for that learner, and their school badge in `p2.badge`. The seed's email-less parent placeholder permits the invitation UI. The canonical brain review currently requires a null `learners.parent_id`, which the schema disallows, so the approval assertion will report that the review is unavailable.

S15 refreshes the deletion status until the final erasure receipt appears, then checks that the sibling is still selectable. It uses the request ID from the same run unless `p5.deletionRequestId` identifies a prearranged request. For same-run completion, staging skips the grace hold for the seeded persona tenants and the family deletion worker walks their erasure DSARs through identity verification, assignment, approval and fulfilment (`AIVO_STAGING_SYNTHETIC_TENANTS`). Every data owner must still confirm the erasure before the receipt appears.

S1–S3 uses the learner created during the run. Supply `p1.discovery` as the prompt and single button choice for each item the canonical adaptive baseline serves from the staging bank. The later P1 journeys use the separate seeded learner and sign-in states.

For LS5, supply `LS5_FIXTURES_JSON` or a local `LS5_FIXTURES_FILE` matching `Assignment` in `../studio-matrix/cells.ts`. Key entries by tutor, level and language using `cellKey`. Each entry identifies a published Today assignment, its learner sign-in, the visible controls and subject tools, and the work to enter. The first-choice and rapid-guess checks use their own disposable assignments under `bot/first/` and `bot/rapid/`. Native cases also require the native step order, accessible labels, and expected feedback defined in `../studio-matrix/native.ts`. Keep credentials and storage state outside version control.

The timed S1/S4 case uses a separate fresh Free family in `timedOnboarding`. Supply its signup `email`, `password`, `emailCode` and ordered `actions` for the deployed curriculum, starting at the plan screen and covering consent, any required review and the learner handoff. Signup and child creation are fixed steps in the test. Each action selects a visible control by `label`, `button`, `link`, or `testId` and performs `click`, `fill`, `select`, or `check`. For example, a PIN field can be recorded as `{"by":"label","name":"Learner PIN","action":"fill","value":"2468"}`. The case times signup through the newly created child's live lesson and attaches elapsed milliseconds. A baseline, a preview, or a seeded learner session cannot satisfy the final check.

LJ WS1 Persona 1 (grade 7, math at grade 5; seed key `p1LjMathAtGrade5`) runs only with `AIVO_LJ_ACCEPTANCE=1`. Build its fixtures with `--lj` added to step 3. The seed fills `p1Lj.learnerId` and signs in the `p1LjLearner` actor. The content file supplies `p1Lj.discovery` (baseline answers that place math at grade 5 and ELA at grade 7), `p1Lj.mathLesson` (the Today name of the first math lesson) and `p1Lj.mathLoadBand` (the grade-5 row of the content-pack math-load band table: `deliveryLevel`, `maxOperand`, `allowedDenominators`, `maxDecimalPlaces`). Set `p1Lj.preConsented` to `true` when the parent gave the onboarding placement consent, so no approval card is expected. The test checks the served contract (`targetObjective`, `bridgeSkills`, `deliveryLevel`, `placementStatus`, `levelNotice`), measures the Flesch-Kincaid grade and the numbers of the served steps itself, and reads the parent's learner page.
