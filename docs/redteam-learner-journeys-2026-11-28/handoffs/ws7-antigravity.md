# LJ WS7 — Antigravity Handoff (Scrap Pad `workMode`, `work-turn-in/1`, Scored Policy, Synthetic Ink Eval)

- **Branch:** `wip/antigravity-lj-ws7` (branched from `88f31024`)
- **Covers:** Step 0 `workMode` + `work-turn-in/1` contract (`INK-01`, `INK-05`, `INK-08`, `LJ-D6`), `"scored"` recognition policy reachability in `@aivo/scratch-pad`, and 100% synthetic handwriting/math-ink qualification dataset + offline scorer (`INK-04`).

## Deliverables

1. **Step 0 contract in `@aivo/lesson-shell` (`packages/lesson-shell/src/work-mode.ts`, exported from both root and `@aivo/lesson-shell/client`):**
   - `WORK_TURN_IN_CONTRACT = "work-turn-in/1"`, `WORK_MODES = ["none", "scratch", "show_work", "answer_by_ink"]`, `TURN_IN_WORK_MODES`, `CONFIRMED_ANSWER_INPUT_MODES`, `EXPECTED_ANSWER_FORMS`.
   - `workTurnInSchema` (`WorkTurnIn`), `validateWorkTurnIn()`, and `inferDefaultWorkModeForStep()`.
   - Added optional `workMode` and `expectedAnswerForm` to `stepSchema` in `packages/lesson-shell/src/types.ts` and attached defaults in `packages/lesson-shell/src/templates/index.ts` so every served step across all subjects carries an explicit `workMode`.
2. **`"scored"` policy resolver in `@aivo/scratch-pad`:**
   - Added `ScratchPadWorkMode` and optional `workMode` on `ScratchPadActivityRequest` (`packages/scratch-pad/src/types.ts`).
   - Added `resolveScratchPadPolicyForWorkMode(workMode, modeDefault, recognitionEnabled)` in `packages/scratch-pad/src/recognition.ts` (`"show_work"` / `"answer_by_ink"` → `"scored"` when recognition enabled, `"human_review"` otherwise; `"scratch"` never escalates to `"scored"`; `"none"` → `"none"`).
   - Wired `workMode` into `buildActivityRequest()` (`packages/scratch-pad/src/activity-request.ts`).
3. **Synthetic handwriting & math-ink qualification set (`ml/evals/handwriting_ink/`):**
   - `generate_dataset.py` + `dataset.json`: 28 deterministic, 100% synthetic `aivo.handwriting-read/1` stroke sequences across `k2`, `3-5`, `6-8`, `9-12` and `en`/`es`.
   - `score_handwriting_ink.py`: deterministic offline evaluator emitting `scorecardId` (`hw-ink-eval-v1-<sha12>`) compatible with `AIVO_HANDWRITING_QUALIFICATION_ID` and per-slice exact-match / CER metrics.

## Governance & Guardrails

- Zero production flags modified (`AIVO_HANDWRITING_PROVIDER` remains `none`).
- Zero real student handwriting data; dataset is 100% synthetic and checked deterministically.
- Recognition remains a proposal only; `work-turn-in/1` requires an explicit non-empty `confirmedAnswer`.
