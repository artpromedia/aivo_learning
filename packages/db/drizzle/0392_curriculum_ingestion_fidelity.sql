-- ============================================================================
-- Syllabus → classroom alignment: ingestion fidelity (SG01–SG04).
-- Owner: family-svc (curriculum parse-job runner, lib/curriculum-parse.ts).
-- ============================================================================
-- curriculum_documents — what the extractor actually read, kept apart from
--   the pipeline lifecycle in extraction_status:
--     extraction_fidelity  full | partial | unreadable | unknown. 'unknown' is
--                          the truthful value for every row extracted before
--                          this migration (it was never measured).
--     extraction_origin    text | ocr | none. A filename is never an origin.
--     extraction_coverage  { unitsRead, unitsTotal, unit: page|sheet|char }.
--     extraction_omitted   [{ label, reason }] regions that were not read.
--     extractor_version    revision of the extractor that produced the text.
-- curriculum_parse_jobs — crash-safe claim: lease_owner / lease_expires_at /
--   heartbeat_at let a job whose worker died be reclaimed, and the
--   idempotency key becomes UNIQUE so concurrent enqueues collapse to one row.
-- curriculum_version_units — the source's own term label and stated dates
--   (pacing_start / pacing_end stay the brain-svc computed calendar) and the
--   unit's method / material constraint lines.
-- curriculum_unit_objectives — per-objective source anchor and the teacher's
--   method / material constraint lines that apply to it.
-- All additive; no existing row is rewritten except duplicate idempotency
-- keys (see below). Adult-authored curriculum data, no learner data.
-- ============================================================================

ALTER TABLE "curriculum_documents" ADD COLUMN IF NOT EXISTS "extraction_fidelity" varchar(16) NOT NULL DEFAULT 'unknown';--> statement-breakpoint
ALTER TABLE "curriculum_documents" ADD COLUMN IF NOT EXISTS "extraction_origin" varchar(16);--> statement-breakpoint
ALTER TABLE "curriculum_documents" ADD COLUMN IF NOT EXISTS "extraction_coverage" jsonb;--> statement-breakpoint
ALTER TABLE "curriculum_documents" ADD COLUMN IF NOT EXISTS "extraction_omitted" jsonb NOT NULL DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "curriculum_documents" ADD COLUMN IF NOT EXISTS "extractor_version" varchar(48);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "curriculum_documents" ADD CONSTRAINT "curriculum_documents_extraction_fidelity_ck"
    CHECK ("extraction_fidelity" IN ('full', 'partial', 'unreadable', 'unknown'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "curriculum_documents" ADD CONSTRAINT "curriculum_documents_extraction_origin_ck"
    CHECK ("extraction_origin" IS NULL OR "extraction_origin" IN ('text', 'ocr', 'none'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

ALTER TABLE "curriculum_parse_jobs" ADD COLUMN IF NOT EXISTS "lease_owner" varchar(128);--> statement-breakpoint
ALTER TABLE "curriculum_parse_jobs" ADD COLUMN IF NOT EXISTS "lease_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "curriculum_parse_jobs" ADD COLUMN IF NOT EXISTS "heartbeat_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_parse_jobs_lease_idx" ON "curriculum_parse_jobs" ("status", "lease_expires_at");--> statement-breakpoint

-- The read-then-insert enqueue could race into several rows with one key.
-- Keep one row per key (a succeeded job first, else the oldest) and give the
-- others a key of their own, so every job row and its history survive.
UPDATE "curriculum_parse_jobs" j
SET "idempotency_key" = 'dup|' || j."id"::text || '|' || md5(j."idempotency_key")
FROM (
  SELECT "id",
         row_number() OVER (
           PARTITION BY "idempotency_key"
           ORDER BY ("status" = 'succeeded') DESC, "created_at" ASC, "id" ASC
         ) AS rn
  FROM "curriculum_parse_jobs"
) ranked
WHERE ranked."id" = j."id" AND ranked.rn > 1;--> statement-breakpoint
DROP INDEX IF EXISTS "curriculum_parse_jobs_idem_idx";--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "curriculum_parse_jobs_idem_uq" ON "curriculum_parse_jobs" ("idempotency_key");--> statement-breakpoint

ALTER TABLE "curriculum_version_units" ADD COLUMN IF NOT EXISTS "term_label" varchar(160);--> statement-breakpoint
ALTER TABLE "curriculum_version_units" ADD COLUMN IF NOT EXISTS "source_start_date" date;--> statement-breakpoint
ALTER TABLE "curriculum_version_units" ADD COLUMN IF NOT EXISTS "source_end_date" date;--> statement-breakpoint
ALTER TABLE "curriculum_version_units" ADD COLUMN IF NOT EXISTS "teacher_constraints" jsonb NOT NULL DEFAULT '[]'::jsonb;--> statement-breakpoint

ALTER TABLE "curriculum_unit_objectives" ADD COLUMN IF NOT EXISTS "source_anchor" jsonb;--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" ADD COLUMN IF NOT EXISTS "teacher_constraints" jsonb NOT NULL DEFAULT '[]'::jsonb;
