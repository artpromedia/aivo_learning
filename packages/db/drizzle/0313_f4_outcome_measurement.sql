-- F4 — independent learning-outcome measurement infrastructure.
-- Owner: research-svc. Measurement records only: no efficacy claim is
-- derivable from these tables; the public-claims registry stays authoritative.
-- Contract: docs/product-success/feature-contracts.md#f4

CREATE TABLE IF NOT EXISTS "measurement_protocols" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "protocol_key" text NOT NULL,
  "tenant_id" uuid,
  "title" text NOT NULL,
  -- operational_pilot | research_study
  "purpose" varchar(32) NOT NULL,
  -- draft | active | amended | closed
  "status" varchar(16) DEFAULT 'draft' NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "objectives" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "population" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "measures" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "assessment_versions" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "baseline_window" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "follow_up_windows" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "exposure_definition" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "missing_data_rules" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "analysis_plan" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "governance_refs" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "invitation_denominator_known" boolean DEFAULT false NOT NULL,
  "activated_digest" varchar(80),
  "activated_at" timestamp,
  "activated_by" varchar(128),
  "closed_at" timestamp,
  "created_by" varchar(128) NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_mp_protocol_key" ON "measurement_protocols" ("protocol_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_mp_tenant" ON "measurement_protocols" ("tenant_id", "status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "measurement_protocol_amendments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "protocol_id" uuid NOT NULL REFERENCES "measurement_protocols"("id") ON DELETE CASCADE,
  "from_version" integer NOT NULL,
  "to_version" integer NOT NULL,
  "changes" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "reason" text NOT NULL,
  "actor_id" varchar(128) NOT NULL,
  "actor_role" varchar(40) NOT NULL,
  "digest_before" varchar(80) NOT NULL,
  "digest_after" varchar(80) NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_mpa_protocol_to_version" ON "measurement_protocol_amendments" ("protocol_id", "to_version");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "measurement_participants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "protocol_id" uuid NOT NULL REFERENCES "measurement_protocols"("id") ON DELETE CASCADE,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "pseudonym" text NOT NULL,
  -- eligible | invited | consented | enrolled | activated | assessed | retained
  "stage" varchar(16) DEFAULT 'eligible' NOT NULL,
  "stage_times" jsonb DEFAULT '{}'::jsonb NOT NULL,
  -- withdrawn | excluded | lost_to_follow_up
  "exit" varchar(24),
  "exit_reason" text,
  "exit_at" timestamp,
  "cohort_label" text,
  "exposure" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_mpart_protocol_learner" ON "measurement_participants" ("protocol_id", "learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_mpart_protocol_stage" ON "measurement_participants" ("protocol_id", "stage");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "measurement_observations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "protocol_id" uuid NOT NULL REFERENCES "measurement_protocols"("id") ON DELETE CASCADE,
  "participant_id" uuid NOT NULL REFERENCES "measurement_participants"("id") ON DELETE CASCADE,
  "measure_id" text NOT NULL,
  -- baseline | follow_up | delayed
  "window" varchar(16) NOT NULL,
  "observation_key" text NOT NULL,
  -- independent | supported | barrier | unassessed
  "evidence_class" varchar(16) NOT NULL,
  "assessment_version" text,
  "value" real,
  "missing_reason" text,
  "accommodations" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "source" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "observed_at" timestamp NOT NULL,
  "superseded_by_id" uuid,
  "correction_incident_key" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_mobs_key" ON "measurement_observations" ("observation_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_mobs_protocol_measure" ON "measurement_observations" ("protocol_id", "measure_id", "window");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_mobs_participant" ON "measurement_observations" ("participant_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "measurement_reviewer_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "protocol_id" uuid NOT NULL REFERENCES "measurement_protocols"("id") ON DELETE CASCADE,
  "reviewer_user_id" varchar(128) NOT NULL,
  -- independent_reviewer | analyst | data_steward
  "reviewer_role" varchar(32) NOT NULL,
  "independence_attestation" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "assigned_by" varchar(128) NOT NULL,
  -- active | ended
  "status" varchar(16) DEFAULT 'active' NOT NULL,
  "ended_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_mra_active" ON "measurement_reviewer_assignments" ("protocol_id", "reviewer_user_id", "reviewer_role") WHERE "status" = 'active';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "measurement_review_records" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "protocol_id" uuid NOT NULL REFERENCES "measurement_protocols"("id") ON DELETE CASCADE,
  "assignment_id" uuid NOT NULL REFERENCES "measurement_reviewer_assignments"("id"),
  "protocol_version" integer NOT NULL,
  "analysis_digest" varchar(80) NOT NULL,
  -- reviewed_consistent | reviewed_with_findings | refused
  "verdict" varchar(32) NOT NULL,
  "findings" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "signature" varchar(128) NOT NULL,
  "signed_at" timestamp NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_mrr_assignment_digest" ON "measurement_review_records" ("assignment_id", "analysis_digest");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "measurement_exports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "protocol_id" uuid NOT NULL REFERENCES "measurement_protocols"("id") ON DELETE CASCADE,
  "protocol_version" integer NOT NULL,
  "export_version" integer NOT NULL,
  "provenance" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "denominators" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "results" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "completeness" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "correction_history" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "claim_eligibility" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "digest" varchar(80) NOT NULL,
  "requested_by" varchar(128) NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_mexp_protocol_export_version" ON "measurement_exports" ("protocol_id", "export_version");
