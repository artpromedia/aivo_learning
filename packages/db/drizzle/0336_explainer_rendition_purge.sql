-- Profile Visibility & Recap pack (Oct 2026, Prompt 1 §9). Owner: learning-svc. Additive.
--
-- lesson_explainer_renditions.purged_at — the retention sweep (render
-- worker) deletes the stored bytes of retired and expired renditions and
-- stamps when. The row stays as the record of what was produced and served
-- (shared content: no learner identity), so retirement remains auditable
-- after the bytes are gone.
ALTER TABLE "lesson_explainer_renditions" ADD COLUMN IF NOT EXISTS "purged_at" timestamp;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_explainer_renditions_purge_idx" ON "lesson_explainer_renditions" ("status","purged_at");
