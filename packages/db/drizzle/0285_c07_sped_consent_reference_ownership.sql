-- C07 — bind every consent's plan/version reference to the consent's OWN
-- learner and plan, structurally.
--
-- Application-layer checks (services/iep-svc/src/lib/consent-binding.ts)
-- resolve every caller-supplied planId/versionId inside the authenticated
-- tenant and the authorized learner for EVERY consent kind. These constraints
-- make a foreign plan, a version of another plan, or a version without its
-- plan UNSTORABLE on sped_consents even if a future write path forgets:
--
--   sped_iep_versions_id_plan_uq            backing UNIQUE (id, plan_id) so a
--                                           composite FK can target it
--   sped_consents_plan_learner_fk           (plan_id, learner_id) -> sped_iep_plans
--                                           (id, learner_id)  [UNIQUE from 0275]
--   sped_consents_version_plan_fk           (version_id, plan_id) -> sped_iep_versions
--                                           (id, plan_id)
--   sped_consents_version_requires_plan_chk version_id IS NULL OR plan_id IS NOT NULL
--                                           (MATCH SIMPLE would otherwise let a
--                                           plan-less version_id through)
--
-- Real nullable workflow states stay valid: NULL plan_id (records release,
-- an initial-evaluation request before a plan head exists) and NULL
-- version_id (plan-bound only) pass MATCH SIMPLE.
--
-- Legacy rows: the constraints are added NOT VALID (enforced for every new
-- and updated row immediately) and then VALIDATED here when the table is
-- clean. When historical rows violate one, that constraint is left NOT VALID
-- with a NOTICE naming the count — this migration never deletes, relabels or
-- guesses a binding. Run the read-only report
--   node packages/db/scripts/report-consent-invalid-references.mjs
-- to list the rows and generate the reviewable quarantine SQL, then
--   ALTER TABLE sped_consents VALIDATE CONSTRAINT <name>;
-- (the report prints the exact statement) once the rows are corrected.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sped_iep_versions_id_plan_uq') THEN
    ALTER TABLE "sped_iep_versions" ADD CONSTRAINT "sped_iep_versions_id_plan_uq" UNIQUE ("id", "plan_id");
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sped_consents_plan_learner_fk') THEN
    ALTER TABLE "sped_consents" ADD CONSTRAINT "sped_consents_plan_learner_fk"
      FOREIGN KEY ("plan_id", "learner_id") REFERENCES "sped_iep_plans"("id", "learner_id") NOT VALID;
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sped_consents_version_plan_fk') THEN
    ALTER TABLE "sped_consents" ADD CONSTRAINT "sped_consents_version_plan_fk"
      FOREIGN KEY ("version_id", "plan_id") REFERENCES "sped_iep_versions"("id", "plan_id") NOT VALID;
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sped_consents_version_requires_plan_chk') THEN
    ALTER TABLE "sped_consents" ADD CONSTRAINT "sped_consents_version_requires_plan_chk"
      CHECK ("version_id" IS NULL OR "plan_id" IS NOT NULL) NOT VALID;
  END IF;
END $$;
--> statement-breakpoint
DO $$
DECLARE
  plan_mismatches integer;
  version_mismatches integer;
  planless_versions integer;
BEGIN
  SELECT count(*) INTO plan_mismatches
  FROM "sped_consents" c
  LEFT JOIN "sped_iep_plans" p ON p."id" = c."plan_id" AND p."learner_id" = c."learner_id"
  WHERE c."plan_id" IS NOT NULL AND p."id" IS NULL;

  SELECT count(*) INTO version_mismatches
  FROM "sped_consents" c
  LEFT JOIN "sped_iep_versions" v ON v."id" = c."version_id" AND v."plan_id" = c."plan_id"
  WHERE c."version_id" IS NOT NULL AND c."plan_id" IS NOT NULL AND v."id" IS NULL;

  SELECT count(*) INTO planless_versions
  FROM "sped_consents" c
  WHERE c."version_id" IS NOT NULL AND c."plan_id" IS NULL;

  IF plan_mismatches = 0 THEN
    ALTER TABLE "sped_consents" VALIDATE CONSTRAINT "sped_consents_plan_learner_fk";
  ELSE
    RAISE NOTICE '0285 C07: % sped_consents row(s) reference a plan_id that is not their learner''s — sped_consents_plan_learner_fk stays NOT VALID (new rows are enforced). Run packages/db/scripts/report-consent-invalid-references.mjs, repair, then VALIDATE CONSTRAINT.', plan_mismatches;
  END IF;

  IF version_mismatches = 0 THEN
    ALTER TABLE "sped_consents" VALIDATE CONSTRAINT "sped_consents_version_plan_fk";
  ELSE
    RAISE NOTICE '0285 C07: % sped_consents row(s) reference a version_id that is not of their plan_id — sped_consents_version_plan_fk stays NOT VALID (new rows are enforced). Run packages/db/scripts/report-consent-invalid-references.mjs, repair, then VALIDATE CONSTRAINT.', version_mismatches;
  END IF;

  IF planless_versions = 0 THEN
    ALTER TABLE "sped_consents" VALIDATE CONSTRAINT "sped_consents_version_requires_plan_chk";
  ELSE
    RAISE NOTICE '0285 C07: % sped_consents row(s) carry a version_id without a plan_id — sped_consents_version_requires_plan_chk stays NOT VALID (new rows are enforced). Run packages/db/scripts/report-consent-invalid-references.mjs, repair, then VALIDATE CONSTRAINT.', planless_versions;
  END IF;
END $$;
