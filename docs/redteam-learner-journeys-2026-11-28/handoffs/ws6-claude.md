# WS6 handoff: Claude Code lane (`wip/claude-lj-ws6`)

Base: `96c5678aa`. Scope: README section 7, WS6, Claude Code items 1 to 5.

## Commits

| Commit | Subject | Findings |
| --- | --- | --- |
| `57301c776` | feat(ai-svc): per-subject activity catalog for lesson-shell prompts | SUB-06 (ai-svc side), part of SUB-01 |
| `3e2382a47` | fix(infra): keep the staging unified Studio flag a runtime value | STU-08 |
| `37d164280` | test(e2e): Today tiles open a lesson or an honest not-ready state (STU-01) | STU-01 (E2E check only) |
| `36a13edb5` | test(e2e): subject matrix journey, 16 subjects by 4 band groups | SUB-01 to SUB-04 (E2E check only) |
| this note | docs(redteam): WS6 Claude Code handoff | |

## What changed

### 1. Per-subject activity catalog in ai-svc

- New `services/ai-svc/src/ai_svc/services/subject_activity_catalog.py` (`subject-activity-catalog/1`). All 16 subjects of `packages/billing-entitlements/src/subjects.ts` have a catalog: for every one of the 11 generated-activity templates, a line saying what that template is in the subject; the subject's own activities mapped onto templates; and subject safety rules.
- Speech (Echo): say it aloud on `explain-your-thinking@1` (speak), hear and choose on `choose-answer@1`, sound sort on `sort-into-groups@1`. Music (Cadence): hear and choose, clap the pattern on `put-in-order@1`, perform and tell on `speak`, with a quiet option. PE (Vigor): move then order, move and tell, show the position on `draw-to-show@1`; small space, no equipment, a seated version, no body measurements. World languages (Lingua): speak and respond, hear and choose. SEL, life skills and executive function: pretend scenarios only, no private details.
- No new template and no new step kind. The template library, the examples and the shared fixture `packages/lesson-shell/fixtures/generated-activity-contract.json` are unchanged. The block is appended after the template rules (outside the example), names only templates the plan uses, and an unknown subject gets no block, so the generic catalog stays the fallback.
- Umbrella labels: "Reading & Writing" resolves to writing when the topic names a writing skill (for example `.W.1`), else reading; "Executive Function & Life Skills" resolves to life skills when the topic names money, safety, cooking and similar, else executive function.
- `prompts/versions.py`: `content_generation` bumped to `content-generation/2026-11-28.1`.
- `tests/test_lesson_studio_v1.py`: the LESSON_SHELL byte pin now hashes the user prompt with the subject block removed, so everything else is still proven byte-identical.

### 2. STU-08: staging web Studio flag

I did NOT add a build argument, on purpose. Staging and production run the same web digest: `deploy-staging.yml` stamps `staging-certified-<sha>` on the digest it deployed and `deploy-production.yml` promotes exactly that digest. A build-time `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` would either be inert in staging (built false) or ship to production inside the promoted digest (built true).

Checked with next 15.5.28 (the version `apps/web` pins) on a minimal app in my scratch directory: a server page built WITHOUT the variable printed ON with `true` at runtime and OFF with `false` at runtime; built with it set to `false`, it printed OFF with `true` at runtime. Both Studio pages (`studio/[occurrenceId]/page.tsx`, `stage/[tutorId]/page.tsx`) read the flag server-side and pass it down, and the Dockerfile does not set it, so the staging ConfigMap value already reaches them. The evidence's "probably inert" does not hold for these pages. I did not build the real apps/web image.

Added `scripts/ci/check-web-runtime-public-flags.mjs` (+ tests), run in `ci.yml`: no Dockerfile ARG/ENV and no workflow build-arg for the flag, readers are server files (the client fallback in `LearningStudioHost.tsx` is allow-listed), staging sets "true", base and production never turn it on. Comments added in `web-image.yml` and the staging overlay. Production values unchanged.

