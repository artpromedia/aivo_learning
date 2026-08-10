-- Down for 0210_curriculum_pack_overlays: drop school/class/learner overlay
-- bindings. Reversal cost: pack targeting reverts to district-only, so any
-- school/class/learner-specific curriculum selection is lost and those
-- learners fall back to their district's packs. Underlying packs are
-- untouched (the overlay is a binding, not the content).
DROP INDEX IF EXISTS "curriculum_pack_overlays_scope_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "curriculum_pack_overlays";
