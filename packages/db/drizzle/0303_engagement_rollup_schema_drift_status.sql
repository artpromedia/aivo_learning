-- Mobile E2E run 36425013217 reached the engagement rollup and failed with
-- SQLSTATE 23502 on an out-of-band status column. completion-rollup.ts writes
-- only the columns declared in the repository schema; 0302 relaxed milestone_id
-- and staging then surfaced another required, defaultless column. Relax any
-- similarly drifted required columns without dropping columns or defaults.

DO $$
DECLARE
  target record;
BEGIN
  FOR target IN
    SELECT columns.table_name, columns.column_name
    FROM information_schema.columns AS columns
    JOIN (
      VALUES
        ('learner_streaks', ARRAY[
          'id', 'learner_id', 'current_streak', 'longest_streak',
          'last_active_date', 'updated_at'
        ]::text[]),
        ('learner_milestones', ARRAY[
          'id', 'learner_id', 'type', 'title', 'description',
          'metadata', 'shared', 'created_at'
        ]::text[]),
        ('learner_badges', ARRAY[
          'id', 'learner_id', 'badge_key', 'earned_at'
        ]::text[])
    ) AS declared(table_name, declared_columns)
      ON declared.table_name = columns.table_name
    WHERE columns.table_schema = 'public'
      AND columns.is_nullable = 'NO'
      AND columns.column_default IS NULL
      AND NOT (columns.column_name = ANY(declared.declared_columns))
  LOOP
    EXECUTE format(
      'ALTER TABLE public.%I ALTER COLUMN %I DROP NOT NULL',
      target.table_name,
      target.column_name
    );
  END LOOP;
END $$;
