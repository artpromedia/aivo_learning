-- Down for 0211_curriculum_misconceptions: drop the misconception model.
-- Reversal cost: authored misconceptions and their skill bindings are lost,
-- and remediation/distractor design lose their targeting vocabulary. Skills
-- themselves are untouched.
DROP TABLE IF EXISTS "curriculum_skill_misconceptions";
--> statement-breakpoint
DROP INDEX IF EXISTS "curriculum_misconceptions_subject_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "curriculum_misconceptions";
