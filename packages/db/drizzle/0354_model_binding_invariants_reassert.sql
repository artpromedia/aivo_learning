-- Drift repair — re-assert the model_deployment_bindings invariants of 0263
-- (ADR 0024 fourteen-id family) and 0277 (placeholder refusal).
--
-- Observed 2026-10-29 on the staging registry: drizzle.__drizzle_migrations
-- records 0263 and 0277 as applied (matching content hashes), yet the table
-- carried the 0248 ten-id family CHECK, model_binding_row_is_valid() was the
-- 0248 body, and both 0277 placeholder CHECKs were absent — while every
-- neighbouring migration's objects (0264 … 0279 tables) were present. No
-- committed migration drops or recreates the table, so the registry's
-- bindings DDL regressed out of band. Consequence: POST /internal/deployments
-- for aivo-tutor / aivo-reasoner failed at the database with
-- model_deployment_bindings_model_family_ck, blocking the dual-model entry
-- rung (ml/approvals/<snapshot>/bindings/offline.json).
--
-- This migration is a pure, idempotent re-statement of the 0277 predicate
-- (a superset of 0263's) and of the 0263 + 0277 CHECK blocks, byte-for-byte
-- in semantics. A registry that never drifted is unchanged by it. Same
-- posture as 0248/0263/0277: CHECKs are re-added NOT VALID (enforced for
-- every new write at once) then VALIDATEd where history allows; a constraint
-- an explained quarantined row still violates stays NOT VALID with a NOTICE.
-- Parity: packages/aivo-intelligence-contracts/schemas/golden/binding-invariants.json.
-- Runbooks: docs/aivo-model-program/DUAL_MODEL_ROUTING_RUNBOOK.md,
--           docs/aivo-model-program/INFERENCE_SECURITY_RUNBOOK.md §10.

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
$$;
--> statement-breakpoint
-- 0263: the fourteen-id family CHECK (dropped by name, re-added NOT VALID,
-- validated where history allows).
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
    RAISE NOTICE '0354_model_binding_invariants_reassert: model_deployment_bindings_model_family_ck stays NOT VALID — an explained legacy row violates it (row quarantined; the constraint still refuses every new write)';
  END;
END $$;
--> statement-breakpoint
-- 0277: the placeholder-refusal CHECKs (added only where absent).
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT * FROM (VALUES
      ('model_deployment_bindings_artifact_digest_not_placeholder_ck',
       $c$ CHECK ("artifact_digest" <> ('sha256:' || repeat('0', 64))) $c$),
      ('model_deployment_bindings_deployment_id_not_placeholder_ck',
       $c$ CHECK ("deployment_id" !~* 'placeholder') $c$)
    ) AS t(name, body)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = c.name) THEN
      EXECUTE format('ALTER TABLE "model_deployment_bindings" ADD CONSTRAINT %I %s NOT VALID', c.name, c.body);
    END IF;
  END LOOP;
END $$;
--> statement-breakpoint
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
     WHERE conrelid = 'model_deployment_bindings'::regclass
       AND conname IN ('model_deployment_bindings_artifact_digest_not_placeholder_ck',
                       'model_deployment_bindings_deployment_id_not_placeholder_ck')
       AND NOT convalidated
     ORDER BY conname
  LOOP
    BEGIN
      EXECUTE format('ALTER TABLE "model_deployment_bindings" VALIDATE CONSTRAINT %I', c.conname);
    EXCEPTION WHEN check_violation THEN
      RAISE NOTICE '0354_model_binding_invariants_reassert: constraint % stays NOT VALID — an explained legacy row violates it (row quarantined; the constraint still refuses every new write)', c.conname;
    END;
  END LOOP;
END $$;
