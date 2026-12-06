-- ============================================================================
-- DOWN migration for journaled migration 0478_sped_decision_rule_canonical
-- Reverses: drizzle/0478_sped_decision_rule_canonical.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Puts the legacy rule name, params and last editor back on each repaired
-- plan whose version is STILL a draft and whose rule is still exactly what
-- 0478 wrote. A version signed since then, or a rule a person changed since
-- then, is left as it is. If iep-svc re-stamped a restored draft's content
-- hash, that draft fails WAVE1-CONTENT-HASH-INTEGRITY again until it is
-- re-stamped.
-- ============================================================================
UPDATE "sped_measurement_plans" p
   SET "decision_rule_kind" = r."previous_kind",
       "decision_rule_params" = r."previous_params",
       "updated_at" = r."previous_updated_at",
       "updated_by" = r."previous_updated_by"
  FROM "sped_measurement_plan_rule_repairs" r
  JOIN "sped_iep_versions" v ON v."id" = r."version_id"
 WHERE p."id" = r."plan_id"
   AND r."migration" = '0478_sped_decision_rule_canonical'
   AND v."state" = 'draft'
   AND p."decision_rule_kind" = r."repaired_kind"
   AND p."decision_rule_params" = r."repaired_params";
--> statement-breakpoint
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON "sped_measurement_plan_rule_repairs";
--> statement-breakpoint
DROP POLICY IF EXISTS "sped_measurement_plan_rule_repairs_tenant" ON "sped_measurement_plan_rule_repairs";
--> statement-breakpoint
DROP TABLE IF EXISTS "sped_measurement_plan_rule_repairs";
