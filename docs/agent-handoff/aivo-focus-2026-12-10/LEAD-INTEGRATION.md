# Lead plan: Claude Code (integration, the lesson refusal, fixtures, CI)

Claude Code is the lead and the only agent that pushes. This file is the lead's prompt. Start a lead session with: "Read `docs/agent-handoff/aivo-focus-2026-12-10/` and carry out `LEAD-INTEGRATION.md`."

Base: `main` at `05f14d466326d62e0383aab9560ea9437d6628f5`. Work on the session's assigned branch. Open one pull request only when the owner asks for it.

## 1. Lead's own work items

### L-0 · Read the evidence before fixing F-1

Run 1286 (run id 48542185869, commit `05f14d46`) is the first run whose refusal names the concept families (PR #568). From its `journey-evidence` log take the Focus error line: `driftFamilies=contract:<…>/lesson:<…>` and the correlation id. Record both in `lead-status.md`. If the owner can pull staging logs, ask for `lesson_envelope_gate_failed` and `lesson_shell.prepare_trace` for that correlation id (`objectiveDriftFamilies`, `contentSource`, `reserveHit`, `tryingAnotherCandidate`) and the contract's `curriculum.targetStatus`, `objectiveBinding.state` and target skill id against the cell's skill code.

If run 1286 passed the Focus journeys, F-1 is intermittent, not fixed: L-1 still stands, because nothing in the code makes the refusal impossible.

### L-1 · A validated objective cannot drift from itself (`services/learning-svc`)

Findings: `README.md`, F-1. Make the smallest change the evidence from L-0 supports, in this order of preference:

1. **One binding.** `usesContractTopic` (`src/services/lesson-generation-topic.ts:9-19`) and `servedObjectiveContextOf` (`src/services/served-lesson-gate.ts:857-891`) must select the objective text through one shared function, including the `graphSkillIds` match the gate uses, so generation and the gate cannot read different texts for one lesson.
2. **Stamp, for the target role.** When the contract has a validated, bound target objective, the stored and served lesson's `objective` is the contract text, not the model's paraphrase. The step-level alignment check still judges what the lesson teaches. Do not stamp bridge or practice lessons.
3. **Bridge and practice roles.** The prompt tells the model to point back to the destination objective (`services/ai-svc/src/ai_svc/services/prompt_builder.py:1039-1040, 1158-1163`), and the gate then compares against the bridge's own title. Accept either the bridge's family or the destination's.
4. **Recovery differs from the first attempt.** The second candidate (`src/routes/lesson-shell.ts:3061-3089`) is generated from the same cell with no feedback. Pass the contract families into the regeneration, or skip the second paid call when the first was refused for drift and nothing changed.

Never relax `objectiveDriftOf` into a check that cannot fail, and never skip the gate for a fixture learner.

Tests, each failing on the base: a table test that takes every objective the fixture learner can reach (the fixture syllabus in `scripts/ops/staging-fixture-controller-core.mts:1643, 1898-1908`, and the g3-5 Nova graph titles) through contract, generation topic and gate and asserts one text on both sides; a bridge-role case; a `graphSkillIds`-only binding case; a corpus of legitimate rewordings that must not drift; a real drift (fractions contract, geometry lesson) that must still be refused.

### L-2 · Fixture alias `lesson.servable` (decision D3)

In `scripts/ops/staging-fixture-controller-core.mts`, `e2e/fixtures/schema.ts`, `e2e/fixtures/required-state.yaml`, `e2e/fixtures/journey-fixture.schema.json` and `scripts/ops/staging-fixture-controller.md`:

- New internal read in learning-svc, service relationship only: `GET /api/learning/lesson-reserve/internal/ready-depth?learnerId=&tutorSlug=` returning `{ readyReviewedLessons }` from persisted state (proposed by Codex on run 1282, follow-up L12).
- The alias, for the web lane: resolve the tutor (`canonical.lessonTutor?.slug ?? "nova"`), require `lesson_tutor.content_qualified`'s two reads, ask for a reserve fill through the existing fill request, and wait (bounded by the converge's existing lease wait) until `readyReviewedLessons >= 2`: one for the strict setup and one for the ordinary-mode journey. Publish `tutorSlug` in the resolved ids. On timeout the alias fails by name with the last refusal code.
- Select it in the web converge `--only` list in `.github/workflows/deploy-staging.yml` and add it to the readiness count, so "READY" covers the prerequisite the Focus spec needs.

