-- DOWN migration for journaled migration 0349_bx10_district_id_aliases
-- Reverses: drizzle/0349_bx10_district_id_aliases.sql
-- Hand-reviewed reverse (BX10). Fully reversible: the forward backfill logged
-- every value it rewrote in district_id_backfill_log, so the original
-- district ids are restored first — only where the row still holds the
-- canonical value the backfill wrote (a district changed since by the app is
-- left as the app set it) — and then both tables are dropped. The seeded
-- alias rows are regenerable data (packages/db/scripts/build-district-id-aliases.mjs).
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
   AND l."id" = log."row_id"
   AND l."district_id" = log."canonical_value";
--> statement-breakpoint
DROP TABLE IF EXISTS "district_id_backfill_log";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_district_id_aliases_canonical";
--> statement-breakpoint
DROP TABLE IF EXISTS "district_id_aliases";
