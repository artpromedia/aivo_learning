-- F1 — learning-error correction and content/scorer recall.
-- Owner: learning-svc (incident lifecycle, quarantine, adjudication requests,
-- jobs, receipts); mastery-svc (mastery_observation_adjudications,
-- learner_skill_mastery_recomputes). Additive: new tables only, FK only among
-- themselves. Original attempts (mastery_observations, mastery_observation_intake,
-- lesson_sessions) are never altered by this migration or by its consumers.
-- Contract: docs/product-success/feature-contracts.md#f1

CREATE TABLE IF NOT EXISTS "learning_correction_incidents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "incident_key" text NOT NULL,
  "tenant_id" uuid,
  -- content_version | generated_script | rubric_version | scorer_version
  "kind" varchar(32) NOT NULL,
  -- identified | impact_previewed | quarantined | correcting | recomputing | reconciling | closed | cancelled
  "status" varchar(24) DEFAULT 'identified' NOT NULL,
  "affected_ref" jsonb NOT NULL,
  "serving_window_start" timestamp NOT NULL,
  "serving_window_end" timestamp,
  "authoritative_refs" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "reason" text NOT NULL,
  "opened_by" varchar(128) NOT NULL,
  "opened_by_role" varchar(40) NOT NULL,
  "closed_by" varchar(128),
  "closed_at" timestamp,
  "closure_reason" text,
  "version" integer DEFAULT 1 NOT NULL,
  "adult_explanation" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_lci_incident_key" ON "learning_correction_incidents" ("incident_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lci_status" ON "learning_correction_incidents" ("status", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lci_tenant" ON "learning_correction_incidents" ("tenant_id", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learning_correction_impact_reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "incident_id" uuid NOT NULL REFERENCES "learning_correction_incidents"("id") ON DELETE CASCADE,
  "run_no" integer NOT NULL,
  -- complete | partial
  "coverage" varchar(16) NOT NULL,
  "scan_cap" integer NOT NULL,
  "counts" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "scope" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "as_of" timestamp DEFAULT now() NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_lcir_incident_run" ON "learning_correction_impact_reports" ("incident_id", "run_no");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learning_correction_impact_records" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "incident_id" uuid NOT NULL REFERENCES "learning_correction_incidents"("id") ON DELETE CASCADE,
  "report_id" uuid NOT NULL REFERENCES "learning_correction_impact_reports"("id") ON DELETE CASCADE,
  "record_kind" varchar(32) NOT NULL,
  "record_id" text NOT NULL,
  "tenant_id" uuid,
  "learner_id" uuid,
  -- known_affected | uncertain_lineage | already_corrected | unaffected
  "classification" varchar(24) NOT NULL,
  "lineage" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_lcir_record" ON "learning_correction_impact_records" ("report_id", "record_kind", "record_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lcir_incident_class" ON "learning_correction_impact_records" ("incident_id", "classification");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lcir_learner" ON "learning_correction_impact_records" ("learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "content_serving_quarantines" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "incident_id" uuid NOT NULL REFERENCES "learning_correction_incidents"("id") ON DELETE CASCADE,
  -- content_version | generated_script | template | item | rubric_version | scorer_version
  "scope_kind" varchar(32) NOT NULL,
  "scope_value" text NOT NULL,
  -- active | lifted
  "status" varchar(16) DEFAULT 'active' NOT NULL,
  "replacement_ref" jsonb,
  -- keep_saved_work | resubmit_against_replacement | review_required
  "saved_work_policy" varchar(40) DEFAULT 'keep_saved_work' NOT NULL,
  "reason" text NOT NULL,
  "created_by" varchar(128) NOT NULL,
  "lifted_by" varchar(128),
  "lifted_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_csq_active_scope" ON "content_serving_quarantines" ("scope_kind", "scope_value") WHERE "status" = 'active';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_csq_incident" ON "content_serving_quarantines" ("incident_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "evidence_adjudications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "incident_id" uuid NOT NULL REFERENCES "learning_correction_incidents"("id") ON DELETE CASCADE,
  "tenant_id" uuid,
  "learner_id" uuid NOT NULL,
  -- mastery_observation | intake_batch | lesson_session_item
  "evidence_kind" varchar(32) NOT NULL,
  "evidence_ref" text NOT NULL,
  -- retract | correct | annotate | uphold
  "adjudication" varchar(16) NOT NULL,
  "original" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "corrected" jsonb,
  "reason" text NOT NULL,
  "actor_id" varchar(128) NOT NULL,
  "actor_role" varchar(40) NOT NULL,
  -- service | platform_admin | educator_approval
  "authority" varchar(32) NOT NULL,
  "content_version" text,
  "rubric_version" text,
  "scorer_version" text,
  "delivered_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_ea_incident_evidence" ON "evidence_adjudications" ("incident_id", "evidence_kind", "evidence_ref");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_ea_learner" ON "evidence_adjudications" ("learner_id", "incident_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learning_correction_jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "incident_id" uuid NOT NULL REFERENCES "learning_correction_incidents"("id") ON DELETE CASCADE,
  -- impact_scan | quarantine_fanout | recompute | reconcile
  "kind" varchar(32) NOT NULL,
  "run_no" integer DEFAULT 1 NOT NULL,
  -- pending | running | completed | failed | dead_letter
  "status" varchar(16) DEFAULT 'pending' NOT NULL,
  "batch_size" integer DEFAULT 50 NOT NULL,
  "checkpoint" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "totals" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "lease_owner" varchar(128),
  "lease_expires_at" timestamp,
  "attempts" integer DEFAULT 0 NOT NULL,
  "max_attempts" integer DEFAULT 5 NOT NULL,
  "last_error" text,
  "requested_by" varchar(128) NOT NULL,
  "started_at" timestamp,
  "completed_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_lcj_incident_kind_run" ON "learning_correction_jobs" ("incident_id", "kind", "run_no");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lcj_status" ON "learning_correction_jobs" ("status", "updated_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learning_correction_receipts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "job_id" uuid NOT NULL REFERENCES "learning_correction_jobs"("id") ON DELETE CASCADE,
  "incident_id" uuid NOT NULL,
  "record_kind" varchar(32) NOT NULL,
  "record_id" text NOT NULL,
  "tenant_id" uuid,
  "learner_id" uuid,
  -- recomputed | retracted | review_required | preserved_newer | skipped_unaffected | already_corrected | quarantined | superseded | failed
  "outcome" varchar(24) NOT NULL,
  "detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_lcr_job_record" ON "learning_correction_receipts" ("job_id", "record_kind", "record_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lcr_incident_outcome" ON "learning_correction_receipts" ("incident_id", "outcome");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lcr_learner" ON "learning_correction_receipts" ("learner_id");
--> statement-breakpoint
-- mastery-svc owned ledgers.
CREATE TABLE IF NOT EXISTS "mastery_observation_adjudications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid,
  "learner_id" uuid NOT NULL,
  "skill_id" text NOT NULL,
  "event_id" text NOT NULL,
  "incident_key" text NOT NULL,
  -- retract | correct
  "adjudication" varchar(16) NOT NULL,
  "corrected_correct" boolean,
  "original_correct" boolean,
  "reason" text NOT NULL,
  "actor_id" varchar(128) NOT NULL,
  "actor_role" varchar(40) NOT NULL,
  "source_service" varchar(64) NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_moa_event_incident" ON "mastery_observation_adjudications" ("event_id", "incident_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_moa_learner_skill" ON "mastery_observation_adjudications" ("learner_id", "skill_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_skill_mastery_recomputes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid,
  "learner_id" uuid NOT NULL,
  "skill_id" text NOT NULL,
  "incident_key" text NOT NULL,
  -- recomputed | review_required | unchanged
  "outcome" varchar(24) NOT NULL,
  "before" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "after" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "observations_replayed" integer DEFAULT 0 NOT NULL,
  "retracted" integer DEFAULT 0 NOT NULL,
  "corrected" integer DEFAULT 0 NOT NULL,
  "model_version" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_lsmr_learner_skill_incident" ON "learner_skill_mastery_recomputes" ("learner_id", "skill_id", "incident_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lsmr_incident" ON "learner_skill_mastery_recomputes" ("incident_key");
