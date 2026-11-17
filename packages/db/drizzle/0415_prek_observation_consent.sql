-- PreK / K observation consent & protocol revision (audit item A2).
-- Owner: assessment-svc (routes/prek-observations.ts writes + reads).
--
-- Records the observation protocol revision and a reference to the active
-- guardian consent basis in force when the observation is recorded. Both
-- columns remain nullable so pre-0415 historical rows keep reading without
-- synthetic backfill.
ALTER TABLE "prek_observation_evidence"
  ADD COLUMN IF NOT EXISTS "protocol_revision" varchar(64);
--> statement-breakpoint
ALTER TABLE "prek_observation_evidence"
  ADD COLUMN IF NOT EXISTS "consent_basis_ref" varchar(160);
