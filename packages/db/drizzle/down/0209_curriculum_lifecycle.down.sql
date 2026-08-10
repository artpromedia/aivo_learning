-- Down for 0209_curriculum_lifecycle: drop the lifecycle + license + tombstone
-- columns. Reversal cost: retired-pack tombstones are lost (retired packs
-- become indistinguishable from absent), and license provenance is dropped;
-- serving reverts to "every pack is live". Run only when no pack relies on a
-- non-approved lifecycle state.
ALTER TABLE "curriculum_skills" DROP COLUMN IF EXISTS "license";
--> statement-breakpoint
ALTER TABLE "curriculum_content_packs" DROP COLUMN IF EXISTS "retired_by";
--> statement-breakpoint
ALTER TABLE "curriculum_content_packs" DROP COLUMN IF EXISTS "retired_at";
--> statement-breakpoint
ALTER TABLE "curriculum_content_packs" DROP COLUMN IF EXISTS "license";
--> statement-breakpoint
ALTER TABLE "curriculum_content_packs" DROP COLUMN IF EXISTS "lifecycle_status";
