-- Platform-promise follow-up (Oct 2026 — findings PF04/PF06, prompts B2/R2).
--
-- 1. tutor_learning_plans: ONE canonical root plan per agent session. A
--    pre-existing race could leave two v1 rows for one session; the later
--    ones are kept as history (status 'duplicate_root', never deleted) and
--    excluded from the unique index, so the earliest root stays canonical.
-- 2. tutor_outcome_records: explicit completeness ('provisional' at session
--    close, 'final' at the explicit outcome boundary), a summary revision
--    counter for compare-and-swap enrichment, and the prior documents the
--    record replaced (enrichment never overwrites history silently).
--    Existing rows are recorded as 'final' revision 1 — exactly what the
--    old single-write route produced; nothing is reinterpreted.
-- 3. tutor_outcome_receipt_claims: the canonical consumption identity of a
--    scoring receipt / lesson-shell verdict. A receipt backs at most ONE
--    outcome record (per tenant), across requests, retries and sessions.
-- 4. tutor_served_surfaces / tutor_scoring_receipts: the activity and the
--    exact content pack version a served surface came from, copied onto the
--    receipt at verdict time. Legacy rows stay NULL = unverified link.

-- 1 ------------------------------------------------------------------------
WITH ranked AS (
  SELECT "id",
         row_number() OVER (PARTITION BY "session_id" ORDER BY "created_at", "id") AS rn
  FROM "tutor_learning_plans"
  WHERE "plan_version" = 1 AND "session_id" IS NOT NULL
)
UPDATE "tutor_learning_plans" p
SET "status" = 'duplicate_root'
FROM ranked
WHERE p."id" = ranked."id" AND ranked.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS "tutor_learning_plans_session_root_uq"
  ON "tutor_learning_plans" ("session_id")
  WHERE "plan_version" = 1 AND "session_id" IS NOT NULL AND "status" <> 'duplicate_root';

-- 2 ------------------------------------------------------------------------
ALTER TABLE "tutor_outcome_records"
  ADD COLUMN IF NOT EXISTS "completeness" varchar(16) DEFAULT 'final' NOT NULL;
ALTER TABLE "tutor_outcome_records"
  ADD COLUMN IF NOT EXISTS "summary_revision" integer DEFAULT 1 NOT NULL;
ALTER TABLE "tutor_outcome_records"
  ADD COLUMN IF NOT EXISTS "prior_documents" jsonb DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE "tutor_outcome_records"
  ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'tutor_outcome_records_completeness_ck'
  ) THEN
    ALTER TABLE "tutor_outcome_records" ADD CONSTRAINT "tutor_outcome_records_completeness_ck"
      CHECK ("completeness" IN ('provisional', 'final'));
  END IF;
END $$;

-- 3 ------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "tutor_outcome_receipt_claims" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "receipt_key" text NOT NULL,
  "outcome_record_id" uuid NOT NULL REFERENCES "tutor_outcome_records"("id"),
  "session_id" uuid NOT NULL REFERENCES "tutor_sessions"("id"),
  "segment_id" varchar(96) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "tutor_outcome_receipt_claims_key_uq"
  ON "tutor_outcome_receipt_claims" ("tenant_id", "receipt_key");
CREATE INDEX IF NOT EXISTS "tutor_outcome_receipt_claims_record_idx"
  ON "tutor_outcome_receipt_claims" ("outcome_record_id");

-- 4 ------------------------------------------------------------------------
ALTER TABLE "tutor_served_surfaces" ADD COLUMN IF NOT EXISTS "activity_id" text;
ALTER TABLE "tutor_served_surfaces" ADD COLUMN IF NOT EXISTS "content_pack_id" text;
ALTER TABLE "tutor_served_surfaces" ADD COLUMN IF NOT EXISTS "content_pack_version" text;
ALTER TABLE "tutor_scoring_receipts" ADD COLUMN IF NOT EXISTS "activity_id" text;
ALTER TABLE "tutor_scoring_receipts" ADD COLUMN IF NOT EXISTS "content_pack_id" text;
ALTER TABLE "tutor_scoring_receipts" ADD COLUMN IF NOT EXISTS "content_pack_version" text;
