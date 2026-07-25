-- Main Brain closed loop (ADR 0011) — Phase 3/4/5/7/8/10/11/13 persistence.
--
-- 1. profile_recommendations_v2 hardening: tenant_id backfilled from the
--    authoritative learner row and made NOT NULL; school/district scope;
--    canonical lifecycle columns (finding link, base versions, dedup key,
--    cooldown, expiry, supersession, verified decision actor, applied
--    receipt, audience summaries, model/policy/prompt versions) plus a
--    status CHECK over the full lifecycle vocabulary and an open-state
--    dedup unique index.
-- 2. learner_skill_mastery: independent/supported/access-barrier counts,
--    uncertainty, mastered-independently vs mastered-with-support, and
--    calibration version. mastery_observations: support level, prompt
--    level, hints, modality, input mode, access-barrier flag.
-- 3. adaptive_mastery_evidence: profile/observed-state version stamps,
--    input mode, prompt level, latency, source surface/service.
-- 4. learner_adaptive_profiles: (learner_id, profile_version) made UNIQUE
--    (duplicates renumbered deterministically first).
-- 5. New tables: main_brain_findings, adaptive_event_outbox,
--    observation_corroborations, learner_observed_state_checkpoints,
--    notification_tasks, district_adaptive_daily, model_scorecards.

-- ── 1. profile_recommendations_v2 ───────────────────────────────────────────
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "school_id" uuid;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "district_id" text;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "teacher_summary" text;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "therapist_summary" text;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "district_category" varchar(60);
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "evidence_sufficiency" varchar(20) DEFAULT 'minimal' NOT NULL;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "severity" varchar(20) DEFAULT 'notice' NOT NULL;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "finding_id" uuid;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "base_profile_version" integer;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "base_observed_state_version" integer;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "dedup_key" varchar(160);
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "cooldown_until" timestamp;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "expires_at" timestamp;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "superseded_by" uuid;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "decided_by" uuid;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "decided_role" varchar(30);
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "decided_at" timestamp;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "applied_receipt" jsonb;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "required_recipients" jsonb DEFAULT '[]'::jsonb;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "model_version" varchar(60);
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "policy_version" varchar(60);
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "prompt_version" varchar(60);
--> statement-breakpoint
-- Backfill tenant/school scope from the authoritative learner row.
UPDATE "profile_recommendations_v2" r
SET "tenant_id" = l."tenant_id"
FROM "learners" l
WHERE r."learner_id" = l."id" AND r."tenant_id" IS NULL;
--> statement-breakpoint
UPDATE "profile_recommendations_v2" r
SET "school_id" = l."school_id"
FROM "learners" l
WHERE r."learner_id" = l."id" AND r."school_id" IS NULL;
--> statement-breakpoint
UPDATE "profile_recommendations_v2" r
SET "district_id" = l."district_id"
FROM "learners" l
WHERE r."learner_id" = l."id" AND r."district_id" IS NULL;
--> statement-breakpoint
-- Rows whose learner no longer exists cannot be tenant-scoped and cannot be
-- decided or applied; they are orphans, not evidence — remove them so the
-- NOT NULL contract holds.
DELETE FROM "profile_recommendations_v2" WHERE "tenant_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ALTER COLUMN "tenant_id" SET NOT NULL;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "profile_recommendations_v2" ADD CONSTRAINT "profile_recommendations_v2_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "profile_recommendations_v2" ADD CONSTRAINT "chk_recommendations_v2_status" CHECK ("status" IN ('CORROBORATING','READY_FOR_REVIEW','PENDING','CHANGES_REQUESTED','APPROVED','AMENDED','DECLINED','DEFERRED','EXPIRED','APPLYING','APPLIED','FAILED','SUPERSEDED','WITHDRAWN'));
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_recommendations_v2_tenant_learner_status" ON "profile_recommendations_v2" ("tenant_id","learner_id","status","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_recommendations_v2_school" ON "profile_recommendations_v2" ("tenant_id","school_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_recommendations_v2_open_dedup" ON "profile_recommendations_v2" ("learner_id","dedup_key") WHERE "dedup_key" IS NOT NULL AND "status" IN ('CORROBORATING','READY_FOR_REVIEW','PENDING','CHANGES_REQUESTED','APPROVED','AMENDED','APPLYING');
--> statement-breakpoint

