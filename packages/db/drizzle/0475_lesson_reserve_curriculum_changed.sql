-- CC9 (audit S4): a reserve lesson written for a curriculum the class has left
-- (a new version published, the assignment superseded or ended, or pacing
-- moved the current unit) is invalidated with its own reason,
-- 'curriculum_changed'. The list is 0458's plus that one reason.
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
      'learner_context_digest_changed',
      'curriculum_changed'
    )
  );
