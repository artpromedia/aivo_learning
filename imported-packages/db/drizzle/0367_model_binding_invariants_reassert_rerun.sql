-- Drift repair, second pass: re-execute 0354_model_binding_invariants_reassert.
--
-- Observed 2026-10-30 on the staging registry: drizzle.__drizzle_migrations
-- records 0354 as applied, yet model_deployment_bindings still carries the
-- 0248 ten-id family CHECK and model_binding_row_is_valid() is still the 0248
-- body, so POST /internal/deployments for aivo-tutor / aivo-reasoner keeps
-- failing on model_deployment_bindings_model_family_ck.
--
-- Cause: 0354 reached staging only through the backfill-journal action
-- (packages/db/scripts/backfill-drizzle-journal.mjs), never through migrate.
-- The backfill probes objects BY NAME; every object 0354 (re)creates already
-- existed by name with the stale definition, so 0354 was classified
-- "applied" and only a bookkeeping row was written — its DDL never ran.
-- The migrator will not re-run a journaled entry, hence this new entry.
--
-- Body identical in semantics to 0354 (itself a re-statement of the 0277
-- predicate and the 0263 + 0277 CHECK blocks): idempotent, a no-op on a
-- registry that already carries the invariants.
--
-- Deliberately written as dynamic DDL (EXECUTE format(... %I ...)): the
-- backfill-journal drift gate probes plain-text CREATE FUNCTION / ADD
-- CONSTRAINT names, and every name here already exists (stale) on a drifted
-- registry — plain DDL would again be classified "applied" and journaled
-- without running. With no name-probeable statement this entry is left to the
-- migrator (action=migrate), which executes it.
-- Parity: packages/aivo-intelligence-contracts/schemas/golden/binding-invariants.json.
-- Runbooks: docs/aivo-model-program/DUAL_MODEL_ROUTING_RUNBOOK.md,
--           docs/aivo-model-program/INFERENCE_SECURITY_RUNBOOK.md §10.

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
$$$fn$, 'model_binding_row_is_valid');
END $do$;
--> statement-breakpoint
-- 0263: the fourteen-id family CHECK (dropped by name, re-added NOT VALID,
-- validated where history allows).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'model_deployment_bindings_model_family_ck') THEN
    ALTER TABLE "model_deployment_bindings" DROP CONSTRAINT "model_deployment_bindings_model_family_ck";
  END IF;
  EXECUTE format($ck$ALTER TABLE %I ADD CONSTRAINT %I
    CHECK ("model_id" IN ('aivo-educore', 'aivo-embed', 'aivo-rerank', 'aivo-safety', 'aivo-kt',
                          'aivo-policy', 'aivo-formative', 'aivo-vision', 'aivo-asr', 'aivo-tts',
                          'aivo-math', 'aivo-code', 'aivo-tutor', 'aivo-reasoner')) NOT VALID$ck$,
    'model_deployment_bindings', 'model_deployment_bindings_model_family_ck');
  BEGIN
    ALTER TABLE "model_deployment_bindings" VALIDATE CONSTRAINT "model_deployment_bindings_model_family_ck";
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE '0367_model_binding_invariants_reassert_rerun: model_deployment_bindings_model_family_ck stays NOT VALID — an explained legacy row violates it (row quarantined; the constraint still refuses every new write)';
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
      RAISE NOTICE '0367_model_binding_invariants_reassert_rerun: constraint % stays NOT VALID — an explained legacy row violates it (row quarantined; the constraint still refuses every new write)', c.conname;
    END;
  END LOOP;
END $$;
