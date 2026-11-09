-- Schema/migration drift fix: 0025 created learner_baselines."completed_at",
-- but the drizzle schema (learnerBaselines.completedAt = createdAt()) and the
-- 0026 snapshot map the physical column as "created_at". Drizzle lists every
-- table column (with DEFAULT placeholders) on INSERT, so any insert into
-- learner_baselines — including the legacy baseline persist route
-- (/api/learners/:learnerId/baseline) — failed with
-- `column "created_at" does not exist`. Rename to match the schema.
ALTER TABLE "learner_baselines" RENAME COLUMN "completed_at" TO "created_at";
