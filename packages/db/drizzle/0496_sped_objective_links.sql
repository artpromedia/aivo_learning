-- DB-11 (DV6; audit TM2, TM7): objectives link to skills and standards the
-- way goals do.
--
-- `sped_objectives` gains `skill_refs` and `standard_refs`, with the same
-- type and default as the matching columns on `sped_goals`: a JSON array,
-- empty by default (`[{skillGraphId, skillId}]` and
-- `[{framework, code, description?}]`). The database holds only that each is
-- an array; iep-contracts validates the elements, as it does for goals.
-- Existing objectives get empty arrays: none is linked by this migration.
--
-- The columns hold signed content. iep-svc's version content hash adds each
-- column only when it is non-empty (Devin, e14abe2e1), so a version signed
-- before this migration, whose objectives have no links, still verifies, and
-- a signed objective's links are part of its version's hash.
ALTER TABLE "sped_objectives" ADD COLUMN IF NOT EXISTS "skill_refs" jsonb NOT NULL DEFAULT '[]'::jsonb;
--> statement-breakpoint
ALTER TABLE "sped_objectives" ADD COLUMN IF NOT EXISTS "standard_refs" jsonb NOT NULL DEFAULT '[]'::jsonb;
--> statement-breakpoint
ALTER TABLE "sped_objectives" DROP CONSTRAINT IF EXISTS "chk_sped_objectives_skill_refs";
--> statement-breakpoint
ALTER TABLE "sped_objectives" ADD CONSTRAINT "chk_sped_objectives_skill_refs" CHECK (jsonb_typeof("skill_refs") = 'array');
--> statement-breakpoint
ALTER TABLE "sped_objectives" DROP CONSTRAINT IF EXISTS "chk_sped_objectives_standard_refs";
--> statement-breakpoint
ALTER TABLE "sped_objectives" ADD CONSTRAINT "chk_sped_objectives_standard_refs" CHECK (jsonb_typeof("standard_refs") = 'array');
