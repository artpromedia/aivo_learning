-- Kindergarten artifact follow-ups (R15 / R6 of
-- docs/learner-experience/backend-contract-response.md).
-- Owner: tutor-svc. Neighbours of tutor_k_step_answers (0401): tenant +
-- learner columns, no foreign keys (erasure deletes children explicitly,
-- never by cascade) and the same erasure-fence trigger.
--
-- `tutor_k_photos`: one row per kindergarten photo captured on a draw step
-- under the guardian's `k_photo_capture` consent. The metadata-stripped
-- bytes live in the scratch pad's private object store; the row keeps the
-- key only. `expires_at` = capture + K_PHOTO_RETENTION_DAYS (default 90),
-- after which the tutor-svc retention sweep deletes the object. A deleted
-- photo keeps its row as a tombstone with storage_key NULL.
--
-- `tutor_k_artifact_reviews`: an adult's note and "seen" mark on one
-- unscored kindergarten artifact answer (drawing, recording, photo), one row
-- per (answer, reviewer). Never a score and never mastery.
--
-- `tutor_k_photo_object_deletions`: the durable queue of photo objects to
-- remove from storage (guardian delete, retention, learner erasure). Keys
-- only; a row is removed once the object is confirmed gone.
--
-- No backfill: all three tables are new. Reversible (see
-- down/0449_k_artifact_review_photos.down.sql).
CREATE TABLE IF NOT EXISTS "tutor_k_photos" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "session_id" uuid NOT NULL,
  "step_id" varchar(200) NOT NULL,
  "storage_key" text,
  "content_type" varchar(32) NOT NULL,
  "byte_size" integer NOT NULL,
  "sha256" varchar(64) NOT NULL,
  "width" integer NOT NULL,
  "height" integer NOT NULL,
  "consent_record_id" uuid NOT NULL,
  "captured_by_role" varchar(32) NOT NULL,
  "captured_at" timestamp with time zone NOT NULL DEFAULT now(),
  "expires_at" timestamp with time zone NOT NULL,
  "deleted_at" timestamp with time zone,
  "deleted_reason" varchar(24),
  "deleted_by_role" varchar(32),
  CONSTRAINT "chk_tutor_k_photos_deleted" CHECK (("deleted_at" IS NULL) = ("storage_key" IS NOT NULL)),
  CONSTRAINT "chk_tutor_k_photos_reason" CHECK ("deleted_reason" IS NULL OR "deleted_reason" IN ('guardian_deleted', 'retention'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_tutor_k_photos_learner"
  ON "tutor_k_photos" ("tenant_id", "learner_id", "captured_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_tutor_k_photos_expiry"
  ON "tutor_k_photos" ("expires_at") WHERE "deleted_at" IS NULL;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid
     WHERE r.relname = 'tutor_k_photos' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.tutor_k_photos
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tutor_k_artifact_reviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "answer_id" uuid NOT NULL,
  "session_id" uuid NOT NULL,
  "step_id" varchar(200) NOT NULL,
  "artifact_kind" varchar(8) NOT NULL,
  "artifact_key" varchar(64) NOT NULL,
  "reviewer_id" uuid NOT NULL,
  "reviewer_relationship" varchar(16) NOT NULL,
  "seen" boolean NOT NULL DEFAULT false,
  "note" text,
  "revision" integer NOT NULL DEFAULT 1,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "chk_tutor_k_artifact_reviews_kind" CHECK ("artifact_kind" IN ('ink', 'voice', 'photo')),
  CONSTRAINT "chk_tutor_k_artifact_reviews_relationship" CHECK ("reviewer_relationship" IN ('guardian', 'teacher', 'therapist')),
  CONSTRAINT "chk_tutor_k_artifact_reviews_note" CHECK ("note" IS NULL OR char_length("note") <= 1000),
  CONSTRAINT "chk_tutor_k_artifact_reviews_content" CHECK ("seen" OR "note" IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_tutor_k_artifact_reviews_reviewer"
  ON "tutor_k_artifact_reviews" ("answer_id", "reviewer_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_tutor_k_artifact_reviews_learner"
  ON "tutor_k_artifact_reviews" ("tenant_id", "learner_id", "artifact_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_tutor_k_artifact_reviews_session"
  ON "tutor_k_artifact_reviews" ("session_id");
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid
     WHERE r.relname = 'tutor_k_artifact_reviews' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.tutor_k_artifact_reviews
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tutor_k_photo_object_deletions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "storage_key" text NOT NULL,
  "reason" varchar(24) NOT NULL,
  "attempts" integer NOT NULL DEFAULT 0,
  "next_attempt_at" timestamp with time zone NOT NULL DEFAULT now(),
  "last_error" varchar(64),
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "chk_tutor_k_photo_object_deletions_reason" CHECK ("reason" IN ('guardian_deleted', 'retention', 'erasure'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_tutor_k_photo_object_deletions_key"
  ON "tutor_k_photo_object_deletions" ("storage_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_tutor_k_photo_object_deletions_due"
  ON "tutor_k_photo_object_deletions" ("next_attempt_at");
