# WS4 handoff: Claude Code (`wip/claude-lj-ws4`)

Workstream: WS4, teach, then guide, then let them practise (README section 7, "Claude Code"). Base: `96c5678aa`. Evidence read: C (journey 2).

## Commits and the findings they close

| Commit | What | Findings |
| --- | --- | --- |
| `test(e2e): add a gated harness and configs for the LJ wave acceptance journeys` | Shared LJ harness and configs. Byte-identical to the same commit on `wip/claude-lj-ws2` and `wip/claude-lj-ws3` | infrastructure |
| `feat(tutor): give a kindergartner one more try at the missed item after a reteach` | `services/tutor-svc` routing and its route tests | C-B4, kindergarten part: closed |
| `test(e2e): add a gated LJ WS4 check that every lesson host teaches, guides, then practises` | `e2e/tests/learner-journeys/ws4-teach-guide-practice.staging.spec.ts` | acceptance check for C-B1, C-B2, C-B3, C-B4 (hosts) |
| this note | handoff | |

## The kindergarten retry (C-B4)

Before: a miss on guided practice, independent practice or a formative check routed once to the skill's reteach step, then the lesson resumed after the missed step. The child never tried the missed item again (`services/tutor-svc/src/lib/k-lesson-steps.ts`, `nextStepAfter`).

Now:
- after the routed reteach (whatever its result), `nextStepAfter` returns the missed step itself, so the learner gets one more try;
- capped at one: a miss on the retry finds the reteach already served and moves on after the item; a step that already has two misses ("incorrect" or "support" rows) is never sent back again. The route passes `missesByStepId` from the attempt rows (`historyOf` in `src/routes/kLessons.ts`); without it, the one-reteach-per-skill rule is the cap;
- the rest is unchanged: a guided miss is still "support" (no red X, no "incorrect"), each attempt is its own row with its own `attempt_no`, hints and support evidence are recorded as before, draw and narration never route, summative and prerequisite probes never route;
- the retry row is recorded as `supported = true`, because a reteach row exists for the skill (`supportedFor`); the first try keeps its own value (false on independent practice);
- resume (`GET /steps`, `work.resumeStepId`) lands on the retry after the reteach and on the next step after the retry, for plain answers (tested). Extended (`work`) answers store `nextStepId` from the same routing call; that path is not separately tested.

Web and mobile already follow `nextStepId` (`KStageClient` remounts the step by `stepId`), so no client change is required for the retry to render.

## Files touched (all in lane)

- `services/tutor-svc/src/lib/k-lesson-steps.ts`, `services/tutor-svc/src/routes/kLessons.ts`, `services/tutor-svc/tests/k-lessons-route.test.ts`
- `e2e/playwright.config.ts`, `e2e/discovery-ui/launcher.ts`, `e2e/playwright.lj-discovery.config.ts`, `e2e/playwright.lj-staging.config.ts`, `e2e/tests/learner-journeys/lj-harness.ts` (harness commit)
- `e2e/tests/learner-journeys/ws4-teach-guide-practice.staging.spec.ts`
- this file

## Tests added

In `services/tutor-svc/tests/k-lessons-route.test.ts`:
- pure routing: after the reteach the missed step comes back (also after a reteach miss); a missed retry moves on; a step with two misses is not retried; existing rules unchanged.
- route, real Postgres: "C-B4: a guided miss goes to the reteach, then back to the same item for one more try; a correct retry is recorded as supported" (rows `[1, support, true], [2, correct, true]`, resume lands on the retry).
- route, real Postgres: "C-B4: an independent miss gets one retry after the reteach (supported); a missed retry moves on with no second reteach or retry" (rows `[1, incorrect, false], [2, incorrect, true]`, resume moves on).

The plain Nova launch plans a skill whose pack has no reteach step, so the existing route walk never reached the reteach branch. The new route tests open the lesson the way a school assigns one (a service caller with `objectiveSkillIds: ["ccss-math.K.CC.B.4"]`, whose pack `math-k-fall-2026` has a reteach). With the routing change reverted, the three C-B4 tests fail and the rest pass.

## The lesson-host check (E2E, gated)

`ws4-teach-guide-practice.staging.spec.ts` walks one served lesson per host (lesson shell, kindergarten stage, Learning Studio, homework) on staging and records each step's beat. It asserts: a teach step before the first guided step, a guided step before the first independent scored step, and a guided step that shows `data-testid="guided-tutor-turn"` while independent practice does not. A step counts as teach by its kind, not by sitting in the learn stage, so the homework quiz in the learn stage (C-B3) fails it.

