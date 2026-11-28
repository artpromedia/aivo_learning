# LJ Wave WS2 Handoff — Antigravity

- **Branch:** `wip/antigravity-lj-ws2` (branched from `release/completeness` at `88f31024`)
- **Lane:** Content, instruments, lesson schema, evaluation data (`packages/prelearner`, `packages/item-bank`)
- **Findings addressed:** Step 0 construct crosswalk, `B-05` disposition map, `B-06` shared comparison scale, `B-09` counseling -> SEL mapping, reading-load tagging

## Deliverables

1. **Step 0 Contract — Caregiver Construct Crosswalk (`packages/prelearner/src/crosswalk.ts`):**
   - Covers all 41 unique caregiver items across `parent`, `caregiver`, `teacher`, and `therapist` instruments.
   - Records `instrument`, `instruments`, `itemId`, `construct`, `informs`, `scale`, `consumer`, and `disposition` (`"wired" | "wire" | "retire"`).
   - Exported from `@aivo/prelearner` and `@aivo/prelearner/crosswalk`.
2. **Counseling -> SEL Fix (`B-09`):**
   - Updated `THERAPY_DISCIPLINE_CANONICAL.Counseling` from `"other"` to `"sel"` in `packages/prelearner/src/constructs.ts`.
3. **Shared Adult-vs-Baseline Comparison Scale (`B-06`):**
   - Published `COMPARISON_SCALE_LEVELS` (`"below" | "at" | "above" | "not_sure"`), `mapInstrumentResponseToComparisonScale()`, and `mapBaselineGradeDeltaToComparisonScale()` in `packages/prelearner/src/crosswalk.ts`.
4. **Reading-Load Tags (`packages/item-bank`):**
   - Added `readingLoad?: "light" | "heavy"` to `ItemVariant`, published `classifyReadingLoad()`, and tagged every `ELA_PRODUCTION_ITEMS` variant as `"light"` or `"heavy"`.

## Files Touched (all within Antigravity lane)

- `packages/prelearner/package.json`
- `packages/prelearner/src/index.ts`
- `packages/prelearner/src/constructs.ts`
- `packages/prelearner/src/crosswalk.ts`
- `packages/prelearner/test/crosswalk.test.mjs`
- `packages/item-bank/src/types.ts`
- `packages/item-bank/src/index.ts`
- `packages/item-bank/src/reading-load.ts`
- `packages/item-bank/src/seed-ela.ts`
- `packages/item-bank/src/__tests__/reading-load.test.ts`
- `docs/redteam-learner-journeys-2026-11-28/handoffs/ws2-antigravity.md`

## Verification

- `pnpm --filter @aivo/prelearner test`: PASS (all suites including exhaustive `crosswalk.test.mjs`)
- `pnpm --filter @aivo/item-bank exec tsc --noEmit`: PASS (0 errors)
- `pnpm --filter @aivo/item-bank test`: PASS (including `reading-load.test.ts` and `production-manifest.test.ts`)
- Staging / E2E runs: **not run** (owned by Claude Code WS2).

## Requests for Other Lanes

- **Devin (`wip/devin-lj-ws2`):** Wire every entry in `CAREGIVER_CONSTRUCT_CROSSWALK` marked `disposition: "wire"`, and build the B-06 adult comparison payload using `mapInstrumentResponseToComparisonScale` + `mapBaselineGradeDeltaToComparisonScale`.
- **Codex (`wip/codex-lj-ws2`):** Retire the 3 items marked `disposition: "retire"` (`educationContext.EDU-RHYTHM`, `classroom.CTX-01`, `service.SVC-02`) from web and mobile instruments.
