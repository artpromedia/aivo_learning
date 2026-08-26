-- Down migration for 0238_language_preferences_authority.sql.
--
-- Structurally exact: 0234 created four tables and added seven columns to language_profiles,
-- all of which are new in that migration, so dropping them restores the pre-0234 shape.
--
-- Data loss on the way down is REAL and worth stating plainly, because "reversible" here
-- means the schema comes back, not the choices:
--   • every account-scoped language preference is dropped (users fall back to the cookie /
--     Accept-Language path that existed before 0234);
--   • every organization language policy is dropped;
--   • cascade batches are dropped, so any in-flight 24-hour Undo window is lost;
--   • the three extra learner axes are dropped. `preferred_instruction_language` — the only
--     learner language signal that existed before 0234 — is NOT touched, so no learner loses
--     the instruction language they had before the migration ran.
--
-- The `follow_family_default` backfill needs no separate reversal: the column it wrote to is
-- itself dropped below, and it read `preferred_instruction_language` without modifying it.

ALTER TABLE "language_profiles" DROP COLUMN IF EXISTS "follow_family_default";
--> statement-breakpoint
ALTER TABLE "language_profiles" DROP COLUMN IF EXISTS "set_at";
--> statement-breakpoint
ALTER TABLE "language_profiles" DROP COLUMN IF EXISTS "set_by_role";
--> statement-breakpoint
ALTER TABLE "language_profiles" DROP COLUMN IF EXISTS "set_by_user_id";
--> statement-breakpoint
ALTER TABLE "language_profiles" DROP COLUMN IF EXISTS "curriculum_language";
--> statement-breakpoint
ALTER TABLE "language_profiles" DROP COLUMN IF EXISTS "assessment_language";
--> statement-breakpoint
ALTER TABLE "language_profiles" DROP COLUMN IF EXISTS "communication_language";
--> statement-breakpoint

DROP INDEX IF EXISTS "learner_language_change_requests_requester_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "learner_language_change_requests_learner_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "learner_language_change_requests";
--> statement-breakpoint

DROP INDEX IF EXISTS "language_cascade_batches_guardian_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "language_cascade_batches_idem_uidx";
--> statement-breakpoint
DROP TABLE IF EXISTS "language_cascade_batches";
--> statement-breakpoint

DROP TABLE IF EXISTS "organization_language_policies";
--> statement-breakpoint

DROP INDEX IF EXISTS "user_language_preferences_tenant_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "user_language_preferences";
