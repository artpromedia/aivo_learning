-- C02 (fix round 1) — reconcile seats that an earlier derivation froze on an
-- ABSENCE, and make "absence is never a recorded end" a database invariant.
--
-- The first cut of 0284 (its route logic and its backfill) let a DRAFT /
-- DECLINED / CANCELLED / PENDING learner_access_grants row COVER a
-- relationship kind, so an ACCEPTED legacy link of that kind was ignored and
-- the member read as "no relationship at all"; that absence was then written
-- to the seat as `access_ended_reason = 'access_absent'` and the immutability
-- trigger made it permanent. The canonical policy (family-svc lib/policy.ts)
-- covers a kind only with a live-status row or a REVOKED/EXPIRED tombstone,
-- and the corrected service never records an absence at all: it refuses and
-- withholds on every request, dynamically, until the ledger says more.
--
-- Reconciliation (the one operator path through the immutability trigger,
-- run once, inside this migration's transaction):
--   1. lift the trigger for the duration of the statement;
--   2. clear every seat whose recorded reason is 'access_absent' — those rows
--      are the product of the over-covering derivation, never of a tombstone.
--      A member who is truly absent stays refused (the service re-evaluates
--      on every request); a member who was live all along is restored;
--   3. restore the trigger;
--   4. tighten the CHECK so only the two PROVEN reasons are representable.
-- Seats frozen as access_revoked / access_expired were proved by a tombstone
-- row of the member's own and are left untouched — their cutoffs stand.
-- Idempotent: a database that never held an absent seat changes nothing but
-- the constraint definition.
ALTER TABLE "message_thread_participants" DISABLE TRIGGER "message_thread_participants_access_immutable";--> statement-breakpoint
UPDATE "message_thread_participants"
SET access_ended_at = NULL,
    access_ended_reason = NULL,
    visibility_cutoff_at = NULL
WHERE access_ended_reason = 'access_absent';--> statement-breakpoint
ALTER TABLE "message_thread_participants" ENABLE TRIGGER "message_thread_participants_access_immutable";--> statement-breakpoint
ALTER TABLE "message_thread_participants" DROP CONSTRAINT IF EXISTS "message_thread_participants_access_end_ck";--> statement-breakpoint
ALTER TABLE "message_thread_participants"
  ADD CONSTRAINT "message_thread_participants_access_end_ck" CHECK (
    (
      "access_ended_at" IS NULL
      AND "access_ended_reason" IS NULL
      AND "visibility_cutoff_at" IS NULL
    ) OR (
      "access_ended_at" IS NOT NULL
      AND "access_ended_reason" IS NOT NULL
      AND "access_ended_reason" IN ('access_revoked', 'access_expired')
      AND ("visibility_cutoff_at" IS NULL OR "visibility_cutoff_at" <= "access_ended_at")
    )
  );
