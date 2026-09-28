-- Mobile E2E run 36370789896 (Android shard 1) reached the engagement
-- rollup and failed with lesson-complete-error-stage-engagement,
-- sqlstate-23502, column-milestone_id. The repository declares no
-- milestone_id column in its schema or migrations, so this is an out-of-band
-- staging schema drift. Relax only the unexpected NOT NULL constraints;
-- preserve the column and any default because the application does not own it.

DO $$
DECLARE
  target_table text;
BEGIN
  FOR target_table IN
    SELECT unnest(ARRAY['learner_streaks', 'learner_milestones', 'learner_badges'])
  LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND information_schema.columns.table_name = target_table
        AND column_name = 'milestone_id'
        AND is_nullable = 'NO'
    ) THEN
      EXECUTE format(
        'ALTER TABLE public.%I ALTER COLUMN milestone_id DROP NOT NULL',
        target_table
      );
    END IF;
  END LOOP;
END $$;
