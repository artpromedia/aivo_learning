-- Privacy-erasure fence for workforce_directory_members (0446): its user_id
-- column makes it subject-keyed to the fence rule, like every other table
-- carrying one of the fence function's candidate columns (0353 / 0435). The
-- ids it holds are workforce directory users, so the fence is quiet in
-- practice — but the invariant that 0353's fence loop can rebuild every
-- fence from the column names alone stays whole.
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace pn ON pn.oid = p.pronamespace
     WHERE pn.nspname = 'public' AND p.proname = 'aivo_check_privacy_fence'
  ) AND to_regclass('public.workforce_directory_members') IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM pg_trigger g
      JOIN pg_class r ON r.oid = g.tgrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'workforce_directory_members'
       AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence
      BEFORE INSERT OR UPDATE ON public.workforce_directory_members
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
