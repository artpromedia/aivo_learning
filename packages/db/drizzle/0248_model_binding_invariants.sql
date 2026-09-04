-- CC-09 — model_deployment_bindings invariants AT THE DATABASE
-- (closes P1-DB-NO-CHECK-CONSTRAINTS; complements 0201 + 0215).
--
-- Until now every binding invariant lived only in application code
-- (model-serving-svc contracts.py / config_validator.py). A direct SQL write
-- could create a synthetic-justified, rollback-less, unverified production
-- binding. After this migration the database itself refuses such a row on
-- INSERT and on UPDATE, with exactly the rules of the shared golden corpus
-- packages/aivo-intelligence-contracts/schemas/golden/binding-invariants.json
-- (TS, JSON Schema, Python and this file are parity-tested against it):
--
--   stage_ck                      stage ∈ offline|shadow|staging|canary|production
--   model_family_ck               model_id ∈ AIVO_MODEL_FAMILY (family-level only)
--   ids_nonempty_ck               deployment_id / model_version non-empty
--   artifact_digest_ck            artifact_digest ~ ^sha256:[0-9a-f]{64}$
--   gateway_route_ck              gateway_route is a model-serving-svc:/v1/… ROUTE
--                                 (never a runtime address), ≤ 200 chars
--   scorecard_keys_ck             scorecard is an object with EXACTLY the
--                                 contract keys (no learner/tenant/adapter
--                                 dimension can hide inside it) and ≥ 1 manifest
--   scorecard_origin_ck           scorecard.dataOrigin ∈ real|synthetic|mixed
--   scorecard_describes_model_ck  scorecard.modelId/modelVersion == row's
--   traffic_real_data_ck          canary/production ⇒ dataOrigin = real (inv. 19)
--   traffic_rollback_ck           canary/production ⇒ rollback target named
--   traffic_verified_receipt_ck   canary/production ⇒ receipt_status = verified
--   rollback_not_self_ck          a binding is not its own rollback target
--   trigger rollback_target_guard (referencing side) the named rollback target
--                                 EXISTS, describes the SAME model and is itself
--                                 verified — on INSERT, on re-activation and on
--                                 any change of the fields involved
--   trigger rollback_target_referenced_guard (TARGET side) a row that is some
--                                 binding's rollback target cannot be deleted,
--                                 renamed, moved to another model or downgraded
--                                 from verified — the pair stays consistent no
--                                 matter WHICH row a direct write touches
--   rollback_target_fk            self-referential FOREIGN KEY
--                                 (rollback_deployment_id → deployment_id)
--                                 ON DELETE/UPDATE RESTRICT: the declarative
--                                 second line behind the target-side trigger
--
-- LEGACY ROWS — preflight, fail closed (never silently grandfathered):
--   1. Every existing row is evaluated against the SAME predicate. A violating
--      row that is not explained in model_binding_invariant_exceptions makes
--      this migration RAISE and roll back — nothing changes.
--   2. To explain a row, an operator creates the ledger by hand with the DDL
--      below (CREATE TABLE IF NOT EXISTS — the migration is idempotent on it),
--      inserts (deployment_id, reason ≥ 20 chars, recorded_by[, ticket]), and
--      re-runs the migration. Explained violators are QUARANTINED: active =
--      false and quarantined_at stamped. They stay visible and can never be
--      re-activated (an UPDATE re-checks every constraint).
--   3. Constraints (the CHECKs and the rollback-target FK) are added NOT VALID
--      (enforced for every new INSERT/UPDATE immediately) and then VALIDATEd
--      one by one; a constraint an explained row still violates is left NOT
--      VALID with a NOTICE — it still blocks every write, only the historical
--      row survives. Re-running the migration is a no-op (idempotent).
-- Runbook: docs/aivo-model-program/INFERENCE_SECURITY_RUNBOOK.md §10.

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
-- One predicate, used by the preflight (as a function so it cannot drift from
-- the constraints below) — TRUE when a row satisfies every row-level invariant.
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
--> statement-breakpoint
-- Preflight: refuse UNEXPLAINED invalid legacy rows (row-level rules + the
-- cross-row rollback-target rule). Explained rows pass this gate.
DO $$
DECLARE
  bad_count integer;
  bad_ids text;
