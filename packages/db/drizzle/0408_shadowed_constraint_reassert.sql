-- Re-assert two CHECK constraints whose replacement a long-lived database
-- can have skipped.
--
-- 0388_main_brain_transfer_hypothesis (`when` 1792526404499) only drops and
-- re-adds chk_mbf_finding_type to admit 'transfer_hypothesis'. On staging the
-- twf6vb stack's seven migrations had already moved the journal head to
-- 1792526404506 under their old tags, so the migrator skipped main's 0388,
-- and the evidence-based backfill counts it as recorded: its constraint name
-- exists (with the OLD list), and the replacement rule only replays
-- unrecorded entries. 0389_cross_domain_review_controls' replacement of
-- learning_content_reviews_content_kind_check was skipped there the same way
-- (heal run 42926451828: "skipping data-only statement 0"); 0393 re-creates
-- it, but whether 0393 executed or was only recorded on staging is not
-- evidenced. Reproduced by scripts/migrations/staging-reconcile-rehearsal.sh:
-- without this file the staging-shaped database keeps the 12-value
-- chk_mbf_finding_type while a fresh chain has 13.
--
-- Guarded, per constraint:
--   * pg_get_constraintdef of the live constraint is compared with the
--     definition a fresh chain produces (the lists are copied verbatim from
--     their latest definitions, 0388 and 0393; the expected text is
--     PostgreSQL's own rendering of them). Equal and validated: nothing
--     happens -- no DDL, no table lock, only the catalog read.
--   * Different, NOT VALID, or missing: rows that the expected definition
--     would reject are counted first. Any such row FAILS the migration with
--     their count and the constraint is left as it was; no row is deleted or
--     rewritten -- an operator decides what those rows mean. Otherwise the
--     constraint is dropped and re-added (ACCESS EXCLUSIVE on that one table
--     for the validating scan; both tables are small).
--   * A missing table fails the migration: 0176 / 0330 created both, so a
--     database without them is not one this chain describes.
--   A rendering that differs only cosmetically (another PostgreSQL major)
--   takes the repair branch: a redundant but safe re-add, never a skip.
--
-- The DDL runs through EXECUTE format(...) inside one DO block, so the
-- evidence-based backfill (backfill-drizzle-journal.mjs) sees no probeable
-- object and classifies this entry "unknown" (data-only). As the trailing
-- entry it is left to the migrator, which executes it. It would be assumed
-- applied only if a LATER entry already had schema evidence on the database;
-- docs/devops/runbook-hot-indexes.md (0409) orders its out-of-band index
-- pre-creation after this entry for that reason.
--
-- The down re-states the same end state (0367's rule): reversing a re-assert
-- must not undo 0388 / 0393. No data change.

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
