-- WS1 (redesign addendum C2): an operator's manual email retry no longer
-- requeues the failed row in place (which erased its failure and made the
-- retry indistinguishable from the original). The failed row is marked
-- 'superseded' and a NEW email_outbox row carries the new attempt; both
-- point at each other. Owner: admin-svc POST
-- /api/admin-svc/settings/emails/:id/retry. Additive, nullable; comms-svc's
-- drain worker does not read these columns.
--
--   retry_of            on the NEW attempt: the row it supersedes
--   superseded_by       on the OLD row: the attempt that replaced it
--   retry_reason        operator's stated reason (optional)
--   retry_reference     optional ticket / incident reference
--   retry_operation_id  operation_receipts.operation_id of the retry
--   retry_requested_by  acting principal
ALTER TABLE "email_outbox" ADD COLUMN IF NOT EXISTS "retry_of" uuid;
--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN IF NOT EXISTS "superseded_by" uuid;
--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN IF NOT EXISTS "retry_reason" text;
--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN IF NOT EXISTS "retry_reference" varchar(128);
--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN IF NOT EXISTS "retry_operation_id" varchar(128);
--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN IF NOT EXISTS "retry_requested_by" varchar(128);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "email_outbox_retry_of_idx" ON "email_outbox" ("retry_of") WHERE "retry_of" IS NOT NULL;
