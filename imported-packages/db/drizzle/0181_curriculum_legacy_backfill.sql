-- GEN-ED Curriculum Alignment — legacy-store convergence backfill (ADR 0013 §4).
--
-- Copies the two dormant/legacy teacher stores into the canonical domain so
-- no teacher-visible upload is disconnected from the review/publication
-- pipeline:
--
--   syllabus_uploads  →  curriculum_sources (one classroom_teacher authority
--                        per teacher+tenant) + curriculum_documents
--                        (provenance marker in error_meta.legacySyllabusUploadId)
--   term_syllabi      →  curriculum_versions in NEEDS_REVIEW (+ units +
--                        objectives) — parsed-but-never-reviewed content
--                        surfaces in the teacher review queue instead of
--                        silently teaching (parsed ≠ published).
--
-- Rules:
--   * INSERT-only; no legacy row is mutated or dropped (rollback = down
--     migration removes only the copies; ADR 0013 documents cutover).
--   * Re-runnable: every insert is guarded by its provenance marker.
--   * Nothing is auto-published and no assignment rows are created — a human
--     must review/publish before any of this content can drive lessons.
--   * curriculum_uploads (weekly focus) is intentionally NOT copied: it
--     remains the live short-term teacher override until assignment cutover.
--   * Legacy files were stored before content hashing existed, so sha256 is
--     stamped '' with error_meta.legacyUnhashed = true — honest "integrity
--     unverified", never a fabricated digest.

-- 1) One classroom_teacher source per (teacher, tenant) seen in either store.
INSERT INTO "curriculum_sources" (
  "tenant_id", "authority_type", "authority_name", "authority_ref",
  "source_type", "verification_status", "created_by"
)
SELECT DISTINCT
  su."tenant_id",
  'classroom_teacher',
  COALESCE(u."name", u."email", 'Teacher'),
  su."teacher_user_id"::text,
  'teacher_upload',
  'unverified',
  su."teacher_user_id"
FROM "syllabus_uploads" su
JOIN "users" u ON u."id" = su."teacher_user_id"
WHERE NOT EXISTS (
  SELECT 1 FROM "curriculum_sources" cs
  WHERE cs."authority_type" = 'classroom_teacher'
    AND cs."authority_ref" = su."teacher_user_id"::text
    AND cs."tenant_id" IS NOT DISTINCT FROM su."tenant_id"
);

INSERT INTO "curriculum_sources" (
  "tenant_id", "authority_type", "authority_name", "authority_ref",
  "source_type", "verification_status", "created_by"
)
SELECT DISTINCT
  ts."tenant_id",
  'classroom_teacher',
  COALESCE(u."name", u."email", 'Teacher'),
  ts."uploaded_by"::text,
  'teacher_upload',
  'unverified',
  ts."uploaded_by"
FROM "term_syllabi" ts
JOIN "users" u ON u."id" = ts."uploaded_by"
WHERE NOT EXISTS (
  SELECT 1 FROM "curriculum_sources" cs
  WHERE cs."authority_type" = 'classroom_teacher'
    AND cs."authority_ref" = ts."uploaded_by"::text
    AND cs."tenant_id" IS NOT DISTINCT FROM ts."tenant_id"
);

-- 2) syllabus_uploads → curriculum_documents (source-document records).
INSERT INTO "curriculum_documents" (
  "source_id", "tenant_id", "storage_key", "original_file_name", "mime_type",
  "byte_size", "sha256", "uploaded_by", "malware_scan_status",
  "extraction_status", "parse_status", "error_meta", "created_at"
)
SELECT
  cs."id",
  su."tenant_id",
  su."storage_key",
  su."filename",
  su."content_type",
  su."bytes",
  '',
  su."teacher_user_id",
  'unavailable',
  'pending',
  'none',
  jsonb_build_object(
    'legacySyllabusUploadId', su."id"::text,
    'legacyStatus', su."status",
    'legacyAlignment', su."alignment",
    'legacyUnhashed', true
  ),
  su."uploaded_at"
FROM "syllabus_uploads" su
JOIN "curriculum_sources" cs
  ON cs."authority_type" = 'classroom_teacher'
 AND cs."authority_ref" = su."teacher_user_id"::text
 AND cs."tenant_id" IS NOT DISTINCT FROM su."tenant_id"
