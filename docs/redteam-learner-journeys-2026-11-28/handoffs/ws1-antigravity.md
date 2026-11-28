# LJ Wave WS1 Handoff — Antigravity

- **Branch:** `wip/antigravity-lj-ws1` (branched from `release/completeness` at `88f31024`)
- **Lane:** Content, instruments, lesson schema, evaluation data (`packages/content-pack`, `docs/curriculum`)
- **Findings addressed:** `A-03` (math-load band table), `A-02` / Evidence A readability gap (Grade 6–7 FK audit + 16 Grade-7-at-Grade-5 leveled variant candidates)

## Deliverables

1. **K–8 Math-Load Presentation Band Table (`A-03`):**
   - `packages/content-pack/src/math-load-bands.ts` (exported from `@aivo/content-pack` and `@aivo/content-pack/math-load-bands`)
   - `packages/content-pack/data/math-load-bands-k8.json` (single-source-of-truth JSON mirrored for Python `ai-svc` prompt generation)
   - Defines `maxOperand`, `allowedFractions` (`allowed`, `maxNumerator`, `allowedDenominators`, `mixedNumbersAllowed`, `negativeFractionsAllowed`), `decimals`, `maxStepsPerProblem`, `requiredRepresentation`, and `proseGuidance` for grades `K` through `8`, plus `getMathLoadBand()` and deterministic `checkMathLoadAgainstBand()`.
2. **Empirical Grade-6 & Grade-7 Authored Math Readability Audit:**
   - `docs/curriculum/lj-ws1-math-g6-g7-readability-audit.json` and `.md`
   - Measured with `@aivo/pedagogy` (`fleschKincaidGrade`):
     - `lesson-shell` Nova G6 templates: `nova.balance-equations.v1` = FK `2.92`, `nova.coordinate-plane.v1` = FK `3.10`.
     - `content-pack` `math-g6-lessons-fall-2026`: overall FK `6.54` (`26/42` skills > FK 6.5).
     - `content-pack` `math-g7-lessons-fall-2026`: overall FK `6.47` (`16/36` skills > FK 6.5).
3. **Grade-7-at-Grade-5 Leveled Variant Candidates (`pending_human_review`):**
   - `packages/content-pack/src/leveled-variants/math-g7-at-g5-candidates.ts`
   - `packages/content-pack/data/leveled-variants/math-g7-at-g5-candidates.json`
   - All 16 Grade-7 math objectives exceeding FK 6.5 authored at Grade-5 presentation (`reviewStatus: "pending_human_review"`, `approvedBy: null`). Zero educator approvals recorded.

## Files Touched (all within Antigravity lane)

- `packages/content-pack/package.json`
- `packages/content-pack/src/index.ts`
- `packages/content-pack/src/math-load-bands.ts`
- `packages/content-pack/data/math-load-bands-k8.json`
- `packages/content-pack/src/leveled-variants/math-g7-at-g5-candidates.ts`
- `packages/content-pack/data/leveled-variants/math-g7-at-g5-candidates.json`
- `packages/content-pack/src/__tests__/math-load-bands.test.ts`
- `packages/content-pack/src/__tests__/math-g7-at-g5-candidates.test.ts`
- `docs/curriculum/lj-ws1-math-g6-g7-readability-audit.json`
- `docs/curriculum/lj-ws1-math-g6-g7-readability-audit.md`
- `docs/redteam-learner-journeys-2026-11-28/handoffs/ws1-antigravity.md`

## Verification

- `pnpm --filter @aivo/content-pack exec tsc --noEmit`: PASS (0 errors)
- `pnpm --filter @aivo/content-pack exec vitest run src/__tests__/math-load-bands.test.ts src/__tests__/math-g7-at-g5-candidates.test.ts src/__tests__/entry-points.test.ts`: PASS (`16/16` tests across 3 files)
- Live model runs / educator approvals / staging E2E: **not run** (candidates remain `pending_human_review`).

## Contract Exports for Other Lanes

- **Devin (`services/learning-svc/src/services/grounding-gates.ts`):** import `MATH_LOAD_BANDS`, `getMathLoadBand`, `checkMathLoadAgainstBand` from `@aivo/content-pack/math-load-bands` (or `@aivo/content-pack`); feed `MATH_G7_AT_G5_VARIANT_CANDIDATES` into the offline leveling pipeline.
- **Claude Code (`services/ai-svc/src/ai_svc/routes/generate.py`):** load `packages/content-pack/data/math-load-bands-k8.json` for grade-specific operand, fraction, decimal, step, representation, and prose rules.

## Open

- Educator/WS9 review and certification of the 16 `pending_human_review` candidates in `math-g7-at-g5-candidates.json` once Devin's offline leveling job is wired.
