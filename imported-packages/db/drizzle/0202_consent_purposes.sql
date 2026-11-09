-- Workstream A3 (GL-A3-1/2) — machine-enforced purposes and effective
-- periods on the canonical consent ledger.
--
-- purpose: one of the charter's six DATA_PURPOSES (contracts package);
-- NULL on legacy rows = "purpose derived from consent_type at read time via
-- CONSENT_TYPE_PURPOSES" (fail-closed for unknown types). effective_from /
-- effective_until bound the authorization in time: an expired grant
-- authorizes NOTHING even when revoked_at is NULL — expiry is not
-- revocation, and both gates apply.
ALTER TABLE "consents" ADD COLUMN IF NOT EXISTS "purpose" varchar(40);
--> statement-breakpoint
ALTER TABLE "consents" ADD COLUMN IF NOT EXISTS "effective_from" timestamp;
--> statement-breakpoint
ALTER TABLE "consents" ADD COLUMN IF NOT EXISTS "effective_until" timestamp;
