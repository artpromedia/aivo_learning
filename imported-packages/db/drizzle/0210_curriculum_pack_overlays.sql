-- Workstream A4 (GL-A4-6) — school / class / learner curriculum overlays.
--
-- Pack targeting stopped at the district: a school piloting a different
-- sequence, a class on an accelerated track, or a learner on an
-- individualized path had nowhere to express it, so overlays lived in
-- product-side special cases instead of the curriculum authority.
--
-- One row per (pack, scope) binding. Resolution precedence is
-- narrowest-wins — learner > class > school > district > aivo_global — so a
-- learner overlay supersedes their class's, which supersedes the school's,
-- without any of them mutating the pack itself. Removing an overlay row
-- restores the next-broadest scope; nothing is destroyed by narrowing.
CREATE TABLE IF NOT EXISTS "curriculum_pack_overlays" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "pack_id" varchar(128) NOT NULL
    REFERENCES "curriculum_content_packs"("id") ON DELETE CASCADE,
  "scope_type" varchar(16) NOT NULL,
  "scope_id" varchar(128) NOT NULL,
  "created_by" varchar(128),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "curriculum_pack_overlay_unique" UNIQUE ("pack_id", "scope_type", "scope_id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_pack_overlays_scope_idx"
  ON "curriculum_pack_overlays" ("scope_type", "scope_id");
