-- ============================================================================
-- DOWN migration for journaled migration 0398_math_surface_attempts
-- Reverses: drizzle/0398_math_surface_attempts.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Both tables are new in 0398 and hold learner attempt/artifact records only
-- (no key material, no backfilled rows). Dropping them removes those records.
-- -- IRREVERSIBLE: recorded math-surface attempts and ink artifacts written
-- after 0398 are lost. Restore path: a pre-rollback dump of
-- math_surface_attempts / math_surface_artifacts.
-- ============================================================================

DROP INDEX IF EXISTS "math_surface_artifacts_learner_idx";
DROP TABLE IF EXISTS "math_surface_artifacts";
DROP INDEX IF EXISTS "math_surface_attempts_learner_idx";
DROP TABLE IF EXISTS "math_surface_attempts";
