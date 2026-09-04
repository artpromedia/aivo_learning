-- ============================================================================
-- DOWN migration for staged migration 0001_learner_skill_memory
-- Reverses: services/mastery-svc/migrations/0001_learner_skill_memory.sql
-- Staged for journaling into packages/db/drizzle/down alongside the forward
-- file (Drizzle owns platform DDL; apply via the db package's down runner,
-- never psql by hand in prod).
-- ============================================================================

-- Fully reversible: the forward migration only creates a new table and its
-- indexes; no data is modified elsewhere. Dropping the table discards
-- DERIVED memory state only — every input (mastery rows and the append-only
-- mastery_observations history, including delayed probes keyed by event_id)
-- survives, and the deterministic scheduler can rebuild the same state by
-- replaying that history.

DROP INDEX IF EXISTS "idx_lsmem_tenant_review";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_lsmem_learner";
--> statement-breakpoint
DROP INDEX IF EXISTS "uq_learner_skill_memory";
--> statement-breakpoint
DROP TABLE IF EXISTS "learner_skill_memory";
