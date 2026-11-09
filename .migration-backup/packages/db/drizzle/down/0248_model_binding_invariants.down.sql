-- ============================================================================
-- DOWN migration for journaled migration 0248_model_binding_invariants
-- Reverses: drizzle/0248_model_binding_invariants.sql
-- Hand-written and reviewed (CC-09). Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Reversal scope:
--   * drops both rollback-target triggers + functions (referencing side and
--     target side), the self-referential rollback-target FOREIGN KEY, every
--     0248 CHECK constraint and the shared predicate function — the table
--     returns to the 0215 shape (application-only enforcement);
--   * DOES NOT re-activate quarantined rows (a deliberate operator decision,
--     never a side effect of a rollback);
--   * DROPS the model_binding_invariant_exceptions ledger so the schema
--     returns exactly to the 0215/0247 shape (the reversibility harness
--     compares schemas). The ledger holds operator-recorded audit facts, so
--     it is registered in destructive-exports.json: src/migrate-down.ts
--     exports every row to JSONL BEFORE this step runs and refuses to roll
--     back if the export fails (lossless-by-default).
-- ============================================================================

DROP TRIGGER IF EXISTS "model_binding_rollback_target_referenced_guard" ON "model_deployment_bindings";

DROP FUNCTION IF EXISTS model_binding_rollback_target_referenced_guard();

DROP TRIGGER IF EXISTS "model_binding_rollback_target_guard" ON "model_deployment_bindings";

DROP FUNCTION IF EXISTS model_binding_rollback_target_guard();

ALTER TABLE "model_deployment_bindings" DROP CONSTRAINT IF EXISTS "model_deployment_bindings_rollback_target_fk";

ALTER TABLE "model_deployment_bindings" DROP CONSTRAINT IF EXISTS "model_deployment_bindings_rollback_not_self_ck";

ALTER TABLE "model_deployment_bindings" DROP CONSTRAINT IF EXISTS "model_deployment_bindings_traffic_verified_receipt_ck";

ALTER TABLE "model_deployment_bindings" DROP CONSTRAINT IF EXISTS "model_deployment_bindings_traffic_rollback_ck";

ALTER TABLE "model_deployment_bindings" DROP CONSTRAINT IF EXISTS "model_deployment_bindings_traffic_real_data_ck";

ALTER TABLE "model_deployment_bindings" DROP CONSTRAINT IF EXISTS "model_deployment_bindings_scorecard_describes_model_ck";

ALTER TABLE "model_deployment_bindings" DROP CONSTRAINT IF EXISTS "model_deployment_bindings_scorecard_origin_ck";

ALTER TABLE "model_deployment_bindings" DROP CONSTRAINT IF EXISTS "model_deployment_bindings_scorecard_keys_ck";

ALTER TABLE "model_deployment_bindings" DROP CONSTRAINT IF EXISTS "model_deployment_bindings_gateway_route_ck";

ALTER TABLE "model_deployment_bindings" DROP CONSTRAINT IF EXISTS "model_deployment_bindings_artifact_digest_ck";

ALTER TABLE "model_deployment_bindings" DROP CONSTRAINT IF EXISTS "model_deployment_bindings_ids_nonempty_ck";

ALTER TABLE "model_deployment_bindings" DROP CONSTRAINT IF EXISTS "model_deployment_bindings_model_family_ck";

ALTER TABLE "model_deployment_bindings" DROP CONSTRAINT IF EXISTS "model_deployment_bindings_stage_ck";

DROP FUNCTION IF EXISTS model_binding_row_is_valid(text, text, text, text, text, jsonb, text, text, text);

DROP TABLE IF EXISTS "model_binding_invariant_exceptions";
