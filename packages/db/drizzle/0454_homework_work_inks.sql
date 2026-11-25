-- Homework ink ("Homework ink" in
-- docs/learner-experience/backend-contract-response.md).
-- Owner: tutor-svc. Neighbours of tutor_k_photos (0449): tenant + learner
-- columns, no foreign keys (erasure deletes rows explicitly, never by
-- cascade) and the same erasure-fence trigger.
--
-- `homework_work_inks`: one row per (homework session, item), the learner's
-- drawing or handwritten working on a confirmed question at its latest
-- revision. The vector strokes live in the scratch pad's private object
-- store; the row keeps the key, a digest and the shape only.
--
-- `tutor_k_photo_object_deletions` also takes `superseded`: the object of a
-- replaced ink revision is queued there and removed by the same sweep.
--
-- No backfill: the table is new and the constraint only widens. Reversible
-- (see down/0454_homework_work_inks.down.sql).
CREATE TABLE IF NOT EXISTS "homework_work_inks" (
  "id" varchar(48) PRIMARY KEY,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "session_id" uuid NOT NULL,
  "assignment_id" uuid NOT NULL,
  "item_number" varchar(64) NOT NULL,
  "question_id" varchar(300) NOT NULL,
  "question_revision" integer NOT NULL,
  "revision" integer NOT NULL DEFAULT 1,
  "storage_key" text NOT NULL,
  "content_type" varchar(32) NOT NULL,
  "byte_size" integer NOT NULL,
  "content_digest" varchar(71) NOT NULL,
  "stroke_count" integer NOT NULL,
  "point_count" integer NOT NULL,
  "width" integer NOT NULL,
  "height" integer NOT NULL,
  "saved_by_role" varchar(16) NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "chk_homework_work_inks_revision" CHECK ("revision" >= 1 AND "question_revision" >= 1),
  CONSTRAINT "chk_homework_work_inks_role" CHECK ("saved_by_role" IN ('learner', 'adult'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_homework_work_inks_item"
  ON "homework_work_inks" ("session_id", "item_number");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_homework_work_inks_learner"
  ON "homework_work_inks" ("tenant_id", "learner_id");
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid
     WHERE r.relname = 'homework_work_inks' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.homework_work_inks
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "tutor_k_photo_object_deletions" DROP CONSTRAINT IF EXISTS "chk_tutor_k_photo_object_deletions_reason";
--> statement-breakpoint
ALTER TABLE "tutor_k_photo_object_deletions" ADD CONSTRAINT "chk_tutor_k_photo_object_deletions_reason"
  CHECK ("reason" IN ('guardian_deleted', 'retention', 'erasure', 'superseded'));
