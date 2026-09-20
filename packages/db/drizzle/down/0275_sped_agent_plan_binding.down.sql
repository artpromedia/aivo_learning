-- Down migration for 0275_sped_agent_plan_binding.
-- Drops constraints only — no rows are destroyed, so there is no
-- destructive-exports.json entry. Application-layer plan-ownership checks
-- in iep-svc remain in force without the structural backstop.
ALTER TABLE "sped_agent_sessions" DROP CONSTRAINT IF EXISTS "sped_agent_sessions_plan_learner_fk";
ALTER TABLE "sped_iep_plans" DROP CONSTRAINT IF EXISTS "sped_iep_plans_id_learner_uq";
