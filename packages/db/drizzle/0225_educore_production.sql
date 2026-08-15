-- AIVO EduCore open-weight production — base-model registry extension,
-- bake-off/selection domain, artifact lineage, stage receipts, deployment
-- qualification and the routing-policy plane.
--
-- Truth rules (docs/aivo-educore-production/, vocabularies frozen in
-- @aivo/aivo-intelligence-contracts src/educore-production.ts):
--   * "Open weight" never means "approved": a candidate reaches
--     approved_base only through a dated human decision over captured
--     terms, a security review and a compatibility report. Terms are
--     tri-state and UNVERIFIED FAILS CLOSED exactly like prohibited —
--     metadata_verified defaults false, terms_typed absent means nothing
--     was verified.
--   * Snapshots, decision history, security reviews, compatibility
--     reports, events, comparison reports, selection decisions, stage
--     receipts and qualifications are INSERT-ONLY evidence: corrections
--     are new rows; a re-acquisition producing different bytes is a NEW
--     snapshot, never an update.
--   * Digests are content-addressed sha256:<hex> (char(71)); absent is
--     absent — a NULL digest means "not captured", never a placeholder.
--   * Two-person rules are DB-level CHECKs this time: an approval names a
--     distinct second human (base_model_decision_history), and no model
--     selection is signed by one person (model_selection_decisions).
--   * Decisions bind digests SEEN (snapshot weights, terms, security
--     review, compatibility report, evaluation report), not rows.
--   * The legacy status vocabulary (candidate|evaluating|approved|
--     rejected) is a strict subset of BASE_MODEL_APPROVAL_STATES; this
--     migration widens the column and maps approved -> approved_base
--     (per the contract header, educore-production.ts:51-57).
ALTER TABLE "base_model_registry"
  ADD COLUMN IF NOT EXISTS "provider" varchar(32),
  ADD COLUMN IF NOT EXISTS "immutable_revision" varchar(128),
  ADD COLUMN IF NOT EXISTS "architecture_family" varchar(32),
  ADD COLUMN IF NOT EXISTS "model_type" varchar(32),
  ADD COLUMN IF NOT EXISTS "parameter_count_m" integer,
  ADD COLUMN IF NOT EXISTS "active_parameter_count_m" integer,
  ADD COLUMN IF NOT EXISTS "context_length" integer,
  ADD COLUMN IF NOT EXISTS "tokenizer_ref" text,
  ADD COLUMN IF NOT EXISTS "tokenizer_digest" char(71),
  ADD COLUMN IF NOT EXISTS "config_digest" char(71),
  ADD COLUMN IF NOT EXISTS "model_card_digest" char(71),
  ADD COLUMN IF NOT EXISTS "license_text_digest" char(71),
  ADD COLUMN IF NOT EXISTS "aup_digest" char(71),
  ADD COLUMN IF NOT EXISTS "terms_typed" jsonb,
  ADD COLUMN IF NOT EXISTS "metadata_verified" boolean DEFAULT false NOT NULL,
  ADD COLUMN IF NOT EXISTS "approval_expires_on" date,
  ADD COLUMN IF NOT EXISTS "revoked_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "revoked_by" uuid REFERENCES "users"("id"),
  ADD COLUMN IF NOT EXISTS "revoke_reason" text;
--> statement-breakpoint
-- Widen status for the extended vocabulary (BASE_MODEL_APPROVAL_STATES:
-- longest value 'commercially_blocked' = 20 chars > legacy varchar(16)).
ALTER TABLE "base_model_registry"
  ALTER COLUMN "status" TYPE varchar(24);
--> statement-breakpoint
-- Legacy 'approved' maps to 'approved_base' (contract-stated migration);
-- rows created after this migration use the extended vocabulary directly.
UPDATE "base_model_registry"
  SET "status" = 'approved_base'
  WHERE "status" = 'approved';
