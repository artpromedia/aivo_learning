-- WEB-DB-02 (CS2 / AG1): Flag learners whose reading mastery in brain_states was
-- previously incremented by the legacy Special Needs self-report path
-- (event_log rows with type = 'brain.mastery.updated' and source = 'special-needs').
--
-- Nothing is silently subtracted from brain_states, and old canned ef_plans rows
-- are left untouched (RT-04 hides them on read). Parents and teachers see that
-- reading needs a re-check, and the next measured reading evidence clears it.
CREATE TABLE IF NOT EXISTS "special_needs_mastery_rechecks" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "subject" text DEFAULT 'reading' NOT NULL,
  "event_count" integer DEFAULT 0 NOT NULL,
  "summed_delta" double precision DEFAULT 0 NOT NULL,
  "first_event_at" timestamp with time zone,
  "last_event_at" timestamp with time zone,
  "status" text DEFAULT 'pending' NOT NULL,
  "cleared_at" timestamp with time zone,
  "cleared_by_event_id" text,
  "cleared_by_source" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "special_needs_mastery_rechecks_status_ck" CHECK ("status" IN ('pending', 'cleared'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "special_needs_mastery_rechecks_learner_subject_uq"
  ON "special_needs_mastery_rechecks" USING btree ("tenant_id","learner_id","subject");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "special_needs_mastery_rechecks_status_idx"
  ON "special_needs_mastery_rechecks" USING btree ("tenant_id","status");
--> statement-breakpoint
INSERT INTO "special_needs_mastery_rechecks" (
  "id",
  "tenant_id",
  "learner_id",
  "subject",
  "event_count",
  "summed_delta",
  "first_event_at",
  "last_event_at",
  "status"
)
SELECT
  'snmr_' || md5(agg."tenant_id" || ':' || agg."learner_id" || ':' || agg."subject") AS "id",
  agg."tenant_id",
  agg."learner_id",
  agg."subject",
  agg."event_count",
  agg."summed_delta",
  agg."first_event_at",
  agg."last_event_at",
  'pending' AS "status"
FROM (
  SELECT
    e."tenant_id" AS "tenant_id",
    COALESCE(NULLIF(e."subject_id", ''), NULLIF(e."payload"->>'learnerId', '')) AS "learner_id",
    COALESCE(NULLIF(e."payload"->>'subject', ''), 'reading') AS "subject",
    COUNT(*)::integer AS "event_count",
    COALESCE(
      SUM(
        CASE
          WHEN (e."payload"->>'after') ~ '^-?[0-9]+(\.[0-9]+)?$'
           AND (e."payload"->>'before') ~ '^-?[0-9]+(\.[0-9]+)?$'
          THEN GREATEST(
            0::double precision,
            (e."payload"->>'after')::double precision - (e."payload"->>'before')::double precision
          )
          ELSE 0.04::double precision
        END
      ),
      0::double precision
    ) AS "summed_delta",
    MIN(e."occurred_at") AS "first_event_at",
    MAX(e."occurred_at") AS "last_event_at"
  FROM "event_log" e
  WHERE e."type" = 'brain.mastery.updated'
    AND e."source" = 'special-needs'
  GROUP BY
    e."tenant_id",
    COALESCE(NULLIF(e."subject_id", ''), NULLIF(e."payload"->>'learnerId', '')),
    COALESCE(NULLIF(e."payload"->>'subject', ''), 'reading')
) agg
WHERE agg."learner_id" IS NOT NULL
  AND agg."learner_id" <> ''
ON CONFLICT ("tenant_id", "learner_id", "subject") DO NOTHING;
