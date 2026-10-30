-- B05 (frontend audit F05): durable speech attempts with separated evidence.
--
-- One row per attempt, idempotent on (learner_id, attempt_key). Evidence
-- keeps participation, semantic interpretation and articulation as separate
-- fields (never one folded "correct"); raw audio is NEVER stored (the
-- service's transient-audio retention stance) — audio_ref records the
-- secure-upload reference only.

CREATE TABLE IF NOT EXISTS "speech_eval_attempts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE cascade,
  "session_id" text NOT NULL,
  "step_id" text NOT NULL,
  "target_lang" varchar(35) NOT NULL,
  "attempt_key" varchar(128) NOT NULL,
  "audio_ref" text,
  "status" varchar(16) NOT NULL,
  "evidence" jsonb NOT NULL DEFAULT '{}',
  "transcript" text,
  "provider" varchar(64),
  "model_version" varchar(128),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "speech_eval_attempts_status_ck"
    CHECK ("status" IN ('accepted', 'uncertain', 'unavailable'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "speech_eval_attempts_key_uidx"
  ON "speech_eval_attempts" ("learner_id", "attempt_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "speech_eval_attempts_session_idx"
  ON "speech_eval_attempts" ("session_id");
