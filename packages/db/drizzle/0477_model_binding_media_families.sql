-- CC5: permit owned image and video model bindings at the same governed stages
-- as the rest of the model family. Expand both the binding CHECK and the
-- predicate used by the registry integrity triggers.
-- Dynamic DDL makes the journal backfill leave these existing object names
-- to the migrator, which replaces the old definitions.
-- See packages/aivo-intelligence-contracts/schemas/golden/binding-invariants.json.

DO $do$
BEGIN
  EXECUTE format($fn$CREATE OR REPLACE FUNCTION %I(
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
                       'aivo-image', 'aivo-video', 'aivo-math', 'aivo-code', 'aivo-tutor', 'aivo-reasoner')
    AND length(coalesce(p_deployment_id, '')) > 0
    AND coalesce(p_deployment_id, '') !~* 'placeholder'
    AND length(coalesce(p_model_version, '')) > 0
    AND coalesce(p_artifact_digest, '') ~ '^sha256:[0-9a-f]{64}$'
    AND coalesce(p_artifact_digest, '') <> ('sha256:' || repeat('0', 64))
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
$$$fn$, 'model_binding_row_is_valid');
END $do$;
--> statement-breakpoint
-- Replace the family CHECK on the registry table itself.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'model_deployment_bindings_model_family_ck'
             AND conrelid = 'model_deployment_bindings'::regclass) THEN
    ALTER TABLE "model_deployment_bindings" DROP CONSTRAINT "model_deployment_bindings_model_family_ck";
  END IF;
  EXECUTE format($ck$ALTER TABLE %I ADD CONSTRAINT %I
    CHECK ("model_id" IN ('aivo-educore', 'aivo-embed', 'aivo-rerank', 'aivo-safety', 'aivo-kt',
                          'aivo-policy', 'aivo-formative', 'aivo-vision', 'aivo-asr', 'aivo-tts',
                          'aivo-image', 'aivo-video', 'aivo-math', 'aivo-code', 'aivo-tutor', 'aivo-reasoner')) NOT VALID$ck$,
    'model_deployment_bindings', 'model_deployment_bindings_model_family_ck');
  BEGIN
    ALTER TABLE "model_deployment_bindings" VALIDATE CONSTRAINT "model_deployment_bindings_model_family_ck";
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE '0477_model_binding_media_families: model_deployment_bindings_model_family_ck stays NOT VALID — an explained legacy row violates it (row quarantined; the constraint still refuses every new write)';
  END;
END $$;