BEGIN
  SELECT count(*), string_agg(b.deployment_id, ', ' ORDER BY b.deployment_id)
    INTO bad_count, bad_ids
    FROM model_deployment_bindings b
   WHERE (
           NOT model_binding_row_is_valid(b.deployment_id, b.model_id, b.model_version, b.artifact_digest,
                                          b.stage, b.scorecard, b.gateway_route, b.rollback_deployment_id,
                                          b.receipt_status)
           OR (b.rollback_deployment_id IS NOT NULL AND NOT EXISTS (
                 SELECT 1 FROM model_deployment_bindings t
                  WHERE t.deployment_id = b.rollback_deployment_id
                    AND t.model_id = b.model_id
                    AND t.receipt_status = 'verified'))
         )
     AND NOT EXISTS (SELECT 1 FROM model_binding_invariant_exceptions e WHERE e.deployment_id = b.deployment_id);
  IF bad_count > 0 THEN
    RAISE EXCEPTION USING
      MESSAGE = format('0248_model_binding_invariants: %s unexplained legacy row(s) violate the binding invariants: %s', bad_count, bad_ids),
      HINT = 'Record each deployment_id in model_binding_invariant_exceptions (reason >= 20 chars, recorded_by, ticket) or correct the row, then re-run. INFERENCE_SECURITY_RUNBOOK.md section 10.',
      ERRCODE = 'check_violation';
  END IF;
