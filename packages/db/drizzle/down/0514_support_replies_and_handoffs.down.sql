-- ============================================================================
-- DOWN migration for journaled migration 0514_support_replies_and_handoffs
-- Reverses: drizzle/0514_support_replies_and_handoffs.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- LOSSY: drops support_case_handoffs and the three reply columns of
-- support_ticket_comments (visibility, delivery_status, comms_outbox_id).
-- migrate-down exports the handoffs and every comment that is not a plain
-- internal note first (destructive-exports.json). The comments stay, and after
-- this rollback every one of them is an internal note again, so nothing
-- internal becomes visible to a customer; which replies a customer was sent is
-- only in the export. admin-svc's reply and handoff routes must be rolled back
-- with it.
-- ============================================================================

DROP INDEX IF EXISTS "idx_support_case_handoffs_team_status";
DROP INDEX IF EXISTS "idx_support_case_handoffs_ticket";
DROP TABLE IF EXISTS "support_case_handoffs";
ALTER TABLE "support_ticket_comments"
  DROP COLUMN IF EXISTS "comms_outbox_id",
  DROP COLUMN IF EXISTS "delivery_status",
  DROP COLUMN IF EXISTS "visibility";
