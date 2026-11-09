-- ADR 0011 §5 — one recommendation system of record.
--
-- Migrates open (PENDING) legacy brain_recommendations rows into
-- profile_recommendations_v2 with a type mapping, stamps the legacy row
-- with the v2 id it now lives as, and leaves decided/applied legacy rows
-- untouched as immutable history. brain_upgrade rows (master-template
-- propagation consent, a distinct workflow with its own apply path) are
-- NOT migrated. Runtime writers were gated in the same change set:
-- brain-svc's generator and create route no longer mint profile-shaped
-- legacy rows when the v2 loop is enabled.
--
-- Type mapping (legacy → v2):
--   regression_alert        → mastery_adjustment (downward review proposal)
--   tutor_suggestion        → tutor_strategy_change
--   path_adjustment         → tutor_strategy_change
--   curriculum_shift        → delivery_level_change
--   rebaseline              → rebaseline_request
--   accommodation_add       → accommodation_add
--   accommodation_remove    → accommodation_remove
--   functioning_level_change→ functioning_level_change
--   brain_profile_review    → teacher_review_request
--   goal_suggestion / iep_goal_met / iep_refresh → teacher_review_request
--     (IEP-affecting changes use the Living IEP lifecycle; the v2 row is a
--      review task, never a direct IEP mutation.)

ALTER TABLE "brain_recommendations" ADD COLUMN IF NOT EXISTS "superseded_by_v2_id" uuid;
--> statement-breakpoint
WITH mapped AS (
  SELECT
    br."id" AS legacy_id,
    br."tenant_id",
    l."school_id",
    l."district_id",
    br."learner_id",
    CASE br."type"
      WHEN 'regression_alert' THEN 'mastery_adjustment'
      WHEN 'tutor_suggestion' THEN 'tutor_strategy_change'
      WHEN 'path_adjustment' THEN 'tutor_strategy_change'
      WHEN 'curriculum_shift' THEN 'delivery_level_change'
      WHEN 'rebaseline' THEN 'rebaseline_request'
      WHEN 'accommodation_add' THEN 'accommodation_add'
      WHEN 'accommodation_remove' THEN 'accommodation_remove'
      WHEN 'functioning_level_change' THEN 'functioning_level_change'
      ELSE 'teacher_review_request'
    END AS v2_type,
    br."title",
    COALESCE(br."description", br."title") AS parent_summary,
    br."payload",
    br."evidence",
    COALESCE(br."confidence", 0.5) AS confidence,
    br."created_at"
  FROM "brain_recommendations" br
  JOIN "learners" l ON l."id" = br."learner_id"
  WHERE br."status" = 'PENDING'
    AND br."type" <> 'brain_upgrade'
    AND br."superseded_by_v2_id" IS NULL
),
inserted AS (
  INSERT INTO "profile_recommendations_v2" (
    "id", "learner_id", "tenant_id", "school_id", "district_id", "type",
    "title", "parent_summary", "current_value", "proposed_value",
    "confidence", "evidence_json", "requires_parent_approval",
    "affects_iep", "affects_instructional_access", "reversible", "status",
    "dedup_key", "district_category", "evidence_sufficiency", "severity",
    "policy_version", "created_at", "updated_at"
  )
  SELECT
    gen_random_uuid(),
    m."learner_id",
    m."tenant_id",
    m."school_id",
    m."district_id",
    m."v2_type",
    LEFT(m."title", 250),
    LEFT(m."parent_summary", 5000),
    (m."payload" -> 'currentValue'),
    COALESCE(m."payload" -> 'proposedValue', m."payload"),
    m."confidence",
    COALESCE(jsonb_build_array(jsonb_build_object(
      'source', 'lesson',
      'summary', 'Migrated from legacy brain_recommendations (migration 0177).',
      'metadata', jsonb_build_object('legacyId', m."legacy_id", 'legacyEvidence', m."evidence")
    )), '[]'::jsonb),
    true,
    false,
    m."v2_type" IN ('delivery_level_change', 'mastery_adjustment', 'functioning_level_change'),
    true,
    'PENDING',
    m."v2_type" || ':legacy',
    m."v2_type",
    'minimal',
    'notice',
    'legacy-migration-0177',
    m."created_at",
    NOW()
  FROM mapped m
  ON CONFLICT DO NOTHING
  RETURNING "id", "learner_id", "type"
)
UPDATE "brain_recommendations" br
SET "superseded_by_v2_id" = i."id"
FROM inserted i, mapped m
WHERE br."id" = m."legacy_id"
  AND i."learner_id" = m."learner_id"
  AND i."type" = m."v2_type";
--> statement-breakpoint
-- Open legacy rows whose mapped insert deduped against an existing open v2
-- row are still superseded — point them at that surviving row.
UPDATE "brain_recommendations" br
SET "superseded_by_v2_id" = v2."id"
FROM "profile_recommendations_v2" v2
WHERE br."status" = 'PENDING'
  AND br."type" <> 'brain_upgrade'
  AND br."superseded_by_v2_id" IS NULL
  AND v2."learner_id" = br."learner_id"
  AND v2."status" IN ('CORROBORATING','READY_FOR_REVIEW','PENDING','CHANGES_REQUESTED','APPROVED','AMENDED','APPLYING')
  AND v2."type" = CASE br."type"
      WHEN 'regression_alert' THEN 'mastery_adjustment'
      WHEN 'tutor_suggestion' THEN 'tutor_strategy_change'
      WHEN 'path_adjustment' THEN 'tutor_strategy_change'
      WHEN 'curriculum_shift' THEN 'delivery_level_change'
      WHEN 'rebaseline' THEN 'rebaseline_request'
      WHEN 'accommodation_add' THEN 'accommodation_add'
      WHEN 'accommodation_remove' THEN 'accommodation_remove'
      WHEN 'functioning_level_change' THEN 'functioning_level_change'
      ELSE 'teacher_review_request'
    END;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_brain_recommendations_superseded" ON "brain_recommendations" ("superseded_by_v2_id") WHERE "superseded_by_v2_id" IS NOT NULL;
