-- AIVO Pad Lesson Lock — versioned+checksummed device policies (kiosk /
-- lessonLock / studyWindows / restrictions / limits / flags) and the
-- lesson-lock session state machine (locked → completed | overridden |
-- expired). Also provisions device-facing auth (enroll token hash) and the
-- pool grouping that policy scopes target.
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "pool" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "enroll_token_hash" text DEFAULT '' NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "device_policies" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "scope" text DEFAULT 'fleet' NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "checksum" text NOT NULL,
  "config" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "device_policy_scope_uq" ON "device_policies" USING btree ("tenant_id","scope");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "device_policy_tenant_idx" ON "device_policies" USING btree ("tenant_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "lock_sessions" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "device_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "lesson_ref" text NOT NULL,
  "state" text DEFAULT 'locked' NOT NULL,
  "started_at" timestamp with time zone DEFAULT now() NOT NULL,
  "ended_at" timestamp with time zone,
  "expires_at" timestamp with time zone,
  "overridden_by" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lock_session_device_idx" ON "lock_sessions" USING btree ("tenant_id","device_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lock_session_state_idx" ON "lock_sessions" USING btree ("tenant_id","state");