--> statement-breakpoint
-- Immutable snapshot of exactly what was acquired for one candidate
-- revision. Written once by the acquisition tooling (captured_by is a tool
-- identity, never a human approval); different bytes = new row.
CREATE TABLE IF NOT EXISTS "base_model_snapshots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "candidate_id" uuid NOT NULL REFERENCES "base_model_registry"("id") ON DELETE CASCADE,
  "immutable_revision" varchar(128) NOT NULL,
  "weights_digest" char(71) NOT NULL,
  "tokenizer_digest" char(71) NOT NULL,
  "config_digest" char(71) NOT NULL,
  "model_card_digest" char(71) NOT NULL,
  "license_text_digest" char(71) NOT NULL,
  "aup_digest" char(71),
  "file_manifest" jsonb NOT NULL,
  "captured_at" timestamp with time zone DEFAULT now() NOT NULL,
  "captured_by" text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "base_model_snapshots_candidate_weights_uq"
  ON "base_model_snapshots" ("candidate_id", "weights_digest");
--> statement-breakpoint
-- Insert-only decision history (BASE_MODEL_DECISIONS: approved | rejected |
-- commercially_blocked | revoked). The candidate row's status is derived;
-- THIS is the record. An approval binds the digests the decider saw, and
-- the two-person rule is enforced HERE, in the database.
CREATE TABLE IF NOT EXISTS "base_model_decision_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "candidate_id" uuid NOT NULL REFERENCES "base_model_registry"("id") ON DELETE CASCADE,
  "decision" varchar(24) NOT NULL,
  "decided_by" uuid NOT NULL REFERENCES "users"("id"),
  "second_approver" uuid REFERENCES "users"("id"),
  "decided_at" timestamp with time zone DEFAULT now() NOT NULL,
  "approval_expires_on" date,
  "snapshot_weights_digest_seen" char(71) NOT NULL,
  "terms_digest_seen" char(71) NOT NULL,
  "security_review_digest_seen" char(71),
  "compatibility_report_digest_seen" char(71),
  "evaluation_report_digest_seen" char(71),
  "reason" text NOT NULL,
  -- Two-person rule at the DB level: 'approved' requires a second human…
  CONSTRAINT "base_model_decision_second_approver_ck"
    CHECK ("decision" <> 'approved' OR "second_approver" IS NOT NULL),
  -- …and that human is a DIFFERENT person.
  CONSTRAINT "base_model_decision_two_person_ck"
    CHECK ("decision" <> 'approved' OR "decided_by" <> "second_approver")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "base_model_decision_history_candidate_idx"
  ON "base_model_decision_history" ("candidate_id", "decided_at");
--> statement-breakpoint
-- Security review of one acquired snapshot (SECURITY_REVIEW_VERDICTS:
-- pass | fail | needs_isolation; WEIGHT_FORMATS: safetensors |
-- other_reviewed). remote_code_review is mandatory when
-- trust_remote_code_required — enforced in the owning service; NULL here
-- means "no review recorded", which fails closed.
CREATE TABLE IF NOT EXISTS "base_model_security_reviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "candidate_id" uuid NOT NULL REFERENCES "base_model_registry"("id") ON DELETE CASCADE,
  "snapshot_id" uuid NOT NULL REFERENCES "base_model_snapshots"("id"),
  "trust_remote_code_required" boolean DEFAULT false NOT NULL,
  "remote_code_review" jsonb,
  "weight_format" varchar(24) NOT NULL,
  "malware_scan_status" varchar(16) NOT NULL,
  "findings" jsonb NOT NULL,
  "verdict" varchar(16) NOT NULL,
  "reviewed_by" uuid NOT NULL REFERENCES "users"("id"),
  "reviewed_at" timestamp with time zone DEFAULT now() NOT NULL,
  "report_digest" char(71) NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "base_model_security_reviews_candidate_idx"
  ON "base_model_security_reviews" ("candidate_id");
--> statement-breakpoint
-- Compatibility report: the reviewed architecture adapter that loaded this
-- snapshot (ARCHITECTURE_FAMILIES — no generic adapter by design), full
-- report document, pass|fail verdict, content-addressed.
CREATE TABLE IF NOT EXISTS "base_model_compatibility_reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "candidate_id" uuid NOT NULL REFERENCES "base_model_registry"("id") ON DELETE CASCADE,
  "snapshot_id" uuid NOT NULL REFERENCES "base_model_snapshots"("id"),
  "architecture_family" varchar(32) NOT NULL,
  "report" jsonb NOT NULL,
  "verdict" varchar(8) NOT NULL,
  "generated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "report_digest" char(71) NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "base_model_compatibility_reports_candidate_idx"
  ON "base_model_compatibility_reports" ("candidate_id");
