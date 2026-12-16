# Gate B Proposal: `ccss-math.4.MD.B.4` Objective Coverage, `lesson-shell/2.7.0` Pin, and Staging Diagnostics

**Status:** Revised per close-out A1/A2 (not built; awaiting owner Gate B approval)
**Author:** Devin
**Date:** 2026-12-16
**Related:** Close-out items **A1** & **A2** (`closeout/prompt-devin.md`), D23 release blocker (`lead-status.md` "Staging run 1302")

---

## 1. Evidence & Code Proof of What the Reviewer Actually Judges

Staging run 1302 (`main` `0345ef40c`, without `c7b35ed0`) failed `lesson.servable` for `learner.alpha` / `nova` / `ccss-math.4.MD.B.4` (`0` reviewed lessons against floor `2`). In `staging-journey-report` (`journey-fixture-diagnostics.json` → `prepareTraces`):

- **Attempt 3 (`fxc-prep-dcae030446bc`):** Generated draft passed every deterministic gate before review, then was rejected by the independent red-team reviewer: `failedGates: ["redteam-review"]`, `verdictOutcome: "rejected"`, `verdictSource: "fresh_review"`, `reviewFailureReasons: ["objective_teaching_quality"]`, verdict `rtv_f15c89f9754c6bee13cdf1f6`, digest prefix `2f9f199a815a`.
- **Attempts 1 & 2:** Ended `lesson_generation_unavailable` (`reason: "ai_unreachable"`) after `48s` and `41s`.

### Direct answer to A1 Point 3: Is the topic-map teaching segment in the review envelope?

**No.** Tracing the exact review projection path in `services/learning-svc`:

1. `resolveServedLessonVerdictWithMeta` (`services/learning-svc/src/services/served-lesson-gate.ts:720-722`) calls `shellLessonForRedteamReview(input.lesson)`.
2. `shellLessonForRedteamReview` (`served-lesson-gate.ts:464-508`) iterates `lesson.steps.filter((s) => s.kind !== "welcome")` and builds `GeneratedLesson` using only `step.title`, `step.prompt`, `step.choices`, `step.items`, `step.hints[0]`, `shellStepReviewMaterials(step)`, `shellTransferPrompts`, and `shellStepAccessRoute`.
3. `shellStepReviewMaterials` (`served-lesson-gate.ts:361-409`) extracts only `step.chunks`, `step.activity.content.{groups,items,parts,claim,frames,describeInstead}`, `step.visual`, and `step.vocab`. There are **zero references to `step.teaching`** anywhere in `served-lesson-gate.ts`.
4. `buildIsolatedReviewerPayload` (`services/learning-svc/src/services/redteam-review-agent.ts:756-847`) serializes only `sanitizedEnvelope = { schemaVersion, title, steps: sanitizedSteps }` into `userPrompt` (line 837).

