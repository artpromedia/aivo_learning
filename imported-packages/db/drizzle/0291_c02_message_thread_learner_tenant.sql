-- C02 (fix round 2) — record the LEARNER's tenant on a learner-scoped thread.
--
-- Messaging authority is resolved from the relationship ledger, and the
-- `learners` row it starts from carries row-level security keyed on the
-- tenant context (0106: `learners_tenant_isolation` FOR ALL, plus
-- `learners_collaboration_read` FOR SELECT over ACCEPTED legacy links). A
-- thread may be opened from ANOTHER tenant by a cross-tenant care-team member
-- (a caregiver's agency, say), and the service used to run every later check
-- in the THREAD's tenant context: under the non-bypassing `app_runtime` role
-- the learner row was then invisible to the learner's own parent, and a
-- member's proven revocation read as an absence once their link no longer
-- satisfied the collaboration policy. The verdict depended on the database
-- role and on which tenant opened the thread.
--
-- The thread now records the learner's tenant at creation, and every
-- authority check runs in THAT tenant's context with the caller as
-- `app.user_id` (services/comms-svc/src/lib/recipients.ts). Existing threads
-- are backfilled from the learner row; a thread whose learner row is already
-- gone keeps NULL and is refused as absent, exactly as before.
ALTER TABLE "message_threads" ADD COLUMN IF NOT EXISTS "learner_tenant_id" uuid;--> statement-breakpoint
UPDATE "message_threads" t
SET learner_tenant_id = l.tenant_id
FROM "learners" l
WHERE l.id = t.learner_id
  AND t.learner_id IS NOT NULL
  AND t.learner_tenant_id IS NULL;
