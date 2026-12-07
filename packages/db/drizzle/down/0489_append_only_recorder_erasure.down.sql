-- ============================================================================
-- DOWN migration for journaled migration 0489_append_only_recorder_erasure
-- Reverses: drizzle/0489_append_only_recorder_erasure.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Restores the 0481 and 0483 trigger functions, which refuse every UPDATE,
-- so deleting a user who recorded evidence or trials fails again.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.aivo_learner_trial_record_append_only()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'learner_trial_record_append_only: a trial is not edited; record a correction with corrects_id'
    USING ERRCODE = '23514';
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_learner_support_evidence_append_only()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'learner_support_evidence_append_only: evidence is not edited; record a newer row'
    USING ERRCODE = '23514';
END $$;
