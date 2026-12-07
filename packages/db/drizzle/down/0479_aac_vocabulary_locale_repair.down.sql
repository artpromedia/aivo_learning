-- ============================================================================
-- DOWN migration for journaled migration 0479_aac_vocabulary_locale_repair
-- Reverses: drizzle/0479_aac_vocabulary_locale_repair.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Puts each backed-up row back under its original id, unless the learner
-- already has a row for that locale and symbol since (that row wins). This
-- restores English words under a non-English locale, which is the defect
-- 0479 repaired.
-- ============================================================================
INSERT INTO "aac_vocabulary"
  ("id", "learner_id", "locale", "label", "symbol_key", "kind", "grid_row", "grid_col",
   "background_color", "created_at", "updated_at")
SELECT r."vocabulary_id", r."learner_id", r."locale", r."label", r."symbol_key", r."kind",
       r."grid_row", r."grid_col", r."background_color", r."row_created_at", r."row_updated_at"
  FROM "aac_vocabulary_locale_repairs" r
 WHERE r."migration" = '0479_aac_vocabulary_locale_repair'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON "aac_vocabulary_locale_repairs";
--> statement-breakpoint
DROP POLICY IF EXISTS "aac_vocabulary_locale_repairs_tenant" ON "aac_vocabulary_locale_repairs";
--> statement-breakpoint
DROP TABLE IF EXISTS "aac_vocabulary_locale_repairs";
