-- Workstream A4 (GL-A4-5) — curriculum authoring lifecycle + tombstones +
-- license metadata.
--
-- Content packs had no lifecycle (every pack was implicitly live) and
-- authoring DELETEs were hard deletes with no tombstone — a retired pack
-- vanished with no record it ever existed, and no way to audit or restore.
-- This adds:
--   * lifecycle_status — draft | in_review | approved | retired. Only
--     `approved` packs are served; existing rows default to `approved` so
--     current serving is unchanged.
--   * retired_at / retired_by — the tombstone. Retire replaces DELETE: the
--     row is preserved, excluded from serving, and auditable.
--   * license — SPDX-style license id (CC-BY-4.0, proprietary, …) on packs
--     AND skills, so provenance carries the terms the content may be used
--     under. NULL on legacy rows (honest "unspecified", not a fake license).
ALTER TABLE "curriculum_content_packs"
  ADD COLUMN IF NOT EXISTS "lifecycle_status" varchar(16) NOT NULL DEFAULT 'approved';
--> statement-breakpoint
ALTER TABLE "curriculum_content_packs"
  ADD COLUMN IF NOT EXISTS "license" varchar(64);
--> statement-breakpoint
ALTER TABLE "curriculum_content_packs"
  ADD COLUMN IF NOT EXISTS "retired_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "curriculum_content_packs"
  ADD COLUMN IF NOT EXISTS "retired_by" varchar(128);
--> statement-breakpoint
ALTER TABLE "curriculum_skills"
  ADD COLUMN IF NOT EXISTS "license" varchar(64);
