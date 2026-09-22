-- ============================================================================
-- DOWN migration for journaled migration 0292_c06_observation_fingerprint_plan
-- Reverses: drizzle/0292_c06_observation_fingerprint_plan.sql
-- Hand-written (C06 fix round 4); reviewed against the generator's conventions.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: one nullable column. Dropping it loses only the plan id
-- each fingerprint was computed with (the observation rows, their `plan_id`,
-- `input_fingerprint` and outbox events are untouched); the migrate-down
-- runner exports those rows to JSONL first (destructive-exports.json), so the
-- rollback is lossless by default. Without the column the ingestion core
-- falls back to pinning a replay to the row's current `plan_id` — the
-- pre-0292 behaviour (a cross-plan-assigned row's identical retry answers
-- 409 again; nothing is ever written on that path).
ALTER TABLE "sped_goal_observations" DROP COLUMN IF EXISTS "input_fingerprint_plan_id";
