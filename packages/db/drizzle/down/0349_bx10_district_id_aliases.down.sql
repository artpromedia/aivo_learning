-- DOWN migration for journaled migration 0349_bx10_district_id_aliases
-- Reverses: drizzle/0349_bx10_district_id_aliases.sql
-- Hand-reviewed reverse (BX10). Fully reversible: the forward backfill logged
-- every value it changed in district_id_backfill_log, so the original
-- district ids are restored first — only where the row still holds what the
-- backfill left there (the canonical LEAID it wrote, or NULL for a withdrawn
-- 'unverified_prefix_guess'; a district changed since by the app is left as
-- the app set it) — and then both tables are dropped. The seeded alias rows
-- are regenerable data (packages/db/scripts/build-district-id-aliases.mjs).
UPDATE "school_calendars" c
   SET "scope_id" = log."previous_value",
       "updated_at" = now()
  FROM "district_id_backfill_log" log
 WHERE log."table_name" = 'school_calendars'
   AND c."id" = log."row_id"
   AND c."scope_type" = 'DISTRICT'
   AND c."scope_id" = log."canonical_value";
--> statement-breakpoint
UPDATE "curriculum_assignments" ca
   SET "scope_id" = log."previous_value",
       "updated_at" = now()
  FROM "district_id_backfill_log" log
 WHERE log."table_name" = 'curriculum_assignments'
   AND ca."id" = log."row_id"
   AND ca."scope_type" = 'DISTRICT'
   AND ca."scope_id" = log."canonical_value";
--> statement-breakpoint
UPDATE "learners" l
   SET "district_id" = log."previous_value"
  FROM "district_id_backfill_log" log
 WHERE log."table_name" = 'learners'
   AND log."outcome" = 'rewritten'
   AND l."id" = log."row_id"
   AND l."district_id" = log."canonical_value";
--> statement-breakpoint
UPDATE "learners" l
   SET "district_id" = log."previous_value",
       "district_name" = log."previous_name"
  FROM "district_id_backfill_log" log
 WHERE log."table_name" = 'learners'
   AND log."outcome" = 'unverified_prefix_guess'
   AND l."id" = log."row_id"
   AND l."district_id" IS NULL
   AND l."district_name" IS NULL;
--> statement-breakpoint
DROP TABLE IF EXISTS "district_id_backfill_log";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_district_id_aliases_canonical";
--> statement-breakpoint
DROP TABLE IF EXISTS "district_id_aliases";
