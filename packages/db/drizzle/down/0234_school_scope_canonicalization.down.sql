-- Down migration for 0234_school_scope_canonicalization.sql.
--
-- Rollback analysis: every up-step recorded what it did in
-- school_tenant_aliases (created_school marks the schools rows the up path
-- CREATED), so the reversal is exact:
--   * the campus-keyed admin tables are rewritten back from the canonical
--     school id to the legacy tenant id via the same alias rows — rows
--     written AFTER the migration under the canonical id are mapped back
--     too, which is what the pre-0234 code expects;
--   * users.school_id / learners.school_id pointing at a CREATED school
--     are nulled (nothing could reference such a school before 0234);
--   * school_admin_assignments referencing a created school are removed
--     (they could only have been created against a school that exists);
--   * created schools rows are dropped; adopted (created_school = false)
--     rows are left untouched;
--   * the alias table is dropped last.
-- Data recorded against ADOPTED schools (pre-existing rows) is not
-- touched in either direction.
UPDATE "admin_classrooms" c
SET "school_id" = a."legacy_tenant_id"::text
FROM "school_tenant_aliases" a
WHERE c."school_id" = a."school_id"::text;
--> statement-breakpoint
UPDATE "admin_notification_prefs" p
SET "school_id" = a."legacy_tenant_id"::text
FROM "school_tenant_aliases" a
WHERE p."school_id" = a."school_id"::text;
--> statement-breakpoint
UPDATE "learner_import_jobs" j
SET "school_id" = a."legacy_tenant_id"::text
FROM "school_tenant_aliases" a
WHERE j."school_id" = a."school_id"::text;
--> statement-breakpoint
UPDATE "learner_import_records" r
SET "school_id" = a."legacy_tenant_id"::text
FROM "school_tenant_aliases" a
WHERE r."school_id" = a."school_id"::text;
--> statement-breakpoint
UPDATE "school_learners" sl
SET "school_id" = a."legacy_tenant_id"::text
FROM "school_tenant_aliases" a
WHERE sl."school_id" = a."school_id"::text;
--> statement-breakpoint
UPDATE "users" u
SET "school_id" = NULL
FROM "school_tenant_aliases" a
WHERE a."created_school" = true
  AND u."school_id" = a."school_id";
--> statement-breakpoint
UPDATE "learners" l
SET "school_id" = NULL
FROM "school_tenant_aliases" a
WHERE a."created_school" = true
  AND l."school_id" = a."school_id";
--> statement-breakpoint
DELETE FROM "school_admin_assignments" sa
USING "school_tenant_aliases" a
WHERE a."created_school" = true
  AND sa."school_id" = a."school_id";
--> statement-breakpoint
DELETE FROM "schools" s
USING "school_tenant_aliases" a
WHERE a."created_school" = true
  AND s."id" = a."school_id";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_school_tenant_aliases_tenant";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_school_tenant_aliases_school";
--> statement-breakpoint
DROP TABLE IF EXISTS "school_tenant_aliases";
