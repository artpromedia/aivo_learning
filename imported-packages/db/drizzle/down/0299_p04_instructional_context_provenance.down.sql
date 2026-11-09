-- ============================================================================
-- DOWN migration for journaled migration 0299_p04_instructional_context_provenance
-- Reverses: drizzle/0299_p04_instructional_context_provenance.sql
-- Hand-written (P04); reviewed against the generator's conventions.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: one nullable text column on generated_lesson_scripts plus
-- a recreated cache index, three nullable columns + one CHECK on
-- homework_assignments, and one nullable varchar on each of tutor_sessions and
-- homework_sessions. Dropping them loses the instructional-context provenance
-- written while 0299 was live (the per-cell reading demand, the homework
-- adaptation's governing revision / context / fingerprint, and the session
-- fingerprints); the lessons, assignments and sessions themselves are
-- untouched. The migrate-down runner exports the dropped jsonb/context values
-- to JSONL first (destructive-exports.json), so the rollback is lossless by
-- default. The cache index is restored to its pre-0299 columns, so the cache
-- reverts to keying without reading demand (its pre-0299 behaviour).
ALTER TABLE "homework_sessions" DROP COLUMN IF EXISTS "instructional_context_fingerprint";
--> statement-breakpoint
ALTER TABLE "tutor_sessions" DROP COLUMN IF EXISTS "instructional_context_fingerprint";
--> statement-breakpoint
ALTER TABLE "homework_assignments" DROP CONSTRAINT IF EXISTS "homework_assignments_instructional_context_keys_ck";
--> statement-breakpoint
ALTER TABLE "homework_assignments" DROP COLUMN IF EXISTS "instructional_context_fingerprint";
--> statement-breakpoint
ALTER TABLE "homework_assignments" DROP COLUMN IF EXISTS "instructional_context";
--> statement-breakpoint
ALTER TABLE "homework_assignments" DROP COLUMN IF EXISTS "profile_revision_id";
--> statement-breakpoint
DROP INDEX IF EXISTS "generated_lesson_scripts_cache_key_idx";
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "generated_lesson_scripts_cache_key_idx" ON "generated_lesson_scripts" (
  "tutor_slug",
  "skill_code",
  "grade_target",
  "delivery_level",
  "access_plan_class",
  "locale",
  "prompt_version",
  "model_policy_version",
  "status"
);
--> statement-breakpoint
ALTER TABLE "generated_lesson_scripts" DROP COLUMN IF EXISTS "reading_demand";
