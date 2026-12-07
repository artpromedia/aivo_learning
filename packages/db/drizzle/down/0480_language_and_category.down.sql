-- ============================================================================
-- DOWN migration for journaled migration 0480_language_and_category
-- Reverses: drizzle/0480_language_and_category.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Puts the old category spelling back on each repaired value that is still
-- exactly what 0480 wrote, then drops the repair table. Dropping the columns
-- deletes every recorded parent notice language and every recorded reason a
-- translation was not feasible; a notice whose translation is `not_feasible`
-- keeps that value with no reason. Back up both before rolling back anywhere
-- teams have recorded them.
-- ============================================================================
UPDATE "iep_evaluations" t
   SET "decision_categories" = r."previous_value"
  FROM "disability_category_repairs" r
 WHERE r."source_table" = 'iep_evaluations' AND r."source_column" = 'decision_categories'
   AND r."migration" = '0480_language_and_category'
   AND t."id" = r."source_id" AND t."decision_categories" = r."repaired_value";
--> statement-breakpoint
UPDATE "iep_profiles" t
   SET "disability_categories" = r."previous_value"
  FROM "disability_category_repairs" r
 WHERE r."source_table" = 'iep_profiles' AND r."source_column" = 'disability_categories'
   AND r."migration" = '0480_language_and_category'
   AND t."id" = r."source_id" AND t."disability_categories" = r."repaired_value";
--> statement-breakpoint
UPDATE "iep_records" t
   SET "disability_category" = r."previous_value" #>> '{}'
  FROM "disability_category_repairs" r
 WHERE r."source_table" = 'iep_records' AND r."source_column" = 'disability_category'
   AND r."migration" = '0480_language_and_category'
   AND t."id" = r."source_id" AND t."disability_category" = r."repaired_value" #>> '{}';
--> statement-breakpoint
UPDATE "sped_iep_plans" t
   SET "eligibility_primary_category" = r."previous_value" #>> '{}'
  FROM "disability_category_repairs" r
 WHERE r."source_table" = 'sped_iep_plans' AND r."source_column" = 'eligibility_primary_category'
   AND r."migration" = '0480_language_and_category'
   AND t."id" = r."source_id" AND t."eligibility_primary_category" = r."repaired_value" #>> '{}';
--> statement-breakpoint
UPDATE "sped_iep_plans" t
   SET "eligibility_secondary_category" = r."previous_value" #>> '{}'
  FROM "disability_category_repairs" r
 WHERE r."source_table" = 'sped_iep_plans' AND r."source_column" = 'eligibility_secondary_category'
   AND r."migration" = '0480_language_and_category'
   AND t."id" = r."source_id" AND t."eligibility_secondary_category" = r."repaired_value" #>> '{}';
--> statement-breakpoint
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON "disability_category_repairs";
--> statement-breakpoint
DROP POLICY IF EXISTS "disability_category_repairs_tenant" ON "disability_category_repairs";
--> statement-breakpoint
DROP TABLE IF EXISTS "disability_category_repairs";
--> statement-breakpoint
ALTER TABLE "sped_notices" DROP CONSTRAINT IF EXISTS "chk_sped_notices_translation_not_feasible";
--> statement-breakpoint
ALTER TABLE "sped_notices"
  DROP COLUMN IF EXISTS "translation_not_feasible_recorded_at",
  DROP COLUMN IF EXISTS "translation_not_feasible_recorded_by",
  DROP COLUMN IF EXISTS "translation_not_feasible_reason";
--> statement-breakpoint
ALTER TABLE "sped_iep_plans" DROP CONSTRAINT IF EXISTS "chk_sped_iep_plans_parent_notice_language";
--> statement-breakpoint
ALTER TABLE "sped_iep_plans"
  DROP COLUMN IF EXISTS "parent_notice_language_recorded_at",
  DROP COLUMN IF EXISTS "parent_notice_language_recorded_by",
  DROP COLUMN IF EXISTS "parent_notice_language";
