-- Shadow model estimates (CC-32 aivo-kt / CC-33 aivo-policy — SHARED migration).
--
-- ================================================================================
-- SECTION CC-32 (aivo-kt shadow estimates) — BEGIN
-- ================================================================================
-- Truth rules (docs/aivo-model-program/KT_RUNBOOK.md, KT_POLICY_DATA_CONTRACT.md):
--   * Shadow-only models PROPOSE. mastery-svc (BKT/DKT) remains the only
--     writer of learner_skill_mastery; brain-svc the only writer of
--     brain_states. A shadow estimate is a VERSIONED PROVENANCE RECORD the
--     deterministic owner receives and may ignore — it is never mastery.
--   * shadow_model_estimates — one row per estimate the owner adjudicated:
--     model id (closed: aivo-kt | aivo-policy), model version, artifact +
--     bundle digests, feature-schema version, skill-graph version, training
--     release id + manifest digest + receipt digest, the content-addressed
--     input window hash, the prediction timestamp (window_until — every
--     window event is strictly before it), the estimate and its
--     uncertainty, the stage (closed: offline | shadow — a traffic stage is
--     unrepresentable), served_by (always 'deterministic'), the OWNER's
--     disposition (ignored | compared | recorded) and a comparison against
--     the owner's current posterior. The replay key
--     (learner, skill, artifact, window hash) is UNIQUE: the same window
--     under the same artifact is one row (shadow replay reproducibility).
--   * Facts are immutable in place: the only UPDATE the append-only
--     trigger admits sets withdrawn_at / withdrawn_reason (rollback /
--     retraining lineage). DELETE is admitted (deletion lineage: erasure
--     of a learner's rows).
--   * Content guard: no JSON column may carry a window, events, history,
--     free text or an identifier key (numbers, codes and digests only).
--   * STRUCTURAL no-write path: shadow_model_version_guard() refuses, at
--     the database, any learner_skill_mastery / mastery_observations row
--     whose model_version or calibration_version is attributed to a shadow
--     model ('aivo-kt…' / 'aivo-policy…'). The owner's BKT/DKT write paths
--     ('bkt-v1', 'dkt-v1', …) are untouched.
--   * Role aivo_kt_shadow_writer (NOLOGIN, defence in depth like 0005
--     audit_writer): INSERT/SELECT/DELETE on shadow_model_estimates only,
--     SELECT on the two canonical tables, never INSERT/UPDATE/DELETE there.
-- Additive and backwards compatible: no existing column changes; the
-- guard triggers only refuse rows nothing writes today.

CREATE TABLE IF NOT EXISTS "shadow_model_estimates" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "skill_id" text NOT NULL,
  "subject" text,
  -- aivo-kt | aivo-policy (closed)
  "model_id" varchar(32) NOT NULL,
  "model_version" varchar(64) NOT NULL,
  "model_kind" varchar(32),
  "artifact_digest" char(71) NOT NULL,
  "bundle_digest" char(71),
  "feature_schema_version" varchar(64) NOT NULL,
  "skill_graph_version" text NOT NULL,
  "training_release_id" varchar(200),
  "training_release_manifest_digest" char(71),
  "training_receipt_digest" char(71),
  -- mastery_estimate | action_ranking (closed)
  "estimate_kind" varchar(32) DEFAULT 'mastery_estimate' NOT NULL,
  "window_ref" varchar(80),
  "input_window_hash" char(71) NOT NULL,
  "window_event_count" integer DEFAULT 0 NOT NULL,
  "query_skill_history_count" integer,
  "prediction_index" integer,
  "window_until" timestamp NOT NULL,
  "estimate_p" double precision,
  "uncertainty" double precision,
  "estimate" jsonb DEFAULT '{}'::jsonb NOT NULL,
  -- offline | shadow (closed; never canary / production)
  "stage" varchar(16) NOT NULL,
  "served_by" varchar(16) DEFAULT 'deterministic' NOT NULL,
  -- ignored | compared | recorded — the owner's decision
  "owner_disposition" varchar(16) NOT NULL,
  "comparison" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "provenance" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "reason_codes" jsonb DEFAULT '[]'::jsonb NOT NULL,
  -- estimated | abstained | error
  "outcome" varchar(16) NOT NULL,
  "produced_at" timestamp NOT NULL,
  "recorded_at" timestamp DEFAULT now() NOT NULL,
  "withdrawn_at" timestamp,
  "withdrawn_reason" varchar(64),
  CONSTRAINT "shadow_model_estimates_model_id_ck"
    CHECK ("model_id" IN ('aivo-kt', 'aivo-policy')),
  CONSTRAINT "shadow_model_estimates_estimate_kind_ck"
    CHECK ("estimate_kind" IN ('mastery_estimate', 'action_ranking')),
  CONSTRAINT "shadow_model_estimates_stage_ck"
    CHECK ("stage" IN ('offline', 'shadow')),
  CONSTRAINT "shadow_model_estimates_served_by_ck"
    CHECK ("served_by" = 'deterministic'),
  CONSTRAINT "shadow_model_estimates_disposition_ck"
    CHECK ("owner_disposition" IN ('ignored', 'compared', 'recorded')),
  CONSTRAINT "shadow_model_estimates_outcome_ck"
    CHECK ("outcome" IN ('estimated', 'abstained', 'error')),
  CONSTRAINT "shadow_model_estimates_digest_ck"
    CHECK ("artifact_digest" ~ '^sha256:[0-9a-f]{64}$'
       AND "input_window_hash" ~ '^sha256:[0-9a-f]{64}$'
       AND ("bundle_digest" IS NULL OR "bundle_digest" ~ '^sha256:[0-9a-f]{64}$')
       AND ("training_release_manifest_digest" IS NULL
            OR "training_release_manifest_digest" ~ '^sha256:[0-9a-f]{64}$')
       AND ("training_receipt_digest" IS NULL OR "training_receipt_digest" ~ '^sha256:[0-9a-f]{64}$')),
  CONSTRAINT "shadow_model_estimates_estimate_range_ck"
    CHECK (("estimate_p" IS NULL OR ("estimate_p" >= 0 AND "estimate_p" <= 1))
       AND ("uncertainty" IS NULL OR ("uncertainty" >= 0 AND "uncertainty" <= 1))
       AND "window_event_count" >= 0),
  CONSTRAINT "shadow_model_estimates_estimated_ck"
    CHECK ("outcome" <> 'estimated' OR "estimate_p" IS NOT NULL),
  CONSTRAINT "shadow_model_estimates_withdrawn_ck"
    CHECK (("withdrawn_at" IS NULL) = ("withdrawn_reason" IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_shadow_model_estimate_replay"
  ON "shadow_model_estimates" ("learner_id", "skill_id", "artifact_digest", "input_window_hash");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "shadow_model_estimates_learner_idx"
  ON "shadow_model_estimates" ("learner_id", "recorded_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "shadow_model_estimates_tenant_idx"
  ON "shadow_model_estimates" ("tenant_id", "recorded_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "shadow_model_estimates_artifact_idx"
  ON "shadow_model_estimates" ("model_id", "artifact_digest", "withdrawn_at");
--> statement-breakpoint
-- Content guard: no JSON column may carry a window, events, text or an identifier.
CREATE OR REPLACE FUNCTION "shadow_model_estimate_has_content_key"(doc jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  k text;
  v jsonb;
BEGIN
  IF doc IS NULL THEN
    RETURN false;
  END IF;
  IF jsonb_typeof(doc) = 'object' THEN
    FOR k, v IN SELECT key, value FROM jsonb_each(doc) LOOP
      IF k IN ('history', 'events', 'window', 'observations', 'records', 'content', 'text',
               'prompt', 'response', 'answer', 'answers', 'passage', 'completion',
               'learnerId', 'learner_id', 'studentId', 'student_id', 'tenantId', 'tenant_id',
               'userId', 'user_id', 'sessionId', 'session_id', 'email', 'name',
               'learnerSurrogate', 'tenantSurrogate') THEN
        RETURN true;
      END IF;
      IF shadow_model_estimate_has_content_key(v) THEN
        RETURN true;
      END IF;
    END LOOP;
  ELSIF jsonb_typeof(doc) = 'array' THEN
    FOR v IN SELECT value FROM jsonb_array_elements(doc) LOOP
      IF shadow_model_estimate_has_content_key(v) THEN
        RETURN true;
      END IF;
    END LOOP;
  END IF;
  RETURN false;
END;
$$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'shadow_model_estimates_content_guard_ck'
      AND conrelid = '"shadow_model_estimates"'::regclass
  ) THEN
    ALTER TABLE "shadow_model_estimates"
      ADD CONSTRAINT "shadow_model_estimates_content_guard_ck"
      CHECK (NOT shadow_model_estimate_has_content_key("estimate")
         AND NOT shadow_model_estimate_has_content_key("comparison")
         AND NOT shadow_model_estimate_has_content_key("provenance")
         AND NOT shadow_model_estimate_has_content_key("reason_codes"));
  END IF;
END$$;
--> statement-breakpoint
-- Append-only facts: the only admitted UPDATE withdraws the row.
CREATE OR REPLACE FUNCTION "shadow_model_estimate_append_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
     OR NEW.learner_id IS DISTINCT FROM OLD.learner_id
     OR NEW.skill_id IS DISTINCT FROM OLD.skill_id
     OR NEW.subject IS DISTINCT FROM OLD.subject
     OR NEW.model_id IS DISTINCT FROM OLD.model_id
     OR NEW.model_version IS DISTINCT FROM OLD.model_version
     OR NEW.model_kind IS DISTINCT FROM OLD.model_kind
     OR NEW.artifact_digest IS DISTINCT FROM OLD.artifact_digest
     OR NEW.bundle_digest IS DISTINCT FROM OLD.bundle_digest
     OR NEW.feature_schema_version IS DISTINCT FROM OLD.feature_schema_version
     OR NEW.skill_graph_version IS DISTINCT FROM OLD.skill_graph_version
     OR NEW.training_release_id IS DISTINCT FROM OLD.training_release_id
     OR NEW.training_release_manifest_digest IS DISTINCT FROM OLD.training_release_manifest_digest
     OR NEW.training_receipt_digest IS DISTINCT FROM OLD.training_receipt_digest
     OR NEW.estimate_kind IS DISTINCT FROM OLD.estimate_kind
     OR NEW.window_ref IS DISTINCT FROM OLD.window_ref
     OR NEW.input_window_hash IS DISTINCT FROM OLD.input_window_hash
     OR NEW.window_event_count IS DISTINCT FROM OLD.window_event_count
     OR NEW.query_skill_history_count IS DISTINCT FROM OLD.query_skill_history_count
     OR NEW.prediction_index IS DISTINCT FROM OLD.prediction_index
     OR NEW.window_until IS DISTINCT FROM OLD.window_until
     OR NEW.estimate_p IS DISTINCT FROM OLD.estimate_p
     OR NEW.uncertainty IS DISTINCT FROM OLD.uncertainty
     OR NEW.estimate IS DISTINCT FROM OLD.estimate
     OR NEW.stage IS DISTINCT FROM OLD.stage
     OR NEW.served_by IS DISTINCT FROM OLD.served_by
     OR NEW.owner_disposition IS DISTINCT FROM OLD.owner_disposition
     OR NEW.comparison IS DISTINCT FROM OLD.comparison
     OR NEW.provenance IS DISTINCT FROM OLD.provenance
     OR NEW.reason_codes IS DISTINCT FROM OLD.reason_codes
     OR NEW.outcome IS DISTINCT FROM OLD.outcome
     OR NEW.produced_at IS DISTINCT FROM OLD.produced_at
     OR NEW.recorded_at IS DISTINCT FROM OLD.recorded_at THEN
    RAISE EXCEPTION 'shadow_model_estimates is append-only: only withdrawn_at/withdrawn_reason may change'
      USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.withdrawn_at IS NOT NULL AND NEW.withdrawn_at IS DISTINCT FROM OLD.withdrawn_at THEN
    RAISE EXCEPTION 'shadow_model_estimates: a withdrawn row cannot be re-dated or un-withdrawn'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "shadow_model_estimates_append_only_trg" ON "shadow_model_estimates";
--> statement-breakpoint
CREATE TRIGGER "shadow_model_estimates_append_only_trg"
  BEFORE UPDATE ON "shadow_model_estimates"
  FOR EACH ROW EXECUTE FUNCTION shadow_model_estimate_append_only();
--> statement-breakpoint
-- STRUCTURAL: a shadow model can never be the canonical mastery model.
CREATE OR REPLACE FUNCTION "shadow_model_version_guard"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  -- Read through jsonb so the SAME function guards tables with and without a
  -- calibration_version column (plpgsql would otherwise fail on NEW.<field>).
  row_doc jsonb := to_jsonb(NEW);
  mv text := row_doc ->> 'model_version';
  cv text := row_doc ->> 'calibration_version';
BEGIN
  IF mv IS NOT NULL AND (mv LIKE 'aivo-kt%' OR mv LIKE 'aivo-policy%') THEN
    RAISE EXCEPTION 'shadow model % cannot write canonical mastery state (%)', mv, TG_TABLE_NAME
      USING ERRCODE = 'check_violation';
  END IF;
  IF cv IS NOT NULL AND (cv LIKE 'aivo-kt%' OR cv LIKE 'aivo-policy%') THEN
    RAISE EXCEPTION 'shadow model calibration % cannot write canonical mastery state (%)', cv, TG_TABLE_NAME
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_skill_mastery_shadow_model_guard_trg" ON "learner_skill_mastery";
--> statement-breakpoint
CREATE TRIGGER "learner_skill_mastery_shadow_model_guard_trg"
  BEFORE INSERT OR UPDATE ON "learner_skill_mastery"
  FOR EACH ROW EXECUTE FUNCTION shadow_model_version_guard();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "mastery_observations_shadow_model_guard_trg" ON "mastery_observations";
--> statement-breakpoint
CREATE TRIGGER "mastery_observations_shadow_model_guard_trg"
  BEFORE INSERT OR UPDATE ON "mastery_observations"
  FOR EACH ROW EXECUTE FUNCTION shadow_model_version_guard();
--> statement-breakpoint
-- Dedicated shadow-writer role (defence in depth on top of the triggers).
-- Skipped silently if we lack permission; the role is cluster-wide.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aivo_kt_shadow_writer') THEN
    CREATE ROLE aivo_kt_shadow_writer NOLOGIN;
  END IF;
  GRANT INSERT, SELECT, DELETE ON shadow_model_estimates TO aivo_kt_shadow_writer;
  GRANT UPDATE (withdrawn_at, withdrawn_reason) ON shadow_model_estimates TO aivo_kt_shadow_writer;
  GRANT SELECT ON learner_skill_mastery, mastery_observations TO aivo_kt_shadow_writer;
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON learner_skill_mastery, mastery_observations FROM aivo_kt_shadow_writer;
  -- Brain tables: no grant of any kind (brain-svc is their only writer; the
  -- shadow writer never reads them either).
  REVOKE ALL ON brain_states FROM aivo_kt_shadow_writer;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'aivo_kt_shadow_writer role grants skipped (insufficient privilege)';
END$$;
-- ================================================================================
-- SECTION CC-32 (aivo-kt shadow estimates) — END
-- CC-33 (aivo-policy) appends its own clearly delimited section below this line;
-- the shared table above already admits model_id 'aivo-policy' / estimate_kind
-- 'action_ranking'.
-- ================================================================================

-- ================================================================================
-- SECTION CC-33 (aivo-policy shadow-only ranker) — BEGIN
-- ================================================================================
-- Truth rules (docs/aivo-model-program/POLICY_RANKER_RUNBOOK.md, KT_POLICY_DATA_CONTRACT.md §4):
--   * aivo-policy is SHADOW-ONLY. Its rows in the shared table above are
--     action RANKINGS (estimate_kind = 'action_ranking'; estimate_p = the
--     probability mass the ranker put on its own top choice), never mastery
--     estimates; served_by stays 'deterministic' (CHECK above).
--   * STRUCTURAL no-execute path: adaptive_next_action_decisions may never
--     record 'learned-ranker-active' as its selection method, nor a planner /
--     sequencer version attributed to aivo-policy; adaptive_policy_outcomes may
--     never attribute the selecting policy to aivo-policy. The learning-svc
--     seam (shadow-ranker.ts) has no write path to either table; this guard
--     makes the invariant hold at the database for EVERY writer. Activating a
--     learned ranker requires a separately approved migration that drops it.
--   * Role aivo_policy_shadow_writer (NOLOGIN, defence in depth): INSERT /
--     SELECT / DELETE + UPDATE(withdrawn_*) on shadow_model_estimates only;
--     SELECT on the two decision-log tables; never a write there.
-- Additive and backwards compatible: no existing column changes; the guard
-- triggers refuse only rows nothing writes today (the planner hard-codes
-- 'deterministic-scorer'); every statement is idempotent.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'shadow_model_estimates_policy_kind_ck'
  ) THEN
    ALTER TABLE "shadow_model_estimates"
      ADD CONSTRAINT "shadow_model_estimates_policy_kind_ck"
      CHECK ("model_id" <> 'aivo-policy' OR "estimate_kind" = 'action_ranking');
  END IF;
END$$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "shadow_model_estimates_policy_idx"
  ON "shadow_model_estimates" ("stage", "produced_at")
  WHERE "model_id" = 'aivo-policy';
--> statement-breakpoint
-- STRUCTURAL: a learned ranker can never be the recorded decision-maker.
CREATE OR REPLACE FUNCTION "adaptive_decision_shadow_only_guard"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'adaptive_next_action_decisions' THEN
    IF NEW.selection_method = 'learned-ranker-active' THEN
      RAISE EXCEPTION 'learned ranker cannot be the active selection method (shadow-only: %)', NEW.selection_method
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.planner_version LIKE 'aivo-policy%' OR NEW.sequencer_version LIKE 'aivo-policy%' THEN
      RAISE EXCEPTION 'aivo-policy cannot be recorded as the planner or sequencer of a decision'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSIF TG_TABLE_NAME = 'adaptive_policy_outcomes' THEN
    IF NEW.policy_version LIKE 'aivo-policy%' THEN
      RAISE EXCEPTION 'aivo-policy cannot be recorded as the selecting policy of an outcome'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "adaptive_next_action_decisions_shadow_only_guard_trg" ON "adaptive_next_action_decisions";
--> statement-breakpoint
CREATE TRIGGER "adaptive_next_action_decisions_shadow_only_guard_trg"
  BEFORE INSERT OR UPDATE ON "adaptive_next_action_decisions"
  FOR EACH ROW EXECUTE FUNCTION adaptive_decision_shadow_only_guard();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "adaptive_policy_outcomes_shadow_only_guard_trg" ON "adaptive_policy_outcomes";
--> statement-breakpoint
CREATE TRIGGER "adaptive_policy_outcomes_shadow_only_guard_trg"
  BEFORE INSERT OR UPDATE ON "adaptive_policy_outcomes"
  FOR EACH ROW EXECUTE FUNCTION adaptive_decision_shadow_only_guard();
--> statement-breakpoint
-- Dedicated shadow-writer role for the learning-svc seam (defence in depth).
-- Skipped silently if we lack permission; the role is cluster-wide.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aivo_policy_shadow_writer') THEN
    CREATE ROLE aivo_policy_shadow_writer NOLOGIN;
  END IF;
  GRANT INSERT, SELECT, DELETE ON shadow_model_estimates TO aivo_policy_shadow_writer;
  GRANT UPDATE (withdrawn_at, withdrawn_reason) ON shadow_model_estimates TO aivo_policy_shadow_writer;
  GRANT SELECT ON adaptive_next_action_decisions, adaptive_policy_outcomes TO aivo_policy_shadow_writer;
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON adaptive_next_action_decisions, adaptive_policy_outcomes FROM aivo_policy_shadow_writer;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'aivo_policy_shadow_writer role grants skipped (insufficient privilege)';
END$$;
-- ================================================================================
-- SECTION CC-33 (aivo-policy shadow-only ranker) — END
-- ================================================================================
