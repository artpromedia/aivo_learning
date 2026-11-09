-- Complete Learning Experience E4 — download for later (offline packages).
-- Owner: learning-svc. Contracts: offline-package/v1, offline-manifest/v1,
-- offline-reconcile/v1.
--
-- 1. offline_packages / offline_package_assets — bounded catalog of
--    approved packages. A package references an immutable stage plan (server
--    copy keeps answer keys; the device copy is redacted), its cv1 content
--    version (the identity F1 recall/quarantine already uses), objectives,
--    languages, access modes and every required asset with sha256 + size.
--    `approved` requires every declared requirement (readiness_missing = []).
-- 2. offline_package_grants — one learner + account + device + package
--    version. Authorized at issue, bounded validity (not_after + continuous
--    offline window), revocable/recallable; the device learns of a
--    revocation on its next contact (immediate remote revocation of a
--    disconnected device is impossible — documented, not claimed). Each
--    grant is bound to a SERVER-SERVED lesson session, so offline assessment
--    evidence completes through the existing completion validator and stays
--    pending until it accepts.
-- 3. offline_reconciliation_ops — per-operation idempotent ledger with
--    per-op disposition; work is preserved even when scoring is refused.

CREATE TABLE IF NOT EXISTS "offline_packages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid,
  "package_key" text NOT NULL,
  "version" integer NOT NULL CHECK ("version" > 0),
  "status" text NOT NULL CHECK ("status" IN ('draft','incomplete','approved','recalled','retired')),
  "review_status" text NOT NULL CHECK ("review_status" IN ('reviewed','draft_pending_review')),
  "title" varchar(160) NOT NULL,
  "subject_key" text NOT NULL,
  "objective_refs" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "languages" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "access_modes" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "supported_interactions" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "local_feedback" text NOT NULL CHECK ("local_feedback" IN ('practice_only','none')),
  "server_stage_plan" jsonb NOT NULL,
  "client_stage_plan" jsonb NOT NULL,
  "content_version" text NOT NULL CHECK ("content_version" ~ '^cv1:[0-9a-f]{64}$'),
  "total_bytes" integer DEFAULT 0 NOT NULL,
  "valid_days" integer NOT NULL CHECK ("valid_days" BETWEEN 1 AND 60),
  "max_offline_hours" integer NOT NULL CHECK ("max_offline_hours" BETWEEN 1 AND 336),
  "readiness_missing" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "approved_by_user_id" uuid,
  "approved_at" timestamp with time zone,
  "recalled_at" timestamp with time zone,
  "recall_reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "offline_packages_approved_complete_ck" CHECK ("status" <> 'approved' OR "readiness_missing" = '[]'::jsonb)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "offline_packages_key_version_uq" ON "offline_packages" ("package_key","version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "offline_packages_status_idx" ON "offline_packages" ("status","subject_key");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "offline_package_assets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "package_id" uuid NOT NULL REFERENCES "offline_packages"("id"),
  "asset_id" text NOT NULL,
  "kind" text NOT NULL CHECK ("kind" IN ('lesson_json','image','audio','transcript','font')),
  "mime" text NOT NULL,
  "byte_size" integer NOT NULL CHECK ("byte_size" > 0 AND "byte_size" <= 5242880),
  "sha256" text NOT NULL CHECK ("sha256" ~ '^[0-9a-f]{64}$'),
  "required" boolean NOT NULL,
  "serves_access_modes" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "language" text,
  "content" bytea NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "offline_package_assets_uq" ON "offline_package_assets" ("package_id","asset_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "offline_package_grants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "account_user_id" uuid NOT NULL,
  "device_id_hash" text NOT NULL CHECK ("device_id_hash" ~ '^[0-9a-f]{64}$'),
  "package_id" uuid NOT NULL REFERENCES "offline_packages"("id"),
  "package_version" integer NOT NULL,
  "lesson_session_id" uuid NOT NULL REFERENCES "lesson_sessions"("id"),
  "content_version" text NOT NULL,
  "status" text NOT NULL CHECK ("status" IN ('issued','ready','expired','revoked','recalled','update_required','removed')),
  "issued_at" timestamp with time zone DEFAULT now() NOT NULL,
  "not_after" timestamp with time zone NOT NULL,
  "policy" jsonb NOT NULL,
  "last_contact_at" timestamp with time zone DEFAULT now() NOT NULL,
  "manifest_signature" text NOT NULL,
  "ready_at" timestamp with time zone,
  "asset_verification" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "revoked_at" timestamp with time zone,
  "revoke_reason" text,
  "client_request_id" text NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "offline_package_grants_client_uq" ON "offline_package_grants" ("tenant_id","learner_id","device_id_hash","client_request_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "offline_package_grants_live_uq" ON "offline_package_grants" ("learner_id","account_user_id","device_id_hash","package_id") WHERE "status" IN ('issued','ready');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "offline_package_grants_learner_idx" ON "offline_package_grants" ("tenant_id","learner_id","status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "offline_package_grants_session_idx" ON "offline_package_grants" ("lesson_session_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "offline_reconciliation_ops" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "grant_id" uuid NOT NULL REFERENCES "offline_package_grants"("id"),
  "op_id" text NOT NULL,
  "kind" text NOT NULL CHECK ("kind" IN ('progress','artifact_revision','reflection','practice_feedback_viewed','completion_ready')),
  "payload_digest" text NOT NULL,
  "client_occurred_at" timestamp with time zone,
  "monotonic_elapsed_ms" integer,
  "disposition" text NOT NULL CHECK ("disposition" IN ('accepted','duplicate','conflict','preserved_unscored','rejected_revoked','rejected_recalled','rejected_ineligible','invalid')),
  "disposition_reason" text,
  "evidence_state" text CHECK ("evidence_state" IS NULL OR "evidence_state" IN ('pending_validation','validated','saved_not_scored','refused')),
  "result" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "offline_reconciliation_ops_uq" ON "offline_reconciliation_ops" ("grant_id","op_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "offline_reconciliation_ops_learner_idx" ON "offline_reconciliation_ops" ("tenant_id","learner_id","received_at");