-- ── 2. learner_skill_mastery / mastery_observations ─────────────────────────
ALTER TABLE "learner_skill_mastery" ADD COLUMN IF NOT EXISTS "independent_obs" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "learner_skill_mastery" ADD COLUMN IF NOT EXISTS "supported_obs" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "learner_skill_mastery" ADD COLUMN IF NOT EXISTS "access_barrier_count" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "learner_skill_mastery" ADD COLUMN IF NOT EXISTS "last_independent_at" timestamp;
--> statement-breakpoint
ALTER TABLE "learner_skill_mastery" ADD COLUMN IF NOT EXISTS "last_supported_at" timestamp;
--> statement-breakpoint
ALTER TABLE "learner_skill_mastery" ADD COLUMN IF NOT EXISTS "uncertainty" double precision;
--> statement-breakpoint
ALTER TABLE "learner_skill_mastery" ADD COLUMN IF NOT EXISTS "mastered_independently" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "learner_skill_mastery" ADD COLUMN IF NOT EXISTS "mastered_with_support" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "learner_skill_mastery" ADD COLUMN IF NOT EXISTS "calibration_version" text;
--> statement-breakpoint
ALTER TABLE "mastery_observations" ADD COLUMN IF NOT EXISTS "supported" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "mastery_observations" ADD COLUMN IF NOT EXISTS "support_level" integer;
--> statement-breakpoint
ALTER TABLE "mastery_observations" ADD COLUMN IF NOT EXISTS "prompt_level" integer;
--> statement-breakpoint
ALTER TABLE "mastery_observations" ADD COLUMN IF NOT EXISTS "hints_used" integer;
--> statement-breakpoint
ALTER TABLE "mastery_observations" ADD COLUMN IF NOT EXISTS "modality" text;
--> statement-breakpoint
ALTER TABLE "mastery_observations" ADD COLUMN IF NOT EXISTS "input_mode" text;
--> statement-breakpoint
ALTER TABLE "mastery_observations" ADD COLUMN IF NOT EXISTS "access_barrier" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- Existing supported observations are recognizable by their source tag.
UPDATE "mastery_observations" SET "supported" = true WHERE "source" = 'lesson_step_supported' AND "supported" = false;
--> statement-breakpoint

-- ── 3. adaptive_mastery_evidence version stamps ──────────────────────────────
ALTER TABLE "adaptive_mastery_evidence" ADD COLUMN IF NOT EXISTS "input_mode" text;
--> statement-breakpoint
ALTER TABLE "adaptive_mastery_evidence" ADD COLUMN IF NOT EXISTS "prompt_level" integer;
--> statement-breakpoint
ALTER TABLE "adaptive_mastery_evidence" ADD COLUMN IF NOT EXISTS "response_latency_ms" integer;
--> statement-breakpoint
ALTER TABLE "adaptive_mastery_evidence" ADD COLUMN IF NOT EXISTS "profile_version" integer;
--> statement-breakpoint
ALTER TABLE "adaptive_mastery_evidence" ADD COLUMN IF NOT EXISTS "observed_state_version" integer;
--> statement-breakpoint
ALTER TABLE "adaptive_mastery_evidence" ADD COLUMN IF NOT EXISTS "source_surface" text;
--> statement-breakpoint
ALTER TABLE "adaptive_mastery_evidence" ADD COLUMN IF NOT EXISTS "source_service" text;
--> statement-breakpoint
ALTER TABLE "adaptive_mastery_evidence" ADD COLUMN IF NOT EXISTS "model_version" text;
--> statement-breakpoint

