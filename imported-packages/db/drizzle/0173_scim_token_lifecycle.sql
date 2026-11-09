-- Admin enterprise remediation packet A8 — SCIM token lifecycle columns:
-- scope, expiry, display fingerprint, last source IP, rotate-with-overlap
-- (superseded_by + scheduled_revoke_at), and revoke reason/emergency flag.

ALTER TABLE "scim_tokens" ADD COLUMN IF NOT EXISTS "scope" varchar(16) DEFAULT 'both' NOT NULL;
--> statement-breakpoint
ALTER TABLE "scim_tokens" ADD COLUMN IF NOT EXISTS "expires_at" timestamp;
--> statement-breakpoint
ALTER TABLE "scim_tokens" ADD COLUMN IF NOT EXISTS "fingerprint" varchar(64);
--> statement-breakpoint
ALTER TABLE "scim_tokens" ADD COLUMN IF NOT EXISTS "last_source_ip" varchar(64);
--> statement-breakpoint
ALTER TABLE "scim_tokens" ADD COLUMN IF NOT EXISTS "superseded_by" uuid;
--> statement-breakpoint
ALTER TABLE "scim_tokens" ADD COLUMN IF NOT EXISTS "scheduled_revoke_at" timestamp;
--> statement-breakpoint
ALTER TABLE "scim_tokens" ADD COLUMN IF NOT EXISTS "revoke_reason" text;
--> statement-breakpoint
ALTER TABLE "scim_tokens" ADD COLUMN IF NOT EXISTS "revoke_emergency" boolean DEFAULT false NOT NULL;
