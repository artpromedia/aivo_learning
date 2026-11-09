-- ============================================================================
-- DOWN migration for journaled migration 0263_model_family_dual_pools
-- Reverses: drizzle/0263_model_family_dual_pools.sql
-- Hand-written and reviewed (ADR 0024 / CC-38). Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Reversal scope:
--   * restores the 0248 ten-id family CHECK and preflight predicate EXACTLY.
--     A binding row for aivo-math / aivo-code / aivo-tutor / aivo-reasoner
--     that exists at this point would violate the restored CHECK: the
--     constraint is re-added NOT VALID and VALIDATEd where history allows,
--     mirroring 0248 — such a row is never deleted by a rollback.
--   * destroys nothing (no destructive-exports entry).
-- ============================================================================

CREATE OR REPLACE FUNCTION model_binding_row_is_valid(
  p_deployment_id text,
  p_model_id text,
  p_model_version text,
  p_artifact_digest text,
  p_stage text,
  p_scorecard jsonb,
  p_gateway_route text,
  p_rollback_deployment_id text,
  p_receipt_status text
) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT
    p_stage IN ('offline', 'shadow', 'staging', 'canary', 'production')
    AND p_model_id IN ('aivo-educore', 'aivo-embed', 'aivo-rerank', 'aivo-safety', 'aivo-kt',
                       'aivo-policy', 'aivo-formative', 'aivo-vision', 'aivo-asr', 'aivo-tts')
    AND length(coalesce(p_deployment_id, '')) > 0
    AND length(coalesce(p_model_version, '')) > 0
    AND coalesce(p_artifact_digest, '') ~ '^sha256:[0-9a-f]{64}$'
    AND coalesce(p_gateway_route, '') ~ '^model-serving-svc:\/v1\/[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*$'
    AND length(coalesce(p_gateway_route, '')) <= 200
    AND jsonb_typeof(p_scorecard) = 'object'
    AND p_scorecard ?& ARRAY['scorecardId', 'modelId', 'modelVersion', 'evaluatedAt', 'dataOrigin', 'datasetManifestIds']
    AND (p_scorecard - ARRAY['scorecardId', 'modelId', 'modelVersion', 'evaluatedAt', 'dataOrigin', 'datasetManifestIds']) = '{}'::jsonb
    AND length(coalesce(p_scorecard->>'scorecardId', '')) > 0
    AND (CASE WHEN jsonb_typeof(p_scorecard->'datasetManifestIds') = 'array'
              THEN jsonb_array_length(p_scorecard->'datasetManifestIds') >= 1 ELSE false END)
    AND p_scorecard->>'dataOrigin' IN ('real', 'synthetic', 'mixed')
    AND p_scorecard->>'modelId' = p_model_id
    AND p_scorecard->>'modelVersion' = p_model_version
    AND (p_stage NOT IN ('canary', 'production') OR p_scorecard->>'dataOrigin' = 'real')
    AND (p_stage NOT IN ('canary', 'production') OR p_rollback_deployment_id IS NOT NULL)
    AND (p_stage NOT IN ('canary', 'production') OR p_receipt_status = 'verified')
    AND (p_rollback_deployment_id IS NULL OR p_rollback_deployment_id <> p_deployment_id)
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'model_deployment_bindings_model_family_ck') THEN
    ALTER TABLE "model_deployment_bindings" DROP CONSTRAINT "model_deployment_bindings_model_family_ck";
  END IF;
  ALTER TABLE "model_deployment_bindings" ADD CONSTRAINT "model_deployment_bindings_model_family_ck"
    CHECK ("model_id" IN ('aivo-educore', 'aivo-embed', 'aivo-rerank', 'aivo-safety', 'aivo-kt',
                          'aivo-policy', 'aivo-formative', 'aivo-vision', 'aivo-asr', 'aivo-tts')) NOT VALID;
  BEGIN
    ALTER TABLE "model_deployment_bindings" VALIDATE CONSTRAINT "model_deployment_bindings_model_family_ck";
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE '0263_model_family_dual_pools down: model_deployment_bindings_model_family_ck stays NOT VALID — a binding for a post-0248 family id exists (row kept; the constraint still refuses every new write)';
  END;
END $$;
