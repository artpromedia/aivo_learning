# LJ Wave WS4 Handoff — Antigravity

- **Branch:** `wip/antigravity-lj-ws4` (branched from `release/completeness` at `88f31024`)
- **Lane:** Content, instruments, lesson schema, evaluation data (`packages/lesson-shell`)
- **Findings addressed:** `C-B1` (schema-enforced teach before independent), `C-B2` (guided worked-example semantics & separate supported scoring), `C-B3` (homework template teach-first fix), `C-B7` (localized summary lines)

## Deliverables

1. **Step 0 Contract (`packages/lesson-shell/src/types.ts`):**
   - Added `guidedWorkedExample` (`pattern: "faded_worked_example" | "i_start_you_finish"`, `tutorTurnPrompt`, `learnerTurnPrompt`, `blanks`) on `stepSchema`.
   - Enforced teach-before-independent directly in `lessonSchema.superRefine`: every lesson must have at least one non-scored `learn`-stage teach step before any independent scored work (`learn`/`practice`/`show`).
2. **Homework Template Fix (`C-B3`, `packages/lesson-shell/src/templates/homework.ts`):**
   - Replaced `mcq` in `learn` (`hw2` / `w2`) with non-scored `kind: "teach"` in both v2 and v1 templates, and upgraded `hw3` / `w3` to `kind: "guided"` with `guidedWorkedExample` (`i_start_you_finish`).
3. **Guided vs Independent Scoring (`C-B2`, `packages/lesson-shell/src/score.ts`, `packages/lesson-shell/src/summary.ts`):**
   - `scoreAnswer()` scores `guided` steps with `creditBasis: "guided"` and `evidenceClassification: "supported_guided"` (half credit, never independent full credit).
   - `buildSessionSummary()` classifies `kind === "guided"` under `independent.supported` (never `solo`).
4. **Summary Localization (`C-B7`, `packages/lesson-shell/src/summary.ts`):**
   - Added optional `locale?: string` to `BuildSummaryInput` with full Spanish (`es` / `es-*`) translations for all `flagsUsed` summary lines.

## Files Touched (all within Antigravity lane)

- `packages/lesson-shell/src/types.ts`
- `packages/lesson-shell/src/score.ts`
- `packages/lesson-shell/src/summary.ts`
- `packages/lesson-shell/src/templates/homework.ts`
- `packages/lesson-shell/src/scored-lessons/validate.ts`
- `packages/lesson-shell/tests/teaching-attachment.test.ts`
- `packages/lesson-shell/tests/lj-ws4-teach-guided.test.ts`
- `docs/redteam-learner-journeys-2026-11-28/handoffs/ws4-antigravity.md`

## Verification

- `pnpm --filter @aivo/lesson-shell exec tsc --noEmit`: PASS (0 errors)
- Targeted Vitest suites (`lj-ws4-teach-guided.test.ts`, `scored-lessons.test.ts`, `templates.test.ts`, `all-tutors-acceptance.test.ts`, `teaching-attachment.test.ts`, `entry-points.test.ts`, `homework-program.test.ts`, `c19-homework-program.test.ts`, `score.test.ts`, `summary-projection.test.ts`): 10/10 files, 160/160 tests PASS
- Full monorepo suite / staging E2E: **not run**.

## Requests for Other Lanes

- **Devin (`wip/devin-lj-ws4`):** Pass learner/lesson `locale` into `buildSessionSummary()` and read `evidenceClassification` when emitting mastery evidence.
- **Codex (`wip/codex-lj-ws4`):** Render `step.guidedWorkedExample` (`tutorTurnPrompt` + `learnerTurnPrompt` + `blanks`) as the distinct guided-step UI.
