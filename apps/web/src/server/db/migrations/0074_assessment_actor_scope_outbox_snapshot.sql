-- Adult instruments: a draft belongs to ONE actor in ONE role in ONE tenant,
-- and the sync outbox delivers the EXACT version that was submitted.
-- (server/services/assessment/store.ts, outbox.ts; ADR 0009 §3.)
--
-- WHY.
--   * learner_assessments was unique on (learner_id, respondent_id). A person
--     who acts for a learner in two roles (a teacher who is also the child's
--     guardian; a caregiver who became a co-parent) shared ONE row: its
--     respondent_role was stamped once at creation, while submit validated and
--     routed by whatever role the session held — so one role's answers were
--     delivered as another's. The lookup ignored the tenant.
--   * assessment_sync_outbox held only ids. The worker re-read the LIVE row at
--     delivery time, so an edit made after submitting (allowed: amend, then
--     submit again) changed what the queued version delivered, and delivering
--     version N marked the row "synced" even when version N+1 was pending.
--
-- learner_assessments
--   unique key            (tenant_id, learner_id, respondent_id, respondent_role)
--   legacy_role_ambiguity 'submitted_under_other_role' on a pre-0074 row that
--                         was submitted under a role other than the one it was
--                         created for (its outbox row says so). Such a row may
--                         hold answers given in two roles; that cannot be
--                         separated after the fact, so it is FLAGGED — kept
--                         for the role it was created for, never re-attributed.
--                         NULL everywhere else.
-- assessment_sync_outbox
--   submission_version    the version this delivery is for (backfilled from
--                         client_assessment_id, `${assessmentId}:${version}`).
--   payload, payload_hash the exact submitted answers and metadata, captured in
--                         the submit transaction. NULL on a row queued before
--                         0074 (it is delivered from the live row, as before,
--                         and audited as such).
ALTER TABLE "assessment_sync_outbox" ADD COLUMN IF NOT EXISTS "submission_version" integer;
--> statement-breakpoint
ALTER TABLE "assessment_sync_outbox" ADD COLUMN IF NOT EXISTS "payload" jsonb;
--> statement-breakpoint
ALTER TABLE "assessment_sync_outbox" ADD COLUMN IF NOT EXISTS "payload_hash" text;
--> statement-breakpoint
UPDATE "assessment_sync_outbox"
   SET "submission_version" = split_part("client_assessment_id", ':', 2)::integer
 WHERE "submission_version" IS NULL AND "client_assessment_id" ~ '^[^:]+:[0-9]+$';
--> statement-breakpoint
ALTER TABLE "learner_assessments" ADD COLUMN IF NOT EXISTS "legacy_role_ambiguity" text;
--> statement-breakpoint
UPDATE "learner_assessments" a
   SET "legacy_role_ambiguity" = 'submitted_under_other_role'
 WHERE a."legacy_role_ambiguity" IS NULL
   AND EXISTS (
     SELECT 1 FROM "assessment_sync_outbox" o
      WHERE o."assessment_id" = a."id" AND o."respondent_role" <> a."respondent_role"
   );
--> statement-breakpoint
DROP INDEX IF EXISTS "learner_assessment_respondent_idx";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_assessment_actor_scope_uq"
  ON "learner_assessments" USING btree ("tenant_id","learner_id","respondent_id","respondent_role");
