-- P03 (four-area Discovery, implementation contract §8 row 0296) — when and
-- from what a learner_adaptive_profiles revision was MEASURED, kept apart from
-- when it was written, reviewed or acknowledged.
--
-- Additive and nullable: every existing row keeps NULL, which means "unknown
-- (legacy)". Nothing is backfilled — an assessment date inferred from
-- created_at or a coverage inferred from placements would be fabricated
-- (contract §1.6); readers apply the contracts' legacy rule instead.
--
--   assessed_at                 when the measured evidence was collected (the
--                               baseline run's own completion) — never
--                               refreshed by a synthesis, a recommendation
--                               apply or a guardian acknowledgement.
--   assessment_started_at       when that run started.
--   source_baseline_session_id  the adaptive_baseline_sessions row a BASELINE
--                               revision was finalized from (the session's
--                               own revision, not "the latest of any status").
--   measured_from_revision_id   for a synthesis / recommendation revision, the
--                               baseline revision whose placements it carries.
--   discovery_coverage          the four-area coverage the baseline measured:
--                               the contracts `DiscoveryBundleCoverage` shape
--                               (areas = EXACTLY 4, in DISCOVERY_AREA_KEYS
--                               order). NULL = legacy row (contracts
--                               `legacyInferredCoverage` decides) — never
--                               '{}' (critic §B3).
--   estimator_version           the measurement kernel / estimator that
--                               produced the placements.
--   measurement_lineage         kernel, estimator, sufficiency and bank lineage
--                               of the measurement (server-side only: the raw
--                               review reads, which send the rest of the row,
--                               drop it).
--
-- Indexes:
--   uq_lap_baseline_session     one revision per baseline session, enforced by
--                               the database (replay idempotency); legacy rows
--                               (NULL) are not constrained.
--   uq_learner_adaptive_profiles_version
--                               created by 0176 and only now DECLARED in the
--                               Drizzle schema; IF NOT EXISTS keeps this a no-op
--                               on every journal-managed database.
--   learner_adaptive_profiles_governing_idx
--                               the governing-revision read (newest APPROVED
--                               revision by profile_version) used by
--                               @aivo/db selectGoverningRevision and every other
--                               reader of the approved head.
--
-- The Speech / SEL measured sections (speech_profile / sel_profile) are NOT
-- added here: contract §8 row 0300 lands them together with their producer.
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "assessed_at" timestamp;--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "assessment_started_at" timestamp;--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "source_baseline_session_id" uuid;--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "measured_from_revision_id" uuid;--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "discovery_coverage" jsonb;--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "estimator_version" text;--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "measurement_lineage" jsonb;--> statement-breakpoint
-- Shape guards (the rest of the jsonb content — states, reasons, counts, the
-- ELA subdomains — is validated by the writer against the contracts zod
-- schema): a persisted coverage is an object whose `areas` holds exactly the
-- four Discovery areas, keyed math, ela, speech, sel in DISCOVERY_AREA_KEYS
-- order (four entries, every one keyed: a science area, a keyless entry or
-- another order is refused; '{}' is refused: NULL is the legacy value); a
-- lineage is an object. Written as a CASE so a missing `areas` is FALSE,
-- never the NULL a CHECK would let through.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'learner_adaptive_profiles_discovery_coverage_ck'
  ) THEN
    ALTER TABLE "learner_adaptive_profiles" ADD CONSTRAINT "learner_adaptive_profiles_discovery_coverage_ck"
      CHECK ("discovery_coverage" IS NULL OR (
        CASE WHEN jsonb_typeof("discovery_coverage" -> 'areas') = 'array'
             THEN jsonb_array_length("discovery_coverage" -> 'areas') = 4
                  AND jsonb_path_query_array("discovery_coverage", '$.areas[*].key')
                      = '["math", "ela", "speech", "sel"]'::jsonb
             ELSE false
        END
      ));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'learner_adaptive_profiles_measurement_lineage_ck'
  ) THEN
    ALTER TABLE "learner_adaptive_profiles" ADD CONSTRAINT "learner_adaptive_profiles_measurement_lineage_ck"
      CHECK ("measurement_lineage" IS NULL OR jsonb_typeof("measurement_lineage") = 'object');
  END IF;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_lap_baseline_session"
  ON "learner_adaptive_profiles" ("source_baseline_session_id")
  WHERE "source_baseline_session_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_learner_adaptive_profiles_version"
  ON "learner_adaptive_profiles" ("learner_id","profile_version");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_adaptive_profiles_governing_idx"
  ON "learner_adaptive_profiles" ("learner_id","profile_version" DESC)
  WHERE "review_status" = 'approved';
