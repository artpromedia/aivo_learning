-- Profile Visibility & Recap pack (Oct 2026, Prompt 1 §7/§9).
-- Owner: learning-svc. Not learner data.
--
-- Explanation extensions (the authored material an EXPANDED explanation may
-- add to a lesson — packages/lesson-shell/src/templates/explanation-
-- extensions.ts) are reviewed by qualified humans exactly like the other
-- shipped instructional content: digest-bound rows in learning_content_reviews
-- (migration 0330). This admits the new content kind; nothing else changes.
ALTER TABLE "learning_content_reviews" DROP CONSTRAINT IF EXISTS "learning_content_reviews_content_kind_check";
--> statement-breakpoint
ALTER TABLE "learning_content_reviews" ADD CONSTRAINT "learning_content_reviews_content_kind_check" CHECK ("content_kind" IN ('project_template','project_rubric','co_learning_followup','co_learning_cue_set','explanation_extension'));
