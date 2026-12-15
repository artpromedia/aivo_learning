-- ============================================================================
-- DOWN migration for journaled migration 0512_support_tickets_intake_columns
-- Reverses: drizzle/0512_support_tickets_intake_columns.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- LOSSY: drops the intake columns of support_tickets (who asked, in what role,
-- through which channel, the channel's own request id, the topic). migrate-down
-- exports them first (destructive-exports.json) for every ticket that carries
-- one. The tickets themselves stay. Without the (source_channel,
-- source_request_id) index a retried help-center submission opens a second
-- ticket, so admin-svc's intake route must be rolled back with it.
-- ============================================================================

DROP INDEX IF EXISTS "idx_support_tickets_source_request_id";
ALTER TABLE "support_tickets"
  DROP COLUMN IF EXISTS "topic",
  DROP COLUMN IF EXISTS "source_request_id",
  DROP COLUMN IF EXISTS "source_channel",
  DROP COLUMN IF EXISTS "requester_role",
  DROP COLUMN IF EXISTS "requester_name",
  DROP COLUMN IF EXISTS "requester_email";
