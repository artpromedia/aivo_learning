-- Plan-based per-learner care-team access limits (parents, caregivers,
-- therapists, parent-invited teachers). Additive + idempotent.
--
-- Adds:
--   • learner_parents — canonical parent/co-parent seat ledger (replaces sole
--     reliance on learners.parent_id for counting/authorization).
--   • seat-accounting columns on the role-specific relationship tables.
--   • relationship-limit fields on learner_upgrade_requests.
--   • per-learner collaboration limits on enterprise_contracts.
--   • backfill of one ACTIVE primary-parent row per learner.
--
-- See docs/billing/learner-collaboration-entitlements.md and
-- docs/migrations/relationship-limit-migration.md.

CREATE TABLE IF NOT EXISTS "learner_parents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"user_id" uuid,
	"parent_email" varchar(255),
	"is_primary" boolean DEFAULT false NOT NULL,
	"source" varchar(24) DEFAULT 'family_invitation' NOT NULL,
	"status" varchar(24) DEFAULT 'PENDING' NOT NULL,
	"invited_by" uuid,
	"permission_profile" jsonb DEFAULT '{}'::jsonb,
	"counts_toward_plan" boolean DEFAULT true NOT NULL,
	"plan_id_at_creation" varchar(20),
	"enterprise_contract_id" uuid,
	"token_hash" varchar(128),
	"invited_at" timestamp DEFAULT now() NOT NULL,
	"accepted_at" timestamp,
	"suspended_at" timestamp,
	"revoked_at" timestamp,
	"expires_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_learner_parents_learner" ON "learner_parents" ("learner_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_learner_parents_user" ON "learner_parents" ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_learner_parents_tenant_status" ON "learner_parents" ("tenant_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_learner_parents_primary" ON "learner_parents" ("learner_id")
	WHERE is_primary = true and status in ('PENDING','ACCEPTED','ACTIVE','SUSPENDED');--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_learner_parents_user_active" ON "learner_parents" ("learner_id","user_id")
	WHERE user_id is not null and status in ('PENDING','ACCEPTED','ACTIVE','SUSPENDED');--> statement-breakpoint

-- Seat-accounting columns on the role-specific relationship tables.
ALTER TABLE "learner_teachers"
	ADD COLUMN IF NOT EXISTS "counts_toward_plan" boolean DEFAULT true NOT NULL,
	ADD COLUMN IF NOT EXISTS "plan_id_at_creation" varchar(20),
	ADD COLUMN IF NOT EXISTS "enterprise_contract_id" uuid,
	ADD COLUMN IF NOT EXISTS "suspended_at" timestamp,
	ADD COLUMN IF NOT EXISTS "revoked_at" timestamp;--> statement-breakpoint

ALTER TABLE "learner_caregivers"
	ADD COLUMN IF NOT EXISTS "source" varchar(24) DEFAULT 'parent_invited' NOT NULL,
	ADD COLUMN IF NOT EXISTS "counts_toward_plan" boolean DEFAULT true NOT NULL,
	ADD COLUMN IF NOT EXISTS "plan_id_at_creation" varchar(20),
	ADD COLUMN IF NOT EXISTS "enterprise_contract_id" uuid,
	ADD COLUMN IF NOT EXISTS "suspended_at" timestamp,
	ADD COLUMN IF NOT EXISTS "revoked_at" timestamp;--> statement-breakpoint

ALTER TABLE "learner_therapists"
	ADD COLUMN IF NOT EXISTS "source" varchar(24) DEFAULT 'parent_invited' NOT NULL,
	ADD COLUMN IF NOT EXISTS "counts_toward_plan" boolean DEFAULT true NOT NULL,
	ADD COLUMN IF NOT EXISTS "plan_id_at_creation" varchar(20),
	ADD COLUMN IF NOT EXISTS "enterprise_contract_id" uuid,
	ADD COLUMN IF NOT EXISTS "suspended_at" timestamp,
	ADD COLUMN IF NOT EXISTS "revoked_at" timestamp;--> statement-breakpoint

-- Relationship-limit fields on learner_upgrade_requests.
ALTER TABLE "learner_upgrade_requests"
	ADD COLUMN IF NOT EXISTS "requested_role" varchar(20),
	ADD COLUMN IF NOT EXISTS "requested_relationship_source" varchar(24),
	ADD COLUMN IF NOT EXISTS "current_limit" integer,
	ADD COLUMN IF NOT EXISTS "current_count" integer;--> statement-breakpoint
ALTER TABLE "learner_upgrade_requests" ALTER COLUMN "reason" TYPE varchar(48);--> statement-breakpoint

-- Per-learner collaboration limits on enterprise_contracts. NULL on a field =
-- unlimited for that role, but only once collaboration_limits_provisioned=true;
-- until then the resolver fails safe (denies) — Enterprise is never silently
-- unlimited.
ALTER TABLE "enterprise_contracts"
	ADD COLUMN IF NOT EXISTS "contract_version" varchar(40),
	ADD COLUMN IF NOT EXISTS "collaboration_limits_provisioned" boolean DEFAULT false NOT NULL,
	ADD COLUMN IF NOT EXISTS "parents_per_learner" integer,
	ADD COLUMN IF NOT EXISTS "caregivers_per_learner" integer,
	ADD COLUMN IF NOT EXISTS "parent_invited_therapists_per_learner" integer,
	ADD COLUMN IF NOT EXISTS "parent_invited_teachers_per_learner" integer,
	ADD COLUMN IF NOT EXISTS "district_assigned_teachers" integer,
	ADD COLUMN IF NOT EXISTS "district_assigned_therapists" integer,
	ADD COLUMN IF NOT EXISTS "allow_parent_invitations" boolean DEFAULT true NOT NULL,
	ADD COLUMN IF NOT EXISTS "allow_caregiver_invitations" boolean DEFAULT true NOT NULL,
	ADD COLUMN IF NOT EXISTS "allow_teacher_invitations" boolean DEFAULT true NOT NULL,
	ADD COLUMN IF NOT EXISTS "allow_therapist_invitations" boolean DEFAULT true NOT NULL;--> statement-breakpoint

-- Backfill: one ACTIVE primary-parent seat per learner, from learners.parent_id.
-- Idempotent via the NOT EXISTS guard; the partial unique index also protects it.
INSERT INTO "learner_parents"
	("tenant_id","learner_id","user_id","is_primary","source","status","counts_toward_plan","invited_at","accepted_at")
SELECT l."tenant_id", l."id", l."parent_id", true, 'primary_parent', 'ACTIVE', true, now(), now()
FROM "learners" l
WHERE l."parent_id" IS NOT NULL
	AND NOT EXISTS (
		SELECT 1 FROM "learner_parents" p
		WHERE p."learner_id" = l."id" AND p."is_primary" = true
	);--> statement-breakpoint

-- Normalize any legacy status spellings on the role tables to the canonical set.
UPDATE "learner_caregivers" SET "status" = 'CANCELLED' WHERE upper("status") = 'CANCELED';--> statement-breakpoint
UPDATE "learner_therapists" SET "status" = 'CANCELLED' WHERE upper("status") = 'CANCELED';--> statement-breakpoint
UPDATE "learner_teachers" SET "status" = 'CANCELLED' WHERE upper("status") = 'CANCELED';
