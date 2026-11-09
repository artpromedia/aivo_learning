-- DOWN migration for journaled migration 0339_homework_intake_task_text
-- Reverses: drizzle/0339_homework_intake_task_text.sql
-- LOSSY: the stored typed homework question is dropped. Rolled-back code
-- never reads it; confirmed objectives already copied into
-- confirmed_objective.objectiveText are kept.
ALTER TABLE "homework_intakes" DROP COLUMN IF EXISTS "task_text";
