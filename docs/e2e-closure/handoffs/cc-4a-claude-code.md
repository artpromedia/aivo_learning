# Hand-over: CC-4 part A (Claude Code)

Package CC-4, steps 1, 2 and 6: prove the November 28 learner-journey wave and report scorable lesson coverage. Steps 3, 4 and 5 (P4 / E2E-10, the placement reminder / E2E-11, the literacy-language statement / E2E-13) are CC-4 part B's.

- Branch: `worktree-agent-a5c0b553a635624e9` (a local worktree; not pushed). Base `68fca8b2`.
- Head: the commit that adds this note (`git log -1` on the branch).
- Findings addressed: E2E-07 (verification and coverage), and from the LJ review B-01, B-13, C-A1 (choices), C-A4, C-A5, INK-03 and INK-04 (service side), SUB-01 (report).
- Acceptance steps advanced: S1 (a partner-assisted learner's functioning level is recorded as SUPPORTED, not PRE_SYMBOLIC), S2 (discovery stays scored in partner mode; choices can be heard; "Can't access" no longer ends the run). Evidence only, no change: S4 and S5 (the coverage matrix; scratch pad storage refusal).

## Commits

| Commit | Subject | Notes |
| --- | --- | --- |
| `330e893d` | fix(learning-svc): refuse scratch pad turn-in without storage and read the cluster recognizer URL | Earlier agent; reviewed (below). |
| `e0bcf0f8` | fix(assessment-svc): keep a partner-assisted learner on the scored discovery run | Earlier agent; reviewed. Touches `clone_pipeline.py` (below). |
| `b504ca93` | fix(assessment-svc): withhold diagnoses and professional notes from non-parent caregivers | Earlier agent; reviewed. |
| `217df8f9` | test(learning-svc): compute the scorable lesson matrix per tutor and grade | Step 6 script, test and CSV. |
| `77b47e84` | fix(assessment-svc): warn before a second skip ends the discovery run | Includes the earlier agent's untracked C-A5 route test, finished. |
| `b47f6086` | fix(web): speak every discovery choice and send can't-access as a barrier | Web only; no `apps/mobile` change in this branch. |
| `f31eca05` | test(e2e): align the WS3 discovery journey with the barrier kind the runner sends | |
| `b1966e05` | docs(e2e-closure): report scorable lesson coverage per tutor and grade | |
| `ea433c6c` | docs(e2e-closure): record the LJ wave verification by workstream | |
| this commit | docs(e2e-closure): hand over CC-4 part A | |

### Review of the three earlier commits

I read each diff and ran its tests (all pass; outputs below).

- `330e893d`: correct. Submit and export refuse with a typed, non-retryable 503 before changing state, log it and count it (`learning_svc_scratch_pad_storage_refusals_total`); reads skip local disk in production-like processes. The recognizer client reads `MATH_RECOGNIZER_URL` first, then `MATH_RECOGNIZER_SVC_URL`, and has no localhost default in production or staging. The commit message calls the first name "the service-specific name", which matches the code comment. Boot is deliberately not fatal.
- `e0bcf0f8`: correct. PRE_SYMBOLIC now comes from `communicationMode === "pre_symbolic"` only; `partner_assisted` and `hand_over_hand` map to SUPPORTED. The assessment-svc route test pins both to SUPPORTED (`lj-ws2-persona2-partner-scored-run.test.ts`, assertions at lines 77 and 159), as the lead asked. Existing PRE_SYMBOLIC rows are not migrated (open item 3).
- `b504ca93`: correct. One behaviour change to know: an accepted co-parent seat used to get 403 on the insights route and now gets the full parent view. The response gains `access.scope` and `access.withheld`.
- All three carry the trailer `Co-Authored-By: Claude Fable 5.2`, not the `Claude Opus 5.5` line this session uses. I did not rewrite them. If you want one trailer, amend them before you merge (they are not pushed).
- Each added its suite to `scripts/ci/db-certification-manifest.json`; I added `lj-ws3-access-barrier-route.test.ts` (minCases 4). `node scripts/ci/db-certification.mjs check-manifest` passes.

## The `clone_pipeline.py` change (for you to reconcile)

Made in `e0bcf0f8`. I made no further change to the file. Exactly:

- File `services/brain-svc/src/brain_svc/services/clone_pipeline.py`, function `_level_from_parent_signals`:
  - `if comm == "pre_symbolic" or device == "partner_assisted": return "PRE_SYMBOLIC"` became `if comm == "pre_symbolic": return "PRE_SYMBOLIC"`, with a comment naming B-01 and the matching assessment-svc rule.
  - `if comm in ("aac_device", "sign_language") or device == "guided": return "SUPPORTED"` became `... or device in ("guided", "partner_assisted", "hand_over_hand"): return "SUPPORTED"`.
  - The `NON_VERBAL` and `LOW_VERBAL` branches are unchanged, so `non_verbal` + `partner_assisted` is NON_VERBAL.
- File `services/brain-svc/tests/test_clone_pipeline.py`, `TestDeriveFunctioningLevel` parameters: `("verbal", "partner_assisted", "typing", "PRE_SYMBOLIC")` became `"SUPPORTED"`, and three rows were added: `("verbal", "hand_over_hand", "typing", "SUPPORTED")`, `("pre_symbolic", "partner_assisted", "typing", "PRE_SYMBOLIC")`, `("non_verbal", "partner_assisted", "typing", "NON_VERBAL")`.
- The CC-4b version adds `responseMethod "eye_gaze"` to NON_VERBAL and `deviceInteraction "with_prompts"` to SUPPORTED. Those do not conflict with the lines above; the combined table matches `services/assessment-svc/src/services/legacy-functioning-level.ts` as it stands in this branch.

## Local test commands and their real output

Postgres suites ran against a throwaway PostgreSQL 16 cluster at `/var/tmp/cc4a-pg` (port 55434, started by the earlier part-A agent, `packages/db` migrations applied), synthetic data only. Python suites ran in a venv at `/var/tmp/cc4a-ai-venv` (ai-svc `requirements.txt` and `requirements-dev.txt`) and the existing `/var/tmp/cc4a-brain-venv`.

```text
$ cd services/assessment-svc && DATABASE_URL=postgres://postgres@127.0.0.1:55434/cc4a_assess \
    npx tsx --test test/lj-ws3-access-barrier-route.test.ts
ok 1 - C-A5: two access barriers in a row do not end the run
ok 2 - C-A5: a barrier between two real skips does not reset the learner's own skip signal
ok 3 - C-A5: a barrier kind outside the taxonomy is refused
ok 4 - C-A5: an answered item clears the skip warning; barriers alone never raise it
# tests 4  # pass 4  # fail 0
(without the route change: # pass 2  # fail 2)

$ ... npx tsx --test test/baseline-run-authority.test.ts test/baseline-skip-resume.test.ts \
    test/baseline-access-barrier.test.ts test/baseline-finalization-state.test.ts \
    test/lj-ws2-persona2-partner-scored-run.test.ts test/lj-ws2-parent-insights-caregiver-view.test.ts \
    test/lj-ws3-access-barrier-route.test.ts
not ok 23 - a pause is a discovery write too: refused and unrecorded while consent is not effective; ...
# tests 39  # pass 38  # fail 1
(the one failure also fails at the base: the local database has no frozen discovery-v1 bank,
 "requires a frozen DB assessment bank; the dev seed serves legacy selection only")

$ cd services/assessment-svc && npx tsc --noEmit -p .        -> exit 0

$ cd services/learning-svc && DATABASE_URL=postgres://postgres@127.0.0.1:55434/cc4a_learning LESSON_CHOICE_SHUFFLE=off \
    npx tsx --test tests/lj-ws7-scratch-pad-storage-and-recognizer.test.ts tests/ls3-studio-today-source.integration.test.ts \
    tests/stu04-studio-envelope-gate-measure.test.ts tests/ws6-reserve-rls-offline.test.ts tests/cc4-scorable-lesson-coverage.test.ts
# tests 23  # pass 23  # fail 0  # skipped 0

$ cd services/tutor-svc && DATABASE_URL=postgres://postgres@127.0.0.1:55434/cc4a_tutor \
    npx tsx --test tests/lj-ws5-homework-contracts.test.ts tests/lj-ws5-homework-helper-route.test.ts \
    tests/lj-ws5-homework-step-plan.test.ts tests/lj-ws5-homework-turn-in.test.ts tests/k-lessons-route.test.ts \
    tests/crf-homework-solution-reveal.test.ts
# tests 86  # pass 86  # fail 0  # skipped 0

$ cd services/identity-svc && DATABASE_URL=postgres://postgres@127.0.0.1:55434/cc4a_ident \
    npx tsx --test tests/lj-staging-personas-seed.test.ts
# tests 2  # pass 2  # fail 0

$ cd services/ai-svc && python -m pytest -q tests/test_homework_capabilities_lj_d4.py \
    tests/test_lj_ws1_lesson_target.py tests/test_subject_activity_catalog.py
154 passed, 1 warning in 12.82s

$ cd services/brain-svc && python -m pytest -q tests/test_clone_pipeline.py
45 passed in 0.65s

$ cd apps/web && npx vitest run src/app/onboarding/baseline-adaptive/__tests__/
Tests  11 passed (11)
(lj-ws3-discovery-child.test.tsx without the component change: Tests  4 failed (4))

$ cd apps/web && npx vitest run src/components/learner/homework-capture/HomeworkCapture.test.tsx \
    src/components/learner/homework/HomeworkWorkspace.test.tsx
Tests  83 passed (83)

$ cd apps/web && npx vitest run src/i18n/__tests__/coverage.test.ts      -> Tests  19 passed (19)
$ cd apps/web && npx tsc --noEmit -p .                                   -> 0 errors
$ cd apps/web && npx eslint <the three changed files>                    -> no output
$ node scripts/check-i18n-call-sites.mjs   -> i18n call sites: scanned 1328 file(s); 0 defect(s)
$ node scripts/i18n/ui-term-consistency.mjs -> 2 finding(s), 2 accepted, 0 unexpected, 0 stale baseline entries

$ cd packages/lesson-shell && npx vitest run tests/lj-ws4-teach-guided.test.ts tests/lj-ws6-renderable-contract.test.ts tests/lj-ws7-work-mode.test.ts
Tests  13 passed (13)
$ cd packages/scratch-pad && npx vitest run src/__tests__/lj-ws7-work-mode-policy.test.ts   -> Tests  4 passed (4)
$ cd packages/content-pack && npx vitest run src/__tests__/lj-d7-floor-candidates.test.ts src/__tests__/math-load-bands.test.ts
Tests  6 passed (6)
$ cd packages/item-bank && npx vitest run src/__tests__/k2-choice-media.test.ts             -> Tests  3 passed (3)
$ pnpm --filter @aivo/prelearner test                                                        -> # tests 38 # pass 38
$ services/math-recognizer-svc, packages/stage-engine, packages/answer-withholding: pnpm test -> 128, 47, 341 passed
$ ml/evals: pytest handwriting_ink/tests; homework_answer_leak/tests + homework_step_plans/tests; homework_ocr/lj_ws5_fixtures/tests
3 passed; 3 passed; 2 passed

$ node --test scripts/ci/__tests__/release-persona-gate-ruleset.test.mjs scripts/ci/__tests__/check-storage-fallback-config.test.mjs \
    scripts/ci/__tests__/math-recognizer-deploy-shape.test.mjs scripts/ci/__tests__/check-web-runtime-public-flags.test.mjs \
    scripts/ops/__tests__/seed-staging-personas-lj.test.mjs
# tests 30  # pass 30  # fail 0

$ pnpm ci:helm-validate                    -> 1 chart(s) linted, 0 chart(s) failed
$ node scripts/ci/db-certification.mjs check-manifest
[db-certification] manifest matches source discovery (... assessment-svc: 69 ... required DB suites)
$ cd e2e && npm run typecheck              -> typecheck-guards: OK
$ cd e2e && npx playwright test --config <c> --list
  playwright.learner-journeys.config.ts 18 tests; playwright.lj-discovery.config.ts 5;
  playwright.lj-scratchpad-turnin.config.ts 1; playwright.lj-staging.config.ts 7; playwright.adaptive-persona.config.ts 24
$ node scripts/check-doc-hygiene.mjs       -> PASS — 0 findings
```

## What the lead must run

In CI on the integration branch (dispatch `ci.yml` as usual): the assessment-svc DB certification leg now includes `test/lj-ws3-access-barrier-route.test.ts`; the learning-svc leg runs `tests/cc4-scorable-lesson-coverage.test.ts` (no database); apps/web unit tests include `lj-ws3-discovery-child.test.tsx`.

The failing `baseline-run-authority.test.ts` case above should pass in the certification leg, where the reviewed v2 bank is imported. If it does not, it is not from this branch (it fails at the base locally).

On the candidate (gated journeys, written and not run by me; each is skipped unless `AIVO_LJ_ACCEPTANCE=1`):

```bash
# WS3 discovery child experience (FD-2 discovery stack)
AIVO_LJ_ACCEPTANCE=1 DISCOVERY_UI_PLAYWRIGHT_CONFIG=playwright.lj-discovery.config.ts DISCOVERY_UI_MIN_PASSED=1 pnpm e2e:discovery-ui
# WS2 caregiver linkage and WS4 lesson hosts (staging; fixtures in AIVO_LJ_FIXTURES_JSON)
cd e2e && AIVO_LJ_ACCEPTANCE=1 E2E_BASE_URL=<candidate web origin> AIVO_LJ_FIXTURES_JSON="$(cat lj-fixtures.json)" npx playwright test --config playwright.lj-staging.config.ts
# WS6 Today tiles and the subject matrix (production flag profile)
cd e2e && AIVO_LJ_ACCEPTANCE=1 AIVO_LJ_FLAG_PROFILE=production E2E_BASE_URL=<candidate web origin> npx playwright test --config playwright.learner-journeys.config.ts
# WS7 scrap pad turn-in, pen on web
cd e2e && AIVO_LJ_ACCEPTANCE=1 AIVO_LJ_TURNIN_FIXTURES_JSON="$(cat lj-turnin-fixtures.json)" E2E_BASE_URL=<candidate web origin> npx playwright test --config playwright.lj-scratchpad-turnin.config.ts
# WS1 Persona 1 (staging persona gate)
cd e2e && npx playwright test --config playwright.adaptive-persona.config.ts --grep "LJ WS1 Persona 1"
```

Maestro (simulator; the flows are under `apps/mobile/.maestro/pending-fixture/` and need moving into `flows/` with a journey-group mapping first): `lj-ws3-discovery-child.yaml`, `lj-scratchpad-turnin-touch.yaml`, through `scripts/ci/run-maestro-with-secure-pin.mjs`.

Expected on the candidate: WS1 Persona 1, the WS3 C-A8, C-A10 and K to 2 default cases, the WS4 Studio host case, the WS6 subject matrix and the WS7 turn-in journey fail until the lane work listed in the verification document lands. They are not regressions from this branch.

Also: `actionlint .github/workflows/adaptive-persona-release-gate.yml` (not installed here), and an axe run of `/onboarding/baseline-adaptive` at 390 px and 1280 px.

## UI change evidence

`b47f6086` changes the discovery runner (`AdaptiveBaselineRunner`). I could not take screenshots or run axe: there is no browser session against a running web app here. What changed on screen: a 44 px round speaker button at the top right of each answer tile (tiles gained right padding so labels do not run under it), a one-line status message under the action row when one more skip would end the run, and no provenance chip for the learner or parent. Please take the 375 px and desktop screenshots and the axe result on the candidate.

## Docs changed

- `docs/e2e-closure/cc-4-lj-wave-verification.md` (new)
- `docs/e2e-closure/cc-4-scorable-lesson-coverage.md` and `.csv` (new; the CSV is generated by `services/learning-svc/scripts/scorable-lesson-coverage.ts --write`)
- `docs/e2e-closure/handoffs/cc-4a-claude-code.md` (this note)
- `apps/web/messages/en.json` and `es.json`: four keys added under `assessmentEcosystem.baseline` (`speakChoice`, `skipWarning`, `cantAccessItem`, `cantAccessToast`). Other locales fall back to English.

## The three most important failures

1. A-02 (P0): the "grade-7 objective at grade-5 presentation" contract is on no live path. learning-svc serves no `targetObjective` and sends no `target_objective`; ai-svc accepts it but nobody calls it so. Devin's WS1 branch never landed.
2. INK-01 and INK-02 (P0): the in-lesson pad is still scratch only and no screen calls turn-in. The service side now refuses honestly without storage, but nothing a learner writes is judged.
3. SUB-01 (P0): 89 of 182 tutor and grade cells have no authored scorable lesson and are covered only by the hosted window; after 2026-12-05, 67 have nothing. Writing and life skills have no authored lesson at any grade.

## Open questions

1. A-05 (a re-baseline overwrites a parent-approved band) sits between placement consent (CC-4 part B) and the assessment lane. Who takes it?
2. C-A1 needs read-aloud on by default for K to 2. The runner has no grade before the run starts. Should the start response carry the grade band, or should the pages pass it?
3. B-01 backfill: learners already stored as PRE_SYMBOLIC by the old rule. Is a data migration wanted, or is re-submitting the parent assessment enough?
4. The earlier commits' `Claude Fable 5.2` trailers: keep or amend?

## What I could not do

- Run anything on staging, a simulator or a device, or any gated journey (by the package rules).
- Screenshots and axe for the runner change (no running web app or browser here).
- `actionlint` and Maestro's syntax check (not installed).
- Read Vault: whether production `AIVO_TEST_BRIDGE_TENANTS` is `*` decides how many learners the hosted-only cells reach today.
- Build the lane work the base is missing (Devin WS1 to WS5 and WS7, every Codex LJ task). Each is recorded with evidence and a proposed owner in the verification document; most need more than a day, a migration, or educator-authored content.
- Mobile: I made no `apps/mobile` change; C-A1, C-A4 and C-A5 are fixed on web only.
