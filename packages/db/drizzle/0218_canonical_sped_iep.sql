-- Canonical IEP legal record — the full `sped_*` table family
-- (@aivo/db packages/db/src/schema/sped-iep-core.ts, sped-iep-supports.ts,
-- sped-iep-process.ts, sped-iep-agent.ts, sped-iep-ops.ts).
--
-- A PARALLEL CANONICAL set: legacy iep_profiles / iep_goals are untouched.
-- Structural rules encoded here (see the schema files for the full
-- rationale): the legal document is an immutable, content-addressed
-- sped_iep_versions snapshot (not a mutable blob); domain rows carry
-- supersession/correction lineage so corrections append rather than
-- overwrite; signatures bind to an exact version_id + version_hash;
-- recommendations are typed-patch proposals applied only through a
-- journaled saga; agent turns persist the full binding envelope, tool
-- receipts, reason codes, and policy verdicts — there is no free-form
-- scratchpad column, so hidden chain-of-thought is structurally
-- unstorable. sped_outbox / sped_event_consumers / sped_id_mappings are
-- operational plumbing (transactional outbox, exactly-once consumer
-- ledger, migration id trace) and carry no governance envelope.
--
-- Tables are created in dependency order (plans → versions → scope-bound
-- domain tables → process/agent/ops) so every inline REFERENCES resolves
-- against an already-created table.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_idea_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid,
  "event_type" varchar(40) NOT NULL,
  "occurred_at" timestamp with time zone NOT NULL,
  "starts_timeline_rule_id" varchar(120),
  "starts_due_date" date,
  "satisfies_timeline_rule_id" varchar(120),
  "satisfies_idea_event_id" uuid,
  "note" text,
  "compliance_pack_version_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_idea_events_tenant_learner_idx"
  ON "sped_idea_events" ("tenant_id", "learner_id", "occurred_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_idea_events_type_idx"
  ON "sped_idea_events" ("tenant_id", "event_type", "occurred_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_idea_events_due_idx"
  ON "sped_idea_events" ("tenant_id", "starts_due_date");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_iep_plans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "lifecycle_state" varchar(30) DEFAULT 'evidence_collecting' NOT NULL,
  "active_version_id" uuid,
  "effective_start" date,
  "effective_end" date,
  "annual_review_due" date,
  "reevaluation_due" date,
  "eligibility_primary_category" varchar(80),
  "eligibility_secondary_category" varchar(80),
  "eligibility_decided_at" date,
  "eligibility_decided_by_meeting_id" uuid,
  "eligibility_entered_by" uuid,
  "compliance_pack_version_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_iep_plans_tenant_learner_idx"
  ON "sped_iep_plans" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_iep_plans_lifecycle_idx"
  ON "sped_iep_plans" ("tenant_id", "lifecycle_state");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_iep_plans_review_due_idx"
  ON "sped_iep_plans" ("tenant_id", "annual_review_due");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_iep_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_number" integer NOT NULL,
  "state" varchar(20) DEFAULT 'draft' NOT NULL,
  "content_hash" varchar(80) NOT NULL,
  "evidence_snapshot_id" uuid,
  "evidence_snapshot_hash" varchar(80),
  "effective_start" date,
  "effective_end" date,
  "amendment_of_version_id" uuid,
  "reason" varchar(30) NOT NULL,
  "activated_at" timestamp with time zone,
  "superseded_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_iep_versions_plan_number_uq"
  ON "sped_iep_versions" ("plan_id", "version_number");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_iep_versions_tenant_learner_idx"
  ON "sped_iep_versions" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_iep_versions_plan_state_idx"
  ON "sped_iep_versions" ("plan_id", "state");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_present_levels" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "area" varchar(120) NOT NULL,
  "narrative" text NOT NULL,
  "general_curriculum_impact" text,
  "strengths" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "needs" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "parent_input" text,
  "learner_input" text,
  "evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_present_levels_version_idx"
  ON "sped_present_levels" ("version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_present_levels_tenant_learner_idx"
  ON "sped_present_levels" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_goals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "statement" text NOT NULL,
  "domain" varchar(80) NOT NULL,
  "standard_refs" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "skill_refs" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "baseline_statement" text NOT NULL,
  "target_statement" text NOT NULL,
  "measurement_plan_id" uuid,
  "objectives_required" boolean DEFAULT false NOT NULL,
  "evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_goals_version_idx"
  ON "sped_goals" ("version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_goals_plan_idx"
  ON "sped_goals" ("plan_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_goals_tenant_learner_idx"
  ON "sped_goals" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_objectives" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "goal_id" uuid NOT NULL REFERENCES "sped_goals"("id"),
  "statement" text NOT NULL,
  "sequence" integer NOT NULL,
  "criterion" text NOT NULL,
  "target_date" date,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_objectives_goal_idx"
  ON "sped_objectives" ("goal_id", "sequence");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_objectives_tenant_learner_idx"
  ON "sped_objectives" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_measurement_plans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "goal_id" uuid NOT NULL REFERENCES "sped_goals"("id"),
  "objective_id" uuid,
  "plan_version" integer DEFAULT 1 NOT NULL,
  "skill_refs" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "standard_refs" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "instrument" varchar(160) NOT NULL,
  "metric_type" varchar(40) NOT NULL,
  "unit" varchar(60) NOT NULL,
  "direction" varchar(12) NOT NULL,
  "baseline_value" real NOT NULL,
  "baseline_as_of" date NOT NULL,
  "baseline_note" text,
  "target_value" real NOT NULL,
  "target_by" date NOT NULL,
  "target_note" text,
  "expected_trajectory" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "decision_rule_kind" varchar(60) NOT NULL,
  "decision_rule_params" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "cadence_period" varchar(12) NOT NULL,
  "cadence_per_period" integer NOT NULL,
  "settings" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "responsible_collector_id" uuid,
  "responsible_collector_role" varchar(80) NOT NULL,
  "minimum_observations" integer NOT NULL,
  "channels" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "generalization_settings" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "maintenance_interval_days" integer,
  "data_quality_rules" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "approved_by_team_at" timestamp with time zone,
  "effective_start" date NOT NULL,
  "effective_end" date,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_measurement_plans_goal_version_uq"
  ON "sped_measurement_plans" ("goal_id", "plan_version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_measurement_plans_tenant_learner_idx"
  ON "sped_measurement_plans" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_goal_observations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "goal_id" uuid NOT NULL REFERENCES "sped_goals"("id"),
  "objective_id" uuid,
  "measurement_plan_id" uuid NOT NULL REFERENCES "sped_measurement_plans"("id"),
  "measurement_plan_version" integer NOT NULL,
  "source_kind" varchar(40) NOT NULL,
  "instrument" varchar(160) NOT NULL,
  "skill_refs" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "observer_id" uuid,
  "observer_role" varchar(80) NOT NULL,
  "setting" varchar(120) NOT NULL,
  "channel" varchar(20) NOT NULL,
  "support_detail" text,
  "access_barriers" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "value_raw" real NOT NULL,
  "value_numerator" real,
  "value_denominator" real,
  "normalized_value" real,
  "quality" varchar(10) NOT NULL,
  "observed_at" timestamp with time zone NOT NULL,
  "evidence_artifact" jsonb,
  "source_event_id" varchar(160) NOT NULL,
  "excluded_reason" text,
  "excluded_by" uuid,
  "excluded_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_goal_observations_source_event_uq"
  ON "sped_goal_observations" ("tenant_id", "source_event_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_goal_observations_goal_idx"
  ON "sped_goal_observations" ("goal_id", "observed_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_goal_observations_mp_idx"
  ON "sped_goal_observations" ("measurement_plan_id", "measurement_plan_version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_goal_observations_tenant_learner_idx"
  ON "sped_goal_observations" ("tenant_id", "learner_id", "observed_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_progress_snapshots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "goal_id" uuid NOT NULL REFERENCES "sped_goals"("id"),
  "objective_id" uuid,
  "measurement_plan_id" uuid NOT NULL REFERENCES "sped_measurement_plans"("id"),
  "measurement_plan_version" integer NOT NULL,
  "computed_at" timestamp with time zone NOT NULL,
  "status" varchar(40) NOT NULL,
  "current_level" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "trend" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "expected_value_now" real,
  "sufficiency" text NOT NULL,
  "observation_count" integer NOT NULL,
  "included_observation_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "excluded_observation_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "maintenance" jsonb,
  "generalization" jsonb,
  "data_fresh_as_of" timestamp with time zone NOT NULL,
  "intervention_phase" varchar(60),
  "decision_trace" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_progress_snapshots_goal_idx"
  ON "sped_progress_snapshots" ("goal_id", "computed_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_progress_snapshots_tenant_learner_idx"
  ON "sped_progress_snapshots" ("tenant_id", "learner_id", "computed_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_progress_reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "reporting_period_start" date NOT NULL,
  "reporting_period_end" date NOT NULL,
  "reporting_period_label" varchar(80) NOT NULL,
  "goals" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "service_fidelity_context" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "reviewed_by" uuid,
  "released_by" uuid,
  "released_at" timestamp with time zone,
  "delivery_method" varchar(60),
  "delivered_at" timestamp with time zone,
  "acknowledged_by" uuid,
  "acknowledged_at" timestamp with time zone,
  "language" varchar(30) DEFAULT 'en' NOT NULL,
  "translation" varchar(30) DEFAULT 'not_required' NOT NULL,
  "content_hash" varchar(80) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_progress_reports_plan_idx"
  ON "sped_progress_reports" ("plan_id", "reporting_period_start");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_progress_reports_tenant_learner_idx"
  ON "sped_progress_reports" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_accommodations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "name" varchar(200) NOT NULL,
  "description" text NOT NULL,
  "contexts" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "frequency" varchar(120),
  "settings" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_accommodations_version_idx"
  ON "sped_accommodations" ("version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_accommodations_tenant_learner_idx"
  ON "sped_accommodations" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_modifications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "name" varchar(200) NOT NULL,
  "description" text NOT NULL,
  "curriculum_impact" text NOT NULL,
  "settings" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_modifications_version_idx"
  ON "sped_modifications" ("version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_modifications_tenant_learner_idx"
  ON "sped_modifications" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_supplementary_aids" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "name" varchar(200) NOT NULL,
  "description" text NOT NULL,
  "settings" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "frequency" varchar(120),
  "kind" varchar(30) NOT NULL,
  "evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_supplementary_aids_version_idx"
  ON "sped_supplementary_aids" ("version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_supplementary_aids_tenant_learner_idx"
  ON "sped_supplementary_aids" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_assistive_technology" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "device" varchar(200) NOT NULL,
  "purpose" text NOT NULL,
  "kind" varchar(12) NOT NULL,
  "settings" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "training_required" text,
  "evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_assistive_technology_version_idx"
  ON "sped_assistive_technology" ("version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_assistive_technology_tenant_learner_idx"
  ON "sped_assistive_technology" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_service_prescriptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "service_type" varchar(120) NOT NULL,
  "category" varchar(30) NOT NULL,
  "provider_role" varchar(80) NOT NULL,
  "provider_id" uuid,
  "frequency_count" integer NOT NULL,
  "frequency_period" varchar(12) NOT NULL,
  "session_minutes" integer NOT NULL,
  "location" varchar(120) NOT NULL,
  "group_size" varchar(20) NOT NULL,
  "start_date" date NOT NULL,
  "end_date" date NOT NULL,
  "goal_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_service_prescriptions_version_idx"
  ON "sped_service_prescriptions" ("version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_service_prescriptions_tenant_learner_idx"
  ON "sped_service_prescriptions" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_service_prescriptions_provider_idx"
  ON "sped_service_prescriptions" ("tenant_id", "provider_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_service_deliveries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "service_prescription_id" uuid NOT NULL REFERENCES "sped_service_prescriptions"("id"),
  "provider_id" uuid NOT NULL,
  "provider_credential_id" uuid,
  "supervisor_id" uuid,
  "scheduled_for" timestamp with time zone NOT NULL,
  "outcome" varchar(40) NOT NULL,
  "delivered_minutes" integer DEFAULT 0 NOT NULL,
  "learner_attended" boolean NOT NULL,
  "provider_attended" boolean NOT NULL,
  "cancellation_reason" text,
  "makeup_required" boolean DEFAULT false NOT NULL,
  "makeup_of_delivery_id" uuid,
  "note" text,
  "goal_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "source_event_id" varchar(160) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_service_deliveries_source_event_uq"
  ON "sped_service_deliveries" ("tenant_id", "source_event_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_service_deliveries_prescription_idx"
  ON "sped_service_deliveries" ("service_prescription_id", "scheduled_for");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_service_deliveries_tenant_learner_idx"
  ON "sped_service_deliveries" ("tenant_id", "learner_id", "scheduled_for");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_service_deliveries_outcome_idx"
  ON "sped_service_deliveries" ("tenant_id", "outcome");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_assessment_participation" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "assessment_program" varchar(160) NOT NULL,
  "participation" varchar(30) NOT NULL,
  "accommodations" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "alternate_assessment_rationale" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_assessment_participation_version_idx"
  ON "sped_assessment_participation" ("version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_assessment_participation_tenant_learner_idx"
  ON "sped_assessment_participation" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_placements" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "placement_description" text NOT NULL,
  "lre_statement" text NOT NULL,
  "general_education_percent" real,
  "nonparticipation_explanation" text NOT NULL,
  "options_considered" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "decided_by_meeting_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_placements_version_idx"
  ON "sped_placements" ("version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_placements_tenant_learner_idx"
  ON "sped_placements" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_transition_plans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "transition_assessments" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "postsecondary_goals" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "transition_services" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "courses_of_study" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "learner_voice_text" text,
  "learner_voice_recorded_at" timestamp with time zone,
  "agency_invitations" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "age_of_majority_required_by" date,
  "age_of_majority_provided_at" timestamp with time zone,
  "age_of_majority_notice_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_transition_plans_version_idx"
  ON "sped_transition_plans" ("version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_transition_plans_tenant_learner_idx"
  ON "sped_transition_plans" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_behavior_supports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "kind" varchar(40) NOT NULL,
  "description" text NOT NULL,
  "fba_evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "strategies" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "crisis_plan_reference" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_behavior_supports_version_idx"
  ON "sped_behavior_supports" ("version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_behavior_supports_tenant_learner_idx"
  ON "sped_behavior_supports" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_esy_decisions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "eligible" boolean NOT NULL,
  "rationale" text NOT NULL,
  "regression_evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "services" jsonb,
  "decided_by_meeting_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_esy_decisions_version_idx"
  ON "sped_esy_decisions" ("version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_esy_decisions_tenant_learner_idx"
  ON "sped_esy_decisions" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_transportation" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "required" boolean NOT NULL,
  "kind" varchar(30),
  "details" text,
  "equipment_needs" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_transportation_version_idx"
  ON "sped_transportation" ("version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_transportation_tenant_learner_idx"
  ON "sped_transportation" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_special_factors" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "behavior_considered" boolean DEFAULT false NOT NULL,
  "behavior_addressed_by" text,
  "lep_considered" boolean DEFAULT false NOT NULL,
  "lep_addressed_by" text,
  "braille_considered" boolean DEFAULT false NOT NULL,
  "braille_addressed_by" text,
  "communication_considered" boolean DEFAULT false NOT NULL,
  "communication_addressed_by" text,
  "assistive_technology_considered" boolean DEFAULT false NOT NULL,
  "assistive_technology_addressed_by" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_special_factors_version_idx"
  ON "sped_special_factors" ("version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_special_factors_tenant_learner_idx"
  ON "sped_special_factors" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_meetings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "meeting_type" varchar(40) NOT NULL,
  "purpose" text NOT NULL,
  "proposed_times" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "agreed_time" timestamp with time zone,
  "timezone" varchar(60) NOT NULL,
  "location" jsonb,
  "required_roles" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "interpreter" jsonb,
  "parent_language" varchar(30),
  "communication_mode" varchar(60),
  "agenda" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "document_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "notes" text,
  "decisions" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "unresolved_issues" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "follow_up_task_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "notice_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "recording_policy" text,
  "resulting_version_id" uuid,
  "pwn_notice_id" uuid,
  "status" varchar(20) DEFAULT 'proposed' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_meetings_plan_idx"
  ON "sped_meetings" ("plan_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_meetings_tenant_status_idx"
  ON "sped_meetings" ("tenant_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_meetings_tenant_learner_idx"
  ON "sped_meetings" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_meeting_participants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "meeting_id" uuid NOT NULL REFERENCES "sped_meetings"("id"),
  "person_id" uuid,
  "display_role" varchar(40) NOT NULL,
  "required" boolean DEFAULT false NOT NULL,
  "attendance" varchar(20) DEFAULT 'invited' NOT NULL,
  "written_input_document_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_meeting_participants_meeting_idx"
  ON "sped_meeting_participants" ("meeting_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_meeting_participants_tenant_person_idx"
  ON "sped_meeting_participants" ("tenant_id", "person_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_excusals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "meeting_id" uuid NOT NULL REFERENCES "sped_meetings"("id"),
  "participant_id" uuid NOT NULL REFERENCES "sped_meeting_participants"("id"),
  "role" varchar(40) NOT NULL,
  "area_discussed" boolean NOT NULL,
  "parent_agreement_document_id" uuid,
  "parent_consent_id" uuid,
  "written_input_document_id" uuid,
  "state" varchar(20) DEFAULT 'requested' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_excusals_meeting_idx"
  ON "sped_excusals" ("meeting_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_excusals_tenant_learner_idx"
  ON "sped_excusals" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_parent_participation_attempts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "meeting_id" uuid,
  "method" varchar(20) NOT NULL,
  "attempted_at" timestamp with time zone NOT NULL,
  "outcome" varchar(20) NOT NULL,
  "detail" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_parent_attempts_tenant_learner_idx"
  ON "sped_parent_participation_attempts" ("tenant_id", "learner_id", "attempted_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_parent_attempts_meeting_idx"
  ON "sped_parent_participation_attempts" ("meeting_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_notices" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid,
  "notice_type" varchar(40) NOT NULL,
  "meeting_id" uuid,
  "language" varchar(30) DEFAULT 'en' NOT NULL,
  "translation" varchar(30) DEFAULT 'not_required' NOT NULL,
  "delivery_state" varchar(20) DEFAULT 'draft' NOT NULL,
  "issued_by" uuid,
  "issued_at" timestamp with time zone,
  "delivered_at" timestamp with time zone,
  "viewed_at" timestamp with time zone,
  "delivery_method" varchar(60),
  "delivery_receipt_id" uuid,
  "document_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_notices_tenant_learner_idx"
  ON "sped_notices" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_notices_delivery_idx"
  ON "sped_notices" ("tenant_id", "delivery_state");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_prior_written_notices" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "notice_id" uuid NOT NULL REFERENCES "sped_notices"("id"),
  "plan_id" uuid,
  "linked_version_id" uuid,
  "linked_recommendation_id" uuid,
  "action_kind" varchar(12) NOT NULL,
  "action_description" text NOT NULL,
  "explanation" text NOT NULL,
  "evidence_relied_upon" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "procedural_safeguards_statement" text NOT NULL,
  "assistance_resources" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "options_considered" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "other_relevant_factors" text,
  "effective_date" date,
  "issuing_agency" varchar(200) NOT NULL,
  "language" varchar(30) DEFAULT 'en' NOT NULL,
  "translation_state" varchar(30),
  "translation_reviewer_id" uuid,
  "narrative_text" text,
  "narrative_provenance" varchar(20),
  "narrative_drafted_at" timestamp with time zone,
  "author_id" uuid NOT NULL,
  "reviewer_id" uuid,
  "reviewer_countersigned_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_pwn_notice_idx"
  ON "sped_prior_written_notices" ("notice_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_pwn_tenant_learner_idx"
  ON "sped_prior_written_notices" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_consents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid,
  "version_id" uuid,
  "kind" varchar(30) NOT NULL,
  "state" varchar(20) DEFAULT 'pending' NOT NULL,
  "consent_text" text NOT NULL,
  "requested_at" timestamp with time zone NOT NULL,
  "requested_by" uuid NOT NULL,
  "decided_by_person_id" uuid,
  "decided_at" timestamp with time zone,
  "decision_method" varchar(60),
  "language" varchar(30) DEFAULT 'en' NOT NULL,
  "revoked_at" timestamp with time zone,
  "revocation_reason" text,
  "linked_signature_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_consents_tenant_learner_idx"
  ON "sped_consents" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_consents_state_idx"
  ON "sped_consents" ("tenant_id", "state");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_signatures" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "version_hash" varchar(80) NOT NULL,
  "signer_person_id" uuid NOT NULL,
  "signer_role" varchar(40) NOT NULL,
  "authority_basis" varchar(200) NOT NULL,
  "intent" varchar(20) NOT NULL,
  "consent_establishing" boolean DEFAULT false NOT NULL,
  "signed_text" text NOT NULL,
  "signature_kind" varchar(20) NOT NULL,
  "typed_name" varchar(200),
  "drawn_signature_document_id" uuid,
  "external_envelope_id" varchar(160),
  "signed_at" timestamp with time zone NOT NULL,
  "ip_hash" varchar(80),
  "user_agent_hash" varchar(80),
  "step_up_verified" boolean DEFAULT false NOT NULL,
  "delivery_evidence_id" uuid,
  "validity" varchar(10) DEFAULT 'valid' NOT NULL,
  "voided_reason" text,
  "voided_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_signatures_version_idx"
  ON "sped_signatures" ("version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_signatures_tenant_learner_idx"
  ON "sped_signatures" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_signatures_signer_idx"
  ON "sped_signatures" ("tenant_id", "signer_person_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_team_memberships" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "person_id" uuid NOT NULL,
  "role" varchar(40) NOT NULL,
  "relationship_basis" varchar(200) NOT NULL,
  "can_review" boolean DEFAULT false NOT NULL,
  "can_approve" boolean DEFAULT false NOT NULL,
  "can_consent" boolean DEFAULT false NOT NULL,
  "signature_required" boolean DEFAULT false NOT NULL,
  "advisory" boolean DEFAULT false NOT NULL,
  "expires_at" timestamp with time zone,
  "state" varchar(20) DEFAULT 'active' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_team_memberships_plan_idx"
  ON "sped_team_memberships" ("plan_id", "state");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_team_memberships_person_idx"
  ON "sped_team_memberships" ("tenant_id", "person_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_implementation_responsibilities" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "person_id" uuid NOT NULL,
  "staff_role" varchar(80) NOT NULL,
  "subject_kind" varchar(40) NOT NULL,
  "subject_id" uuid NOT NULL,
  "subject_summary" text NOT NULL,
  "class_context" varchar(200),
  "acknowledged_at" timestamp with time zone,
  "acknowledgement_note" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_impl_responsibilities_version_idx"
  ON "sped_implementation_responsibilities" ("version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_impl_responsibilities_person_idx"
  ON "sped_implementation_responsibilities" ("tenant_id", "person_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_recommendations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "base_version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "base_version_hash" varchar(80) NOT NULL,
  "origin" varchar(30) NOT NULL,
  "origin_agent_turn_id" uuid,
  "title" text NOT NULL,
  "rationale" text NOT NULL,
  "reason_codes" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "sufficiency" text NOT NULL,
  "materiality" varchar(10) NOT NULL,
  "patches" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "required_chain" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "impact" text NOT NULL,
  "expires_at" timestamp with time zone,
  "state" varchar(20) DEFAULT 'open' NOT NULL,
  "idempotency_key" varchar(160) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_recommendations_idem_uq"
  ON "sped_recommendations" ("tenant_id", "idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_recommendations_plan_idx"
  ON "sped_recommendations" ("plan_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_recommendations_state_idx"
  ON "sped_recommendations" ("tenant_id", "state");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_recommendations_tenant_learner_idx"
  ON "sped_recommendations" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_recommendation_decisions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "recommendation_id" uuid NOT NULL REFERENCES "sped_recommendations"("id"),
  "outcome" varchar(20) NOT NULL,
  "decided_by" uuid NOT NULL,
  "decided_by_role" varchar(40) NOT NULL,
  "authority_basis" varchar(200) NOT NULL,
  "reason" text NOT NULL,
  "modified_patches" jsonb,
  "decided_at" timestamp with time zone NOT NULL,
  "apply_saga_id" uuid,
  "resulting_version_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL,
  "source_system" varchar(80),
  "source_table" varchar(120),
  "source_id" varchar(160),
  "migration_run_id" uuid,
  "source_digest" varchar(80)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_rec_decisions_recommendation_idx"
  ON "sped_recommendation_decisions" ("recommendation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_rec_decisions_tenant_learner_idx"
  ON "sped_recommendation_decisions" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_apply_sagas" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "recommendation_id" uuid NOT NULL REFERENCES "sped_recommendations"("id"),
  "decision_id" uuid NOT NULL REFERENCES "sped_recommendation_decisions"("id"),
  "state" varchar(20) DEFAULT 'pending' NOT NULL,
  "steps" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "current_step" varchar(80),
  "started_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "failed_at" timestamp with time zone,
  "error" text,
  "compensated_at" timestamp with time zone,
  "compensation_error" text,
  "resulting_version_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'operational_aggregate' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'operational_retention' NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_apply_sagas_state_idx"
  ON "sped_apply_sagas" ("tenant_id", "state");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_apply_sagas_recommendation_idx"
  ON "sped_apply_sagas" ("recommendation_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_compliance_packs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid,
  "jurisdiction" varchar(40) NOT NULL,
  "layer" varchar(30) NOT NULL,
  "version" varchar(40) NOT NULL,
  "state" varchar(20) DEFAULT 'draft' NOT NULL,
  "approved_by" uuid,
  "approved_at" timestamp with time zone,
  "source_authority" text NOT NULL,
  "effective_start" date,
  "effective_end" date,
  "rules" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "forms" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "legal_review" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'operational_aggregate' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'operational_retention' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_compliance_packs_version_uq"
  ON "sped_compliance_packs" ("tenant_id", "jurisdiction", "layer", "version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_compliance_packs_state_idx"
  ON "sped_compliance_packs" ("tenant_id", "state");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_compliance_results" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid,
  "compliance_pack_id" uuid NOT NULL REFERENCES "sped_compliance_packs"("id"),
  "compliance_pack_version" varchar(40) NOT NULL,
  "rule_id" varchar(120) NOT NULL,
  "rule_layer" varchar(30) NOT NULL,
  "severity" varchar(12) NOT NULL,
  "passed" boolean NOT NULL,
  "finding" text,
  "evaluated_at" timestamp with time zone NOT NULL,
  "remediation_task_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'operational_aggregate' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'operational_retention' NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_compliance_results_plan_idx"
  ON "sped_compliance_results" ("plan_id", "evaluated_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_compliance_results_severity_idx"
  ON "sped_compliance_results" ("tenant_id", "severity", "passed");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_tasks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid,
  "school_id" uuid,
  "learner_id" uuid,
  "plan_id" uuid,
  "kind" varchar(60) NOT NULL,
  "title" text NOT NULL,
  "description" text,
  "deep_link" text NOT NULL,
  "assignee_id" uuid,
  "assignee_role" varchar(40),
  "due_at" timestamp with time zone,
  "state" varchar(20) DEFAULT 'open' NOT NULL,
  "completed_at" timestamp with time zone,
  "completed_by" uuid,
  "dedupe_key" varchar(200) NOT NULL,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'operational_aggregate' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'operational_retention' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_tasks_dedupe_uq"
  ON "sped_tasks" ("tenant_id", "dedupe_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_tasks_state_idx"
  ON "sped_tasks" ("tenant_id", "state", "due_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_tasks_assignee_idx"
  ON "sped_tasks" ("tenant_id", "assignee_id", "state");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_tasks_learner_idx"
  ON "sped_tasks" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_agent_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid,
  "audience" varchar(40) NOT NULL,
  "mode" varchar(40) NOT NULL,
  "language" varchar(30),
  "state" varchar(20) DEFAULT 'active' NOT NULL,
  "closed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'operational_aggregate' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'operational_retention' NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_agent_sessions_tenant_learner_idx"
  ON "sped_agent_sessions" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_agent_sessions_creator_idx"
  ON "sped_agent_sessions" ("tenant_id", "created_by");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_agent_turns" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "sped_agent_sessions"("id"),
  "request_key" varchar(160) NOT NULL,
  "envelope" jsonb NOT NULL,
  "input" text NOT NULL,
  "mode" varchar(40) NOT NULL,
  "audience" varchar(40) NOT NULL,
  "state" varchar(30) NOT NULL,
  "action" varchar(40) NOT NULL,
  "cited_evidence_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "tool_receipts" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "reason_codes" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "explanation" text NOT NULL,
  "refusal_code" varchar(40),
  "policy_verdicts" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_artifacts" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "deterministic_fallback" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "superseded_by_id" uuid,
  "correction_of_id" uuid,
  "correction_reason" text,
  "data_classification" varchar(40) DEFAULT 'operational_aggregate' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'operational_retention' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_agent_turns_request_key_uq"
  ON "sped_agent_turns" ("session_id", "request_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_agent_turns_session_idx"
  ON "sped_agent_turns" ("session_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_agent_turns_tenant_learner_idx"
  ON "sped_agent_turns" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_agent_turns_state_idx"
  ON "sped_agent_turns" ("tenant_id", "state");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_outbox" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "event_type" varchar(120) NOT NULL,
  "envelope" jsonb NOT NULL,
  "correlation_id" uuid,
  "causation_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "published_at" timestamp with time zone,
  "attempts" integer DEFAULT 0 NOT NULL,
  "next_attempt_at" timestamp with time zone,
  "dead_lettered_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_outbox_publish_idx"
  ON "sped_outbox" ("published_at", "next_attempt_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_outbox_tenant_idx"
  ON "sped_outbox" ("tenant_id", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_event_consumers" (
  "consumer" text NOT NULL,
  "event_id" text NOT NULL,
  "processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_event_consumers_uq"
  ON "sped_event_consumers" ("consumer", "event_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_id_mappings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "source_system" varchar(80) NOT NULL,
  "source_table" varchar(120) NOT NULL,
  "source_id" varchar(160) NOT NULL,
  "canonical_table" varchar(120) NOT NULL,
  "canonical_id" uuid NOT NULL,
  "migration_run_id" uuid,
  "source_digest" varchar(80),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_id_mappings_source_uq"
  ON "sped_id_mappings" ("tenant_id", "source_system", "source_table", "source_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_id_mappings_canonical_idx"
  ON "sped_id_mappings" ("canonical_table", "canonical_id");
