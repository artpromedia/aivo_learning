-- ============================================================================
-- DOWN migration for responsible-ai-svc 0001_responsible_ai_registry
-- Reverses: services/responsible-ai-svc/src/db/migrations/0001_responsible_ai_registry.sql
-- Hand-written, reviewed 2026-07-16. Exercised by the blocking migration-cycle
-- CI job (packages/db/scripts/verify-sql-migrations-cycle.mjs).
-- Runner wraps this file in one transaction — no BEGIN/COMMIT here.
--
-- NOTE: the packages/db chain mirrors these objects via
-- drizzle/0078_responsible_ai_registry.sql — on journal-managed databases use
-- THAT down file; this one reverses only the service-local out-of-band apply.
-- ============================================================================

-- IRREVERSIBLE: dropping these tables discards the model registry, model
-- cards, safety policies, eval runs, incidents, opt-outs and usage
-- aggregates. Restore path: re-apply the forward migration and restore rows
-- from a database backup.

-- Children before parents (FKs → models).
DROP TABLE IF EXISTS usage_aggregates;
DROP TABLE IF EXISTS optouts;
DROP TABLE IF EXISTS incidents;
DROP TABLE IF EXISTS eval_runs;
DROP TABLE IF EXISTS evals;
DROP TABLE IF EXISTS policies;
DROP TABLE IF EXISTS model_cards;
DROP TABLE IF EXISTS model_versions;
DROP TABLE IF EXISTS models;
