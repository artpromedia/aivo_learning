-- DOWN migration for journaled migration 0333_explainer_render_pipeline
-- Reverses: drizzle/0333_explainer_render_pipeline.sql
-- LOSSY: render jobs, rendition rows, the render quota ledger and the
-- per-session expanded/recap/reteach request ledger are dropped (migrate-down
-- exports them first, see destructive-exports.json). Stored media objects are
-- NOT deleted by this file: their opaque keys are in the exported rendition
-- rows; an operator purges explainer-media/ separately. The quick v1 explainer
-- tables are untouched (only the added asset columns go), so rolled-back code
-- keeps serving v1 storyboards.
DROP TABLE IF EXISTS "lesson_explainer_render_quota";
--> statement-breakpoint
DROP INDEX IF EXISTS "lesson_explainer_renditions_asset_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "lesson_explainer_renditions_job_kind_uq";
--> statement-breakpoint
DROP TABLE IF EXISTS "lesson_explainer_renditions";
--> statement-breakpoint
DROP INDEX IF EXISTS "lesson_explainer_render_jobs_asset_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "lesson_explainer_render_jobs_claim_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "lesson_explainer_render_jobs_idem_uq";
--> statement-breakpoint
DROP TABLE IF EXISTS "lesson_explainer_render_jobs";
--> statement-breakpoint
DROP INDEX IF EXISTS "lesson_session_explanation_requests_asset_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "lesson_session_explanation_requests_learner_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "lesson_session_explanation_requests_uq";
--> statement-breakpoint
DROP TABLE IF EXISTS "lesson_session_explanation_requests";
--> statement-breakpoint
ALTER TABLE "lesson_explainer_assets" DROP COLUMN IF EXISTS "extension_digest";
--> statement-breakpoint
ALTER TABLE "lesson_explainer_assets" DROP COLUMN IF EXISTS "extension_id";
--> statement-breakpoint
ALTER TABLE "lesson_explainer_assets" DROP COLUMN IF EXISTS "content_scope";
--> statement-breakpoint
ALTER TABLE "lesson_explainer_assets" DROP COLUMN IF EXISTS "purpose";
--> statement-breakpoint
ALTER TABLE "lesson_explainer_assets" DROP COLUMN IF EXISTS "format";
