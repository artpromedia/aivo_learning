-- ============================================================================
-- DOWN migration for journaled migration 0306_instruction_contract_grounding_key
-- Reverses: drizzle/0306_instruction_contract_grounding_key.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: two nullable columns + one index on
-- generated_lesson_scripts and three nullable columns on
-- adaptive_lesson_plans. Dropping them loses the grounding keys, original
-- generation inputs, instruction contracts and conformance verdicts written
-- while 0306 was live; the scripts and plans themselves are untouched. The
-- migrate-down runner exports the dropped values to JSONL first
-- (destructive-exports.json), so the rollback is lossless by default. After
-- rollback every cached script has a NULL key and the pre-0306 lookup
-- (legacy coordinates) governs again.
ALTER TABLE "adaptive_lesson_plans" DROP COLUMN IF EXISTS "contract_conformance";
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" DROP COLUMN IF EXISTS "contract_digest";
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" DROP COLUMN IF EXISTS "instruction_contract";
--> statement-breakpoint
DROP INDEX IF EXISTS "generated_lesson_scripts_grounding_key_idx";
--> statement-breakpoint
ALTER TABLE "generated_lesson_scripts" DROP COLUMN IF EXISTS "generation_inputs";
--> statement-breakpoint
ALTER TABLE "generated_lesson_scripts" DROP COLUMN IF EXISTS "grounding_key";
