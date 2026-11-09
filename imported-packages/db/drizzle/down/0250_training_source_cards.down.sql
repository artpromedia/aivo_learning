-- ============================================================================
-- DOWN migration for journaled migration 0250_training_source_cards
-- Reverses: drizzle/0250_training_source_cards.sql
-- Hand-written and reviewed (CC-11): drops the manifest gate trigger first so
-- 0214's manifest build behaves exactly as before, then the live-eligibility
-- function, the append-only guard, the decision table, the card-facts
-- immutability guard, the card table, and the campaign flag column.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

DROP TRIGGER IF EXISTS "training_source_card_manifest_gate_trg" ON "training_dataset_manifest_sources";

DROP FUNCTION IF EXISTS "training_source_card_manifest_gate"();

DROP FUNCTION IF EXISTS "training_source_card_ineligibility"(uuid, timestamptz, integer);

ALTER TABLE "training_campaigns" DROP COLUMN IF EXISTS "contains_revoked_source";

DROP TRIGGER IF EXISTS "training_source_card_decisions_append_only_trg" ON "training_source_card_decisions";

DROP FUNCTION IF EXISTS "training_source_card_decisions_append_only"();

DROP INDEX IF EXISTS "training_source_card_decisions_card_idx";

DROP INDEX IF EXISTS "training_source_card_decisions_event_uq";

DROP TABLE IF EXISTS "training_source_card_decisions";

DROP TRIGGER IF EXISTS "training_source_cards_facts_immutable_trg" ON "training_source_cards";

DROP FUNCTION IF EXISTS "training_source_cards_facts_immutable"();

DROP INDEX IF EXISTS "training_source_cards_parent_idx";

DROP INDEX IF EXISTS "training_source_cards_state_idx";

DROP INDEX IF EXISTS "training_source_cards_current_uq";

DROP INDEX IF EXISTS "training_source_cards_identity_uq";

DROP TABLE IF EXISTS "training_source_cards";
