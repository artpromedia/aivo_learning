-- DOWN for 0416_learner_completion_recognition. Hand-written and reviewed.
-- Apply via pnpm --filter @aivo/db run db:migrate:down, selecting a rollback
-- range that includes 0416 and all subsequent migrations.
-- Rollback analysis: drops only the three new recognition tables and two
-- nullable acquisition columns. Existing XP, avatar ownership/equip, badges,
-- learners and sessions survive. Recognition snapshots, cards, stamps and
-- acquisition provenance are destructive losses, exported before rollback
-- by destructive-exports.json. Reapply restores structure, not those rows;
-- restore exported data before replaying deliveries to preserve snapshots.
DROP TABLE IF EXISTS "learner_recognition_stamps";
DROP TABLE IF EXISTS "learner_knowledge_cards";
DROP TABLE IF EXISTS "learner_recognition_grants";
ALTER TABLE "avatar_inventory" DROP COLUMN IF EXISTS "acquisition_completion_id";
ALTER TABLE "avatar_inventory" DROP COLUMN IF EXISTS "acquisition_source";
