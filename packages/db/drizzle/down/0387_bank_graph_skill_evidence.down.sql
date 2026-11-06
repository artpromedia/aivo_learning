-- ============================================================================
-- DOWN migration for journaled migration 0387_bank_graph_skill_evidence
-- Reverses: drizzle/0387_bank_graph_skill_evidence.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Destructive to the additive layer only: drops the per-skill evidence table
-- and the nullable bank identity columns. The baseline:<subject> mastery
-- anchors and every existing bank column are untouched.
-- ============================================================================

DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "baseline_skill_evidence";
DROP TABLE IF EXISTS "baseline_skill_evidence";

ALTER TABLE "assessment_bank_items"
  DROP COLUMN IF EXISTS "graph_skill_id",
  DROP COLUMN IF EXISTS "sub_domain";
