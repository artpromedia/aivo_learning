-- Complete Learning Experience E1 — Help me help my child (co-learning).
-- Owner: learning-svc. Contracts: co-learning/v1, co-learning-cues/v1,
-- co-learning-debrief/v1 (@aivo/aivo-intelligence-contracts).
--
-- 1. co_learning_sessions — one adult joining one LESSON SESSION (the actual
--    lesson-shell row the learner is on). At most one live record per lesson
--    session. The joining adult is always the verified caller; invite codes
--    are stored only as sha256 and expire. Additive: tutor_sessions'
--    legacy brain_context.coLearning flag is left as-is (no backfill — no
--    historical adult, assistance or consent is invented).
-- 2. co_learning_events — idempotent ledger of adult/learner actions,
--    observations and per-item help effects. The lesson-shell answer route
--    reads item effects here: assisted / exposed / unconfirmed items are
--    guided practice, never fresh independent checks.
-- 3. co_learning_followups — optional offscreen follow-up per session.

CREATE TABLE IF NOT EXISTS "co_learning_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "lesson_session_id" uuid NOT NULL REFERENCES "lesson_sessions"("id"),
  "tutor_session_id" uuid,
  "status" text NOT NULL CHECK ("status" IN ('invited','active','handed_back','paused','ended','expired','cancelled')),
  "mode" text NOT NULL CHECK ("mode" IN ('paired_device','shared_device')),
  "initiated_by" text NOT NULL CHECK ("initiated_by" IN ('learner','adult')),
  "created_by_user_id" uuid NOT NULL,
  "invited_adult_user_id" uuid,
  "adult_user_id" uuid,
  "adult_relationship" text CHECK ("adult_relationship" IS NULL OR "adult_relationship" IN ('guardian','caregiver','teacher','therapist')),
  "invite_code_hash" text,
  "invite_expires_at" timestamp with time zone,
  "invite_attempts" integer DEFAULT 0 NOT NULL,
  "learner_accepted_at" timestamp with time zone,
  "joined_at" timestamp with time zone,
  "handed_back_at" timestamp with time zone,
  "adult_last_seen_at" timestamp with time zone,
  "ended_at" timestamp with time zone,
  "end_reason" text,
  "debrief" jsonb,
  "version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "co_learning_sessions_one_live_uq"
  ON "co_learning_sessions" ("lesson_session_id")
  WHERE "status" IN ('invited','active','handed_back','paused');
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "co_learning_sessions_invite_code_uq"
  ON "co_learning_sessions" ("invite_code_hash") WHERE "invite_code_hash" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "co_learning_sessions_learner_idx" ON "co_learning_sessions" ("tenant_id","learner_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "co_learning_sessions_adult_idx" ON "co_learning_sessions" ("adult_user_id","status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "co_learning_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "co_learning_session_id" uuid NOT NULL REFERENCES "co_learning_sessions"("id"),
  "lesson_session_id" uuid NOT NULL,
  "kind" text NOT NULL CHECK ("kind" IN ('invited','accepted','declined','joined','action','observation','handed_back','resumed','paused','ended','expired','cancelled','support_requested','disconnected','reconnected','followup','cues_viewed')),
  "action" text CHECK ("action" IS NULL OR "action" IN ('wait','ask_question','demonstrate_example','offer_hint','take_break','hand_back','resume_coaching','request_human_support')),
  "actor_kind" text NOT NULL CHECK ("actor_kind" IN ('adult','learner','system')),
  "actor_user_id" uuid,
  "step_id" text,
  "item_root_id" text,
  "help_given" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "item_effect" text DEFAULT 'none' NOT NULL CHECK ("item_effect" IN ('none','access_support','assisted','unconfirmed','exposed')),
  "observation" text CHECK ("observation" IS NULL OR "observation" IN ('demonstrated','partial','not_yet','not_observed')),
  "note" varchar(280),
  "client_event_id" text NOT NULL,
  "request_digest" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "co_learning_events_client_uq" ON "co_learning_events" ("co_learning_session_id","client_event_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "co_learning_events_item_idx" ON "co_learning_events" ("lesson_session_id","item_root_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "co_learning_events_session_idx" ON "co_learning_events" ("co_learning_session_id","created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "co_learning_followups" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "co_learning_session_id" uuid NOT NULL REFERENCES "co_learning_sessions"("id"),
  "template_key" text NOT NULL,
  "template_version" integer NOT NULL,
  "objective_ref" text,
  "status" text NOT NULL CHECK ("status" IN ('suggested','accepted','done','skipped','expired')),
  "observation" text CHECK ("observation" IS NULL OR "observation" IN ('demonstrated','partial','not_yet','not_observed')),
  "observed_by_user_id" uuid,
  "observed_at" timestamp with time zone,
  "evidence_status" text DEFAULT 'not_recorded' NOT NULL CHECK ("evidence_status" IN ('not_recorded','recorded_supported_observation')),
  "version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "co_learning_followups_template_uq" ON "co_learning_followups" ("co_learning_session_id","template_key");
