-- ============================================================================
-- Qualified content review: objective-bound scored lessons (scored-lesson/v1).
-- Owner: learning-svc (content review registry).
-- ============================================================================
-- One reviewable kind joins learning_content_reviews.content_kind:
--
--   scored_lesson_forms  — one objective-bound scored lesson: its goal, every
--                          word a learner meets, every key, every reply to a
--                          wrong answer, the reteach, the reserve recheck and
--                          delayed forms, the scoring rule of each form and
--                          the aids. One item per lesson.
--
-- Unlike the studio practice kinds, serving IS gated on this review: until
-- every required reviewer group approves the current digest, learning-svc
-- serves the lesson as practice only (no skill-graph evidence, no level
-- movement). The constraint must admit the kind before a reviewer can record
-- a decision. content_review_assignments.content_kind carries no check
-- constraint, so the queue needs no change. No learner data.
-- ============================================================================

ALTER TABLE "learning_content_reviews" DROP CONSTRAINT IF EXISTS "learning_content_reviews_content_kind_check";
ALTER TABLE "learning_content_reviews" ADD CONSTRAINT "learning_content_reviews_content_kind_check" CHECK ("content_kind" IN ('project_template','project_rubric','co_learning_followup','co_learning_cue_set','explanation_extension','cross_domain_relation','cross_domain_no_bridge','studio_practice_wrapper','studio_practice_lessons','scored_lesson_forms'));
