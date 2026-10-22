-- DOWN migration for journaled migration 0336_explainer_rendition_purge
-- Reverses: drizzle/0336_explainer_rendition_purge.sql
-- LOSSY for purged_at only (exported first, see destructive-exports.json):
-- rolled-back code has no sweep and never reads the stamp.
DROP INDEX IF EXISTS "lesson_explainer_renditions_purge_idx";
--> statement-breakpoint
ALTER TABLE "lesson_explainer_renditions" DROP COLUMN IF EXISTS "purged_at";