Gate: no CI job runs `playwright.lj-staging.config.ts`, the `api` project ignores `tests/learner-journeys/`, and every test skips unless `AIVO_LJ_ACCEPTANCE=1`. CI typechecks it. Run from `e2e/`: `AIVO_LJ_ACCEPTANCE=1 E2E_BASE_URL=https://staging.aivolearning.com AIVO_LJ_FIXTURES_JSON="$(cat lj-fixtures.json)" npx playwright test --config playwright.lj-staging.config.ts --grep "LJ WS4"`.

Fixture section it reads, `ws4LessonHosts` in `AIVO_LJ_FIXTURES_JSON`: `Array<{ host: "lesson_shell" | "kindergarten" | "studio" | "homework"; actor: string; open: { today: string } | { path: string }; steps: Array<{ controls: Array<{ label; kind: "button" | "check" | "text" | "number" | "select"; value? }> }> }>`, the visible controls a learner uses for each step up to the first independent one. `actor` names a signed-in learner in `actors`. The LJ fixtures builder (`scripts/ops/seed-staging-personas-lj.mjs` on WS2) does not produce this section yet; it comes from a content file for the deployed lessons, as `p1.lessonSteps` does for the WS8 gate.

## Commands run (real results)

- `services/tutor-svc`, scratch Postgres 16 migrated with `pnpm --filter @aivo/db run db:migrate`, `@aivo/audit-svc` built: `DATABASE_URL=... pnpm test` (whole suite): 2303 tests, 2303 pass, 0 fail, 0 skipped.
  - A first whole-suite run on an unmigrated database without the audit-svc build had 3 failures, all environmental: `addon-grace-expiry.test.ts` (2, tenant insert on an unmigrated database) and `e3-homework-problem-session-complete.test.ts` (missing `services/audit-svc/dist`). Both pass after migrating and building (9 of 9), and the clean rerun above is green.
- `services/tutor-svc`: `npx tsc --noEmit -p tsconfig.json`: exit 0.
- `npx tsx --test tests/k-lessons-route.test.ts`: 22 tests, 22 pass, 0 skipped. With `src/` reverted: 19 pass, 3 fail (the C-B4 tests).
- `e2e`: `npm install --no-package-lock`, `NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck`: tsc clean, "typecheck-guards: OK". `npx playwright test -c playwright.lj-staging.config.ts --list`: 4 tests in 1 file. Run without the gate: 4 skipped.
- `node --test scripts/ci/__tests__/copy-selector-ratchet.test.mjs`: 1 pre-existing failure on the base commit (`adaptive-persona.spec.ts` and `learning-loop/learner-stage-v1.e2e.spec.ts`, one `getByText` each); nothing new from this branch.
- Not run: the lesson-host journey on staging (hosts not built yet, no staging access).

## Contract shapes other lanes must match

- Every lesson host marks its active step with `data-step-stage` and `data-step-kind` (the Learning Studio host already does: `apps/web/src/components/learner/studio/LearningStudioHost.tsx:1171`). Lesson shell and homework: inside `lesson-shell-root`. Studio: inside `studio-envelope-host`. The kindergarten stage keeps `data-k-phase` on `k-lesson-step`.
- A guided step renders `data-testid="guided-tutor-turn"` (the tutor's move of the worked example). Independent steps never do.
- Advance controls the journey uses: `lesson-next`, `homework-submit-work`, `studio-next-step-button`, `k-submit`, and a new `k-continue` on the kindergarten feedback continue button (it has no test id today, `KLessonStep.tsx:319`).

## Requests for other lanes

- Codex (`apps/web/src/components/learner/lesson-shell/StepActivity.tsx`, `LessonShellClient.tsx`, `apps/web/src/components/learner/kindergarten/KLessonStep.tsx`, mobile twins): the attributes and test ids above, with the distinct guided UI (WS4 Codex item 1).
- Antigravity (`packages/lesson-shell/src/types.ts`, `templates/homework.ts`): the schema rule and the homework fix (WS4 items 1 and 2), which this journey checks on the homework host.
- Devin (`services/learning-svc`): Studio on the shared envelope with a teach phase (WS4 Devin item 3), checked on the Studio host.
- Codex, kindergarten clients: no change needed for the retry, but please confirm progress dots or counts do not double-count a retried step (`apps/web/src/components/learner/kindergarten/KStageClient.tsx`, `apps/mobile/src/components/kindergarten/KStageNative.tsx`).
- Lead: a `ws4LessonHosts` content file for staging (one published lesson per host and the learner inputs per step).

## Merge risks

- The harness commit is identical on WS2, WS3 and WS4.
- `services/tutor-svc/src/lib/k-lesson-steps.ts` and `src/routes/kLessons.ts`: no other LJ lane owns them. If another Claude branch edits `historyOf` or `nextStepAfter`, keep `missesByStepId`.

## Still open

- C-B4 for the other hosts (Studio teach phase, one miss ladder across hosts), C-B1, C-B2, C-B3, C-B5, C-B6, C-B7: other lanes. The E2E check here goes green only when they land.
