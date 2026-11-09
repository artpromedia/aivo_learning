-- ============================================================================
-- DOWN migration for apps/web journal 0048_focus_devices
-- Reverses: apps/web/src/server/db/migrations/0048_focus_devices.sql
-- Apply via: node packages/db/scripts/run-journal-down.mjs \
--   --journal-dir apps/web/src/server/db/migrations --steps N
-- ============================================================================

DROP INDEX IF EXISTS "focus_addon_external_ref_uq";

DROP INDEX IF EXISTS "focus_addon_entitlement_uq";

DROP TABLE IF EXISTS "focus_addon_entitlements";

DROP INDEX IF EXISTS "focus_recovery_device_idx";

DROP INDEX IF EXISTS "focus_recovery_token_uq";

DROP TABLE IF EXISTS "focus_recovery_challenges";

DROP INDEX IF EXISTS "focus_release_device_idx";

DROP TABLE IF EXISTS "focus_release_commands";

DROP INDEX IF EXISTS "focus_policy_learner_uq";

DROP TABLE IF EXISTS "focus_policies";

DROP INDEX IF EXISTS "focus_session_learner_idx";

DROP INDEX IF EXISTS "focus_session_device_idx";

DROP INDEX IF EXISTS "focus_session_operation_uq";

DROP TABLE IF EXISTS "focus_sessions";

DROP INDEX IF EXISTS "focus_pairing_learner_idx";

DROP INDEX IF EXISTS "focus_pairing_tenant_idx";

DROP INDEX IF EXISTS "focus_pairing_code_uq";

DROP TABLE IF EXISTS "focus_pairing_codes";

DROP INDEX IF EXISTS "learner_device_link_device_idx";

DROP INDEX IF EXISTS "learner_device_link_learner_idx";

DROP INDEX IF EXISTS "learner_device_link_active_uq";

DROP TABLE IF EXISTS "learner_device_links";

ALTER TABLE "device_commands" DROP COLUMN IF EXISTS "completed_at";

ALTER TABLE "device_commands" DROP COLUMN IF EXISTS "acknowledged_at";

ALTER TABLE "device_commands" DROP COLUMN IF EXISTS "delivered_at";

ALTER TABLE "device_commands" DROP COLUMN IF EXISTS "payload";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "revoked_at";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "quarantined";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "setup_state";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "entitlement_source";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "policy_checksum_applied";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "policy_version_applied";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "last_heartbeat_at";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "last_focus_test_passed";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "last_focus_test_at";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "ios_selection_domains";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "ios_selection_categories";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "ios_selection_apps";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "lock_task_state";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "guided_access";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "ios_authorization";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "is_device_owner";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "security_patch";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "aivoos_version";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "os_version";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "app_build";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "app_version";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "needs_attention_reason";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "focus_capability_status";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "focus_capability";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "external_device_id";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "mdm_provider";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "management_mode";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "device_class";

ALTER TABLE "devices" DROP COLUMN IF EXISTS "platform";
