-- ============================================================================
-- Syllabus → Classroom Alignment (SG11) — durable pacing application receipts.
-- Owner: brain-svc pacing (write); family-svc application-status route (read).
-- ============================================================================
-- A curriculum publication reaches the pacing plane in three separate steps:
--   1. publication committed (curriculum_assignments + adaptive outbox row),
--   2. event accepted (pacing_curriculum_event_log claim — the 2xx the outbox
--      drain sees),
--   3. pacing applied (every affected learner's plan created / re-laid).
-- Step 3 was a best-effort refresh after the event commit: an inline batch
-- plus an in-memory background task that a pod restart drops, and a replayed
-- delivery never resumed it. Nothing durable said whether step 3 finished, so
-- a publish acknowledgement was the only thing a status surface could show.
--
-- One row per accepted published/scheduled assignment event, written in the
-- SAME transaction as the event-log claim. `pending_learner_ids` is the
-- durable fan-out remainder: a learner leaves it only after their refresh
-- committed, so a restart, a failed refresh or a replay resumes exactly where
-- it stopped. `applied` is reached only when that list is empty.
--
-- No FK to curriculum_versions / curriculum_assignments on purpose (same as
-- pacing_curriculum_event_log): a receipt is an audit fact about a delivery
-- and must not make event application fail or vanish with a later delete.
-- ============================================================================

CREATE TABLE IF NOT EXISTS "pacing_application_receipts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "idempotency_key" varchar(160) NOT NULL,
  "event_type" varchar(64) NOT NULL,
  "tenant_id" uuid,
  "curriculum_version_id" uuid NOT NULL,
  "curriculum_assignment_id" uuid NOT NULL,
  "scope_type" varchar(16) NOT NULL,
  "scope_id" varchar(64) NOT NULL,
  "subject" varchar(64) NOT NULL,
  "effective_from" date,
  "status" varchar(16) DEFAULT 'pending' NOT NULL,
  "detail" varchar(48),
  "learners_total" integer DEFAULT 0 NOT NULL,
  "learners_applied" integer DEFAULT 0 NOT NULL,
  "learners_skipped" integer DEFAULT 0 NOT NULL,
  "learners_failed" integer DEFAULT 0 NOT NULL,
  "pending_learner_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "lease_until" timestamp with time zone,
  "accepted_at" timestamp with time zone DEFAULT now() NOT NULL,
  "applied_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "pacing_application_receipts_key_uq" UNIQUE ("idempotency_key"),
  CONSTRAINT "pacing_application_receipts_status_check"
    CHECK ("status" IN ('pending', 'applied', 'failed', 'superseded')),
  CONSTRAINT "pacing_application_receipts_applied_check"
    CHECK ("status" <> 'applied' OR ("applied_at" IS NOT NULL AND "pending_learner_ids" = '[]'::jsonb))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pacing_application_receipts_version_idx"
  ON "pacing_application_receipts" ("curriculum_version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pacing_application_receipts_assignment_idx"
  ON "pacing_application_receipts" ("curriculum_assignment_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pacing_application_receipts_open_idx"
  ON "pacing_application_receipts" ("updated_at")
  WHERE "status" IN ('pending', 'failed');
