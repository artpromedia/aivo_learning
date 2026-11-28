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

Set `E2E_BASE_URL` to the staging origin. Supply `E2E_PERSONA_FIXTURES_JSON` using the `PersonaData` type in `fixtures.ts`. Each entry in `actors` contains Playwright storage state from a synthetic user's UI sign-in. The signup, school badge, roster, and teacher sign-in journeys exercise the login screens. For P2, select the reviewed skill and framework reference from the deployed graph. P4 uses a stage task with the support dialog and a studio task with the saved board. S12 covers both the IEP journey and P4 stage access. S13 completes P4's studio lesson.

S15 refreshes the deletion status until the final erasure receipt appears, then checks that the sibling is still selectable. It uses the request ID from the same run unless `p5.deletionRequestId` identifies a prearranged request. For same-run completion, use a synthetic staging tenant allow-listed for zero grace and arrange the identity verification, operator approval, and owner confirmations required by the erasure workflow.

For LS5, supply `LS5_FIXTURES_JSON` or a local `LS5_FIXTURES_FILE` matching `Assignment` in `../studio-matrix/cells.ts`. Key entries by tutor, level and language using `cellKey`. Each entry identifies a published Today assignment, its learner sign-in, the visible controls and subject tools, and the work to enter. The first-choice and rapid-guess checks use their own disposable assignments under `bot/first/` and `bot/rapid/`. Native cases also require the native step order, accessible labels, and expected feedback defined in `../studio-matrix/native.ts`. Keep credentials and storage state outside version control.

The timed S1/S4 case uses a separate fresh Free family in `timedOnboarding`. Supply its signup `email`, `password`, `emailCode` and ordered `actions` for the deployed curriculum, starting at the plan screen and covering consent, any required review and the learner handoff. Signup and child creation are fixed steps in the test. Each action selects a visible control by `label`, `button`, `link`, or `testId` and performs `click`, `fill`, `select`, or `check`. For example, a PIN field can be recorded as `{"by":"label","name":"Learner PIN","action":"fill","value":"2468"}`. The case times signup through the newly created child's live lesson and attaches elapsed milliseconds. A baseline, a preview, or a seeded learner session cannot satisfy the final check.
