-- ADR 0024 / CC-38 — dual-model tutoring pools: the family ids at the database.
--
-- model_deployment_bindings_model_family_ck + model_binding_row_is_valid()
-- (both created by 0248) enumerate the ten family ids of that day. The
-- contract has since grown: aivo-math / aivo-code (ADR 0023) were never
-- propagated to the database, and ADR 0024 adds the two dual-model pool ids
-- aivo-tutor (default tutoring pool) and aivo-reasoner (advanced reasoning
-- pool). Both the CHECK and the preflight predicate are replaced with the
-- full 14-id family so that every AIVO_MODEL_FAMILY id
-- (packages/aivo-intelligence-contracts/src/model-plane.ts, the
-- model-serving-svc twin and the SFT twin) is representable, while a
-- binding for a non-family id is still refused by the database itself.
-- Same posture as 0248: added NOT VALID (enforced for every new write at
-- once) then VALIDATEd; an explained, quarantined legacy row can leave it
-- NOT VALID with a NOTICE but can never block the widening. Parity-tested
-- against the shared golden corpus
-- (packages/aivo-intelligence-contracts/schemas/golden/binding-invariants.json,
-- cases accept-dual-model-pool-*) by packages/db/src/__tests__/
-- binding-invariants.db.test.ts. The routing ledger lives in 0264.
-- Runbook: docs/aivo-model-program/DUAL_MODEL_ROUTING_RUNBOOK.md.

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
                       'aivo-policy', 'aivo-formative', 'aivo-vision', 'aivo-asr', 'aivo-tts',
                       'aivo-math', 'aivo-code', 'aivo-tutor', 'aivo-reasoner')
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
--> statement-breakpoint
-- Replace the family CHECK with the full 14-id family (idempotent: the
-- constraint is dropped by name and re-added with the same name).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'model_deployment_bindings_model_family_ck') THEN
    ALTER TABLE "model_deployment_bindings" DROP CONSTRAINT "model_deployment_bindings_model_family_ck";
  END IF;
  ALTER TABLE "model_deployment_bindings" ADD CONSTRAINT "model_deployment_bindings_model_family_ck"
    CHECK ("model_id" IN ('aivo-educore', 'aivo-embed', 'aivo-rerank', 'aivo-safety', 'aivo-kt',
                          'aivo-policy', 'aivo-formative', 'aivo-vision', 'aivo-asr', 'aivo-tts',
                          'aivo-math', 'aivo-code', 'aivo-tutor', 'aivo-reasoner')) NOT VALID;
  BEGIN
    ALTER TABLE "model_deployment_bindings" VALIDATE CONSTRAINT "model_deployment_bindings_model_family_ck";
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE '0263_model_family_dual_pools: model_deployment_bindings_model_family_ck stays NOT VALID — an explained legacy row violates it (row quarantined; the constraint still refuses every new write)';
  END;
END $$;
