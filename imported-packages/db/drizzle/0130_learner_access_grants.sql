-- Caregiver/therapist learner-scoped access grants
-- See docs/caregiver-therapist/06-database-schema.md and
-- packages/db/src/schema/learner-access-grants.ts.
--
-- These tables capture the "explicit permission grant" leg of the
-- authorization model: who is allowed to do what on which learner, who
-- granted it, when it expires, and the full status history. The legacy
-- learner_caregivers/learner_therapists tables remain as the per-invite
-- shell; on accept we backfill an access-grant row and link via
-- learner_access_grants.legacy_invite_id.

CREATE TABLE IF NOT EXISTS "learner_access_grants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "granted_by" uuid NOT NULL REFERENCES "users"("id"),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "relationship" varchar(32) NOT NULL,
  "invitation_source" varchar(24) NOT NULL,
  "status" varchar(16) NOT NULL DEFAULT 'PENDING',
  "preset" varchar(64),
  "organization_id" uuid,
  "school_id" uuid,
  "status_reason" text,
  "effective_at" timestamp NOT NULL DEFAULT now(),
  "expires_at" timestamp,
  "suspended_at" timestamp,
  "revoked_at" timestamp,
  "revoked_by" uuid REFERENCES "users"("id"),
  "legacy_invite_id" uuid,
  "consent_record_id" uuid,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_lag_user_learner"
  ON "learner_access_grants" ("user_id", "learner_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lag_tenant_status"
  ON "learner_access_grants" ("tenant_id", "status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lag_learner_relationship"
  ON "learner_access_grants" ("learner_id", "relationship");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_lag_active_relationship"
  ON "learner_access_grants" ("user_id", "learner_id", "relationship", "invitation_source")
  WHERE status IN ('PENDING','ACCEPTED','SUSPENDED');--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "access_grant_permissions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "grant_id" uuid NOT NULL REFERENCES "learner_access_grants"("id") ON DELETE CASCADE,
  "permission_key" varchar(96) NOT NULL,
  "sensitive_category" varchar(32),
  "granted_by" uuid NOT NULL REFERENCES "users"("id"),
  "granted_at" timestamp NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uniq_grant_perm_key"
  ON "access_grant_permissions" ("grant_id", "permission_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_grant_perm_grant"
  ON "access_grant_permissions" ("grant_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "access_invitations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "relationship" varchar(32) NOT NULL,
  "invitation_source" varchar(24) NOT NULL,
  "invited_by" uuid NOT NULL REFERENCES "users"("id"),
  "recipient_email" varchar(255),
  "recipient_phone" varchar(32),
  "recipient_user_id" uuid REFERENCES "users"("id"),
  "preset" varchar(64),
  "permissions" jsonb DEFAULT '[]'::jsonb,
  "status" varchar(16) NOT NULL DEFAULT 'PENDING',
  "token_hash" varchar(128),
  "public_ref" varchar(16),
  "expires_at" timestamp,
  "accepted_at" timestamp,
  "declined_at" timestamp,
  "cancelled_at" timestamp,
  "grant_id" uuid REFERENCES "learner_access_grants"("id"),
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_inv_tenant_status"
  ON "access_invitations" ("tenant_id", "status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inv_recipient_email"
  ON "access_invitations" ("recipient_email");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inv_learner"
  ON "access_invitations" ("learner_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_inv_token_hash"
  ON "access_invitations" ("token_hash");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "caseload_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "therapist_user_id" uuid NOT NULL REFERENCES "users"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "organization_id" uuid,
  "school_id" uuid,
  "status" varchar(16) NOT NULL DEFAULT 'active',
  "assigned_by" uuid NOT NULL REFERENCES "users"("id"),
  "assigned_at" timestamp NOT NULL DEFAULT now(),
  "ended_at" timestamp,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uniq_caseload_active"
  ON "caseload_assignments" ("therapist_user_id", "learner_id", "organization_id")
  WHERE status = 'active';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_caseload_therapist"
  ON "caseload_assignments" ("therapist_user_id", "status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_caseload_learner"
  ON "caseload_assignments" ("learner_id", "status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "relationship_status_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "grant_id" uuid NOT NULL REFERENCES "learner_access_grants"("id") ON DELETE CASCADE,
  "from_status" varchar(16),
  "to_status" varchar(16) NOT NULL,
  "actor_user_id" uuid REFERENCES "users"("id"),
  "reason" text,
  "occurred_at" timestamp NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_rsh_grant"
  ON "relationship_status_history" ("grant_id", "occurred_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "access_revocations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "grant_id" uuid NOT NULL REFERENCES "learner_access_grants"("id") ON DELETE CASCADE,
  "kind" varchar(16) NOT NULL,
  "actor_user_id" uuid NOT NULL REFERENCES "users"("id"),
  "reason" text,
  "occurred_at" timestamp NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_ar_grant"
  ON "access_revocations" ("grant_id");--> statement-breakpoint

-- Add `source` to learner_caregivers / learner_therapists for parity with
-- learner_teachers (which has it via 0128). 'parent_invited' is the safe
-- default — district-rostered relationships are seeded with 'district'.
ALTER TABLE "learner_caregivers" ADD COLUMN IF NOT EXISTS "source" varchar(20) DEFAULT 'parent_invited' NOT NULL;--> statement-breakpoint
ALTER TABLE "learner_therapists" ADD COLUMN IF NOT EXISTS "source" varchar(20) DEFAULT 'parent_invited' NOT NULL;--> statement-breakpoint

-- Suspend support on the legacy collaboration tables, so the existing
-- accept-invite/revoke flow can mark a relationship suspended without us
-- rewriting every consumer.
ALTER TABLE "learner_caregivers" ADD COLUMN IF NOT EXISTS "suspended_at" timestamp;--> statement-breakpoint
ALTER TABLE "learner_therapists" ADD COLUMN IF NOT EXISTS "suspended_at" timestamp;--> statement-breakpoint
ALTER TABLE "learner_teachers" ADD COLUMN IF NOT EXISTS "suspended_at" timestamp;--> statement-breakpoint
