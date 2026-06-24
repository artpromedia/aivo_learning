-- SEC (RBAC invariant): record how a learner_teachers link was created so a
-- parent-invited teacher's single-learner scope is explicit and testable.
-- 'parent_invited' (default) grants access to that one learner only; 'district'
-- is set when the same teacher also runs a classroom the learner is enrolled
-- in. Back-compatible: existing rows default to 'parent_invited'.
ALTER TABLE "learner_teachers" ADD COLUMN IF NOT EXISTS "source" varchar(20) DEFAULT 'parent_invited' NOT NULL;
