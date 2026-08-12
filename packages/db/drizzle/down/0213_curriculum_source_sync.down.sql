-- Down for 0213_curriculum_source_sync (hand-written, reviewed).
--
-- Reversal cost: dropping these tables discards the sync domain's run
-- history, immutable artifact/diff INDEX rows and the append-only sync
-- event ledger. Object-storage blobs (raw artifacts, diff documents) are
-- NOT touched — they remain addressable by storage key. Curriculum content
-- is unaffected: drafts created by syncs live in curriculum_versions
-- (0180 domain) and survive this down untouched, as do all published
-- versions and assignments. This down is intended for rollback of an
-- unreleased migration; in production, export the sync ledger first.
-- Indexes fall with their tables. Reverse dependency order.
DROP TABLE IF EXISTS "curriculum_source_sync_events";
--> statement-breakpoint
DROP TABLE IF EXISTS "curriculum_source_diffs";
--> statement-breakpoint
DROP TABLE IF EXISTS "curriculum_source_sync_runs";
--> statement-breakpoint
DROP TABLE IF EXISTS "curriculum_source_artifacts";
--> statement-breakpoint
DROP TABLE IF EXISTS "curriculum_source_connectors";
