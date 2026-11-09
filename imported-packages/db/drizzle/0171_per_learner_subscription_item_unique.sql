-- Per-learner subscription enforcement: one live Stripe subscription item
-- grants access to exactly ONE learner. The existing partial-unique index
-- already guarantees "at most one live assignment per learner"; this is the
-- mirror constraint, so one payment can never fan out to two learners.
CREATE UNIQUE INDEX IF NOT EXISTS "learner_plan_assignments_item_active_unique"
  ON "learner_plan_assignments" ("subscription_item_id")
  WHERE "status" in ('active','trialing','grace','past_due') AND "subscription_item_id" IS NOT NULL;
