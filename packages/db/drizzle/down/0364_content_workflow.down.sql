-- DOWN migration for journaled migration 0364_content_workflow
-- Reverses: drizzle/0364_content_workflow.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- LOSSY: drops the content workflow state (tasks, independent review
-- decisions, publication bindings and withdrawal records). The published
-- snapshots themselves live in content_packs and are untouched, but the
-- review/publication lineage is exported by migrate-down
-- (destructive-exports.json) before the drop.
DROP TABLE IF EXISTS "content_pack_withdrawals";
--> statement-breakpoint
DROP TABLE IF EXISTS "content_pack_publications";
--> statement-breakpoint
DROP TABLE IF EXISTS "content_pack_reviews";
--> statement-breakpoint
DROP TABLE IF EXISTS "content_pack_tasks";
