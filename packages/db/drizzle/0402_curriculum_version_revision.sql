-- ============================================================================
-- Syllabus -> classroom alignment (SG05): exact-revision authoring.
-- Owner: family-svc (teacher curriculum workspace) + @aivo/db publication.
-- ============================================================================
-- curriculum_versions gains the compare-and-set identity of its DRAFT content:
--   revision            monotonic counter, bumped by every content save
--                       (title/metadata/units/objectives/standard codes). A
--                       save, a standards validation and a publish all name
--                       the revision they act on; a stale one is refused.
--   content_hash        sha256 of the canonical stored content at the last
--                       revision-aware save (NULL = never saved through one;
--                       readers compute it from the stored rows).
--   revision_saved_at   when that revision was written.
--   validated_revision  the revision the last completed standards validation
--                       ran against (NULL = the current revision has not
--                       been validated). Reset by every content save.
-- Additive: existing rows start at revision 1 with no hash. Mapping decisions
-- and catalogue verdicts are not content and never bump the revision.
-- ============================================================================

ALTER TABLE "curriculum_versions" ADD COLUMN IF NOT EXISTS "revision" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "curriculum_versions" ADD COLUMN IF NOT EXISTS "content_hash" varchar(64);
--> statement-breakpoint
ALTER TABLE "curriculum_versions" ADD COLUMN IF NOT EXISTS "revision_saved_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "curriculum_versions" ADD COLUMN IF NOT EXISTS "validated_revision" integer;
--> statement-breakpoint
-- Guarded so a re-run (journal heal, or db:migrate replaying an unrecorded
-- entry) skips the CHECK instead of failing with duplicate_object.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'curriculum_versions_revision_ck') THEN
    ALTER TABLE "curriculum_versions" ADD CONSTRAINT "curriculum_versions_revision_ck" CHECK ("revision" >= 1 AND ("validated_revision" IS NULL OR ("validated_revision" >= 1 AND "validated_revision" <= "revision")));
  END IF;
END $$;
