-- DOWN migration for journaled migration 0346_bx06_objective_skill_mapping
-- Reverses: drizzle/0346_bx06_objective_skill_mapping.sql
-- Hand-reviewed (BX06). Column drops in reverse creation order. Data note:
-- the mapping provenance (source / status / confidence / who decided) and the
-- per-learner alignment preferences are dropped with their columns; the
-- objective `skill_refs` themselves live in a pre-existing column and are
-- KEPT, so rolled-back code still sees every mapped skill (it simply loses
-- the confirmed-vs-proposed distinction). The backfill UPDATE only labelled
-- rows inside the columns dropped here — nothing else to restore.
ALTER TABLE "learner_settings" DROP COLUMN IF EXISTS "alignment_preferences";
--> statement-breakpoint
ALTER TABLE "curriculum_versions" DROP CONSTRAINT IF EXISTS "curriculum_versions_parse_mode_ck";
--> statement-breakpoint
ALTER TABLE "curriculum_versions" DROP COLUMN IF EXISTS "parse_mode";
--> statement-breakpoint
DROP INDEX IF EXISTS "curriculum_unit_objectives_mapping_status_idx";
--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" DROP CONSTRAINT IF EXISTS "curriculum_unit_objectives_mapping_confidence_ck";
--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" DROP CONSTRAINT IF EXISTS "curriculum_unit_objectives_mapping_source_ck";
--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" DROP CONSTRAINT IF EXISTS "curriculum_unit_objectives_mapping_status_ck";
--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" DROP CONSTRAINT IF EXISTS "curriculum_unit_objectives_mapped_by_users_id_fk";
--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" DROP COLUMN IF EXISTS "mapped_by";
--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" DROP COLUMN IF EXISTS "mapped_at";
--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" DROP COLUMN IF EXISTS "mapping_confidence";
--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" DROP COLUMN IF EXISTS "mapping_status";
--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" DROP COLUMN IF EXISTS "mapping_source";
