-- Restores 0458's reason list. Rows already invalidated as 'curriculum_changed'
-- are relabelled 'plan_changed' (the nearest earlier reason) so the restored
-- constraint holds; they stay invalidated and are never served either way.
UPDATE "lesson_reserve_items"
   SET "invalidated_reason" = 'plan_changed'
 WHERE "state" = 'invalidated' AND "invalidated_reason" = 'curriculum_changed';
--> statement-breakpoint
ALTER TABLE "lesson_reserve_items"
  DROP CONSTRAINT IF EXISTS "chk_lesson_reserve_invalidated_reason";
--> statement-breakpoint
ALTER TABLE "lesson_reserve_items"
  ADD CONSTRAINT "chk_lesson_reserve_invalidated_reason"
  CHECK (
    "state" <> 'invalidated'
    OR "invalidated_reason" IN (
      'profile_revision_changed',
      'grade_target_changed',
      'plan_changed',
      'rubric_changed',
      'content_review_revoked',
      'prompt_version_changed',
      'model_policy_changed',
      'safety_policy_changed',
      'subject_withdrawn',
      'serving_mode_changed',
      'learner_context_digest_changed'
    )
  );
