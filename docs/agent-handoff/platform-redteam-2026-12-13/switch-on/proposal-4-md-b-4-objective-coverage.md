# Gate B Proposal: `ccss-math.4.MD.B.4` Objective Coverage & `lesson-shell/2.7.0` Pin

**Status:** Proposed (not built; awaiting owner Gate B approval)
**Author:** Devin
**Date:** 2026-12-15
**Related:** D23 release blocker (`lead-status.md` "Staging run 1302"; `prompt-devin.md` §1 & 23:45 UTC note)

---

## 1. Evidence & Root Cause

Staging run 1302 (`main` `0345ef40c`, without `c7b35ed0`) failed `lesson.servable` for `learner.alpha` / `nova` / `ccss-math.4.MD.B.4` (`0` reviewed lessons against floor `2`). In `staging-journey-report` (`journey-fixture-diagnostics.json` → `prepareTraces`):

- **Attempt 3 (`fxc-prep-dcae030446bc`):** A draft was generated and passed every deterministic gate before review, then was rejected by the independent red-team reviewer:
  - `failedGates: ["redteam-review"]`
  - `verdictOutcome: "rejected"`, `verdictSource: "fresh_review"`
  - `reviewFailureReasons: ["objective_teaching_quality"]`
  - verdict `rtv_f15c89f9754c6bee13cdf1f6`, digest prefix `2f9f199a815a`
- **Attempts 1 & 2:** Ended `lesson_generation_unavailable` (`reason: "ai_unreachable"`) after `48s` and `41s` (analyzed in §7 below).

Comparing the objective the reviewer judges against the repository's topic map and K–5 activity plan reveals two concrete gaps:

| Source | What it says for `4.MD.B.4` | Gap |
| --- | --- | --- |
| `packages/content-pack/data/sources/ccss/math-grade-4.json:615` | *"Make a line plot to display a data set of measurements in fractions of a unit (1/2, 1/4, 1/8). Solve problems involving addition and subtraction of fractions by using information presented in line plots."* (Comment: difference between longest and shortest specimens.) | Two required actions + halves, fourths, and **eighths**. |
| `packages/lesson-shell/src/nova-topic-crosswalk.ts:2719-2728` | Label `"Line plots with eighths"`, `mapKey: "4.MD.B.4"`, `kind: "data_display"`. | Promises **eighths**. |
| `packages/lesson-shell/src/math-topic-map.ts:2017-2035` | `view: "line_plot"`, `values: [0.25, 0.5, 0.5, 0.75, 0.75, 0.75, 1]`, `focus: "read"`. | **Quarters and halves only (zero eighths)**; `focus: "read"` renders `"The total is ..."` (`teaching-topic-generators.ts:3574`) — no plot-making and no difference/subtraction. |
| `packages/lesson-shell/src/generated-activity.ts:175-215` & `services/ai-svc/src/ai_svc/services/lesson_shell_activities.py:231-241` | In band `k5`, `s6` (`draw-to-show@1`) is **unscored**, `build-the-model@1` is restricted to `6-8`/`9-12`, and scored slots `s5`/`s7` default to `sort-into-groups@1`. | `LESSON_SHELL` requires scored steps + check to cover **every** action the objective names; if plot-making is pushed into unscored `s6` (or omitted), the reviewer rightly fails `objective_teaching_quality`. |

---

## 2. Proposed Fix (Smallest Change Covering Both Actions)

### Option A (Recommended — zero new UI templates or renderers)

