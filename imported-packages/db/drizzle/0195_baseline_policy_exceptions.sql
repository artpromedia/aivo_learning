-- Policy-exception requests against org-mandated baseline requirements
-- (doc 03: "Policy exception approve — district admin, reason required,
-- ticket = exception id"). Locked rows (waiver_allowed = false, source
-- district/programme) cannot be waived by the normal lever; an approved
-- exception is the org owner's audited decision and is applied as a waiver
-- on the requirement row carrying the exception id. One PENDING request per
-- requirement (partial unique index); decided rows are history, kept forever.
CREATE TABLE IF NOT EXISTS "baseline_policy_exceptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "requirement_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "template_id" uuid,
  "reason" varchar(500) NOT NULL,
  "status" varchar(16) DEFAULT 'pending' NOT NULL,
  "requested_by" uuid NOT NULL,
  "requested_role" varchar(40) NOT NULL,
  "decided_by" uuid,
  "decided_at" timestamp with time zone,
  "decision_reason" varchar(500),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "baseline_policy_exceptions" ADD CONSTRAINT "baseline_policy_exceptions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "baseline_policy_exceptions" ADD CONSTRAINT "baseline_policy_exceptions_requirement_id_baseline_requirements_id_fk" FOREIGN KEY ("requirement_id") REFERENCES "baseline_requirements"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "baseline_policy_exceptions" ADD CONSTRAINT "baseline_policy_exceptions_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learners"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "baseline_policy_exceptions" ADD CONSTRAINT "baseline_policy_exceptions_template_id_baseline_policy_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "baseline_policy_templates"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "baseline_policy_exceptions_pending_uq" ON "baseline_policy_exceptions" ("requirement_id") WHERE status = 'pending';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "baseline_policy_exceptions_tenant_idx" ON "baseline_policy_exceptions" ("tenant_id","status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "baseline_policy_exceptions_learner_idx" ON "baseline_policy_exceptions" ("learner_id");
