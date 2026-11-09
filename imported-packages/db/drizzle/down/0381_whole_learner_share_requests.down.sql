-- ============================================================================
-- DOWN migration for journaled migration 0381_whole_learner_share_requests
-- Reverses: drizzle/0381_whole_learner_share_requests.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- DESTRUCTIVE: drops the whole-learner share request ledger (every pending /
-- retrying / failed / delivered share request and its delivery receipts).
-- The table is exported first (drizzle/down/destructive-exports.json).
--
-- WARNING: after this down, a share a learner asked for but that was not yet
-- delivered is gone — the outbox rows that would deliver it
-- (adaptive_event_outbox, event type learning.whole_learner.share_requested)
-- then dead-letter as "share_request_missing" on their next attempt, which
-- is visible in the outbox backlog. Delivered in-app notices stay where
-- comms-svc put them.
-- ============================================================================
DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "whole_learner_share_requests";
--> statement-breakpoint
DROP POLICY IF EXISTS "whole_learner_share_requests_tenant" ON "whole_learner_share_requests";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_whole_learner_share_requests_state";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_whole_learner_share_requests_learner";
--> statement-breakpoint
DROP INDEX IF EXISTS "uniq_whole_learner_share_requests_attempt";
--> statement-breakpoint
DROP TABLE IF EXISTS "whole_learner_share_requests";
