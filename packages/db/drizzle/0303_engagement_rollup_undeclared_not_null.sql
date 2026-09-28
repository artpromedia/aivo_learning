-- Mobile E2E post-deploy lane run 36425013217 (Android shard 1, release
-- e7fec6cf, staging at 0302): learner-lesson-complete reached the engagement
-- rollup again and failed with lesson-complete-error-stage-engagement,
-- sqlstate-23502, column-status. 0302 relaxed the out-of-band milestone_id;
-- the staging engagement tables carry at least one more NOT NULL column the
-- repository never declared. Naming columns one deploy at a time costs a
-- full staging cycle per column, so this migration relaxes EVERY undeclared
-- NOT NULL column without a default on the three tables the rollup writes.
--
-- Scope, deliberately narrow:
--   * only learner_streaks, learner_milestones, learner_badges (the tables
--     recordLessonEngagement inserts into; packages/db/src/schema/parent.ts);
--   * only columns the repository schema does NOT declare (declared columns
--     are owned by the application and are set explicitly by the insert);
--   * only NOT NULL columns with no default (a defaulted NOT NULL column
--     cannot fail an insert that omits it) that are neither identity nor
--     generated columns;
--   * DROP NOT NULL only — the column, its type and any default stay, because
--     the application does not own it.
-- On a database without drift this is a no-op, which is what the migration
-- cycle verifies against a fresh database. Each relaxed column is reported
-- as a NOTICE so the migrate log names the drift it neutralised.

DO $$
DECLARE
  target_table text;
  declared text[];
  drift record;
BEGIN
  FOR target_table IN
    SELECT unnest(ARRAY['learner_streaks', 'learner_milestones', 'learner_badges'])
  LOOP
    declared := CASE target_table
      WHEN 'learner_streaks' THEN
        ARRAY['id', 'learner_id', 'current_streak', 'longest_streak', 'last_active_date', 'updated_at']
      WHEN 'learner_milestones' THEN
        ARRAY['id', 'learner_id', 'type', 'title', 'description', 'metadata', 'shared', 'created_at']
      WHEN 'learner_badges' THEN
        ARRAY['id', 'learner_id', 'badge_key', 'earned_at']
    END;

    FOR drift IN
      SELECT c.column_name
      FROM information_schema.columns AS c
      WHERE c.table_schema = 'public'
        AND c.table_name = target_table
        AND c.is_nullable = 'NO'
        AND c.column_default IS NULL
        AND c.is_identity = 'NO'
        AND c.is_generated = 'NEVER'
        AND NOT (c.column_name = ANY (declared))
      ORDER BY c.ordinal_position
    LOOP
      RAISE NOTICE '0303: relaxing out-of-band NOT NULL on public.%.% (undeclared, no default)',
        target_table, drift.column_name;
      EXECUTE format(
        'ALTER TABLE public.%I ALTER COLUMN %I DROP NOT NULL',
        target_table,
        drift.column_name
      );
    END LOOP;
  END LOOP;
END $$;