-- ── 4. learner_adaptive_profiles unique version ─────────────────────────────
-- Renumber any historical duplicate versions deterministically (oldest keeps
-- the version; later duplicates shift up) before adding the unique index.
WITH ranked AS (
  SELECT id, learner_id,
         profile_version,
         ROW_NUMBER() OVER (PARTITION BY learner_id ORDER BY profile_version, created_at, id) AS rn
  FROM "learner_adaptive_profiles"
)
UPDATE "learner_adaptive_profiles" p
SET "profile_version" = ranked.rn
FROM ranked
WHERE p.id = ranked.id AND p."profile_version" <> ranked.rn;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_learner_adaptive_profiles_version" ON "learner_adaptive_profiles" ("learner_id","profile_version");
--> statement-breakpoint

-- ── 5a. main_brain_findings ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "main_brain_findings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"school_id" uuid,
	"district_id" text,
	"learner_id" uuid NOT NULL,
	"subject_key" text NOT NULL,
	"skill_id" text,
	"finding_type" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"severity" text DEFAULT 'info' NOT NULL,
	"confidence" real DEFAULT 0 NOT NULL,
	"evidence_sufficiency" text DEFAULT 'insufficient' NOT NULL,
	"current_state" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"prior_state" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"trend" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"evidence_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"conflicts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"contributing_factors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"explanation" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"proposed_action" text,
	"required_audience" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"iep_relevant" boolean DEFAULT false NOT NULL,
	"model_version" text NOT NULL,
	"policy_version" text NOT NULL,
	"prompt_version" text,
	"dedup_key" text NOT NULL,
	"window_start" timestamp,
	"window_end" timestamp,
	"resolved_at" timestamp,
	"resolved_reason" text,
	"superseded_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_mbf_finding_type" CHECK ("finding_type" IN ('insufficient_evidence','not_assessed','progressing','mastered_with_support','mastered_independent','plateau','volatile','access_barrier','prerequisite_gap','sustained_regression','stale_evidence','rebaseline_due')),
	CONSTRAINT "chk_mbf_status" CHECK ("status" IN ('open','resolved','superseded','expired'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_mbf_open_dedup" ON "main_brain_findings" ("learner_id","dedup_key") WHERE "status" = 'open';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_mbf_tenant_school_type" ON "main_brain_findings" ("tenant_id","school_id","finding_type","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_mbf_learner_subject" ON "main_brain_findings" ("learner_id","subject_key","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_mbf_status" ON "main_brain_findings" ("status","created_at");
--> statement-breakpoint

-- ── 5b. adaptive_event_outbox ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "adaptive_event_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"learner_id" uuid,
	"event_type" text NOT NULL,
	"aggregate_type" text,
	"aggregate_id" text,
	"payload" jsonb NOT NULL,
	"source_service" text NOT NULL,
	"audience" text NOT NULL,
	"target_path" text,
	"correlation_id" text,
	"causation_id" text,
	"idempotency_key" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 8 NOT NULL,
	"next_attempt_at" timestamp DEFAULT now() NOT NULL,
	"last_error" text,
	"delivered_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_adaptive_outbox_status" CHECK ("status" IN ('pending','delivering','delivered','failed','dead_letter'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_adaptive_outbox_idem" ON "adaptive_event_outbox" ("idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_adaptive_outbox_drain" ON "adaptive_event_outbox" ("status","next_attempt_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_adaptive_outbox_learner" ON "adaptive_event_outbox" ("learner_id","created_at");
--> statement-breakpoint

-- ── 5c. observation_corroborations ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "observation_corroborations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"learner_id" uuid NOT NULL,
	"domain" text NOT NULL,
	"contributor_role" text NOT NULL,
	"contributor_id" uuid,
	"observation_id" text NOT NULL,
	"metric" text NOT NULL,
	"summary" text,
	"occurred_at" timestamp NOT NULL,
	"expires_at" timestamp NOT NULL,
	"consumed_by_recommendation_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_obs_corr_observation" ON "observation_corroborations" ("learner_id","observation_id","metric");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_obs_corr_window" ON "observation_corroborations" ("learner_id","domain","occurred_at");
--> statement-breakpoint

-- ── 5d. learner_observed_state_checkpoints ──────────────────────────────────
CREATE TABLE IF NOT EXISTS "learner_observed_state_checkpoints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"subject_rollups" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"skill_states" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"evidence_window" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"model_version" text NOT NULL,
	"calibration_version" text,
	"trigger" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_observed_state_version" ON "learner_observed_state_checkpoints" ("learner_id","version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_observed_state_learner" ON "learner_observed_state_checkpoints" ("learner_id","created_at");
--> statement-breakpoint

-- ── 5e. notification_tasks ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "notification_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"school_id" uuid,
	"learner_id" uuid,
	"audience_user_id" uuid,
	"audience_role" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"deep_link" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"finding_id" uuid,
	"recommendation_id" uuid,
	"priority" text DEFAULT 'normal' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"dedupe_key" text,
	"deliver_after" timestamp,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"delivered_at" timestamp,
	"read_at" timestamp,
	"completed_at" timestamp,
	"escalated_at" timestamp,
	"expires_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_notification_tasks_status" CHECK ("status" IN ('pending','delivered','failed','read','completed','suppressed','expired'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_notification_tasks_dedupe" ON "notification_tasks" ("dedupe_key") WHERE "dedupe_key" IS NOT NULL AND "status" IN ('pending','delivered');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_notification_tasks_audience" ON "notification_tasks" ("audience_user_id","status","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_notification_tasks_learner" ON "notification_tasks" ("tenant_id","learner_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_notification_tasks_pending" ON "notification_tasks" ("status","deliver_after");
--> statement-breakpoint

-- ── 5f. district_adaptive_daily ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "district_adaptive_daily" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"school_id" uuid,
	"day" date NOT NULL,
	"subject_key" text DEFAULT 'all' NOT NULL,
	"learners_total" integer,
	"learners_with_evidence" integer,
	"evidence_fresh" integer,
	"evidence_stale" integer,
	"progressing" integer,
	"plateau" integer,
	"sustained_regression" integer,
	"access_barrier" integer,
	"prerequisite_gap" integer,
	"independent_mastery" integer,
	"supported_mastery" integer,
	"support_fading" integer,
	"support_restored" integer,
	"recommendations_pending" integer,
	"recommendations_applied" integer,
	"recommendations_failed" integer,
	"recommendations_declined" integer,
	"rebaseline_requests" integer,
	"model_coverage" integer,
	"model_version" text,
	"calibration_version" text,
	"policy_version" text,
	"suppressed_cells" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"generated_at" timestamp NOT NULL,
	"source_watermark" timestamp,
	"freshness" text DEFAULT 'fresh' NOT NULL,
	"incomplete_sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_dad_school_day" ON "district_adaptive_daily" ("tenant_id","school_id","day","subject_key") WHERE "school_id" IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_dad_district_day" ON "district_adaptive_daily" ("tenant_id","day","subject_key") WHERE "school_id" IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_dad_tenant_day" ON "district_adaptive_daily" ("tenant_id","day");
--> statement-breakpoint

-- ── 5g. model_scorecards ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "model_scorecards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"model_id" text NOT NULL,
	"model_version" text NOT NULL,
	"artifact_digest" text,
	"config_hash" text,
	"stage" text NOT NULL,
	"environment" text,
	"metrics" jsonb NOT NULL,
	"thresholds" jsonb NOT NULL,
	"passed" boolean NOT NULL,
	"dataset_version" text,
	"git_sha" text,
	"migration_version" text,
	"policy_version" text,
	"evaluated_at" timestamp NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_model_scorecards_stage" CHECK ("stage" IN ('offline','shadow','staging','canary','production'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_model_scorecards_lookup" ON "model_scorecards" ("model_id","model_version","stage","evaluated_at");
