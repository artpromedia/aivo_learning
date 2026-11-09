-- Migration 0013 was intended to replace the 0010 FKs on the IEP authoring
-- children with ON DELETE CASCADE, but 0010's inline REFERENCES produced
-- Postgres *default* constraint names (iep_present_levels_iep_profile_id_fkey,
-- iep_services_iep_profile_id_fkey), while 0013 dropped the drizzle-style
-- names (*_iep_profiles_id_fk) — a silent no-op — and then ADDed the cascading
-- constraint as a SECOND FK on the same column. Because a delete must satisfy
-- every FK, the surviving NO ACTION duplicates defeated the cascade: deleting
-- an iep_profiles row with children still raised 23503, exactly what the
-- iep-authoring-cascade regression test guards against.
--
-- Drop the stale default-named duplicates; the cascading constraints from
-- 0013 remain and become effective. Idempotent via IF EXISTS.
ALTER TABLE "iep_present_levels"
  DROP CONSTRAINT IF EXISTS "iep_present_levels_iep_profile_id_fkey";
ALTER TABLE "iep_services"
  DROP CONSTRAINT IF EXISTS "iep_services_iep_profile_id_fkey";
