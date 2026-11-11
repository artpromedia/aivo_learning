-- ============================================================================
-- DOWN migration for journaled migration 0394_baseline_finalization_state
-- Reverses: drizzle/0394_baseline_finalization_state.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- DATA EFFECT ON ROLLBACK — read before running in production:
--   * every run that is awaiting finalization goes back to status='completed'
--     with finalized_at NULL, which is what a pre-0394 image wrote for it and
--     what its reconciliation worker finalizes. No answer is lost;
--   * the finalize outcome, the collection hold, who opened a run, the
--     learner's recorded assent, who sent each answer and its operation id, the school-proctoring policy and the
--     reconciliation ledger are dropped. Every one of those values is exported
--     first (destructive-exports.json);
--   * a pre-0394 image opens a NEW run on /start for a learner whose finished
--     run is unfinalized, and lets a teacher link or a progress-read grant
--     drive a run. That is the behaviour 0394 removed; it returns with the
--     rollback.
-- ============================================================================

DROP TRIGGER IF EXISTS aivo_baseline_consent_gate ON "consents";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_baseline_consent_gate_lock();
--> statement-breakpoint
DROP INDEX IF EXISTS "adaptive_baseline_sessions_awaiting_finalization_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "adaptive_baseline_sessions_one_in_progress_uq";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP CONSTRAINT IF EXISTS "adaptive_baseline_sessions_status_ck";
--> statement-breakpoint
-- The status column returns to varchar(16), which cannot hold
-- 'awaiting_finalization', so EVERY such row must be renamed, including a
-- learner's under an erasure fence. The fence refuses any write to those rows;
-- it is switched off for this one statement only (a status rename collects and
-- reveals nothing) and back on before anything else runs. ALTER TABLE holds
-- the table's exclusive lock for the rest of the transaction, so no other
-- session can write while it is off.
ALTER TABLE "adaptive_baseline_sessions" DISABLE TRIGGER "aivo_privacy_erasure_fence";
--> statement-breakpoint
UPDATE "adaptive_baseline_sessions" SET "status" = 'completed' WHERE "status" = 'awaiting_finalization';
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" ENABLE TRIGGER "aivo_privacy_erasure_fence";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" ALTER COLUMN "status" TYPE varchar(16);
--> statement-breakpoint
-- One IN-PROGRESS bundle per learner, as 0297 created it.
CREATE UNIQUE INDEX IF NOT EXISTS "adaptive_baseline_sessions_one_in_progress_uq"
  ON "adaptive_baseline_sessions" ("learner_id")
  WHERE "status" = 'in_progress';
--> statement-breakpoint
-- IRREVERSIBLE: the forward migration marked older or superseded unfinished runs 'abandoned' so that each learner keeps one unfinished run. The rollback deliberately does NOT re-open them: a pre-0394 reconciliation worker would finalize a re-opened completed run and write its older evidence over a newer profile revision. Restore path: every affected session, the run that was kept, its pre-change status and updated_at and the reason are in adaptive_baseline_session_state_reconciliations, exported to JSONL (destructive-exports.json) before the table is dropped below; an operator who must re-open one sets status = previous_status for that session_id.
DROP TABLE IF EXISTS "adaptive_baseline_session_state_reconciliations";
--> statement-breakpoint
ALTER TABLE "baseline_requirement_sets" DROP CONSTRAINT IF EXISTS "baseline_requirement_sets_school_proctoring_ck";
--> statement-breakpoint
ALTER TABLE "baseline_requirement_sets" DROP COLUMN IF EXISTS "school_proctoring";
--> statement-breakpoint
ALTER TABLE "baseline_generated_items" DROP CONSTRAINT IF EXISTS "baseline_generated_items_answered_capability_ck";
--> statement-breakpoint
ALTER TABLE "baseline_generated_items" DROP COLUMN IF EXISTS "answer_operation_id";
--> statement-breakpoint
ALTER TABLE "baseline_generated_items" DROP COLUMN IF EXISTS "answered_capability";
--> statement-breakpoint
ALTER TABLE "baseline_generated_items" DROP COLUMN IF EXISTS "answered_by_actor_id";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP CONSTRAINT IF EXISTS "adaptive_baseline_sessions_assent_ck";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "learner_assent_capability";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "learner_assent_at";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP CONSTRAINT IF EXISTS "adaptive_baseline_sessions_started_capability_ck";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP CONSTRAINT IF EXISTS "adaptive_baseline_sessions_hold_ck";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP CONSTRAINT IF EXISTS "adaptive_baseline_sessions_finalize_outcome_ck";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP CONSTRAINT IF EXISTS "adaptive_baseline_sessions_state_version_ck";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "started_by_capability";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "started_by_actor_id";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "collection_hold_at";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "collection_hold_reason";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "finalize_attempts";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "last_finalize_ref";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "last_finalize_at";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "last_finalize_outcome";
--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "state_version";
