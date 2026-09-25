-- P01 (four-area Discovery, implementation contract §8 row 0297) — the
-- Discovery bundle's persisted coverage and pause facts, ONE in-progress
-- bundle per learner enforced by the database, and the bank-item columns that
-- let reviewed Speech / SEL content be imported faithfully.
--
-- adaptive_baseline_sessions (one row = one Discovery bundle):
--   coverage                    the bundle's four-area coverage, the contracts
--                               `DiscoveryBundleCoverage` shape (areas =
--                               EXACTLY 4). NULL = a session written before
--                               coverage existed (legacy) — never '{}'.
--   coverage_blueprint_version  the coverage blueprint the bundle is evaluated
--                               against (e.g. "discovery-coverage/1"); NULL =
--                               legacy.
--   paused_at                   the last pause ("break" / "finish later").
--   breaks_taken                breaks taken so far (0 for every existing row:
--                               breaks were never recorded server-side before).
--
-- ONE IN-PROGRESS BUNDLE PER LEARNER. /api/baseline/:learnerId/start resumed
-- the NEWEST in-progress row (ORDER BY started_at DESC) but nothing stopped
-- two concurrent starts from opening two bundles, and an older duplicate was
-- resumed again once the newer one completed. The partial unique index makes
-- the invariant the database's. Existing duplicates must go first: every
-- in-progress row except the learner's newest (started_at, then created_at,
-- then id — the resume order) is marked 'abandoned', exactly what the start
-- route itself does to a run it cannot resume (its answers stay in the row).
-- That is a DATA MUTATION, so each affected row is recorded first in
-- adaptive_baseline_session_dedupes (the session, the learner's kept session,
-- the pre-update status and updated_at): the ledger is the audit trail and the
-- restore path, and the down migration exports it (destructive-exports.json)
-- before dropping it. The table lock keeps a concurrent start from inserting a
-- fresh duplicate between the dedupe and the index build (the index build
-- blocks writes anyway).
--
-- assessment_bank_items (implementation contract §6 "bank pipeline accepts
-- future reviewed Speech/SEL content"), all nullable — NULL = not recorded,
-- which every v1/v2 item is and which serving reads as an academic_irt,
-- English, multiple-choice item (today's behaviour):
--   measure           academic_irt | sel_task | communication_measure (the
--                     coverage blueprint's COVERAGE_MEASURES). A non-academic
--                     measure may only label its own subject (sel_task → sel,
--                     communication_measure → speech) and a Speech-named
--                     subject can never carry the academic measure: reading
--                     MCQs are never relabelled as Speech (contract §6).
--   response_modes    the learner response modes the task supports (non-empty
--                     array of RESPONSE_MODES).
--   content_language  the item's content language tag (e.g. "en", "es-MX").
--   rubric            the evidence format of a non-multiple-choice task.
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "coverage" jsonb;--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "coverage_blueprint_version" text;--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "paused_at" timestamp;--> statement-breakpoint
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "breaks_taken" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'adaptive_baseline_sessions_coverage_ck'
  ) THEN
    -- CASE, so a missing `areas` is FALSE, never the NULL a CHECK lets through.
    ALTER TABLE "adaptive_baseline_sessions" ADD CONSTRAINT "adaptive_baseline_sessions_coverage_ck"
      CHECK ("coverage" IS NULL OR (
        CASE WHEN jsonb_typeof("coverage" -> 'areas') = 'array'
             THEN jsonb_array_length("coverage" -> 'areas') = 4
             ELSE false
        END
      ));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'adaptive_baseline_sessions_breaks_taken_ck'
  ) THEN
    ALTER TABLE "adaptive_baseline_sessions" ADD CONSTRAINT "adaptive_baseline_sessions_breaks_taken_ck"
      CHECK ("breaks_taken" >= 0);
  END IF;
END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "adaptive_baseline_session_dedupes" (
  "session_id" uuid PRIMARY KEY NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  -- the learner's newest in-progress session, the one left resumable
  "kept_session_id" uuid NOT NULL,
  -- the row's status and updated_at BEFORE 0297 marked it abandoned
  "previous_status" varchar(16) NOT NULL,
  "previous_updated_at" timestamp NOT NULL,
  "deduped_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
LOCK TABLE "adaptive_baseline_sessions" IN SHARE ROW EXCLUSIVE MODE;--> statement-breakpoint
WITH ranked AS (
  SELECT s."id", s."tenant_id", s."learner_id", s."status", s."updated_at",
         first_value(s."id") OVER w AS kept_session_id,
         row_number() OVER w AS rn
    FROM "adaptive_baseline_sessions" s
   WHERE s."status" = 'in_progress'
  WINDOW w AS (PARTITION BY s."learner_id" ORDER BY s."started_at" DESC, s."created_at" DESC, s."id" DESC)
), recorded AS (
  INSERT INTO "adaptive_baseline_session_dedupes"
    ("session_id", "tenant_id", "learner_id", "kept_session_id", "previous_status", "previous_updated_at")
  SELECT r."id", r."tenant_id", r."learner_id", r.kept_session_id, r."status", r."updated_at"
    FROM ranked r
   WHERE r.rn > 1
  ON CONFLICT ("session_id") DO UPDATE
    SET "kept_session_id" = EXCLUDED."kept_session_id",
        "previous_status" = EXCLUDED."previous_status",
        "previous_updated_at" = EXCLUDED."previous_updated_at",
        "deduped_at" = now()
  RETURNING "session_id"
)
UPDATE "adaptive_baseline_sessions"
   SET "status" = 'abandoned', "updated_at" = now()
 WHERE "id" IN (SELECT "session_id" FROM recorded);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "adaptive_baseline_sessions_one_in_progress_uq"
  ON "adaptive_baseline_sessions" ("learner_id")
  WHERE "status" = 'in_progress';--> statement-breakpoint
ALTER TABLE "assessment_bank_items" ADD COLUMN IF NOT EXISTS "measure" varchar(32);--> statement-breakpoint
ALTER TABLE "assessment_bank_items" ADD COLUMN IF NOT EXISTS "response_modes" jsonb;--> statement-breakpoint
ALTER TABLE "assessment_bank_items" ADD COLUMN IF NOT EXISTS "content_language" varchar(35);--> statement-breakpoint
ALTER TABLE "assessment_bank_items" ADD COLUMN IF NOT EXISTS "rubric" jsonb;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'assessment_bank_items_measure_ck'
  ) THEN
    ALTER TABLE "assessment_bank_items" ADD CONSTRAINT "assessment_bank_items_measure_ck"
      CHECK ("measure" IS NULL OR (
        "measure" IN ('academic_irt', 'sel_task', 'communication_measure')
        AND ("measure" <> 'sel_task' OR "subject" = 'sel')
        AND ("measure" <> 'communication_measure' OR "subject" = 'speech')
        AND ("measure" <> 'academic_irt' OR "subject" !~* 'speech')
      ));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'assessment_bank_items_response_modes_ck'
  ) THEN
    ALTER TABLE "assessment_bank_items" ADD CONSTRAINT "assessment_bank_items_response_modes_ck"
      CHECK ("response_modes" IS NULL OR (
        CASE WHEN jsonb_typeof("response_modes") = 'array'
             THEN jsonb_array_length("response_modes") > 0
             ELSE false
        END
      ));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'assessment_bank_items_rubric_ck'
  ) THEN
    ALTER TABLE "assessment_bank_items" ADD CONSTRAINT "assessment_bank_items_rubric_ck"
      CHECK ("rubric" IS NULL OR jsonb_typeof("rubric") = 'object');
  END IF;
END $$;