The lesson passes the same served-lesson gate at fill time and again at serve time. Nothing is bypassed.

### L-3 · Run the lock before merge

Wire Devin's `e2e/tests/ui/focus-strict-lock.ui.spec.ts` into a Playwright project and a required CI job on pull requests that touch `apps/web/src/**/focus/**`, `apps/web/src/components/learner/lesson-shell/**`, `packages/focus-contract/**` or the spec. Use the environment and seed Devin lists.

### L-4 · Compile the native Focus code

Add a non-shipping CI job that builds the Android `lesson-lock` module (`AIVO_LESSON_LOCK_ANDROID`) and, on a macOS runner, the iOS module with `AIVO_FOCUS_IOS=1` in a development configuration. It signs nothing and uploads nothing. It runs on changes under `apps/mobile/modules/**` and `apps/mobile/plugins/**`. Depends on Devin's D-5.

### L-5 · Items for the owner, recorded and not built

- Physical certification: all five targets in `docs/release/focus-certification-evidence.json` and all 17 lanes in `docs/release/focus-browser-matrix.json` have no run.
- Apple's Family Controls distribution entitlement for the app and its three extensions.
- `apps/mobile/eas.json`: `production-focus-future` sets the Play distribution for both platforms and links the Android lock module that `withLessonLock.js:73` says never ships to the Play Store. Needs a scope decision before any Focus build.
- A background sweep for "the learner left" if lazy evaluation (Antigravity A-2) is not prompt enough.

## 2. Integration order

1. Devin's first patch (D-1), then L-3, so the lock has pre-merge evidence before anything else changes.
2. L-1 and L-2.
3. Antigravity's A-1 to A-3.
4. Antigravity's A-4 with Devin's D-4, in one step. Never one without the other.
5. A-5, D-2, D-3, D-5, L-4.

Apply each patch with `git am` on the lead branch. Refuse a patch that touches a file outside its lane, carries no `Lane:` trailer, edits `.github/**`, or adds a skip, a retry or a longer timeout. Record each intake in `lead-status.md` with what the lead ran and what it did not.

## 3. Checks before the pull request

```bash
pnpm --filter @aivo/learning-svc typecheck && services/learning-svc/tests/run-tests.sh
node --test e2e/utils/*.test.ts scripts/ci/__tests__/*.test.mjs
NODE_OPTIONS=--max-old-space-size=4096 pnpm --dir e2e typecheck
(cd e2e && npx playwright test --list --project=staging-fixture-chromium)   # 20 tests, 4 files
NODE_OPTIONS=--max-old-space-size=6144 pnpm --filter @aivo/web typecheck
pnpm --filter @aivo/web exec vitest run src/lib/focus src/server/services/focus src/components/learner/focus src/components/parent/focus
pnpm audit:focus-truth
pnpm ci:web-feature-flags
```

Plus the fixture controller suite and Devin's UI spec. Correct any command above that does not match the repository, and record the real one.

## 4. Predicted staging run after merge

- Converge: `lesson.servable` verified, with `tutorSlug` in the manifest; readiness counts 11 aliases.
- Focus: five journeys pass. If the lesson is refused, the error begins `lesson prerequisite, not the Focus lock:` and, for drift, names both family sets.
- If the alias times out, the converge fails by name with a refusal code and the Focus journeys fail on the unverified alias. That is a lesson-pipeline failure and is triaged there.

## 5. Process

A journey that depends on a generated lesson must select an alias that proves the lesson is servable. Add that rule to `scripts/ops/staging-fixture-controller.md`, and check the other staging and Maestro lanes that open a lesson for the same gap.
