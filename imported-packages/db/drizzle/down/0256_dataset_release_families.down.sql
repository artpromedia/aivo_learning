-- ============================================================================
-- DOWN migration for journaled migration 0256_dataset_release_families
-- Reverses: drizzle/0256_dataset_release_families.sql
-- Hand-written and reviewed (CC-28): drops the propagation function, then the
-- append-only / gate / binding / status / previous-release triggers, then the six tables in
-- dependency order (events, consumers, approvals, source_refs, indexes,
-- shards → releases), then the trigger functions and finally the
-- receipt-count, family-mapping + content-guard functions.
-- training_campaigns.contains_revoked_source (0250) is untouched.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

DROP FUNCTION IF EXISTS "dataset_release_tombstone_source"(text, text, text, uuid);

DROP TRIGGER IF EXISTS "dataset_release_events_append_only_trg" ON "dataset_release_events";

DROP INDEX IF EXISTS "dataset_release_events_release_idx";

DROP TABLE IF EXISTS "dataset_release_events";

DROP TRIGGER IF EXISTS "dataset_release_consumers_gate_trg" ON "dataset_release_consumers";

DROP FUNCTION IF EXISTS "dataset_release_consumer_gate"();

DROP INDEX IF EXISTS "dataset_release_consumers_uq";

DROP TABLE IF EXISTS "dataset_release_consumers";

DROP TRIGGER IF EXISTS "dataset_release_approvals_append_only_trg" ON "dataset_release_approvals";

DROP TRIGGER IF EXISTS "dataset_release_approvals_gate_trg" ON "dataset_release_approvals";

DROP FUNCTION IF EXISTS "dataset_release_approval_gate"();

DROP INDEX IF EXISTS "dataset_release_approvals_release_kind_uq";

DROP TABLE IF EXISTS "dataset_release_approvals";

DROP INDEX IF EXISTS "dataset_release_source_refs_card_idx";

DROP INDEX IF EXISTS "dataset_release_source_refs_uq";

DROP TABLE IF EXISTS "dataset_release_source_refs";

DROP TRIGGER IF EXISTS "dataset_release_indexes_gate_trg" ON "dataset_release_indexes";

DROP FUNCTION IF EXISTS "dataset_release_index_gate"();

DROP INDEX IF EXISTS "dataset_release_indexes_release_kind_uq";

DROP TABLE IF EXISTS "dataset_release_indexes";

DROP TRIGGER IF EXISTS "dataset_release_shards_append_only_trg" ON "dataset_release_shards";

DROP TRIGGER IF EXISTS "dataset_release_shards_gate_trg" ON "dataset_release_shards";

DROP FUNCTION IF EXISTS "dataset_release_shard_gate"();

DROP INDEX IF EXISTS "dataset_release_shards_sha_idx";

DROP INDEX IF EXISTS "dataset_release_shards_release_index_uq";

DROP TABLE IF EXISTS "dataset_release_shards";

DROP FUNCTION IF EXISTS "dataset_release_append_only"();

DROP TRIGGER IF EXISTS "dataset_releases_receipt_complete_trg" ON "dataset_releases";

DROP FUNCTION IF EXISTS "dataset_release_receipt_complete"();

DROP TRIGGER IF EXISTS "dataset_releases_status_gate_trg" ON "dataset_releases";

DROP FUNCTION IF EXISTS "dataset_release_status_gate"();

DROP TRIGGER IF EXISTS "dataset_releases_previous_gate_trg" ON "dataset_releases";

DROP FUNCTION IF EXISTS "dataset_release_previous_gate"();

DROP TRIGGER IF EXISTS "dataset_releases_facts_immutable_trg" ON "dataset_releases";

DROP FUNCTION IF EXISTS "dataset_releases_facts_immutable"();

DROP INDEX IF EXISTS "dataset_releases_status_idx";

DROP INDEX IF EXISTS "dataset_releases_one_active_uq";

DROP INDEX IF EXISTS "dataset_releases_family_dataset_version_uq";

DROP INDEX IF EXISTS "dataset_releases_release_id_uq";

DROP TABLE IF EXISTS "dataset_releases";

DROP FUNCTION IF EXISTS "dataset_release_receipt_record_count"(jsonb);

DROP FUNCTION IF EXISTS "dataset_release_has_content_key"(jsonb);

DROP FUNCTION IF EXISTS "dataset_release_principal"(text);

DROP FUNCTION IF EXISTS "dataset_release_key_prefix"(text);

DROP FUNCTION IF EXISTS "dataset_release_manifest_kind"(text);
