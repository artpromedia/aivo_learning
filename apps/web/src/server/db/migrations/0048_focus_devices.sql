-- AIVO Focus (docs/focus/implementation-log.md) — shared Focus device model,
-- learner-device links, parent-minted pairing codes, Focus session protocol v2,
-- parent Focus policies, adult-release rails, signed offline recovery
-- challenges, the focus add-on entitlement projection, and truthful device
-- command lifecycle columns. All devices/device_commands changes are additive.
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "platform" text DEFAULT 'android' NOT NULL;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "device_class" text DEFAULT 'tablet' NOT NULL;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "management_mode" text DEFAULT 'android_unmanaged' NOT NULL;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "mdm_provider" text DEFAULT 'none' NOT NULL;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "external_device_id" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "focus_capability" text DEFAULT 'unavailable' NOT NULL;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "focus_capability_status" text DEFAULT 'setup_incomplete' NOT NULL;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "needs_attention_reason" text;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "app_version" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "app_build" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "os_version" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "aivoos_version" text;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "security_patch" text;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "is_device_owner" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "ios_authorization" text;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "guided_access" text;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "lock_task_state" text;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "ios_selection_apps" integer;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "ios_selection_categories" integer;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "ios_selection_domains" integer;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "last_focus_test_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "last_focus_test_passed" boolean;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "last_heartbeat_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "policy_version_applied" integer;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "policy_checksum_applied" text;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "entitlement_source" text DEFAULT 'none' NOT NULL;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "setup_state" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "quarantined" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "revoked_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "device_commands" ADD COLUMN IF NOT EXISTS "payload" jsonb;
--> statement-breakpoint
ALTER TABLE "device_commands" ADD COLUMN IF NOT EXISTS "delivered_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "device_commands" ADD COLUMN IF NOT EXISTS "acknowledged_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "device_commands" ADD COLUMN IF NOT EXISTS "completed_at" timestamp with time zone;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_device_links" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "device_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "linked_by" text DEFAULT '' NOT NULL,
  "linked_at" timestamp with time zone DEFAULT now() NOT NULL,
  "state" text DEFAULT 'active' NOT NULL,
  "removed_at" timestamp with time zone,
  "removed_by" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_device_link_active_uq" ON "learner_device_links" USING btree ("device_id") WHERE "learner_device_links"."state" = 'active';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_device_link_learner_idx" ON "learner_device_links" USING btree ("tenant_id","learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_device_link_device_idx" ON "learner_device_links" USING btree ("tenant_id","device_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "focus_pairing_codes" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "code_hash" text NOT NULL,
  "state" text DEFAULT 'code_minted' NOT NULL,
  "created_by" text DEFAULT '' NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "device_id" text,
  "capability_report" jsonb,
  "reassign_from_learner_id" text,
  "connected_at" timestamp with time zone,
  "resolved_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "focus_pairing_code_uq" ON "focus_pairing_codes" USING btree ("code_hash");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "focus_pairing_tenant_idx" ON "focus_pairing_codes" USING btree ("tenant_id","state");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "focus_pairing_learner_idx" ON "focus_pairing_codes" USING btree ("tenant_id","learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "focus_sessions" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "client_operation_id" text NOT NULL,
  "device_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "session_type" text NOT NULL,
  "session_ref" text NOT NULL,
  "entitlement_source" text DEFAULT 'none' NOT NULL,
  "requested_capability" text NOT NULL,
  "verified_capability" text,
  "policy_version" integer DEFAULT 0 NOT NULL,
  "policy_checksum" text DEFAULT '' NOT NULL,
  "started_at" timestamp with time zone DEFAULT now() NOT NULL,
  "local_deadline" timestamp with time zone NOT NULL,
  "state" text DEFAULT 'active' NOT NULL,
  "outcome" text,
  "release_reason" text,
  "settled_at" timestamp with time zone,
  "lock_session_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "focus_session_operation_uq" ON "focus_sessions" USING btree ("device_id","client_operation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "focus_session_device_idx" ON "focus_sessions" USING btree ("tenant_id","device_id","state");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "focus_session_learner_idx" ON "focus_sessions" USING btree ("tenant_id","learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "focus_policies" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "checksum" text NOT NULL,
  "config" jsonb NOT NULL,
  "updated_by" text DEFAULT '' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "focus_policy_learner_uq" ON "focus_policies" USING btree ("tenant_id","learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "focus_release_commands" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "device_id" text NOT NULL,
  "session_id" text,
  "requested_by" text NOT NULL,
  "requested_role" text NOT NULL,
  "state" text DEFAULT 'requested' NOT NULL,
  "detail" text DEFAULT '' NOT NULL,
  "requested_at" timestamp with time zone DEFAULT now() NOT NULL,
  "delivered_at" timestamp with time zone,
  "acknowledged_at" timestamp with time zone,
  "verified_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "focus_release_device_idx" ON "focus_release_commands" USING btree ("tenant_id","device_id","state");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "focus_recovery_challenges" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "device_id" text NOT NULL,
  "client_operation_id" text NOT NULL,
  "token_hash" text NOT NULL,
  "state" text DEFAULT 'issued' NOT NULL,
  "issued_by" text NOT NULL,
  "issued_role" text DEFAULT '' NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "used_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "focus_recovery_token_uq" ON "focus_recovery_challenges" USING btree ("token_hash");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "focus_recovery_device_idx" ON "focus_recovery_challenges" USING btree ("tenant_id","device_id","state");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "focus_addon_entitlements" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "add_on_id" text DEFAULT 'focus' NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "origin" text NOT NULL,
  "external_ref" text DEFAULT '' NOT NULL,
  "current_period_end" timestamp with time zone,
  "grace_expires_at" timestamp with time zone,
  "cancel_at_period_end" boolean DEFAULT false NOT NULL,
  "catalog_version" text DEFAULT '' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "focus_addon_entitlement_uq" ON "focus_addon_entitlements" USING btree ("tenant_id","learner_id","add_on_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "focus_addon_external_ref_uq" ON "focus_addon_entitlements" USING btree ("origin","external_ref") WHERE "focus_addon_entitlements"."external_ref" <> '';