1. **Update `4.MD.B.4` in `packages/lesson-shell/src/math-topic-map.ts:2017-2035`:**
   - Include halves, fourths, and **eighths** in `spec.values` (matching `5.MD.B.2` at line 2520 which already uses `0.125`), e.g.:
     `[0.125, 0.25, 0.25, 0.375, 0.5, 0.5, 0.75, 0.875]`.
   - Change `spec.focus` from `"read"` to `"spread"` (which `packages/lesson-shell/src/teaching-topic-generators.ts:3570,3581` already implements as longest minus shortest — directly matching CCSS's own `4.MD.B.4` example *"find and interpret the difference in length between the longest and shortest specimens"*).
2. **Keep existing K–5 scored templates — no template contract change required:**
   - Can both actions be assessed with the scored templates K–5 already holds? **Yes.**
   - `sort-into-groups@1` (`scoring: "keyed"`, carrier `manipulate`) is already rendered identically on both web (`apps/web/src/components/learner/lesson-shell/GeneratedStudioWorkspace.tsx:99-104`) and mobile (`apps/mobile/src/components/lessonShellGeneratedActivity.tsx:67-72`). Sorting fractional measurements into named tick-mark columns (`1/8`, `1/4`, `1/2`, `3/4`, `7/8`) directly assesses **making the line plot**, while a second scored step (`choose-answer@1` or `sort-into-groups@1` / `put-in-order@1`) assesses **solving addition/subtraction problems from the plot**.
   - Add one concise rule in `services/ai-svc/src/ai_svc/services/lesson_shell_activities.py` (alongside the existing multi-action objective rule): when an objective names both displaying/plotting fractional measurement data (such as halves, fourths, and eighths) and solving problems from the display, one scored step must have the learner place/match measurements onto the plot's fractional unit bins (including every unit fraction named in the objective) and another scored step (including the independent check) must solve an addition or subtraction problem using that plot.
   - **Renderers touched:** None. Web and mobile already render `sort-into-groups@1`, `choose-answer@1`, and `put-in-order@1`. `lesson-script/1` schema is unchanged.

### Option B (Alternative — only if the owner wants a new/expanded K–5 template)

- Either add `"k5"` to `build-the-model@1` (`packages/lesson-shell/src/generated-activity.ts:211`, already rendered by web `GeneratedStudioWorkspace.tsx` and mobile `lessonShellGeneratedActivity.tsx`), or introduce a new `plot-data@1` template (requires new web + mobile renderers and schema work). **Not recommended:** Option A closes the exact `objective_teaching_quality` gap without expanding the activity template surface.

---

## 3. Prompt Pin `lesson-shell/2.6.0` → `lesson-shell/2.7.0`

`c7b35ed0` already changed `services/ai-svc/src/ai_svc/services/lesson_shell_activities.py` and bumped `content_generation` to `content-generation/2026-12-15.1` without moving `LESSON_PROMPT_VERSION`. Per `services/learning-svc/src/services/lesson-script-versions.ts:47-65`, `LESSON_PROMPT_VERSION` is `learning-svc`'s cache key and scorecard pin for `lesson_shell_activities.py`, so it **must move once to `lesson-shell/2.7.0`** together with this fix.

### Every file and scorecard bound to `LESSON_PROMPT_VERSION`

**Must be updated in the same commit:**
1. `services/learning-svc/src/services/lesson-script-versions.ts:65` — bump `LESSON_PROMPT_VERSION` from `"lesson-shell/2.6.0"` to `"lesson-shell/2.7.0"` with dated comment.
2. `services/learning-svc/tests/c9-generated-activity.test.ts:392,421` — update literal `"lesson-shell/2.6.0"` assertions to `"lesson-shell/2.7.0"`.
3. `docs/release/generated-lesson-candidate/candidate.synthetic.json:18` — regenerate/update `"lessonPromptVersion": "lesson-shell/2.7.0"` and verify with `scripts/release/__tests__/generated-lesson-candidate.test.mjs`.
4. `services/ai-svc/src/ai_svc/prompts/versions.py` + `services/ai-svc/tests/test_lesson_shell_activity_prompt.py` + `services/ai-svc/tests/test_lesson_studio_v1.py` — bump `content_generation` and update prompt byte pins if `lesson_shell_activities.py` changes.

**Bound dynamically (read `LESSON_PROMPT_VERSION` at import/parse time; no literal edit, but cache/scorecards re-key):**
- `scripts/ci/verify-lesson-scorecard.mjs` (parses `LESSON_PROMPT_VERSION` directly from `lesson-script-versions.ts`)
- `services/learning-svc/src/certification/verify-lesson-scorecard.ts`
- `services/learning-svc/evals/scorecard.ts`
- `services/learning-svc/src/services/lesson-script-generator.ts`
- `services/learning-svc/src/services/lesson-reserve.ts`
- `services/learning-svc/src/services/lesson-serving-receipt.ts`
- `services/learning-svc/src/services/lesson-studio-generation.ts`
- `services/learning-svc/src/services/grounding-gates.ts`
- Dynamic test consumers: `bx03-pregenerate-promote.test.ts`, `cre-iep-goal-summary.test.ts`, `journey-server-evidence-export.test.ts`, `lesson-mode-rendered-helm.test.ts`, `lesson-promotion-rendered-helm.test.ts`, `lesson-promotion-serving.test.ts`, `lesson-script-generator-grounding.test.ts`, `lesson-script-generator.test.ts`, `lesson-serving-mode.test.ts`, `lesson-source-provenance.test.ts`.

**Certification & cache cost:**
- Re-keys all cached/reserved `generated_lesson_scripts` rows in staging and production on deploy (same as `2.3.0`, `2.4.0`, `2.5.0`, `2.6.0`).
- Invalidates any sealed lesson scorecard (`lesson-eval-scorecard.json`) bound to `lesson-shell/2.6.0`; the build/release pipeline must seal a new scorecard against `lesson-shell/2.7.0` before `verify-certification` will pass.

---

## 4. Failing Tests First

1. **`packages/lesson-shell/tests/math-topic-map.test.ts`:** Assert `resolveMathTopic(["4.MD.B.4"])` has `spec.view === "line_plot"`, `spec.values` contains at least one eighth (`Math.round(v * 8) % 2 === 1`), at least one quarter, and at least one half, and `spec.focus !== "read"`. Fails today (`values` has no eighths; `focus` is `"read"`).
2. **`services/ai-svc/tests/test_lesson_shell_activity_prompt.py`:** Assert the `k5` `LESSON_SHELL` prompt states the line-plot / fractional-measurement two-action rule (plotting the named unit fractions + solving add/sub from the plot across scored steps). Fails today.
3. **`services/learning-svc/tests/c9-generated-activity.test.ts` & `scripts/release/__tests__/generated-lesson-candidate.test.mjs`:** Pin `lesson-shell/2.7.0`.

---

## 5. Other Objectives in `math-topic-map.ts` with the Same Gap (Out of Scope Here)

A quick scan of `"view": "line_plot"` and measurement-data entries in `packages/lesson-shell/src/math-topic-map.ts` found three sibling entries (not changed by this proposal):

- **`2.MD.D.9`** (`math-topic-map.ts:1038-1056`): `view: "line_plot"`, whole numbers `[4,5,5,6,6,6,7]`, `focus: "read"` — objective asks learners to generate measurement data and make a line plot.
- **`3.MD.B.4`** (`math-topic-map.ts:1435-1445`): `kind: "measurement"` only — objective asks to measure in halves/fourths and make a line plot (no `line_plot` view at all).
- **`5.MD.B.2`** (`math-topic-map.ts:2513-2530`): already includes eighths (`0.125`) and `focus: "center"`, though still does not have the learner construct the plot.

---

## 6. What One Staging Run Must Show

Once approved, merged to `main` (with `c7b35ed0`, this fix, `lesson-shell/2.7.0`, and a sealed `2.7.0` scorecard), and dispatched on the owner's word:

- `Deploy — Staging` → `journey-evidence` (`Converge the journey fixture manifest (web lane)`) passes `lesson.servable` for `learner.alpha` / `nova` / `ccss-math.4.MD.B.4` with `>= 2` reviewed lessons in reserve (`verdictOutcome: "approved"`, `verdictSource: "fresh_review"`), with zero loosening of the floor (`2`), deterministic math checks, or red-team review.

---

## 7. Report Only: What Returns `ai_unreachable` in `learning-svc` (Run 1302 Attempts 1 & 2)

- **Code path:** `generateLessonContent()` (`services/learning-svc/src/services/content-generator.ts:186-213`) posts to `${AI_SVC_URL}/api/ai/generate` with `DEFAULT_AI_LESSON_SHELL_GENERATE_TIMEOUT_MS = 240_000` (4 min). On any non-2xx HTTP response it throws `ai-svc returned <status>: <body>`.
- **Classification:** `classifyAiSvcFailure()` (`services/learning-svc/src/services/lesson-script-generator.ts:405-425`) separates **only** HTTP `503` whose JSON `error.code` is `safety_denied` or `safety_unavailable`. **Every other non-2xx HTTP response** — as well as every network/socket/abort error — is mapped to `reason: "ai_unreachable"`.
- **What `ai-svc` returns with HTTP 503 (or 429) that collapses into `ai_unreachable`:**
  In `services/ai-svc/src/ai_svc/routes/generate.py:574-659`:
  - `503` `owned_model_refused` (when the owned plane / validation pipeline refuses the draft — e.g., `arithmetic-statement-false` on `main` `0345ef40c` without `c7b35ed0`!)
  - `503` `SelfHostedUnavailable` (upstream model-serving plane error)
  - `503` `GenerationSupportDenied`
  - `503` `LLM generation failed: ...` (upstream provider exception/timeout)
  - `429` `quota_exhausted_envelope`
- **Does an `ai-svc` rollout just before `converge` explain attempts 1 & 2 failing after `48s` and `41s`?**
  - **No.** In `.github/workflows/deploy-staging.yml`, `journey-evidence` (`converge`) runs only after `deploy`, `smoke-backend`, and `supersede-mobile-e2e` have all passed, so `ai-svc` is already rolled out and passing smoke before `converge` starts. Furthermore, a rollout / `ECONNREFUSED` fails in milliseconds, not after `48s` and `41s` twice in a row.
  - **What does explain `48s` and `41s`:** `41–48s` matches the wall-clock time of one full 4096-token `LESSON_SHELL` LLM generation (`content-generator.ts:38` cites ~35s for 4096 tokens). `learning-svc` reached `ai-svc`, `ai-svc` generated a draft and then returned a non-`safety_*` HTTP `503` (most plausibly `owned_model_refused` from `arithmetic-statement-false` on `main` `0345ef40c`, or an upstream model-serving 503), and `classifyAiSvcFailure` collapsed that HTTP `503` into `ai_unreachable`. (No code changed per instructions.)
