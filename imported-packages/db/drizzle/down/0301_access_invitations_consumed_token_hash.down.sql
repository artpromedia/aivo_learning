-- ============================================================================
-- DOWN migration for journaled migration 0301_access_invitations_consumed_token_hash
-- Reverses: drizzle/0301_access_invitations_consumed_token_hash.sql
-- Hand-written; reviewed against the generator's conventions.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: one nullable column and its plain index. Dropping the
-- column loses the consumed-token fingerprints recorded while 0301 was live;
-- the invitations, their statuses, grants and audit rows are untouched. The
-- migrate-down runner exports the affected rows to JSONL first
-- (destructive-exports.json), so the rollback is lossless by default. Without
-- the column, consumed links fall back to the pre-0301 behaviour (the
-- recipient-scoped resolver finds nothing for them; live tokens are unaffected).
DROP INDEX IF EXISTS "idx_inv_consumed_token_hash";
--> statement-breakpoint
ALTER TABLE "access_invitations" DROP COLUMN IF EXISTS "consumed_token_hash";
