-- Down for 0214_model_training_governance (hand-written, reviewed).
--
-- Reversal cost: dropping these tables discards the training-governance
-- ledger — source registrations, grants, manifest versions, shard INDEX
-- rows, dedup/contamination/quality/PII/distribution report rows, human
-- approvals, revocation history, the base-model registry, and every
-- campaign with its append-only event log. Object-storage blobs (shard
-- files, report documents, model artifacts) are NOT touched — they remain
-- content-addressed in storage. model_deployment_bindings (0201) is
-- unaffected. This down is intended for rollback of an unreleased
-- migration; in production, export the governance ledger first — the
-- approvals and revocations here are the evidence trail for every trained
-- model's rights posture.
-- Indexes fall with their tables. Reverse dependency order.
DROP TABLE IF EXISTS "training_campaign_events";
--> statement-breakpoint
DROP TABLE IF EXISTS "training_campaign_manifests";
--> statement-breakpoint
DROP TABLE IF EXISTS "training_campaigns";
--> statement-breakpoint
DROP TABLE IF EXISTS "base_model_registry";
--> statement-breakpoint
DROP TABLE IF EXISTS "synthetic_generation_runs";
--> statement-breakpoint
DROP TABLE IF EXISTS "training_source_revocations";
--> statement-breakpoint
DROP TABLE IF EXISTS "training_dataset_approvals";
--> statement-breakpoint
DROP TABLE IF EXISTS "training_dataset_reports";
--> statement-breakpoint
DROP TABLE IF EXISTS "training_dataset_shards";
--> statement-breakpoint
DROP TABLE IF EXISTS "training_dataset_manifest_sources";
--> statement-breakpoint
DROP TABLE IF EXISTS "training_dataset_manifests";
--> statement-breakpoint
DROP TABLE IF EXISTS "training_use_grants";
--> statement-breakpoint
DROP TABLE IF EXISTS "training_sources";
