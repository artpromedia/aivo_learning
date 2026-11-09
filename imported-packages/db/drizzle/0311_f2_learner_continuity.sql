-- F2 — learner continuity transitions, scoped record links, duplicate review.
-- Owner: family-svc. Additive: new tables only; FKs only among themselves.
-- learners / learner_parents / learner_access_grants / learner_plan_assignments
-- stay owned by their services and are written only through their existing
-- paths during a transition commit.
-- Contract: docs/product-success/feature-contracts.md#f2

CREATE TABLE IF NOT EXISTS "learner_continuity_transitions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "idempotency_key" text NOT NULL,
  -- family_to_school_link | school_programme_exit | school_change | payer_change | duplicate_review | account_manager_recovery
  "kind" varchar(40) NOT NULL,
  -- drafted | previewed | awaiting_decisions | authorized | committing | committed | cancelled | compensated | failed
  "status" varchar(24) DEFAULT 'drafted' NOT NULL,
  "learner_id" uuid NOT NULL,
  "source_tenant_id" uuid NOT NULL,
  "destination_tenant_id" uuid,
  "destination_school_id" uuid,
  "request" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "preview" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "preview_version" integer DEFAULT 0 NOT NULL,
  "required_decisions" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "verification" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "requested_by" varchar(128) NOT NULL,
  "requested_by_role" varchar(40) NOT NULL,
  "cancelled_by" varchar(128),
  "cancel_reason" text,
  "committed_at" timestamp,
  "compensated_at" timestamp,
  "compensation_reason" text,
  "last_error" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_lct_idempotency" ON "learner_continuity_transitions" ("idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lct_learner" ON "learner_continuity_transitions" ("learner_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lct_status" ON "learner_continuity_transitions" ("status", "updated_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_lct_learner_inflight" ON "learner_continuity_transitions" ("learner_id")
  WHERE "status" IN ('drafted','previewed','awaiting_decisions','authorized','committing');
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_continuity_decisions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "transition_id" uuid NOT NULL REFERENCES "learner_continuity_transitions"("id") ON DELETE CASCADE,
  -- source_guardian | source_admin | destination_admin | destination_guardian | platform_reviewer | second_guardian
  "party" varchar(32) NOT NULL,
  -- approve | reject
  "decision" varchar(16) NOT NULL,
  "actor_id" varchar(128) NOT NULL,
  "actor_role" varchar(40) NOT NULL,
  "actor_tenant_id" uuid,
  -- jwt | step_up | guardian_verification | admin_review
  "verification_method" varchar(40) NOT NULL,
  "preview_version" integer NOT NULL,
  "note" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_lcd_transition_party" ON "learner_continuity_decisions" ("transition_id", "party");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_continuity_receipts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "transition_id" uuid NOT NULL REFERENCES "learner_continuity_transitions"("id") ON DELETE CASCADE,
  "effect_key" text NOT NULL,
  "effect_kind" varchar(40) NOT NULL,
  -- applied | skipped_already_applied | compensated | not_compensable | failed
  "outcome" varchar(32) NOT NULL,
  "target_kind" varchar(40),
  "target_id" text,
  "detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_lcrcp_effect" ON "learner_continuity_receipts" ("effect_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lcrcp_transition" ON "learner_continuity_receipts" ("transition_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_record_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "learner_id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL,
  "linked_tenant_id" uuid NOT NULL,
  "linked_school_id" uuid,
  "scope" jsonb DEFAULT '[]'::jsonb NOT NULL,
  -- active | ended
  "status" varchar(16) DEFAULT 'active' NOT NULL,
  "source_transition_id" uuid,
  "ended_transition_id" uuid,
  "provenance" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "started_at" timestamp DEFAULT now() NOT NULL,
  "ended_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_lrl_active" ON "learner_record_links" ("learner_id", "linked_tenant_id") WHERE "status" = 'active';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lrl_linked_tenant" ON "learner_record_links" ("linked_tenant_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lrl_learner" ON "learner_record_links" ("learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_duplicate_candidates" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "pair_key" text NOT NULL,
  "learner_a_id" uuid NOT NULL,
  "learner_b_id" uuid NOT NULL,
  "tenant_a_id" uuid NOT NULL,
  "tenant_b_id" uuid NOT NULL,
  "signals" jsonb DEFAULT '[]'::jsonb NOT NULL,
  -- verified_external_id | guardian_verified | unverified
  "verification_level" varchar(32) DEFAULT 'unverified' NOT NULL,
  -- open | linked | dismissed | escalated
  "status" varchar(16) DEFAULT 'open' NOT NULL,
  "resolved_transition_id" uuid,
  "resolved_by" varchar(128),
  "resolved_at" timestamp,
  "resolution_reason" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_ldc_open_pair" ON "learner_duplicate_candidates" ("pair_key") WHERE "status" = 'open';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_ldc_learner_a" ON "learner_duplicate_candidates" ("learner_a_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_ldc_learner_b" ON "learner_duplicate_candidates" ("learner_b_id");
