-- ============================================================================
-- DOWN migration for journaled migration 0253_evaluation_registry
-- Reverses: drizzle/0253_evaluation_registry.sql
-- Hand-written and reviewed (CC-22): drops the append-only triggers first,
-- then the four tables in dependency order (contamination_checks,
-- holdout_authorship → evaluation_items_index → evaluation_suites), the
-- suite-facts immutability guard, and finally the shared guard functions.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

DROP TRIGGER IF EXISTS "contamination_checks_append_only_trg" ON "contamination_checks";

DROP INDEX IF EXISTS "contamination_checks_subject_idx";

DROP INDEX IF EXISTS "contamination_checks_identity_uq";

DROP TABLE IF EXISTS "contamination_checks";

DROP INDEX IF EXISTS "holdout_authorship_coverage_idx";

DROP INDEX IF EXISTS "holdout_authorship_item_uq";

DROP TABLE IF EXISTS "holdout_authorship";

DROP TRIGGER IF EXISTS "evaluation_items_index_append_only_trg" ON "evaluation_items_index";

DROP FUNCTION IF EXISTS "evaluation_registry_append_only"();

DROP INDEX IF EXISTS "evaluation_items_index_family_idx";

DROP INDEX IF EXISTS "evaluation_items_index_normalized_idx";

DROP INDEX IF EXISTS "evaluation_items_index_exact_idx";

DROP INDEX IF EXISTS "evaluation_items_index_identity_uq";

DROP TABLE IF EXISTS "evaluation_items_index";

DROP TRIGGER IF EXISTS "evaluation_suites_facts_immutable_trg" ON "evaluation_suites";

DROP FUNCTION IF EXISTS "evaluation_suites_facts_immutable"();

DROP INDEX IF EXISTS "evaluation_suites_status_idx";

DROP INDEX IF EXISTS "evaluation_suites_version_uq";

DROP TABLE IF EXISTS "evaluation_suites";

DROP FUNCTION IF EXISTS "evaluation_registry_has_holdout_marker"(jsonb);

DROP FUNCTION IF EXISTS "evaluation_registry_has_content_key"(jsonb);
