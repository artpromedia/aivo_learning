-- P01 (four-area Discovery, implementation contract §8 row 0297) — the
-- Discovery bundle's persisted coverage and pause facts, ONE in-progress
-- bundle per learner enforced by the database, and the bank-item columns that
-- let reviewed Speech / SEL content be imported faithfully.
--
-- adaptive_baseline_sessions (one row = one Discovery bundle):
--   coverage                    the bundle's four-area coverage, the contracts
--                               `DiscoveryBundleCoverage` shape (areas =
--                               EXACTLY the 4 area keys, in order). NULL = a
--                               session written before coverage existed
--                               (legacy) — never '{}'.
--   coverage_blueprint_version  the coverage blueprint the bundle is evaluated
--                               against (e.g. "discovery-coverage/1"); NULL =
--                               legacy.
--   paused_at                   the last pause ("break" / "finish later").
--   breaks_taken                breaks the bundle's coverage writer counted.
--                               Every existing row gets the column DEFAULT 0,
--                               which for a session written before 0297
--                               (coverage_blueprint_version IS NULL) means
--                               "not tracked in this column", NOT "no break":
--                               /finalize already kept the learner's own
--                               exit-ticket count in state.exitTicket.breaksTaken.
--                               A reader never presents a legacy row's 0 as a
--                               measured count (contract §1.6): such a
--                               session's count, when the learner gave one, is
--                               the exit ticket's.
--
-- ONE IN-PROGRESS BUNDLE PER LEARNER. /api/baseline/:learnerId/start resumed
-- the NEWEST in-progress row (ORDER BY started_at DESC) but nothing stopped
-- two concurrent starts from opening two bundles, and an older duplicate was
-- resumed again once the newer one completed. The partial unique index makes
-- the invariant the database's. Existing duplicates must go first: every
-- in-progress row except the learner's MOST RECENTLY ACTIVE one is marked
-- 'abandoned', exactly what the start route itself does to a run it cannot
-- resume (its answers stay in the row). Most recently active = updated_at
-- (every answer bumps it), then started_at, created_at, id: when a
-- double-fired start opened two rows and the client kept answering the older
-- one, that run — the one the learner is actually in — stays resumable,
-- never the untouched newer row (whose loss would cost the learner every
-- answer given since). Once one row is left, the start route resumes it
-- whatever its started_at.
-- That is a DATA MUTATION, so each affected row is recorded first in
-- adaptive_baseline_session_dedupes (the session, the learner's kept session,
-- the pre-update status and updated_at): the ledger is the audit trail and the
-- restore path, and the down migration exports it (destructive-exports.json)
-- before dropping it. The table lock keeps a concurrent start from inserting a
-- fresh duplicate between the dedupe and the index build (the index build
-- blocks writes anyway).
--
-- APP ROLLBACK UNSAFE (the author-time flag docs/devops/rollback-runbook.md
-- requires; registered there). The index is a CONTRACT step shipped with the
-- assessment-svc code that honours it: an assessment-svc image built before
-- 0297 does not, and against this schema it answers 500 where it used to
-- succeed —
--   (a) /start on a learner whose in-progress run has nothing left to serve
--       (it never abandoned such a run, so its INSERT hits the index);
--   (b) the loser of two concurrent /start calls (no unique-violation catch);
--   (c) /respond on an abandoned run (the dedupe's, or /start's) while the
--       learner has a newer in-progress run (it re-opened the row by id);
--   (d) where AIVO_FEATURE_LEGACY_CLIENT_BASELINE is on, the retired
--       client-authoritative start on a learner with a run in progress;
-- and its error handler echoed a 5xx's message, so (b) and (c) send the
-- driver's message — the query parameters, i.e. the serialized run state —
-- in the response body. Migrations complete before pods roll, so old-image
-- pods serve this schema for the length of the rollout; after it, recovery
-- is roll-forward only. Running a pre-0297 image again requires the 0297
-- down migration first (a manual, approved database rollback,
-- docs/devops/db-rollback-runbook.md), never an image rollback alone.
--
-- assessment_bank_items (implementation contract §6 "bank pipeline accepts
-- future reviewed Speech/SEL content"), all nullable — NULL = not recorded,
-- which every v1/v2 item is and which serving reads as an academic_irt,
-- English, multiple-choice item (today's behaviour):
--   measure           academic_irt | sel_task | communication_measure (the
--                     coverage blueprint's COVERAGE_MEASURES). A non-academic
--                     measure may only label its own subject (sel_task → sel,
--                     communication_measure → speech), and a Speech-named
--                     subject (any spelling containing "speech") REQUIRES
--                     communication_measure — an explicit academic_irt and a
--                     NULL (which serving reads as academic) are both refused:
--                     reading MCQs are never relabelled as Speech (contract
--                     §6). That rule is added NOT VALID (enforced for every
--                     new and updated row at once) and VALIDATED below when
--                     no stored row violates it. Before 0297 the importers did
--                     not always refuse Speech-named subjects, so a deployed
--                     bank (contents unknown, contract §9 Q1) may hold such a
--                     row: the constraint then stays NOT VALID with a NOTICE
--                     naming the count — this migration never deletes or
--                     relabels reviewed bank content (a frozen version is
--                     never edited). Run
--                       pnpm assessment:bank:inventory
--                     to list each version's subjects; once the versions
--                     holding them are retired and deleted,
--                       ALTER TABLE assessment_bank_items VALIDATE CONSTRAINT
--                         assessment_bank_items_speech_measure_ck;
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
    -- Exactly the four areas, keyed math, ela, speech, sel in
    -- DISCOVERY_AREA_KEYS order (the rest of the shape is the writer's
    -- contracts schema). CASE, so a missing `areas` is FALSE, never the NULL
    -- a CHECK lets through.
    ALTER TABLE "adaptive_baseline_sessions" ADD CONSTRAINT "adaptive_baseline_sessions_coverage_ck"
      CHECK ("coverage" IS NULL OR (
        CASE WHEN jsonb_typeof("coverage" -> 'areas') = 'array'
             THEN jsonb_array_length("coverage" -> 'areas') = 4
                  AND jsonb_path_query_array("coverage", '$.areas[*].key')
                      = '["math", "ela", "speech", "sel"]'::jsonb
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
  -- the learner's most recently active in-progress session, the one left resumable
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
  WINDOW w AS (
    PARTITION BY s."learner_id"
    ORDER BY s."updated_at" DESC, s."started_at" DESC, s."created_at" DESC, s."id" DESC
  )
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
      ));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'assessment_bank_items_speech_measure_ck'
  ) THEN
    -- IS NOT DISTINCT FROM: a NULL measure is a violation (FALSE), never the
    -- NULL a CHECK would let through.
    ALTER TABLE "assessment_bank_items" ADD CONSTRAINT "assessment_bank_items_speech_measure_ck"
      CHECK ("subject" !~* 'speech' OR "measure" IS NOT DISTINCT FROM 'communication_measure') NOT VALID;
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
END $$;--> statement-breakpoint
DO $$
DECLARE
  relabelled integer;
BEGIN
  SELECT count(*) INTO relabelled
    FROM "assessment_bank_items"
   WHERE "subject" ~* 'speech' AND "measure" IS DISTINCT FROM 'communication_measure';
  IF relabelled = 0 THEN
    ALTER TABLE "assessment_bank_items" VALIDATE CONSTRAINT "assessment_bank_items_speech_measure_ck";
  ELSE
    RAISE NOTICE '0297: % assessment_bank_items row(s) carry a Speech-named subject without the communication measure — assessment_bank_items_speech_measure_ck stays NOT VALID (new and updated rows are enforced). Run pnpm assessment:bank:inventory to list each version''s subjects; once the versions holding them are retired and deleted, VALIDATE CONSTRAINT.', relabelled;
  END IF;
END $$;
