-- C06 (fix round 1) — logical replay identity for sped_goal_observations.
--
-- `source_event_id` is the ROW key: a single-goal observation stores the
-- producer key as-is, a multi-goal observation stores one row per goal as
-- `<key>:<goal_id>`, and a correction row stores
-- `<original row key>:correction:<uuid>`. The idempotency/replay identity of a
-- human or producer observation is the LOGICAL key (tenant, learner,
-- producer key), which the row key alone cannot be looked up by: a reused key
-- re-resolved to other goals never collided with the (tenant_id,
-- source_event_id) unique index and was written as extra rows.
--
-- `source_event_root` is a STORED GENERATED column holding that producer key
-- for every row, derived purely from the row's own columns by the two suffix
-- conventions above (services/iep-svc/src/lib/evidence-ingestion.ts and
-- src/routes/observations.ts). Being generated, it is correct for every
-- writer and every historical row, cannot drift from the row key, and needs
-- no backfill. Ingestion looks up the whole family of a key with the index
-- below BEFORE writing and refuses a divergent payload/goal binding (409).
--
-- Deploy note: ADD COLUMN ... GENERATED ALWAYS ... STORED rewrites the table
-- under an ACCESS EXCLUSIVE lock (one pass over sped_goal_observations).
ALTER TABLE "sped_goal_observations" ADD COLUMN IF NOT EXISTS "source_event_root" varchar(160)
  GENERATED ALWAYS AS (
    CASE
      WHEN "goal_id" IS NOT NULL
       AND right(regexp_replace("source_event_id", '(:correction:[0-9a-f-]{36})+$', ''), 37) = ':' || "goal_id"::text
      THEN left(
        regexp_replace("source_event_id", '(:correction:[0-9a-f-]{36})+$', ''),
        length(regexp_replace("source_event_id", '(:correction:[0-9a-f-]{36})+$', '')) - 37
      )
      ELSE regexp_replace("source_event_id", '(:correction:[0-9a-f-]{36})+$', '')
    END
  ) STORED;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_goal_observations_source_root_idx"
  ON "sped_goal_observations" ("tenant_id", "source_event_root");
