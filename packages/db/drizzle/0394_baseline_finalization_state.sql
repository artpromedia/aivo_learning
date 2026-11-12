-- ============================================================================
-- Discovery run: a durable awaiting-finalization state, one UNFINISHED run per
-- learner, exact finalize outcome, collection hold, who performed each answer,
-- school proctoring as an explicit policy, and a consent gate that serializes a
-- withdrawal against every discovery write.
-- Owner: assessment-svc (routes/baseline-run.ts, services/baseline-finalizer.ts,
-- services/baseline-run-state.ts, jobs/baseline-finalize-reconciliation.ts).
-- ============================================================================
--
-- WHY. The last /respond of a run set status='completed' before any profile
-- revision existed, and /start (and the onboarding projection) looked only for
-- status='in_progress'. A learner whose finalize response was lost, or whose
-- finalize was refused, was therefore offered a NEW run on the next /start
-- while the finished one sat unfinalized, and the reconciliation worker could
-- later finalize that older run on top of a newer revision.
--
-- adaptive_baseline_sessions
--   status                  varchar(16) -> varchar(32). New value
--                           'awaiting_finalization': every response is saved
--                           and no revision exists yet for THIS run. Values:
--                             in_progress            answers are accepted
--                             awaiting_finalization  responses complete, the
--                                                    finalize has not committed
--                             completed              finalized (finalized_at
--                                                    set), or a run the retired
--                                                    client-authoritative route
--                                                    completed (see below)
--                             abandoned              superseded; answers stay
--                                                    in the row
--   state_version           optimistic concurrency token. Every state write
--                           (answer, pause, finalize) bumps it and is refused
--                           when the row moved since it was read, so a pause
--                           can no longer overwrite an answer that committed
--                           in between.
--   last_finalize_outcome,  the last finalize attempt for this run (blocked,
--   last_finalize_at,       consent_required, bank_integrity,
--   last_finalize_ref,      grade_unresolvable, failed) and its support ref.
--   finalize_attempts       A read can tell "responses complete" from "blocked
--                           finalize" without retrying the write.
--   collection_hold_reason, set when a write was refused because the learner's
--   collection_hold_at      guardian consent is no longer effective. The run is
--                           parked: its responses stay, nothing more is scored,
--                           and the hold clears on the next permitted start.
--                           Kept apart from status on purpose: collection state
--                           and the consent recheck are independent facts.
--   started_by_actor_id,    who opened the run and under which assessment
--   started_by_capability   capability (learner_self, guardian_facilitator,
--                           school_proctor, platform_support).
--   learner_assent_at,      the learner's own yes, when the client sent one,
--   learner_assent_capability  and the capability of the session that sent it.
--                           Its own record: not guardian consent, not an access
--                           selection, not collection state. NULL = not
--                           recorded (every run before 0394), never "declined".
--
-- baseline_generated_items (one row per served item)
--   answered_by_actor_id,   who sent the answer and under which capability. A
--   answered_capability     learner session is the only verified learner
--                           performance; an adult session is recorded as
--                           adult-mediated, never as the learner's own.
--   answer_operation_id     the client's operation id for the answer, so an
--                           answer whose response was lost replays instead of
--                           being refused as stale.
--
-- baseline_requirement_sets
--   school_proctoring       'not_permitted' (default) | 'permitted'. Only a
--                           district or school policy can permit a school
--                           proctor; a roster link alone never does.
--
-- ONE UNFINISHED RUN PER LEARNER. The partial unique index keeps its NAME
-- (adaptive_baseline_sessions_one_in_progress_uq) and widens its predicate to
-- status IN ('in_progress','awaiting_finalization'). The name is kept on
-- purpose: an assessment-svc image built before 0394 recognises this index's
-- violation by name and answers the typed, retryable 409
-- baseline_session_in_progress; under a new name it would answer 500.
--
-- LEGACY ROWS (a DATA MUTATION; every changed row is recorded first in
-- adaptive_baseline_session_state_reconciliations, the audit trail and the
-- restore path, exported by the down migration). The mapping is deterministic:
--   1. Candidates: finalized_at IS NULL and either status='in_progress', or
--      status='completed' with a server-scored state (state ? 'bankRef').
--   2. A completed-unfinalized candidate is SUPERSEDED when the learner has a
--      finalized run whose own completion is later than the candidate's.
--      Finalizing it now would write older evidence over a newer revision, so
--      it becomes 'abandoned' (reason superseded_by_finalized_run).
--   3. Of the rest, the learner's most recently active run stays (updated_at,
--      then started_at, created_at, id: migration 0297's rule). The others
--      become 'abandoned' (reason older_unfinished_run).
--   4. The run that stays, when it was 'completed', becomes
--      'awaiting_finalization' (reason responses_complete_unfinalized).
-- NOT TOUCHED: the sessions of a learner under an erasure fence
-- (privacy_erasure_fences), and status='completed' rows with finalized_at NULL
-- whose state has no bankRef. The retired client-authoritative route (learner-profile.ts,
-- 410 unless AIVO_FEATURE_LEGACY_CLIENT_BASELINE=1) completed those and wrote
-- learner_profiles without ever setting finalized_at. They are finished runs,
-- not finalization candidates, and the reconciliation worker no longer sweeps
-- them.
--
-- CONSENT GATE. hasActiveGuardianConsent reads the canonical consents ledger.
-- A check followed by a write is a race: a withdrawal can commit between the
-- two. Every discovery write now takes a per-learner advisory lock before it
-- reads consent, and this trigger takes the same lock inside the transaction
-- that changes a child_data_collection row. Either the write commits before
-- the withdrawal does, or it waits, reads the withdrawal and is refused. The
-- trigger only locks; it writes nothing.
--
-- APP ROLLBACK UNSAFE (registered in docs/devops/rollback-runbook.md). An
-- assessment-svc image built before 0394, against this schema:
--   (a) answers the typed 409 baseline_session_in_progress, retryable, on
--       /start for a learner whose run is awaiting finalization (the index
--       refuses a second run; that image cannot offer the finalize);
--   (b) still writes status='completed' on a run's last answer. New code
--       treats such a row as awaiting finalization and the reconciliation
--       worker normalizes it, so nothing is lost once pods have rolled.
-- Running a pre-0394 image again for longer than a rollout requires the 0394
-- down migration first (docs/devops/db-rollback-runbook.md).
-- ============================================================================