WHERE NOT EXISTS (
  SELECT 1 FROM "curriculum_documents" cd
  WHERE cd."error_meta"->>'legacySyllabusUploadId' = su."id"::text
);

-- 3) term_syllabi → NEEDS_REVIEW curriculum_versions.
INSERT INTO "curriculum_versions" (
  "source_id", "tenant_id", "title", "academic_year", "subject",
  "term_count", "status", "version_number", "change_summary",
  "provenance", "created_by", "created_at"
)
SELECT
  cs."id",
  ts."tenant_id",
  COALESCE(NULLIF(ts."title", ''), ts."subject" || ' term plan'),
  NULL,
  ts."subject",
  ts."term_count",
  'NEEDS_REVIEW',
  1,
  'Backfilled from legacy term syllabus (never reviewed or published)',
  jsonb_build_object(
    'legacyTermSyllabusId', ts."id"::text,
    'legacyLearnerId', ts."learner_id"::text,
    'legacyUploaderRole', ts."uploader_role",
    'legacySourceType', ts."source_type",
    'legacyStatus', ts."status"
  ),
  ts."uploaded_by",
  ts."created_at"
FROM "term_syllabi" ts
JOIN "curriculum_sources" cs
  ON cs."authority_type" = 'classroom_teacher'
 AND cs."authority_ref" = ts."uploaded_by"::text
 AND cs."tenant_id" IS NOT DISTINCT FROM ts."tenant_id"
WHERE NOT EXISTS (
  SELECT 1 FROM "curriculum_versions" cv
  WHERE cv."provenance"->>'legacyTermSyllabusId' = ts."id"::text
);

-- 4) term_syllabus_units → curriculum_version_units (unit-level standards are
--    preserved verbatim in source_anchor.legacyStandards for the human
--    reviewer to map onto objectives — never auto-attached as validated).
INSERT INTO "curriculum_version_units" (
  "version_id", "term_number", "order_index", "title", "duration_weeks",
  "topics", "vocabulary", "source_anchor", "created_at"
)
SELECT
  cv."id",
  tsu."term_number",
  tsu."order_index",
  tsu."title",
  tsu."duration_weeks",
  tsu."topics",
  tsu."vocabulary",
  jsonb_build_object(
    'legacyTermSyllabusUnitId', tsu."id"::text,
    'legacyStandards', tsu."standards",
    'legacyValidationStatus', tsu."validation_status",
    'legacyValidationNotes', tsu."validation_notes"
  ),
  tsu."created_at"
FROM "term_syllabus_units" tsu
JOIN "term_syllabi" ts ON ts."id" = tsu."syllabus_id"
JOIN "curriculum_versions" cv
  ON cv."provenance"->>'legacyTermSyllabusId' = ts."id"::text
WHERE NOT EXISTS (
  SELECT 1 FROM "curriculum_version_units" cvu
  WHERE cvu."source_anchor"->>'legacyTermSyllabusUnitId' = tsu."id"::text
);

-- 5) Legacy unit objective texts → curriculum_unit_objectives (pending
--    review; no standards attached — the reviewer maps + validates codes
--    before publish, so nothing unvalidated can ever surface as validated).
INSERT INTO "curriculum_unit_objectives" (
  "unit_id", "order_index", "objective_text", "requirement", "created_at"
)
SELECT
  cvu."id",
  obj."ord" - 1,
  obj."text",
  'required',
  cvu."created_at"
FROM "curriculum_version_units" cvu
JOIN "term_syllabus_units" tsu
  ON cvu."source_anchor"->>'legacyTermSyllabusUnitId' = tsu."id"::text
CROSS JOIN LATERAL jsonb_array_elements_text(
  CASE WHEN jsonb_typeof(tsu."objectives") = 'array' THEN tsu."objectives" ELSE '[]'::jsonb END
) WITH ORDINALITY AS obj("text", "ord")
WHERE btrim(obj."text") <> ''
  AND NOT EXISTS (
    SELECT 1 FROM "curriculum_unit_objectives" cuo
    WHERE cuo."unit_id" = cvu."id" AND cuo."order_index" = obj."ord" - 1
  );
