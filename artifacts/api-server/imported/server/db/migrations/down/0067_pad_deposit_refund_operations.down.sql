-- Reverting leaves any `refund_pending` reservations in place: they are claims
-- on money the provider may already have moved, and must be resolved by hand
-- (see docs/runbooks/pad-deposit-refunds.md) before this down migration runs.
DROP TABLE IF EXISTS "pad_deposit_refund_attempts";
--> statement-breakpoint
DROP TABLE IF EXISTS "pad_deposit_refunds";
