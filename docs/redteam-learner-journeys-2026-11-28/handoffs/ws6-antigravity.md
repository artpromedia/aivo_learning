# LJ Wave WS6 Handoff — Antigravity

- **Branch:** `wip/antigravity-lj-ws6` (branched from `release/completeness` at `88f31024`)
- **Lane:** Lesson schema/contracts, authored coverage floor candidates, and uncalibrated field-test items (`packages/lesson-shell`, `packages/content-pack`, `packages/item-bank`)
- **Findings addressed:** `STU-02` / `SUB-04` (unified renderable lesson contract + mandatory scoring contract on every scored step), `SUB-06` (missing Studio tools `speech`, `listening`, `movement`, `performance`), `LJ-D7` (36 scored coverage-floor candidates), `SUB-01` (uncalibrated field-test items for 9 unmeasured baseline subjects)

## Deliverables

1. **Step 0 Unified Renderable Lesson Contract (`packages/lesson-shell/src/renderable-lesson-contract.ts`, exported from both `src/client.ts` & `src/index.ts`):**
   - Publishes `RENDERABLE_LESSON_CONTRACT = "renderable-lesson/1"`, `STUDIO_TOOL_KINDS` (adding `"speech"`, `"listening"`, `"movement"`, `"performance"` for `SUB-06`), `SUBJECT_CHECKER_KINDS` (6 deterministic checkers + `choice_key` + `rubric_model_review`), and `ALL_16_SUBJECT_CHECK_ROUTING`.
   - Adds `rubricReview` (server-held, stripped in `answer-key.ts`), `unscoredReason`, and `studioToolKind` on `stepSchema`.
   - `validateRenderableLesson()` rejects any scored step missing `subjectCheck`, `rubricReview` (`requiresModelReview: true`), a closed-form key, or an explicit `unscoredReason`.
   - `templates/index.ts` normalizes every served template so 100% of templates pass `validateRenderableLesson()`.
2. **LJ-D7 Coverage Floor (`packages/content-pack/src/coverage-floor/lj-d7-floor-candidates.ts`):**
   - 36 `pending_human_review` (`approvedBy: null`) scored lesson packs: 3 each for grades 6–8 and 9–12 across `math`, `reading` (`ela`), `writing`, `science`, `social_studies` (30) + K–5 `writing` and `life_skills` (6). All pass `validateContentPack()`.
3. **Field-Test Uncalibrated Items (`packages/item-bank/src/field-test-unmeasured-subjects.ts`):**
   - 18 `uncalibrated` (`fieldTestOnly: true`, `reviewStatus: "pending_human_review"`, `approvedBy: null`, `status: "experimental"`, `cohortWeight: 0`) items covering all 9 unmeasured subjects (`geography`, `coding`, `world_languages`, `stem_engineering`, `executive_function`, `music`, `creative_arts`, `pe_health`, `life_skills`), kept separate from `production.ts`.

## Verification

- `pnpm --filter @aivo/lesson-shell exec tsc --noEmit` & Vitest (`lj-ws6-renderable-contract.test.ts`, `entry-points.test.ts`, `templates.test.ts`): PASS
- `pnpm --filter @aivo/content-pack exec tsc --noEmit` & Vitest (`lj-d7-floor-candidates.test.ts`, `entry-points.test.ts`): PASS
- `pnpm --filter @aivo/item-bank exec tsc --noEmit` & Vitest (`field-test-unmeasured-subjects.test.ts`, `production-manifest.test.ts`): PASS
- Staging live generation / educator approval: **not run** (all new packs `pending_human_review`, all new items `uncalibrated`).

## Requests for Other Lanes

- **Devin (`wip/devin-lj-ws6`):** Map `generated-studio-v1` output onto `renderable-lesson/1` and run `validateRenderableLesson()` in Studio prepare/delivery gates.
- **Codex (`wip/codex-lj-ws6`):** Render `speech`, `listening`, `movement`, and `performance` Studio tools per `STUDIO_TOOL_KINDS`.
