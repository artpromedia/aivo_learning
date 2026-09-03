-- ============================================================================
-- DOWN migration for journaled migration 0251_curriculum_authority_graph
-- Reverses: drizzle/0251_curriculum_authority_graph.sql
-- Hand-written and reviewed (CC-12). Reversible: the forward migration is
-- purely additive; the legacy `curriculum_frameworks` table is left untouched
-- by both directions, so rolling back restores exactly the pre-0251 schema.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- The pack attribution column references curriculum_authority_versions, so it
-- goes first.
ALTER TABLE "curriculum_content_packs" DROP COLUMN IF EXISTS "authority_version_id";

DROP INDEX IF EXISTS "curriculum_authority_pins_scope_idx";

DROP INDEX IF EXISTS "curriculum_authority_pins_uq";

DROP TABLE IF EXISTS "curriculum_authority_pins";

-- Aliases were populated from curriculum_frameworks (still present) and the
-- import script; dropping them loses only derived/reconciled data.
DROP TABLE IF EXISTS "curriculum_authority_aliases";

DROP INDEX IF EXISTS "curriculum_jurisdiction_defaults_country_idx";

DROP TABLE IF EXISTS "curriculum_jurisdiction_defaults";

-- The append-only trigger must be removed before the table can be dropped.
DROP TRIGGER IF EXISTS "curriculum_authority_versions_no_mutate" ON "curriculum_authority_versions";

DROP FUNCTION IF EXISTS curriculum_authority_versions_no_mutate();

DROP INDEX IF EXISTS "curriculum_authority_versions_authority_idx";

DROP TABLE IF EXISTS "curriculum_authority_versions";

DROP INDEX IF EXISTS "curriculum_authorities_family_idx";

DROP INDEX IF EXISTS "curriculum_authorities_country_idx";

DROP TABLE IF EXISTS "curriculum_authorities";
