-- ============================================================================
-- DOWN migration for journaled migration 0408_shadowed_constraint_reassert
-- Reverses: drizzle/0408_shadowed_constraint_reassert.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Reversal scope (same rule as 0367's down): 0408 only re-asserts what 0388
-- and 0393 define. Reversing it must NOT remove those migrations' effects, so
-- this down re-states the same end state with the forward file's guard — a
-- strict no-op on a healthy database that leaves a repaired one repaired,
-- and a loud failure (no row touched) where rows violate the definitions.
-- ============================================================================

DO $$
DECLARE
  c record;
  live text;
  live_valid boolean;
  bad bigint;
BEGIN
  FOR c IN
    SELECT * FROM (VALUES
      (
        'main_brain_findings',
        'chk_mbf_finding_type',
        $chk$"finding_type" IN ('insufficient_evidence','not_assessed','progressing','mastered_with_support','mastered_independent','plateau','volatile','access_barrier','prerequisite_gap','sustained_regression','stale_evidence','rebaseline_due','transfer_hypothesis')$chk$,
        $def$CHECK ((finding_type = ANY (ARRAY['insufficient_evidence'::text, 'not_assessed'::text, 'progressing'::text, 'mastered_with_support'::text, 'mastered_independent'::text, 'plateau'::text, 'volatile'::text, 'access_barrier'::text, 'prerequisite_gap'::text, 'sustained_regression'::text, 'stale_evidence'::text, 'rebaseline_due'::text, 'transfer_hypothesis'::text])))$def$
      ),
      (
        'learning_content_reviews',
        'learning_content_reviews_content_kind_check',
        $chk$"content_kind" IN ('project_template','project_rubric','co_learning_followup','co_learning_cue_set','explanation_extension','cross_domain_relation','cross_domain_no_bridge','studio_practice_wrapper','studio_practice_lessons')$chk$,
        $def$CHECK ((content_kind = ANY (ARRAY['project_template'::text, 'project_rubric'::text, 'co_learning_followup'::text, 'co_learning_cue_set'::text, 'explanation_extension'::text, 'cross_domain_relation'::text, 'cross_domain_no_bridge'::text, 'studio_practice_wrapper'::text, 'studio_practice_lessons'::text])))$def$
      )
    ) AS v(tbl, con, expr, expected)
  LOOP
    IF to_regclass(format('public.%I', c.tbl)) IS NULL THEN
      RAISE EXCEPTION '0408: table public.% does not exist; refusing to guess its % definition', c.tbl, c.con;
    END IF;

    live := NULL;
    live_valid := NULL;
    SELECT pg_get_constraintdef(k.oid), k.convalidated INTO live, live_valid
      FROM pg_constraint k
     WHERE k.conrelid = to_regclass(format('public.%I', c.tbl))
       AND k.conname = c.con
       AND k.contype = 'c';

    IF live IS NOT DISTINCT FROM c.expected AND live_valid THEN
      CONTINUE; -- already current: strict no-op
    END IF;

    EXECUTE format('SELECT count(*) FROM public.%I WHERE (%s) IS FALSE', c.tbl, c.expr) INTO bad;
    IF bad > 0 THEN
      RAISE EXCEPTION '0408: % row(s) in public.% violate the expected % (live definition: %); no row was changed -- resolve them, then re-run the migration',
        bad, c.tbl, c.con, coalesce(live, '<missing>');
    END IF;

    RAISE NOTICE '0408: re-asserting %.% (live definition: %)', c.tbl, c.con, coalesce(live, '<missing>');
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I', c.tbl, c.con);
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (%s)', c.tbl, c.con, c.expr);
  END LOOP;
END $$;
