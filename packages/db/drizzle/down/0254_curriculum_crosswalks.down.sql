-- ============================================================================
-- DOWN migration for journaled migration 0254_curriculum_crosswalks
-- Reverses: drizzle/0254_curriculum_crosswalks.sql
-- Hand-written and reviewed (CC-26). Reversible: the forward migration is
-- purely additive (one new table, its indexes, its append-only trigger and
-- its chain-link row trigger); no existing table or column is touched in
-- either direction. Rolling back drops the crosswalk ledger — every record
-- in it is reproducible from the candidate generator plus the review events
-- it stores, and nothing else in the schema references the table.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Both triggers must be removed before the table can be dropped.
DROP TRIGGER IF EXISTS "curriculum_crosswalks_chain_link" ON "curriculum_crosswalks";

DROP FUNCTION IF EXISTS curriculum_crosswalks_chain_link();

DROP TRIGGER IF EXISTS "curriculum_crosswalks_no_mutate" ON "curriculum_crosswalks";

DROP FUNCTION IF EXISTS curriculum_crosswalks_no_mutate();

DROP INDEX IF EXISTS "curriculum_crosswalks_supersedes_uq";

DROP INDEX IF EXISTS "curriculum_crosswalks_status_idx";

DROP INDEX IF EXISTS "curriculum_crosswalks_target_idx";

DROP INDEX IF EXISTS "curriculum_crosswalks_source_idx";

DROP INDEX IF EXISTS "curriculum_crosswalks_lineage_idx";

DROP TABLE IF EXISTS "curriculum_crosswalks";
