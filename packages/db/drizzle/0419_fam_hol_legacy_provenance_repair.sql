-- FAM-HOL (§19/§20): reversible legacy holiday-plan item provenance repair.
-- Snapshots pre-repair fields inside adaptation_plan->_preFamHolBackup,
-- re-resolves confirmed curriculum objectives from curriculum_unit_objectives,
-- classifies provider-due/maintenance/system-proposed rows, and quarantines
-- unverified legacy client-authored items from learner delivery while
-- preserving completion/skip status and historical evidence.
DO $$
BEGIN
  IF to_regclass('public.holiday_learning_plan_items') IS NOT NULL
     AND to_regclass('public.holiday_learning_plans') IS NOT NULL THEN

    -- 1. Snapshot pre-FAM-HOL state on rows missing selectionBasis so down
    --    migration restores byte-for-byte without losing history.
    UPDATE "holiday_learning_plan_items" hli
    SET "adaptation_plan" = COALESCE(hli."adaptation_plan", '{}'::jsonb) || jsonb_build_object(
      '_preFamHolBackup', jsonb_build_object(
        'adaptationPlan', COALESCE(hli."adaptation_plan", '{}'::jsonb),
        'rationale', hli."rationale",
        'curriculumVersionId', hli."curriculum_version_id",
        'unitId', hli."unit_id",
        'standardCodes', COALESCE(hli."standard_codes", '[]'::jsonb)
      )
    )
    WHERE (COALESCE(hli."adaptation_plan", '{}'::jsonb) ->> 'selectionBasis') IS NULL
      AND NOT (COALESCE(hli."adaptation_plan", '{}'::jsonb) ? '_preFamHolBackup');

    -- 2. Re-resolve items whose primary objective_ids[0] matches a published
    --    curriculum_unit_objectives row in the plan's tenant.
    IF to_regclass('public.curriculum_unit_objectives') IS NOT NULL
       AND to_regclass('public.curriculum_version_units') IS NOT NULL
       AND to_regclass('public.curriculum_versions') IS NOT NULL THEN
      UPDATE "holiday_learning_plan_items" hli
      SET
        "curriculum_version_id" = cv."id",
        "unit_id" = cvu."id",
        "adaptation_plan" = COALESCE(hli."adaptation_plan", '{}'::jsonb) || jsonb_build_object(
          'objectiveText', cuo."objective_text",
          'sourceRef', jsonb_build_object('kind', 'upcoming_unit', 'label', cuo."objective_text"),
          'selectionBasis', 'teacher_syllabus',
          'quarantined', false,
          'repairedByMigration', '0419_fam_hol_legacy_provenance_repair'
        ),
        "updated_at" = now()
      FROM "holiday_learning_plans" hlp,
           "curriculum_unit_objectives" cuo
           JOIN "curriculum_version_units" cvu ON cvu."id" = cuo."unit_id"
           JOIN "curriculum_versions" cv ON cv."id" = cvu."version_id"
      WHERE hlp."id" = hli."plan_id"
        AND (COALESCE(hli."adaptation_plan", '{}'::jsonb) ? '_preFamHolBackup')
        AND (COALESCE(hli."adaptation_plan", '{}'::jsonb) ->> 'selectionBasis') IS NULL
        AND jsonb_typeof(hli."objective_ids") = 'array'
        AND jsonb_array_length(hli."objective_ids") > 0
        AND (hli."objective_ids" ->> 0) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND cuo."id" = (hli."objective_ids" ->> 0)::uuid
        AND cv."status" = 'published'
        AND (hlp."tenant_id" IS NULL OR cv."tenant_id" = hlp."tenant_id");
    END IF;

    -- 3. Classify provider-sourced LMS items (read-only external classwork).
    UPDATE "holiday_learning_plan_items" hli
    SET
      "adaptation_plan" = COALESCE(hli."adaptation_plan", '{}'::jsonb) || jsonb_build_object(
        'selectionBasis', 'lms_due',
        'quarantined', false,
        'repairedByMigration', '0419_fam_hol_legacy_provenance_repair'
      ),
      "updated_at" = now()
    WHERE (COALESCE(hli."adaptation_plan", '{}'::jsonb) ? '_preFamHolBackup')
      AND (COALESCE(hli."adaptation_plan", '{}'::jsonb) ->> 'selectionBasis') IS NULL
      AND hli."source_item_id" IS NOT NULL;

    -- 4. Classify maintenance game items with no objective claim.
    UPDATE "holiday_learning_plan_items" hli
    SET
      "adaptation_plan" = COALESCE(hli."adaptation_plan", '{}'::jsonb) || jsonb_build_object(
        'selectionBasis', 'maintenance',
        'quarantined', false,
        'repairedByMigration', '0419_fam_hol_legacy_provenance_repair'
      ),
      "updated_at" = now()
    WHERE (COALESCE(hli."adaptation_plan", '{}'::jsonb) ? '_preFamHolBackup')
      AND (COALESCE(hli."adaptation_plan", '{}'::jsonb) ->> 'selectionBasis') IS NULL
      AND hli."activity_type" = 'game'
      AND (hli."objective_ids" IS NULL OR hli."objective_ids" = '[]'::jsonb);

    -- 5. Classify system-proposed rows from deterministic holiday-proposer
    --    runs (scrubbing any legacy "the class" copy on skill_graph previews).
    UPDATE "holiday_learning_plan_items" hli
    SET
      "rationale" = CASE
        WHEN hli."activity_type" <> 'review'
             AND hli."rationale" ILIKE '%the class%'
          THEN 'A first look at what comes next in this subject''s skill path.'
        ELSE hli."rationale"
      END,
      "adaptation_plan" = COALESCE(hli."adaptation_plan", '{}'::jsonb) || jsonb_build_object(
        'selectionBasis', CASE WHEN hli."activity_type" = 'review' THEN 'unmastered_review' ELSE 'skill_graph' END,
        'quarantined', false,
        'repairedByMigration', '0419_fam_hol_legacy_provenance_repair'
      ),
      "updated_at" = now()
    FROM "holiday_learning_plans" hlp
    WHERE hlp."id" = hli."plan_id"
      AND (COALESCE(hli."adaptation_plan", '{}'::jsonb) ? '_preFamHolBackup')
      AND (COALESCE(hli."adaptation_plan", '{}'::jsonb) ->> 'selectionBasis') IS NULL
      AND (COALESCE(hlp."source_snapshot", '{}'::jsonb) ->> 'proposedBy') = 'system';

    -- 6. Quarantine remaining unverified client-authored rows from learner
    --    delivery while preserving completion/skip status and evidence intact.
    UPDATE "holiday_learning_plan_items" hli
    SET
      "adaptation_plan" = COALESCE(hli."adaptation_plan", '{}'::jsonb) || jsonb_build_object(
        'quarantined', true,
        'quarantineReason', 'unverified_legacy_provenance',
        'repairedByMigration', '0419_fam_hol_legacy_provenance_repair'
      ),
      "updated_at" = now()
    WHERE (COALESCE(hli."adaptation_plan", '{}'::jsonb) ? '_preFamHolBackup')
      AND (COALESCE(hli."adaptation_plan", '{}'::jsonb) ->> 'selectionBasis') IS NULL;

  END IF;
END $$;
