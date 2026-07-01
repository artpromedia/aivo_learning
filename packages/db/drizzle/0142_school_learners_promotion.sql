-- Real, promoted learners for the school-admin bulk-import pipeline.
--
-- Bulk import is two-phase: validated CSV rows land in the
-- `learner_import_records` STAGING table, then a transactional promotion step
-- creates a real learner row here (one per staged row). Keeping the real
-- roster distinct from staging lets an import be validated / re-run
-- idempotently before roster members are materialized, and lets a promotion
-- partially fail per-row without corrupting the staging set.
--
-- Idempotent on (school_id, import_external_id): re-promoting the same import
-- updates the existing learner in place rather than duplicating the roster.
-- See services/admin-svc/src/stores/learner-import-store.ts.

CREATE TABLE IF NOT EXISTS "school_learners" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "school_id" varchar(255) NOT NULL,
  "import_external_id" varchar(255) NOT NULL,
  "first_name" varchar(255) NOT NULL,
  "last_name" varchar(255) DEFAULT '' NOT NULL,
  "grade" varchar(32),
  "dob" varchar(32),
  "parent_email" varchar(255),
  "language_pref" varchar(32),
  "iep_flag" text,
  "data" jsonb NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "idx_school_learners_unique" ON "school_learners" ("school_id", "import_external_id");
CREATE INDEX IF NOT EXISTS "idx_school_learners_school" ON "school_learners" ("school_id");
