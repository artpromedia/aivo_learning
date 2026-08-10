-- ============================================================================
-- DOWN migration for journaled migration 0192_account_deletion_requests
-- Reverses: drizzle/0192_account_deletion_requests.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- Drops the account_deletion_requests queue table. Rollback loses any queued
-- (pending|processing) deletion requests — before rolling forward again,
-- operators must re-collect them from the tamper-evident audit chain
-- (`account_deletion_requested` events carry the request ids). No user or
-- learner data is touched: this table only QUEUES requests; erasure execution
-- lives in the data-governance workflow.
-- ============================================================================

DROP INDEX IF EXISTS "account_deletion_open_per_user_unique";

DROP INDEX IF EXISTS "account_deletion_status_idx";

DROP INDEX IF EXISTS "account_deletion_tenant_idx";

ALTER TABLE "account_deletion_requests" DROP CONSTRAINT IF EXISTS "account_deletion_requests_user_id_users_id_fk";

ALTER TABLE "account_deletion_requests" DROP CONSTRAINT IF EXISTS "account_deletion_requests_tenant_id_tenants_id_fk";

DROP TABLE IF EXISTS "account_deletion_requests";
