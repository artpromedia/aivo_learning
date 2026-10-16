-- F7 — school deployments (implementation checklist, observed vs attested
-- milestones, deduplicated tasks, pilot reviews). Owner: admin-svc platform
-- namespace; billing-svc keeps every entitlement write.
-- Contract: docs/product-success/feature-contracts.md#f7

CREATE TABLE IF NOT EXISTS "school_deployments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "school_id" uuid,
  "enterprise_contract_id" uuid,
  "subscription_id" uuid,
  -- planning | launching | active | in_review | renewal_pending | expanded | revised | extended | paused | ended
  "status" varchar(24) DEFAULT 'planning' NOT NULL,
  "school_contact" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "aivo_owner_user_id" varchar(128) NOT NULL,
  "aivo_owner_role" varchar(40) NOT NULL,
  "launch_scope" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "objectives" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "milestone_plan" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "review_schedule" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "next_review_at" timestamp,
  "signals" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "signals_as_of" timestamp,
  "version" integer DEFAULT 1 NOT NULL,
  "created_by" varchar(128) NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_sd_tenant_school_active" ON "school_deployments"
  ("tenant_id", (coalesce("school_id", '00000000-0000-0000-0000-000000000000'::uuid)))
  WHERE "status" NOT IN ('ended');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sd_status_review" ON "school_deployments" ("status", "next_review_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sd_owner" ON "school_deployments" ("aivo_owner_user_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "school_deployment_milestones" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "deployment_id" uuid NOT NULL REFERENCES "school_deployments"("id") ON DELETE CASCADE,
  -- roster_ready | devices_ready | teachers_prepared | guardians_onboarded | first_assignment | first_completed_learning | review_scheduled
  "milestone_key" varchar(40) NOT NULL,
  -- not_started | observed | attested | blocked
  "status" varchar(16) DEFAULT 'not_started' NOT NULL,
  "observed_at" timestamp,
  "observed_source" jsonb,
  "attested_at" timestamp,
  "attested_by" varchar(128),
  "attestation" jsonb,
  "blocker" text,
  "blocker_since" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_sdm_deployment_key" ON "school_deployment_milestones" ("deployment_id", "milestone_key");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "school_deployment_tasks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "deployment_id" uuid NOT NULL REFERENCES "school_deployments"("id") ON DELETE CASCADE,
  "dedup_key" text NOT NULL,
  "kind" varchar(48) NOT NULL,
  "title" text NOT NULL,
  -- telemetry | manual
  "source" varchar(16) NOT NULL,
  -- open | in_progress | done | dismissed
  "status" varchar(16) DEFAULT 'open' NOT NULL,
  "owner_user_id" varchar(128),
  "owner_role" varchar(40),
  "due_at" timestamp,
  "evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "updated_by" varchar(128),
  "completed_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_sdt_open_dedup" ON "school_deployment_tasks" ("dedup_key") WHERE "status" IN ('open','in_progress');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sdt_deployment_status" ON "school_deployment_tasks" ("deployment_id", "status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "school_deployment_reviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "deployment_id" uuid NOT NULL REFERENCES "school_deployments"("id") ON DELETE CASCADE,
  -- midpoint | final | renewal
  "kind" varchar(16) NOT NULL,
  -- expand | revise | extend | pause | end
  "outcome" varchar(16) NOT NULL,
  "reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "entitlement_preview" jsonb,
  "billing_receipt" jsonb,
  "decided_by" varchar(128) NOT NULL,
  "decided_by_role" varchar(40) NOT NULL,
  "decided_at" timestamp DEFAULT now() NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sdr_deployment" ON "school_deployment_reviews" ("deployment_id", "decided_at");
