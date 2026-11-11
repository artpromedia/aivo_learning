-- ============================================================================
-- Qualified content review: studio practice lessons (studio-practice/v1).
-- Owner: learning-svc (content review registry).
-- ============================================================================
-- Two reviewable kinds join learning_content_reviews.content_kind:
--
--   studio_practice_wrapper  — the fixed lesson frame every studio practice
--                              lesson shares (check-ins, prompts, closing
--                              step). One item.
--   studio_practice_lessons  — one tutor's practice lessons: the title, the
--                              description, the skill and the grade band of
--                              each. One item per tutor.
--
-- The lessons are compiled from a manifest and their words had no human
-- review. Registering them lets a qualified reviewer sign off the exact
-- wording (digest-bound), and lets operators see what is still draft.
-- content_review_assignments.content_kind carries no check constraint, so
-- the queue needs no change. No learner data.
-- ============================================================================

ALTER TABLE "learning_content_reviews" DROP CONSTRAINT IF EXISTS "learning_content_reviews_content_kind_check";
ALTER TABLE "learning_content_reviews" ADD CONSTRAINT "learning_content_reviews_content_kind_check" CHECK ("content_kind" IN ('project_template','project_rubric','co_learning_followup','co_learning_cue_set','explanation_extension','cross_domain_relation','cross_domain_no_bridge','studio_practice_wrapper','studio_practice_lessons'));
