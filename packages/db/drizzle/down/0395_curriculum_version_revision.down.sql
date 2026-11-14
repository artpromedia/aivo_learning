-- ============================================================================
-- DOWN migration for journaled migration 0395_curriculum_version_revision
-- Reverses: drizzle/0395_curriculum_version_revision.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- DATA EFFECT ON ROLLBACK — read before running in production:
-- drops curriculum_versions.revision / content_hash / revision_saved_at /
-- validated_revision. The (id, revision, content_hash, revision_saved_at,
-- validated_revision) tuples of every version that was saved through a
-- revision-aware route are exported first (destructive-exports.json). The
-- curriculum content itself (title, units, objectives, standards) lives in
-- pre-existing columns/tables and is KEPT. Pre-0395 code never reads these
-- columns: rolled-back services lose compare-and-set on draft saves and
-- publication (last write wins again), nothing else.
-- ============================================================================

ALTER TABLE "curriculum_versions" DROP CONSTRAINT IF EXISTS "curriculum_versions_revision_ck";
--> statement-breakpoint
ALTER TABLE "curriculum_versions" DROP COLUMN IF EXISTS "validated_revision";
--> statement-breakpoint
ALTER TABLE "curriculum_versions" DROP COLUMN IF EXISTS "revision_saved_at";
--> statement-breakpoint
ALTER TABLE "curriculum_versions" DROP COLUMN IF EXISTS "content_hash";
--> statement-breakpoint
ALTER TABLE "curriculum_versions" DROP COLUMN IF EXISTS "revision";
