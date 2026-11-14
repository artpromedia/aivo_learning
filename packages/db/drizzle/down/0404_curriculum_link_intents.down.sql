-- ============================================================================
-- DOWN migration for journaled migration 0404_curriculum_link_intents
-- Reverses: drizzle/0404_curriculum_link_intents.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- DATA EFFECT ON ROLLBACK — read before running in production:
-- drops curriculum_link_intents. The rows are exported first
-- (destructive-exports.json). No curriculum authority is lost: assignments,
-- versions and parse jobs are untouched. Pre-0404 code never reads the table;
-- an in-flight upload simply loses its "which class was this for" memory and
-- the teacher links the published version to the class again.
-- ============================================================================

DROP TABLE IF EXISTS "curriculum_link_intents";
