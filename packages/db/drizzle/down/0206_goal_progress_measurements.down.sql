-- Down for 0206_goal_progress_measurements: drop the structured
-- goal-measurement capture. Reversal cost: the goal-progress producer has
-- no structured evidence and reports honest absence again (the pre-0206
-- state); free-text therapy_goals fields are untouched.
DROP INDEX IF EXISTS "goal_progress_measurements_learner_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "goal_progress_measurements_goal_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "goal_progress_measurements";