ALTER TABLE "adaptive_baseline_sessions" ALTER COLUMN "status" TYPE varchar(32);--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "state_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "last_finalize_outcome" varchar(32);--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "last_finalize_at" timestamp;--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "last_finalize_ref" varchar(40);--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "finalize_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "collection_hold_reason" varchar(40);--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "collection_hold_at" timestamp;--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "started_by_actor_id" uuid;--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "started_by_capability" varchar(32);--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "learner_assent_at" timestamp;--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "learner_assent_capability" varchar(32);--> statement-breakpoint
ALTER TABLE "baseline_generated_items" ADD COLUMN IF NOT EXISTS "answered_by_actor_id" uuid;--> statement-breakpoint
ALTER TABLE "baseline_generated_items" ADD COLUMN IF NOT EXISTS "answered_capability" varchar(32);--> statement-breakpoint
ALTER TABLE "baseline_generated_items" ADD COLUMN IF NOT EXISTS "answer_operation_id" varchar(64);--> statement-breakpoint
ALTER TABLE "baseline_requirement_sets" ADD COLUMN IF NOT EXISTS "school_proctoring" varchar(16) DEFAULT 'not_permitted' NOT NULL;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'adaptive_baseline_sessions_status_ck') THEN
    -- NOT VALID: enforced on every write from here on, without failing the
    -- migration on a historical row this file does not know about.
    ALTER TABLE "adaptive_baseline_sessions" ADD CONSTRAINT "adaptive_baseline_sessions_status_ck"
      CHECK ("status" IN ('in_progress', 'awaiting_finalization', 'completed', 'abandoned')) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'adaptive_baseline_sessions_state_version_ck') THEN
    ALTER TABLE "adaptive_baseline_sessions" ADD CONSTRAINT "adaptive_baseline_sessions_state_version_ck"
      CHECK ("state_version" >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'adaptive_baseline_sessions_finalize_outcome_ck') THEN
    ALTER TABLE "adaptive_baseline_sessions" ADD CONSTRAINT "adaptive_baseline_sessions_finalize_outcome_ck"
      CHECK ("last_finalize_outcome" IS NULL OR "last_finalize_outcome" IN
        ('finalized', 'blocked', 'consent_required', 'bank_integrity', 'grade_unresolvable', 'failed'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'adaptive_baseline_sessions_hold_ck') THEN
    -- A hold has a reason and a time, or neither.
    ALTER TABLE "adaptive_baseline_sessions" ADD CONSTRAINT "adaptive_baseline_sessions_hold_ck"
      CHECK (("collection_hold_reason" IS NULL) = ("collection_hold_at" IS NULL)
        AND ("collection_hold_reason" IS NULL OR "collection_hold_reason" IN
          ('guardian_consent_not_effective')));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'adaptive_baseline_sessions_assent_ck') THEN
    -- An assent has a time and the capability that sent it, or neither.
    ALTER TABLE "adaptive_baseline_sessions" ADD CONSTRAINT "adaptive_baseline_sessions_assent_ck"
      CHECK (("learner_assent_at" IS NULL) = ("learner_assent_capability" IS NULL)
        AND ("learner_assent_capability" IS NULL OR "learner_assent_capability" IN
          ('learner_self', 'guardian_facilitator', 'school_proctor', 'platform_support')));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'adaptive_baseline_sessions_started_capability_ck') THEN
    ALTER TABLE "adaptive_baseline_sessions" ADD CONSTRAINT "adaptive_baseline_sessions_started_capability_ck"
      CHECK ("started_by_capability" IS NULL OR "started_by_capability" IN
        ('learner_self', 'guardian_facilitator', 'school_proctor', 'platform_support'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'baseline_generated_items_answered_capability_ck') THEN
    ALTER TABLE "baseline_generated_items" ADD CONSTRAINT "baseline_generated_items_answered_capability_ck"
      CHECK ("answered_capability" IS NULL OR "answered_capability" IN
        ('learner_self', 'guardian_facilitator', 'school_proctor', 'platform_support'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'baseline_requirement_sets_school_proctoring_ck') THEN
    ALTER TABLE "baseline_requirement_sets" ADD CONSTRAINT "baseline_requirement_sets_school_proctoring_ck"
      CHECK ("school_proctoring" IN ('not_permitted', 'permitted'));
  END IF;
END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "adaptive_baseline_session_state_reconciliations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  -- the learner's run left unfinished by this decision; NULL when a finalized run superseded the row
  "kept_session_id" uuid,
  -- the row's status and updated_at BEFORE the change
  "previous_status" varchar(32) NOT NULL,
  "previous_updated_at" timestamp NOT NULL,
  "new_status" varchar(32) NOT NULL,
  "reason" varchar(48) NOT NULL,
  -- 'migration_0394' or 'reconciliation_worker' / 'baseline_start' (rows an old image wrote during a rollout)
  "source" varchar(32) NOT NULL,
  "reconciled_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "adaptive_baseline_session_state_reconciliations_reason_ck" CHECK ("reason" IN
    ('responses_complete_unfinalized', 'older_unfinished_run', 'superseded_by_finalized_run'))
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "adaptive_baseline_session_state_reconciliations_session_idx"
  ON "adaptive_baseline_session_state_reconciliations" ("session_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "adaptive_baseline_session_state_reconciliations_learner_idx"
  ON "adaptive_baseline_session_state_reconciliations" ("learner_id", "reconciled_at");--> statement-breakpoint
-- Learner-keyed: writes for a subject under erasure are refused here too.
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'aivo_check_privacy_fence')
    AND NOT EXISTS (SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid JOIN pg_namespace n ON n.oid = r.relnamespace
      WHERE n.nspname = 'public' AND r.relname = 'adaptive_baseline_session_state_reconciliations' AND g.tgname = 'aivo_privacy_erasure_fence') THEN
   CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.adaptive_baseline_session_state_reconciliations
     FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
 END IF;
END $$;--> statement-breakpoint
LOCK TABLE "adaptive_baseline_sessions" IN SHARE ROW EXCLUSIVE MODE;--> statement-breakpoint
WITH candidates AS (
  SELECT s."id", s."tenant_id", s."learner_id", s."status", s."updated_at", s."started_at", s."created_at",
         s."status" = 'completed' AND EXISTS (
           SELECT 1 FROM "adaptive_baseline_sessions" f
            WHERE f."learner_id" = s."learner_id"
              AND f."finalized_at" IS NOT NULL
              AND COALESCE(f."completed_at", f."finalized_at") > COALESCE(s."completed_at", s."updated_at")
         ) AS superseded
    FROM "adaptive_baseline_sessions" s
   WHERE s."finalized_at" IS NULL
     AND (s."status" = 'in_progress' OR (s."status" = 'completed' AND s."state" ? 'bankRef'))
     -- A learner under an erasure fence is being erased: the fence refuses
     -- every write to their rows (and would fail this migration), so their
     -- sessions are left exactly as they are. Such a learner still holds at
     -- most one in-progress run (0297), so the index below builds.
     AND NOT EXISTS (SELECT 1 FROM "privacy_erasure_fences" pf WHERE pf."subject_id" = s."learner_id")
), ranked AS (
  SELECT c.*,
         first_value(c."id") OVER w AS kept_session_id,
         row_number() OVER w AS rn
    FROM candidates c
   WHERE NOT c.superseded
  WINDOW w AS (
    PARTITION BY c."learner_id"
    ORDER BY c."updated_at" DESC, c."started_at" DESC, c."created_at" DESC, c."id" DESC
  )
), decisions AS (
  SELECT c."id", c."tenant_id", c."learner_id", c."status", c."updated_at",
         NULL::uuid AS kept_session_id, 'abandoned'::varchar AS new_status,
         'superseded_by_finalized_run'::varchar AS reason
    FROM candidates c
   WHERE c.superseded
  UNION ALL
  SELECT r."id", r."tenant_id", r."learner_id", r."status", r."updated_at",
         r.kept_session_id, 'abandoned', 'older_unfinished_run'
    FROM ranked r
   WHERE r.rn > 1
  UNION ALL
  SELECT r."id", r."tenant_id", r."learner_id", r."status", r."updated_at",
         r.kept_session_id, 'awaiting_finalization', 'responses_complete_unfinalized'
    FROM ranked r
   WHERE r.rn = 1 AND r."status" = 'completed'
), recorded AS (
  INSERT INTO "adaptive_baseline_session_state_reconciliations"
    ("session_id", "tenant_id", "learner_id", "kept_session_id", "previous_status", "previous_updated_at",
     "new_status", "reason", "source")
  SELECT d."id", d."tenant_id", d."learner_id", d.kept_session_id, d."status", d."updated_at",
         d.new_status, d.reason, 'migration_0394'
    FROM decisions d
  RETURNING "session_id", "new_status"
)
UPDATE "adaptive_baseline_sessions" s
   SET "status" = r."new_status", "updated_at" = now()
  FROM recorded r
 WHERE s."id" = r."session_id";--> statement-breakpoint
DROP INDEX IF EXISTS "adaptive_baseline_sessions_one_in_progress_uq";--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "adaptive_baseline_sessions_one_in_progress_uq"
  ON "adaptive_baseline_sessions" ("learner_id")
  WHERE "status" IN ('in_progress', 'awaiting_finalization');--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "adaptive_baseline_sessions_awaiting_finalization_idx"
  ON "adaptive_baseline_sessions" ("updated_at")
  WHERE "status" = 'awaiting_finalization';--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_baseline_consent_gate_lock() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  -- The key assessment-svc's lockBaselineConsentGate takes before it reads
  -- consent for a discovery write (two-key form: its own lock space, apart
  -- from the single-key locks the profile revision writers use).
  PERFORM pg_advisory_xact_lock(hashtext('aivo.baseline_consent_gate'), hashtext(NEW."subject_id"::text));
  RETURN NULL;
END $$;--> statement-breakpoint
DROP TRIGGER IF EXISTS aivo_baseline_consent_gate ON "consents";--> statement-breakpoint
CREATE TRIGGER aivo_baseline_consent_gate AFTER INSERT OR UPDATE ON "consents"
  FOR EACH ROW WHEN (NEW."consent_type" = 'child_data_collection')
  EXECUTE FUNCTION public.aivo_baseline_consent_gate_lock();
