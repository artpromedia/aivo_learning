-- WS6 + WS4.8: Enforce FORCE ROW LEVEL SECURITY on lesson_reserve_items so
-- even table-owner connections cannot read or write reserve rows without an
-- explicit `app.tenant_id` transaction context (`withTenantContext`), attach
-- `learner_context_digest` so IEP / profile context amendments proactively
-- invalidate stale reserve rows, index `(tenant_id, learner_id, state)` for
-- per-tenant reserve queries and depth metrics, and explicitly permit
-- `'learner_context_digest_changed'` in the invalidation reason constraint.

ALTER TABLE "lesson_reserve_items" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "lesson_reserve_items"
  ADD COLUMN IF NOT EXISTS "learner_context_digest" text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_reserve_items_tenant_learner_state_idx"
  ON "lesson_reserve_items" ("tenant_id", "learner_id", "state");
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