--> statement-breakpoint
-- Append-only state-transition audit for candidates, mirroring
-- training_campaign_events (BASE_MODEL_APPROVAL_STATES vocabulary).
CREATE TABLE IF NOT EXISTS "base_model_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "candidate_id" uuid NOT NULL REFERENCES "base_model_registry"("id") ON DELETE CASCADE,
  "from_state" varchar(24),
  "to_state" varchar(24) NOT NULL,
  "actor" varchar(160) NOT NULL,
  "reason" text,
  "details" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "base_model_events_candidate_idx"
  ON "base_model_events" ("candidate_id", "created_at");
--> statement-breakpoint
-- One bake-off across candidates (BAKEOFF_STAGES screening|finalist;
-- BAKEOFF_STATUSES draft|running|completed|cancelled). hard_gate_results
-- NULL means "not yet evaluated" — did_not_run DISQUALIFIES like fail.
CREATE TABLE IF NOT EXISTS "candidate_bakeoffs" (
  "bakeoff_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "stage" varchar(16) NOT NULL,
  "status" varchar(16) DEFAULT 'draft' NOT NULL,
  "suite_version" varchar(64) NOT NULL,
  "corpus_digest" char(71) NOT NULL,
  "recipe_id" varchar(32) NOT NULL,
  "recipe_version" varchar(32) NOT NULL,
  "gpu_profile_id" varchar(32) NOT NULL,
  "candidate_ids" jsonb NOT NULL,
  "hard_gate_results" jsonb,
  "started_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "created_by" uuid NOT NULL REFERENCES "users"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "candidate_bakeoffs_status_idx"
  ON "candidate_bakeoffs" ("status", "stage");
--> statement-breakpoint
-- Comparison report across one bake-off's candidates. A disqualified
-- candidate appears ONLY in the report's disqualified rows — it has no
-- dimension scores, so no aggregate can hide a gate failure. Insert-only,
-- content-addressed (unique report_digest).
CREATE TABLE IF NOT EXISTS "bakeoff_comparison_reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "bakeoff_id" uuid NOT NULL REFERENCES "candidate_bakeoffs"("bakeoff_id") ON DELETE CASCADE,
  "report" jsonb NOT NULL,
  "report_digest" char(71) NOT NULL,
  "generated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "bakeoff_comparison_reports_digest_uq"
  ON "bakeoff_comparison_reports" ("report_digest");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "bakeoff_comparison_reports_bakeoff_idx"
  ON "bakeoff_comparison_reports" ("bakeoff_id");
--> statement-breakpoint
-- The human model-selection decision, binding the comparison report digest
-- the deciders saw and the rationale they signed. Two-person rule is a
-- DB-level CHECK; second_approver is NOT NULL — no single-person selection.
CREATE TABLE IF NOT EXISTS "model_selection_decisions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "bakeoff_id" uuid NOT NULL REFERENCES "candidate_bakeoffs"("bakeoff_id") ON DELETE CASCADE,
  "comparison_report_digest" char(71) NOT NULL,
  "recommended_candidate_id" uuid,
  "selected_candidate_id" uuid NOT NULL REFERENCES "base_model_registry"("id"),
  "selected_by" uuid NOT NULL REFERENCES "users"("id"),
  "second_approver" uuid NOT NULL REFERENCES "users"("id"),
  "decided_at" timestamp with time zone DEFAULT now() NOT NULL,
  "rationale_ref" text NOT NULL,
  "rejected_candidates" jsonb NOT NULL,
  CONSTRAINT "model_selection_decisions_two_person_ck"
    CHECK ("selected_by" <> "second_approver")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "model_selection_decisions_bakeoff_idx"
  ON "model_selection_decisions" ("bakeoff_id");
--> statement-breakpoint
-- Registered AIVO EduCore artifacts (ARTIFACT_KINDS base_plus_adapter |
-- merged_full | quantized | evaluation_report). Weights live in
-- content-addressed object storage (storage_uri, never a git path); the
-- lineage jsonb must validate complete (validateAivoModelLineage — unknown
-- lineage is not deployable). NULL digests mean "not captured", never a
-- placeholder. Retirement (ARTIFACT_RETIREMENT_STATES active | retired |
-- revoked) is recorded in place with reason + timestamp.
CREATE TABLE IF NOT EXISTS "aivo_model_artifacts" (
  "artifact_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "family_member" varchar(32) NOT NULL,
  "model_version" varchar(64) NOT NULL,
  "artifact_kind" varchar(24) NOT NULL,
  "artifact_digest" char(71) NOT NULL,
  "bundle_digest" char(71),
  "adapter_digest" char(71),
  "tokenizer_digest" char(71),
  "quantization" jsonb,
  "lineage" jsonb NOT NULL,
  "model_card_digest" char(71),
  "storage_uri" text NOT NULL,
  "size_bytes" bigint,
  "sbom_digest" char(71),
  "signature_ref" text,
  "registered_at" timestamp with time zone DEFAULT now() NOT NULL,
  "retirement_state" varchar(16) DEFAULT 'active' NOT NULL,
  "retirement_reason" text,
  "retired_at" timestamp with time zone,
  "created_by" uuid NOT NULL REFERENCES "users"("id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "aivo_model_artifacts_digest_uq"
  ON "aivo_model_artifacts" ("artifact_digest");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "aivo_model_artifacts_family_version_uq"
  ON "aivo_model_artifacts" ("family_member", "model_version");
--> statement-breakpoint
-- Receipt for ONE stage of a production campaign (TRAINING_STAGE_KINDS;
-- STAGE_OUTCOMES completed | failed | cancelled). The terminal campaign
-- receipt chains these — a stage without a receipt did not happen.
CREATE TABLE IF NOT EXISTS "training_stage_receipts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaign_id" uuid NOT NULL REFERENCES "training_campaigns"("id") ON DELETE CASCADE,
  "stage_index" integer NOT NULL,
  "stage_kind" varchar(32) NOT NULL,
  "receipt" jsonb NOT NULL,
  "receipt_digest" char(71) NOT NULL,
  "outcome" varchar(16) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "training_stage_receipts_campaign_stage_uq"
  ON "training_stage_receipts" ("campaign_id", "stage_index");
--> statement-breakpoint
-- Per-artifact deployment qualification the promotion ladder consumes.
-- per_tutor_verdicts carries exactly the 14 tutor keys (a missing tutor is
-- blocking, never neutral); the IEP Agent verdict is separate and never a
-- 15th tutor; qualified_stage_ceiling is a DEPLOYMENT_STAGES value.
CREATE TABLE IF NOT EXISTS "deployment_qualifications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "artifact_digest" char(71) NOT NULL,
  "scorecard_digest" char(71) NOT NULL,
  "per_tutor_verdicts" jsonb NOT NULL,
  "iep_agent_verdict" varchar(16) NOT NULL,
  "hard_gate_failures" jsonb NOT NULL,
  "qualified_stage_ceiling" varchar(16) NOT NULL,
  "decided_by" uuid NOT NULL REFERENCES "users"("id"),
  "second_approver" uuid REFERENCES "users"("id"),
  "decided_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "deployment_qualifications_uq"
  ON "deployment_qualifications" ("artifact_digest", "scorecard_digest");
--> statement-breakpoint
-- Versioned routing policies (ROUTING_POLICY_STATES draft | applied |
-- superseded), immutable once applied — supersession is a new row. Rules
-- validate against the closed predicate-attribute allowlist (sensitive
-- attributes are unrepresentable; unknown attributes fail closed) and
-- every fallback chain must end deterministic.
CREATE TABLE IF NOT EXISTS "model_routing_policies" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "policy_version" varchar(16) NOT NULL,
  "state" varchar(16) DEFAULT 'draft' NOT NULL,
  "rules" jsonb NOT NULL,
  "drafted_by" uuid NOT NULL REFERENCES "users"("id"),
  "drafted_at" timestamp with time zone DEFAULT now() NOT NULL,
  "applied_by" uuid REFERENCES "users"("id"),
  "applied_at" timestamp with time zone,
  "superseded_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "model_routing_policies_version_uq"
  ON "model_routing_policies" ("policy_version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "model_routing_policies_state_idx"
  ON "model_routing_policies" ("state");
