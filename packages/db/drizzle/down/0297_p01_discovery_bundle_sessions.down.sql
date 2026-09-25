-- ============================================================================
-- DOWN migration for journaled migration 0297_p01_discovery_bundle_sessions
-- Reverses: drizzle/0297_p01_discovery_bundle_sessions.sql
-- Hand-written (P01); reviewed against the generator's conventions.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis.
--
-- Bank items. Before 0297 the bank tables had no measure / language columns
-- and every stored row was served as a scored, English, multiple-choice
-- academic item. Rows imported while 0297 was live may be Speech / SEL tasks
-- (a non-academic measure) or content in another language; dropping the
-- columns would hand them to the pre-0297 selection as scored academic items
-- — an academic Speech / SEL score, which implementation contract §1.2
-- forbids. The rollback therefore REFUSES while such rows exist: delete (or
-- restore from a backup taken before their import) the bank versions that
-- hold them first. Rows with no measure, 'academic_irt', no language or 'en'
-- are exactly what the pre-0297 tables held, and only lose the recorded
-- response modes / rubric (exported first, destructive-exports.json).
DO $$
DECLARE
  offending integer;
BEGIN
  SELECT count(*) INTO offending
    FROM "assessment_bank_items"
   WHERE ("measure" IS NOT NULL AND "measure" <> 'academic_irt')
      OR ("content_language" IS NOT NULL AND "content_language" <> 'en');
  IF offending > 0 THEN
    RAISE EXCEPTION USING
      MESSAGE = format('0297 rollback refused: %s assessment_bank_items row(s) carry a non-academic measure or a non-English content language, which the pre-0297 selection would serve as scored English academic items', offending),
      HINT = 'Delete the bank versions holding them (or restore those tables from a backup taken before their import), then re-run the rollback.',
      ERRCODE = 'check_violation';
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "assessment_bank_items" DROP CONSTRAINT IF EXISTS "assessment_bank_items_rubric_ck";
--> statement-breakpoint
ALTER TABLE "assessment_bank_items" DROP CONSTRAINT IF EXISTS "assessment_bank_items_response_modes_ck";
--> statement-breakpoint
ALTER TABLE "assessment_bank_items" DROP CONSTRAINT IF EXISTS "assessment_bank_items_speech_measure_ck";
--> statement-breakpoint
ALTER TABLE "assessment_bank_items" DROP CONSTRAINT IF EXISTS "assessment_bank_items_measure_ck";
--> statement-breakpoint
ALTER TABLE "assessment_bank_items" DROP COLUMN IF EXISTS "rubric";
--> statement-breakpoint
ALTER TABLE "assessment_bank_items" DROP COLUMN IF EXISTS "content_language";
--> statement-breakpoint
ALTER TABLE "assessment_bank_items" DROP COLUMN IF EXISTS "response_modes";
--> statement-breakpoint
ALTER TABLE "assessment_bank_items" DROP COLUMN IF EXISTS "measure";
--> statement-breakpoint
-- One in-progress bundle per learner. Dropping the index restores the
-- pre-0297 schema (duplicates become possible again).
DROP INDEX IF EXISTS "adaptive_baseline_sessions_one_in_progress_uq";
--> statement-breakpoint
-- IRREVERSIBLE: the forward migration marked every in-progress session but each learner's most recently active one (newest updated_at, then started_at) 'abandoned' (the pre-0297 start route resumed only the newest-started, and re-opened an older duplicate once that one completed — a stale run). The rollback deliberately does NOT re-open them: restoring would hand the pre-0297 start route a stale resumable run for every affected learner, possibly weeks old. Restore path: every affected session, its learner's kept session and its pre-update status and updated_at are in adaptive_baseline_session_dedupes, exported to JSONL (destructive-exports.json) before the table is dropped below; an operator who must re-open one sets status = previous_status for that id.
DROP TABLE IF EXISTS "adaptive_baseline_session_dedupes";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP CONSTRAINT IF EXISTS "adaptive_baseline_sessions_breaks_taken_ck";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP CONSTRAINT IF EXISTS "adaptive_baseline_sessions_coverage_ck";
--> statement-breakpoint
-- Dropping the four session columns loses the persisted coverage, the
-- coverage blueprint version and the pause facts written while 0297 was live
-- (exported first, destructive-exports.json); the sessions' answers and state
-- are untouched.
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "breaks_taken";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "paused_at";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "coverage_blueprint_version";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "coverage";