**Consequence:**
- **The prompt rule in `services/ai-svc/src/ai_svc/services/lesson_shell_activities.py` carries the entire red-team verdict fix** for `objective_teaching_quality` (because the reviewer judges only the generated lesson's steps, never `step.teaching`).
- **Fixing `math-topic-map.ts` + `teaching-topic-generators.ts` does NOT alter the reviewer verdict by itself**, but it is still required so the learner-facing deterministic teaching studio (`step.teaching`) matches `4.MD.B.4` (eighths + fraction difference rather than quarters-only `"The total is ..."`).

---

## 2. Proposed Fix (Smallest Change Covering Both Actions — Grade-4 Appropriate)

### Part A — Generated lesson prompt rule (carries the `objective_teaching_quality` verdict fix)

- Keep existing K–5 scored templates (`sort-into-groups@1`, `choose-answer@1`, `put-in-order@1`) — **no template contract or renderer change**. Both web (`apps/web/src/components/learner/lesson-shell/GeneratedStudioWorkspace.tsx:99-104`) and mobile (`apps/mobile/src/components/lessonShellGeneratedActivity.tsx:67-72`) already render `sort-into-groups@1` identically.
- Add one concise rule in `services/ai-svc/src/ai_svc/services/lesson_shell_activities.py` (only when A1 is approved; untouched until then per A2): when an objective names both displaying/plotting fractional measurement data (`1/2`, `1/4`, `1/8`) and solving addition/subtraction problems from the plot, one scored step (using `sort-into-groups@1`) must have the learner place measurements onto the plot's fractional tick-mark bins including every unit fraction named in the objective, and another scored step plus the independent check must solve an addition or subtraction problem using that plot.

### Part B — Grade-4 fraction line-plot focus for the teaching segment (answers A1 Points 1 & 2)

`focus: "spread"` is **rejected** for grade 4 because `teaching-topic-generators.ts:3570,3581` renders grade-6 terms (`"The range is ...; the IQR is ..."`, `"What is the range of ...?"`) and `nlabel` (`teaching-topic-generators.ts:138`) prints rounded decimals (`0.75`, `0.38`) instead of fractions.

Instead, add one new focus **`"fraction_difference"`** for `data_display`:

1. **`packages/lesson-shell/src/teaching-segment.ts:463,882`:** Add `"fraction_difference"` to `data_display`'s `focus` `z.enum`; in `dataDisplayAnswer`, return `Math.max(...s.values) - Math.min(...s.values)`.
2. **`packages/lesson-shell/src/teaching-generators.ts:59`:** Add `"fraction_difference"` to the `data_display` spec `focus` union.
3. **`packages/lesson-shell/src/teaching-topic-generators.ts:3490-3630`:**
   - Add a local exact-fraction formatter `fractionLabel(value)` for eighths/quarters/halves (e.g., `0.125 → "1/8"`, `0.25 → "1/4"`, `0.375 → "3/8"`, `0.5 → "1/2"`, `0.625 → "5/8"`, `0.75 → "3/4"`, `0.875 → "7/8"`, `1 → "1"`, mixed numbers like `1 1/8` when `> 1`) so **no rounded decimal ever appears**.
   - For `spec.focus === "fraction_difference"`, format beats, guided prompt, choices, distractors, and feedback in fractions asking *"What is the difference between the longest and shortest measurement on the line plot?"* — with **zero occurrences of `"range"`, `"IQR"`, or `"median"`**.
4. **`packages/lesson-shell/src/math-topic-map.ts:2017-2035` (`4.MD.B.4`):**
   - Set `values: [0.125, 0.25, 0.25, 0.375, 0.5, 0.5, 0.75, 0.875]` (halves, fourths, and eighths).
   - Set `focus: "fraction_difference"`.
5. **Web & mobile renderer impact:** **None.** Both web and mobile render `data_display` (`view: "line_plot"`) from `TeachingSegment.model` (`beats`, `guided`, `choices[].label`, numeric `state.values`); neither renderer branches on `focus`.

---

## 3. Prompt Pin `lesson-shell/2.6.0` → `lesson-shell/2.7.0` and `PIPELINE_VERSION` (A2)

### `LESSON_PROMPT_VERSION` (`lesson-shell/2.6.0` → `lesson-shell/2.7.0`)
`c7b35ed0` modified `lesson_shell_activities.py` without moving `LESSON_PROMPT_VERSION`. It moves **once** to `lesson-shell/2.7.0` in the commit that implements A1 (with no further edits to `lesson_shell_activities.py` until then).

**Files updated in that commit:**
1. `services/learning-svc/src/services/lesson-script-versions.ts:65` → `"lesson-shell/2.7.0"`
2. `services/learning-svc/tests/c9-generated-activity.test.ts:392,421` → `"lesson-shell/2.7.0"`
3. `docs/release/generated-lesson-candidate/candidate.synthetic.json:18` → `"lesson-shell/2.7.0"` (verified by `scripts/release/__tests__/generated-lesson-candidate.test.mjs`)
4. `services/ai-svc/src/ai_svc/prompts/versions.py` + `services/ai-svc/tests/test_lesson_shell_activity_prompt.py` + `services/ai-svc/tests/test_lesson_studio_v1.py`

**Dynamic readers (re-keyed automatically; require fresh sealed `lesson-eval-scorecard.json`):**
`scripts/ci/verify-lesson-scorecard.mjs`, `services/learning-svc/src/certification/verify-lesson-scorecard.ts`, `services/learning-svc/evals/scorecard.ts`, `lesson-script-generator.ts`, `lesson-reserve.ts`, `lesson-serving-receipt.ts`, `lesson-studio-generation.ts`, `grounding-gates.ts`, plus their 10 test suites.

### `PIPELINE_VERSION` (`aivo-validation/1.4.0`, `services/ai-svc/src/ai_svc/routing/validation.py:63`)
- **What is bound to it:** Only `ValidationResult.pipeline_version` (`validation.py:358`), an informational telemetry/audit tag. Zero scorecards, cache keys, contracts, or tests pin `"aivo-validation/1.4.0"`.
- **Recommendation:** Moving `PIPELINE_VERSION` to `"aivo-validation/1.5.0"` when A7's math-check fix lands is clean provenance hygiene with zero cache/scorecard invalidation cost.

---

## 4. Failing-First Tests (Answers A1 Point 4)

All tests below fail on today's code and pass after implementation:

1. **Rendered `4.MD.B.4` teaching segment (`packages/lesson-shell/tests/math-topic-map.test.ts`):**
   - Resolve `4.MD.B.4` and render its `TeachingSegment` via `teaching-topic-generators.ts`.
   - Assert: `spec.values` contains halves, fourths, and eighths; `guided.prompt` asks for the difference between the longest and shortest measurement; every numeric token in beats, prompt, choices, and feedback is formatted as a fraction (no decimal like `0.75` or `0.38`); and none of `"range"`, `"IQR"`, or `"median"` appear anywhere in the rendered segment.
2. **Hand-built K–5 `4.MD.B.4` deterministic-gate fixture (test fixture only — NEVER written to a reserve):**
   - One hand-built K–5 plan following the new prompt rule: scored `sort-into-groups@1` step placing fractional measurements onto `1/8`, `1/4`, `1/2`, `3/4`, `7/8` tick-mark bins + scored step and independent check subtracting from the plot.
   - Assert it passes **every** deterministic gate: `lesson-script/1` schema validation, `realizeGeneratedLesson` (`packages/lesson-shell`), and `ai-svc`'s deterministic math check (`services/ai-svc/src/ai_svc/routing/validation.py`).
3. **Prompt & pin assertions:** `test_lesson_shell_activity_prompt.py` asserts the two-action line-plot rule; `c9-generated-activity.test.ts` and `generated-lesson-candidate.test.mjs` assert `lesson-shell/2.7.0`.

---

## 5. Two Additional Staging-Run Diagnostic Lines (Gate B Lines — Build Only When Approved)

### Line A1-Diag-1: Carry Reviewer Reason Text into `prepareTraces` (Fixture Learners Only)
- **Gap:** Run 1302's `prepareTraces` recorded only `reviewFailureReasons: ["objective_teaching_quality"]`, omitting why the rubric judge rejected the draft.
- **Proposed change:**
  1. `ServedLessonGateTelemetry` (`services/learning-svc/src/services/served-lesson-gate.ts:532`) records bounded `verdictFailureDetails?: Array<{ dimension: string; quote: string }>` from `resolved.verdict.evidence` (`redteam-review-agent.ts:1879-1884`, capped at max 3 failed rubric items, each `quote` truncated to 200 chars and stripped of control chars).
  2. `buildLessonGateRefusal` (`services/learning-svc/src/services/lesson-gate-refusal.ts:123`) attaches `reviewFailureDetails` **only** when the caller explicitly passes `includeFixtureDiagnostics: true` (set exclusively for verified fixture learners on the staging fixture controller path; omitted for all real learners — zero learner data).
  3. `scripts/ops/staging-fixture-controller.mts:1957,2870` copies `reviewFailureDetails` onto `prepareTraces` in `journey-fixture-diagnostics.json`.
- **Failing-first test:** `lesson-gate-refusal.test.ts` + `staging-fixture-controller.test.mjs` verify `reviewFailureDetails` appears for fixture diagnostic requests and is absent when `includeFixtureDiagnostics` is false/omitted.

### Line A1-Diag-2: Classify `owned_model_refused` Separately from `ai_unreachable` (No Gate Changes)
- **Gap:** `classifyAiSvcFailure()` (`services/learning-svc/src/services/lesson-script-generator.ts:395-445`) collapses every HTTP `503` except `safety_denied` / `safety_unavailable` into `"ai_unreachable"` — masking `ai-svc`'s validation refusals (`owned_model_refused`, `test_bridge_validation_failed`) as transport outages.
- **Proposed change:**
  1. Extend `AiSvcFailureClassification["reason"]` and `LessonScriptFailureReason` to include `"owned_model_refused"`.
  2. In `classifyAiSvcFailure()`, map HTTP `503` whose parsed `error.code` (top-level or under FastAPI `detail`) is `"owned_model_refused"` or `"test_bridge_validation_failed"` to `reason: "owned_model_refused"` (carrying safe violation/stage codes if present). Keep true transport/timeout/other-5xx errors as `"ai_unreachable"`.
  3. **Consumers of `reason` today:**
     - `services/learning-svc/src/services/lesson-script-generator.ts:1245,1272,1391` (metric `recordLessonGenerationFailure(reason)` and return object)
     - `services/learning-svc/src/services/lesson-reserve.ts:158` (`RETRYABLE_FILL_REASONS` — add `"owned_model_refused"` ONLY if reserve fill should still treat it the same as before, or keep non-retryable to avoid immediate retry loops; recommend keeping current retry posture unchanged so no gate/retry policy shifts silently)
     - `services/learning-svc/src/routes/lesson-shell.ts:5482-5513` (`recordLessonServingRefusal` + 503 response body `reason`)
     - `scripts/ops/staging-fixture-controller.mts` (records `reason` in `prepareTraces`)
- **Failing-first test:** Unit test in `services/learning-svc/tests/lesson-script-generator.test.ts` asserting HTTP `503` `{ error: { code: "owned_model_refused" } }` classifies as `"owned_model_refused"` while `ECONNREFUSED` / timeout / generic `503` remain `"ai_unreachable"`.

---

## 6. Sibling `line_plot` Gaps (Out of Scope Here) & Staging Acceptance Criteria

- **Out-of-scope sibling entries in `math-topic-map.ts`:** `2.MD.D.9` (`focus: "read"`, whole numbers), `3.MD.B.4` (`kind: "measurement"`, no `line_plot`), `5.MD.B.2` (has `0.125`, `focus: "center"`). Untouched here.
- **What one staging run must show (on `main`, only when approved and owner-dispatched):** `journey-evidence` passes `lesson.servable` for `learner.alpha` / `nova` / `ccss-math.4.MD.B.4` with `>= 2` reviewed lessons in reserve (`verdictOutcome: "approved"`, `verdictSource: "fresh_review"`), with zero loosening of the floor (`2`), deterministic math checks, or red-team review.
