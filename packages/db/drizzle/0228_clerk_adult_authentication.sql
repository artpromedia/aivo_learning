-- Clerk adult authentication (ADR 0022).
--
-- 1. identity_links gains issuer/status/migration_source so a provider="clerk"
--    row is uniquely scoped by (provider, issuer, external_id) — a subject id
--    from one Clerk instance can never resolve against another instance's link.
--    The old (provider, external_id) unique is replaced by the issuer-scoped
--    one; legacy google/microsoft/apple rows keep issuer = '' so their
--    semantics are unchanged.
-- 2. user_contact_methods — normalized verified email/phone projection.
-- 3. clerk_webhook_events — durable webhook idempotency ledger (hash only).
-- 4. clerk_migration_ledger — resumable adult-user migration checkpoints.
-- 5. tenants.auth_provider — per-tenant legacy|dual|clerk routing policy.
--
-- Safe on populated databases: additive columns with defaults (no table
-- rewrite on PG11+), new tables, and an index swap (create new before
-- dropping old). Nothing legacy is dropped.
ALTER TABLE "identity_links" ADD COLUMN IF NOT EXISTS "issuer" varchar(512) DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "identity_links" ADD COLUMN IF NOT EXISTS "status" varchar(16) DEFAULT 'active' NOT NULL;
--> statement-breakpoint
ALTER TABLE "identity_links" ADD COLUMN IF NOT EXISTS "migration_source" varchar(32);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "identity_links_provider_issuer_external_uq" ON "identity_links" ("provider","issuer","external_id");
--> statement-breakpoint
DROP INDEX IF EXISTS "identity_links_provider_external_uq";
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "user_contact_methods" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "type" varchar(8) NOT NULL,
  "value_normalized" varchar(320) NOT NULL,
  "verified_at" timestamp,
  "is_primary" boolean DEFAULT false NOT NULL,
  "clerk_identifier_id" varchar(64),
  "source" varchar(16) DEFAULT 'legacy' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "user_contact_methods" ADD CONSTRAINT "user_contact_methods_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "user_contact_methods_user_type_value_uq" ON "user_contact_methods" ("user_id","type","value_normalized");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_contact_methods_type_value_idx" ON "user_contact_methods" ("type","value_normalized");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_contact_methods_user_idx" ON "user_contact_methods" ("user_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "clerk_webhook_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "event_id" varchar(128) NOT NULL,
  "event_type" varchar(64) NOT NULL,
  "event_created_at" timestamp,
  "received_at" timestamp DEFAULT now() NOT NULL,
  "processed_at" timestamp,
  "status" varchar(16) DEFAULT 'pending' NOT NULL,
  "attempt_count" integer DEFAULT 0 NOT NULL,
  "payload_hash" varchar(64),
  "failure_reason" varchar(512)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "clerk_webhook_events_event_id_uq" ON "clerk_webhook_events" ("event_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "clerk_webhook_events_status_received_idx" ON "clerk_webhook_events" ("status","received_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "clerk_migration_ledger" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "clerk_user_id" varchar(64),
  "issuer" varchar(512),
  "status" varchar(16) DEFAULT 'pending' NOT NULL,
  "checkpoint" varchar(64),
  "migration_run_id" varchar(64),
  "attempt_count" integer DEFAULT 0 NOT NULL,
  "password_migrated" boolean DEFAULT false NOT NULL,
  "email_normalized" varchar(320),
  "phone_normalized" varchar(32),
  "last_error" varchar(512),
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "clerk_migration_ledger" ADD CONSTRAINT "clerk_migration_ledger_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "clerk_migration_ledger_user_uq" ON "clerk_migration_ledger" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "clerk_migration_ledger_status_idx" ON "clerk_migration_ledger" ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "clerk_migration_ledger_clerk_user_idx" ON "clerk_migration_ledger" ("clerk_user_id");
--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "auth_provider" varchar(16) DEFAULT 'legacy' NOT NULL;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "tenants" ADD CONSTRAINT "tenants_auth_provider_check"
    CHECK ("auth_provider" IN ('legacy','dual','clerk'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