END $$;
--> statement-breakpoint
-- Quarantine EXPLAINED invalid rows BEFORE any constraint exists (a NOT VALID
-- constraint would otherwise refuse this very UPDATE): never active again.
-- Only rows that are still ACTIVE are touched, so re-running this migration
-- (idempotent by contract) never re-updates an already-quarantined row — the
-- NOT VALID CHECKs created by the first run would refuse that UPDATE.
WITH invalid AS (
  SELECT b.deployment_id
    FROM model_deployment_bindings b
    JOIN model_binding_invariant_exceptions e ON e.deployment_id = b.deployment_id
   WHERE b.active
     AND (
           NOT model_binding_row_is_valid(b.deployment_id, b.model_id, b.model_version, b.artifact_digest,
                                          b.stage, b.scorecard, b.gateway_route, b.rollback_deployment_id,
                                          b.receipt_status)
           OR (b.rollback_deployment_id IS NOT NULL AND NOT EXISTS (
                 SELECT 1 FROM model_deployment_bindings t
                  WHERE t.deployment_id = b.rollback_deployment_id
                    AND t.model_id = b.model_id
                    AND t.receipt_status = 'verified'))
         )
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
      ('model_deployment_bindings_stage_ck',
       $c$ CHECK ("stage" IN ('offline', 'shadow', 'staging', 'canary', 'production')) $c$),
      ('model_deployment_bindings_model_family_ck',
       $c$ CHECK ("model_id" IN ('aivo-educore', 'aivo-embed', 'aivo-rerank', 'aivo-safety', 'aivo-kt',
                                 'aivo-policy', 'aivo-formative', 'aivo-vision', 'aivo-asr', 'aivo-tts')) $c$),
      ('model_deployment_bindings_ids_nonempty_ck',
       $c$ CHECK (length("deployment_id") > 0 AND length("model_version") > 0) $c$),
      ('model_deployment_bindings_artifact_digest_ck',
       $c$ CHECK ("artifact_digest" ~ '^sha256:[0-9a-f]{64}$') $c$),
      ('model_deployment_bindings_gateway_route_ck',
       $c$ CHECK ("gateway_route" ~ '^model-serving-svc:\/v1\/[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*$'
                  AND length("gateway_route") <= 200) $c$),
      ('model_deployment_bindings_scorecard_keys_ck',
       $c$ CHECK (jsonb_typeof("scorecard") = 'object'
                  AND "scorecard" ?& ARRAY['scorecardId', 'modelId', 'modelVersion', 'evaluatedAt', 'dataOrigin', 'datasetManifestIds']
                  AND ("scorecard" - ARRAY['scorecardId', 'modelId', 'modelVersion', 'evaluatedAt', 'dataOrigin', 'datasetManifestIds']) = '{}'::jsonb
                  AND length(coalesce("scorecard"->>'scorecardId', '')) > 0
                  AND (CASE WHEN jsonb_typeof("scorecard"->'datasetManifestIds') = 'array'
                            THEN jsonb_array_length("scorecard"->'datasetManifestIds') >= 1 ELSE false END)) $c$),
      ('model_deployment_bindings_scorecard_origin_ck',
       $c$ CHECK ("scorecard"->>'dataOrigin' IN ('real', 'synthetic', 'mixed')) $c$),
      ('model_deployment_bindings_scorecard_describes_model_ck',
       $c$ CHECK ("scorecard"->>'modelId' = "model_id" AND "scorecard"->>'modelVersion' = "model_version") $c$),
      ('model_deployment_bindings_traffic_real_data_ck',
       $c$ CHECK ("stage" NOT IN ('canary', 'production') OR "scorecard"->>'dataOrigin' = 'real') $c$),
      ('model_deployment_bindings_traffic_rollback_ck',
       $c$ CHECK ("stage" NOT IN ('canary', 'production') OR "rollback_deployment_id" IS NOT NULL) $c$),
      ('model_deployment_bindings_traffic_verified_receipt_ck',
       $c$ CHECK ("stage" NOT IN ('canary', 'production') OR "receipt_status" = 'verified') $c$),
      ('model_deployment_bindings_rollback_not_self_ck',
       $c$ CHECK ("rollback_deployment_id" IS NULL OR "rollback_deployment_id" <> "deployment_id") $c$)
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
       AND conname LIKE 'model_deployment_bindings_%_ck'
       AND NOT convalidated
     ORDER BY conname
  LOOP
    BEGIN
      EXECUTE format('ALTER TABLE "model_deployment_bindings" VALIDATE CONSTRAINT %I', c.conname);
    EXCEPTION WHEN check_violation THEN
      RAISE NOTICE '0248_model_binding_invariants: constraint % stays NOT VALID — an explained legacy row violates it (row quarantined; the constraint still refuses every new write)', c.conname;
    END;
  END LOOP;
END $$;
--> statement-breakpoint
-- Cross-row rule, REFERENCING side: a rollback target must exist, describe the
-- same model and be verified. Fires on INSERT, on (re-)activation and on any
-- UPDATE touching the fields involved. An UPDATE that leaves the row INACTIVE
-- (deactivation, quarantine, edits to a parked row) is never blocked here —
-- an inactive row is not served; activating it re-runs the full check, so a
-- quarantined row whose target vanished can never be switched back on.
CREATE OR REPLACE FUNCTION model_binding_rollback_target_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  target_model text;
  target_receipt text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.active = false THEN
    RETURN NEW;
  END IF;
  IF NEW.rollback_deployment_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT model_id, receipt_status INTO target_model, target_receipt
    FROM model_deployment_bindings
   WHERE deployment_id = NEW.rollback_deployment_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'model_deployment_bindings: rollback target % does not exist', NEW.rollback_deployment_id
      USING ERRCODE = 'check_violation';
  END IF;
  IF target_model <> NEW.model_id THEN
    RAISE EXCEPTION 'model_deployment_bindings: rollback target % belongs to model %, not %',
      NEW.rollback_deployment_id, target_model, NEW.model_id USING ERRCODE = 'check_violation';
  END IF;
  IF target_receipt IS DISTINCT FROM 'verified' THEN
    RAISE EXCEPTION 'model_deployment_bindings: rollback target % is not a verified binding', NEW.rollback_deployment_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "model_binding_rollback_target_guard" ON "model_deployment_bindings";
--> statement-breakpoint
CREATE TRIGGER "model_binding_rollback_target_guard"
  BEFORE INSERT OR UPDATE OF "rollback_deployment_id", "model_id", "stage", "deployment_id", "active"
  ON "model_deployment_bindings"
  FOR EACH ROW EXECUTE FUNCTION model_binding_rollback_target_guard();
--> statement-breakpoint
-- Cross-row rule, TARGET side (review fix): the row a binding names as its
-- rollback target must stay what the referencing side verified — present,
-- same id, same model, verified. Without this, three direct writes that never
-- touch the production row (DELETE the target, rename it, downgrade its
-- receipt, move it to another model) would silently leave an ACTIVE
-- canary/production binding without a valid rollback path. Protects EVERY
-- referencing row (active or parked): the pair is the invariant.
CREATE OR REPLACE FUNCTION model_binding_rollback_target_referenced_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  dependents text;
  dependent_count integer;
  why text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    why := 'deleted';
  ELSIF NEW.deployment_id IS DISTINCT FROM OLD.deployment_id THEN
    why := format('renamed to %s', NEW.deployment_id);
  ELSIF NEW.model_id IS DISTINCT FROM OLD.model_id THEN
    why := format('moved to model %s', NEW.model_id);
  ELSIF NEW.receipt_status IS DISTINCT FROM 'verified' THEN
    why := format('downgraded to receipt_status %s', NEW.receipt_status);
  ELSE
    RETURN NEW;
  END IF;
  SELECT count(*), string_agg(d.deployment_id, ', ' ORDER BY d.deployment_id)
    INTO dependent_count, dependents
    FROM model_deployment_bindings d
   WHERE d.rollback_deployment_id = OLD.deployment_id
     AND d.deployment_id <> OLD.deployment_id;
  IF dependent_count > 0 THEN
    RAISE EXCEPTION 'model_deployment_bindings: % is the rollback target of % binding(s) (%) and cannot be %',
      OLD.deployment_id, dependent_count, dependents, why USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "model_binding_rollback_target_referenced_guard" ON "model_deployment_bindings";
--> statement-breakpoint
CREATE TRIGGER "model_binding_rollback_target_referenced_guard"
  BEFORE UPDATE OF "deployment_id", "model_id", "receipt_status" OR DELETE
  ON "model_deployment_bindings"
  FOR EACH ROW EXECUTE FUNCTION model_binding_rollback_target_referenced_guard();
--> statement-breakpoint
-- Declarative second line for existence + identity of the target: a
-- self-referential FOREIGN KEY. RESTRICT is checked immediately (never
-- deferred). Added NOT VALID (enforced for every new write and for every
-- delete/rename of a referenced row at once) and validated below; an
-- explained legacy row whose target is gone leaves it NOT VALID with a NOTICE
-- — the row is quarantined and can never be re-activated (the referencing
-- trigger re-checks on activation).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'model_deployment_bindings_rollback_target_fk') THEN
    ALTER TABLE "model_deployment_bindings"
      ADD CONSTRAINT "model_deployment_bindings_rollback_target_fk"
      FOREIGN KEY ("rollback_deployment_id") REFERENCES "model_deployment_bindings" ("deployment_id")
      ON DELETE RESTRICT ON UPDATE RESTRICT NOT VALID;
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'model_deployment_bindings_rollback_target_fk' AND NOT convalidated) THEN
    BEGIN
      ALTER TABLE "model_deployment_bindings" VALIDATE CONSTRAINT "model_deployment_bindings_rollback_target_fk";
    EXCEPTION WHEN foreign_key_violation THEN
      RAISE NOTICE '0248_model_binding_invariants: model_deployment_bindings_rollback_target_fk stays NOT VALID — an explained legacy row names a rollback target that no longer exists (row quarantined; the constraint still refuses every new write and still protects every existing target)';
    END;
  END IF;
END $$;