### 3. and 4. E2E (gated)

- `e2e/tests/learner-journeys/today-tiles-servable.spec.ts` (`@lj-today`): signs in each learner actor from `E2E_PERSONA_FIXTURES_JSON` (default `p1Learner`, `p4`), lists every Today tile (`today-start-*`, `plan-card-*` links), opens each and classifies the landing. Fails on a retry loop, on a Studio route that does not serve, and on a prepare refusal `authored_only_no_studio_equivalent` that is not `retryable: false`.
- `e2e/tests/learner-journeys/subject-matrix.spec.ts` (`@lj-subjects`): 16 subjects by K-2, 3-5, 6-8, 9-12 as data (`e2e/learner-journeys/subject-matrix.ts`). `sample` = 16 cells, rotations cover all 64; `full` = 64. Each cell must reach a scored lesson or the not-ready state.
- Shared classifier `e2e/learner-journeys/servable.ts`. Outcomes: scored_lesson, practice_lesson, lesson (no scoring marker), not_ready, refused (no retry), retry_loop (a retry still fails after 2 presses).
- Gating: both specs skip unless `AIVO_LJ_ACCEPTANCE=1`; the Today spec also requires `AIVO_LJ_FLAG_PROFILE=production`. They run only through `e2e/playwright.learner-journeys.config.ts`; the default config's `api` project ignores `tests/learner-journeys/`. No other config matches the directory.
- Workflow `.github/workflows/learner-journeys-acceptance.yml`: on pull requests into release/* (path-filtered) it only typechecks, unit-tests and lists. The staging job runs on `workflow_dispatch` and a nightly schedule (never push), only when the repository variable `AIVO_LJ_ACCEPTANCE` is "1"; nightly is `full`, dispatch takes `sample` or `full`. The Today step also needs `vars.AIVO_LJ_FLAG_PROFILE == 'production'`. Secrets it reads: `E2E_PERSONA_FIXTURES_JSON`, `AIVO_LJ_SUBJECT_MATRIX_JSON` (new, not provisioned).

## Commands run (real results)

| Command | Result |
| --- | --- |
| ai-svc `pytest -q tests` (full suite) | 3340 passed, 22 skipped |
| ai-svc `pytest tests/test_subject_activity_catalog.py` | 126 passed |
| ai-svc `pytest tests/test_lesson_shell_activity_prompt.py` (with the catalog tests) | 183 passed |
| ai-svc `ruff check .` (ruff 0.15.8, the CI pin) | All checks passed |
| ai-svc `mypy` | Success: no issues found in 152 source files |
| `node --test scripts/ci/__tests__/check-web-runtime-public-flags.test.mjs` | 5 pass, 0 fail |
| `node scripts/ci/check-web-runtime-public-flags.mjs` | OK |
| `node scripts/ci/verify-rendered-web-env.mjs` | OK, 10 required vars present |
| `kustomize build infra/k8s/web/overlays/{staging,production}` | staging renders the flag "true"; production has 0 occurrences |
| `node scripts/check-adaptive-no-bypass.mjs` | passed |
| `bash scripts/ci/validate-workflows.sh` | PASS 3, SKIP 5, FAIL 0 (helm lint/template passed; actionlint not on PATH there) |
| `actionlint` 1.7.12 on learner-journeys-acceptance.yml, web-image.yml, ci.yml | exit 0 |
| e2e `npm run typecheck` | tsc clean, typecheck-guards OK |
| e2e explicit `tsc` on the two specs, the unit test and the config | exit 0 |
| e2e `node --experimental-strip-types --test learner-journeys/subject-matrix.test.ts` | 3 pass |
| e2e `playwright test -c playwright.learner-journeys.config.ts --list` | 18 tests (sample); 66 with `AIVO_LJ_MATRIX_MODE=full` |
| e2e same, executed without the gate | 18 skipped |
| e2e `playwright test --project=api --list` | 226 tests in 34 files, none from learner-journeys |
| Next.js runtime check (minimal app, next 15.5.28) | as described in section 2 |

Not run: the journeys against staging (no staging access from this session, and the fixes they check are not merged); a build of the real apps/web image; learning-svc tests (I changed nothing there). No model was called.

## Contract shapes other lanes must match

- Lesson root marker (Codex): `data-lesson-scoring="scored" | "practice"` on the served lesson root in the lesson shell and the Studio host. Without it a lesson classifies as `lesson` and the subject matrix fails the cell.
- Not-ready marker (Codex): `data-servable-state="not_ready"` on every honest not-ready panel (Today, lesson shell gate, Studio refusal). Until then the existing `lesson-gate-pick-another-tutor` gate counts as not ready.
- Studio refusal (Devin, already on `wip/devin-lj-ws6` f471ddf07): prepare body `{ code: "lesson_generation_unavailable", reason: "authored_only_no_studio_equivalent", retryable: false }`; the screen offers no Retry. The Today spec asserts both.
- today-source (Devin, f471ddf07): no Studio target unless prepare serves it. The Today spec fails any tile that lands on `/learner/studio/<id>` without a lesson.
- Subject matrix fixture (ops / seeder): `AIVO_LJ_SUBJECT_MATRIX_JSON` keyed `<subject>/<band>` (subject ids from billing-entitlements, for example `life/9-12`), each `{ learnerId, pin (4-6 digits), grade (in the band), entry?: { todayTaskId } | { path: "/learner/..." } }`. Default entry is `/learner/stage/<tutor>`.
- Generated carriers ai-svc is waiting for (`MISSING_KINDS` in the catalog): `listen` (audio cue on a choice step), `move` (a generated template on the shell `move` carrier), `perform` (a generated template on the `pads` carrier), `speak-scored` (a keyed speech check).

## Requests for other lanes

Devin (`wip/devin-lj-ws6`):
1. Bump `LESSON_PROMPT_VERSION` in `services/learning-svc/src/services/lesson-script-versions.ts` (2.2.0 to 2.3.0): the LESSON_SHELL prompt now carries the subject block, so cached scripts should re-key, and any scorecard must be sealed against the new value.
2. STU-01 server fix, SUB-04 scoring on Studio assignments and SUB-05 subject keys, as in README section 7. The Today spec asserts the shapes above.
3. `AIVO_STUDIO_ENVELOPE_GATE_MEASURE`: I did not touch learning-svc production values in this branch, so it stays unset (off) there. Set it explicitly to "false" in `infra/helm/aivo-service/values-production-learning-svc.yaml` when that file is next edited, or ask me to.

Codex (`wip/codex-lj-ws6`):
1. Today keeps the lesson-shell target when the Studio cannot serve; refusal copy without raw codes, with the `readyTutors` offer (STU-06).
2. The two markers above (`data-lesson-scoring`, `data-servable-state="not_ready"`).
3. Unified host kinds (STU-05), including `move`, `pads` and `speak`, so the generated carriers below can render.
4. No Dockerfile ARG is needed for STU-08. Please do not add one for `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` (the new CI guard fails if one appears). Keep reading it in server pages.

Antigravity (contract, `packages/lesson-shell`):
1. Generated-activity templates for the missing carriers: a listening cue on choice steps, a movement template on `move`, a performance template on `pads`, and a keyed speech check. When they exist, ai-svc moves the Echo, Cadence, Vigor and Lingua stand-ins onto them (each stand-in names its `missing_kind`).
2. SUB-06 Studio tool kinds for speech, listening, movement and performance.

## Still open

- STU-01 itself (server and client) is not fixed here; only the check exists.
- The subject catalog changes what the prompt asks for; no model output was evaluated, so its effect on generated lessons is unmeasured.
- The staging job needs the `AIVO_LJ_ACCEPTANCE` and `AIVO_LJ_FLAG_PROFILE` repository variables, the `AIVO_LJ_SUBJECT_MATRIX_JSON` secret, and a target with production flag values for the Today spec. None is set.
