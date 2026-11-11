-- ============================================================================
-- DOWN migration for journaled migration 0392_sped_family_request_evidence_refs
-- Reverses: drizzle/0392_sped_family_request_evidence_refs.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- DATA EFFECT ON ROLLBACK — read before running in production:
-- drops sped_family_request_events.evidence_refs. The (id, request_id,
-- evidence_refs) of every event that carries attachments is exported first
-- (destructive-exports.json). The attached documents themselves are NOT
-- touched: they remain in iep_source_documents and its object store. Pre-0392
-- code never reads the column; family requests go back to text only and the
-- attachment references are no longer shown.
-- ============================================================================

ALTER TABLE "sped_family_request_events" DROP COLUMN IF EXISTS "evidence_refs";
