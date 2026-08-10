-- ============================================================================
-- DOWN migration for journaled migration 0181_curriculum_legacy_backfill
-- Reverses: drizzle/0181_curriculum_legacy_backfill.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- Deletes ONLY the rows the backfill created (identified by their legacy
-- provenance markers). Legacy tables were never touched, so pre-backfill
-- state is fully restored. Rows created organically through the new
-- pipeline carry no legacy markers and are untouched.
-- ============================================================================

DELETE FROM "curriculum_unit_objectives" cuo
USING "curriculum_version_units" cvu
WHERE cuo."unit_id" = cvu."id"
  AND cvu."source_anchor" ? 'legacyTermSyllabusUnitId';

DELETE FROM "curriculum_version_units"
WHERE "source_anchor" ? 'legacyTermSyllabusUnitId';

DELETE FROM "curriculum_versions"
WHERE "provenance" ? 'legacyTermSyllabusId';

DELETE FROM "curriculum_documents"
WHERE "error_meta" ? 'legacySyllabusUploadId';

-- Sources created by the backfill that now have no documents or versions.
DELETE FROM "curriculum_sources" cs
WHERE cs."authority_type" = 'classroom_teacher'
  AND cs."source_type" = 'teacher_upload'
  AND cs."verification_status" = 'unverified'
  AND NOT EXISTS (SELECT 1 FROM "curriculum_documents" d WHERE d."source_id" = cs."id")
  AND NOT EXISTS (SELECT 1 FROM "curriculum_versions" v WHERE v."source_id" = cs."id");
