-- DOWN migration for 0047_account_deletion_requests
-- Reverses: src/server/db/migrations/0047_account_deletion_requests.sql
-- Rollback loses queued (pending|processing) deletion requests — re-collect
-- them from the audit chain (`account_deletion_requested` events) before
-- rolling forward again. No user/learner data is touched (queue only).

DROP INDEX IF EXISTS "account_deletion_open_per_user_uq";
DROP INDEX IF EXISTS "account_deletion_tenant_status_idx";
DROP TABLE IF EXISTS "account_deletion_requests";
