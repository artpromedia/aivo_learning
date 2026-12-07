-- ============================================================================
-- DOWN migration for journaled migration 0482_brain_seed_templates_vnext
-- Reverses: drizzle/0482_brain_seed_templates_vnext.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Removes the five neutral seeds this migration added, so the legacy per-level
-- seeds become the latest again and new brains lose domains and tutors by
-- access method (audit LM1). It fails, changing nothing, if a Discovery brain
-- already references one of them (discovery_brain_versions.seed_id): those
-- brains were built from the neutral seed and must keep their lineage.
-- Neutral rows written later by brain-svc are kept, without the label.
-- ============================================================================
DROP TRIGGER IF EXISTS "brain_seed_templates_guard" ON "brain_seed_templates";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_brain_seed_template_guard();
--> statement-breakpoint
DELETE FROM "brain_seed_templates"
 WHERE "seed_generation" = 'support_profile_v1'
   AND "grade_band" = 'ALL'
   AND "name" = 'Master brain — ' || "functioning_level" || ' (support profile v1)';
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_brain_seed_templates_generation";
--> statement-breakpoint
ALTER TABLE "brain_seed_templates" DROP CONSTRAINT IF EXISTS "chk_brain_seed_templates_neutral";
--> statement-breakpoint
ALTER TABLE "brain_seed_templates" DROP CONSTRAINT IF EXISTS "chk_brain_seed_templates_generation";
--> statement-breakpoint
ALTER TABLE "brain_seed_templates" DROP COLUMN IF EXISTS "seed_generation";
