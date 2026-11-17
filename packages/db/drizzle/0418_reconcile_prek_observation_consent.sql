-- A database that applied the learner-stage branch before the merge has a
-- later migration timestamp than main's 0415, so Drizzle skips that entry.
-- Reassert its nullable columns without changing existing observations.
ALTER TABLE "prek_observation_evidence"
  ADD COLUMN IF NOT EXISTS "protocol_revision" varchar(64);
--> statement-breakpoint
ALTER TABLE "prek_observation_evidence"
  ADD COLUMN IF NOT EXISTS "consent_basis_ref" varchar(160);
--> statement-breakpoint
DO $$
DECLARE
  canonical_hash constant text := '601cd8ab4decd3812c0e385f2092d89b510687891daeca1140467b84a1b867d6';
BEGIN
  IF (
    SELECT count(*) FROM pg_attribute
    WHERE attrelid = 'prek_observation_evidence'::regclass
      AND NOT attisdropped AND NOT attnotnull
      AND (
        (attname = 'protocol_revision' AND format_type(atttypid, atttypmod) = 'character varying(64)')
        OR (attname = 'consent_basis_ref' AND format_type(atttypid, atttypmod) = 'character varying(160)')
      )
  ) <> 2 THEN
    RAISE EXCEPTION 'Cannot reconcile 0415: observation consent columns have incompatible definitions';
  END IF;

  IF EXISTS (
    SELECT 1 FROM drizzle.__drizzle_migrations
    WHERE created_at = 1794805195079 AND hash <> canonical_hash
  ) THEN
    RAISE EXCEPTION 'Cannot reconcile 0415: recorded migration hash differs from the canonical file';
  END IF;

  -- The migrator skips 0415 on the diverged branch even though its journal
  -- row is missing. Record it only after its complete schema effect is proven.
  INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
  SELECT canonical_hash, 1794805195079
  WHERE NOT EXISTS (
    SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at = 1794805195079
  );
END $$;
