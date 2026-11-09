-- F02 — placeholder pins are unrepresentable in model_deployment_bindings.
--
-- The repo's deliberate HOLD markers — the all-zero artifact digest ("no
-- signed build exists yet"; twin of PLACEHOLDER_DIGEST in
-- infra/runpod/aivo_runpod/config.py) and a deployment_id carrying
-- PLACEHOLDER (minted only by hand-editing a manifest; a real id comes from
-- an ADR 0018 traffic-stage binding) — passed every 0248/0263 rule: all-zero
-- is valid sha256 hex and deployment_id was only checked non-empty. A direct
-- SQL write could therefore park a placeholder-pinned row in the registry and
-- have it flow into signed receipts. After this migration the database itself
-- refuses both markers on INSERT and UPDATE, with exactly the rules of the
-- shared golden corpus (packages/aivo-intelligence-contracts/schemas/golden/
-- binding-invariants.json — TS, JSON Schema, Python and this file are
-- parity-tested against it):
--
--   artifact_digest_not_placeholder_ck    artifact_digest <> sha256:0{64}
--   deployment_id_not_placeholder_ck      deployment_id !~* 'placeholder'
--
-- Same posture as 0248: preflight fails loudly on UNEXPLAINED legacy rows
-- (nothing is silently grandfathered); an operator-explained row is
-- quarantined (active = false, never re-activatable); the CHECKs are added
-- NOT VALID (enforced for every new write at once) then VALIDATEd, and a
-- constraint an explained row still violates stays NOT VALID with a NOTICE.
-- The shared preflight predicate model_binding_row_is_valid() is replaced so
-- it cannot drift from the constraints (the 0263 pattern).
-- Runbook: docs/aivo-model-program/INFERENCE_SECURITY_RUNBOOK.md §10.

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
-- The explanation ledger exists wherever 0248 ran; created idempotently here
-- so this preflight can consult it on any registry.
CREATE TABLE IF NOT EXISTS "model_binding_invariant_exceptions" (
  "deployment_id" text PRIMARY KEY NOT NULL,
  "reason" text NOT NULL,
  "recorded_by" text NOT NULL,
  "ticket" text,
  "recorded_at" timestamp DEFAULT now() NOT NULL,
  "quarantined_at" timestamp,
  CONSTRAINT "model_binding_invariant_exceptions_reason_ck" CHECK (length(btrim("reason")) >= 20),
  CONSTRAINT "model_binding_invariant_exceptions_recorded_by_ck" CHECK (length(btrim("recorded_by")) >= 3)
);
--> statement-breakpoint
-- Preflight: refuse UNEXPLAINED placeholder-pinned legacy rows, fail loudly.
DO $$
DECLARE
  bad_count integer;
  bad_ids text;
BEGIN
  SELECT count(*), string_agg(b.deployment_id, ', ' ORDER BY b.deployment_id)
    INTO bad_count, bad_ids
    FROM model_deployment_bindings b
   WHERE (b.deployment_id ~* 'placeholder'
          OR b.artifact_digest = 'sha256:' || repeat('0', 64))
     AND NOT EXISTS (SELECT 1 FROM model_binding_invariant_exceptions e WHERE e.deployment_id = b.deployment_id);
  IF bad_count > 0 THEN
    RAISE EXCEPTION USING
      MESSAGE = format('0277_model_binding_placeholder_refusal: %s unexplained legacy row(s) carry placeholder pins: %s', bad_count, bad_ids),
      HINT = 'Record each deployment_id in model_binding_invariant_exceptions (reason >= 20 chars, recorded_by, ticket) or correct the row, then re-run. INFERENCE_SECURITY_RUNBOOK.md section 10.',
      ERRCODE = 'check_violation';
  END IF;
END $$;
--> statement-breakpoint
-- Quarantine EXPLAINED placeholder rows BEFORE the constraints exist (a
-- NOT VALID CHECK would otherwise refuse this very UPDATE); only still-ACTIVE
-- rows are touched, so re-running the migration never re-updates one.
WITH invalid AS (
  SELECT b.deployment_id
    FROM model_deployment_bindings b
    JOIN model_binding_invariant_exceptions e ON e.deployment_id = b.deployment_id
   WHERE b.active
     AND (b.deployment_id ~* 'placeholder'
          OR b.artifact_digest = 'sha256:' || repeat('0', 64))
), quarantined AS (
  UPDATE model_deployment_bindings b SET active = false
   WHERE b.deployment_id IN (SELECT deployment_id FROM invalid)
  RETURNING b.deployment_id
)
UPDATE model_binding_invariant_exceptions e SET quarantined_at = now()
 WHERE e.deployment_id IN (SELECT deployment_id FROM quarantined)
   AND e.quarantined_at IS NULL;
--> statement-breakpoint
-- Row-level constraints (NOT VALID: enforced for every new write at once;
-- validated below where no explained row violates them). Idempotent.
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
-- Validate what history allows; leave the rest NOT VALID (still enforced on
-- every write) with a NOTICE naming it.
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
      RAISE NOTICE '0277_model_binding_placeholder_refusal: constraint % stays NOT VALID — an explained legacy row violates it (row quarantined; the constraint still refuses every new write)', c.conname;
    END;
  END LOOP;
END $$;
